import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getLocalToday, uid } from '@/lib/gym-repo';
import {
  getUserPlannerConfig,
  saveUserPlannerConfig,
  validateUserExerciseIds,
} from '@/lib/planner-server';
import {
  buildRotatingScheduleEntries,
  MAX_SCHEDULE_SPAN_DAYS,
  parseAssignedExerciseIds,
  parseIsoDate,
} from '@/lib/planner-utils';
import { getSupabaseAdmin, runDbTransaction } from '@/lib/supabase-server';
import type { PlannerRotationSlot } from '@/types';

function serializeScheduleRow(row: any) {
  return {
    ...row,
    assigned_exercise_ids_json:
      typeof row.assigned_exercise_ids_json === 'string'
        ? row.assigned_exercise_ids_json
        : JSON.stringify(row.assigned_exercise_ids_json || []),
  };
}

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const sp = req.nextUrl.searchParams;
    const startDate = sp.get('startDate');
    const endDate = sp.get('endDate');

    let query = sb
      .from('workout_schedules')
      .select('*')
      .eq('user_id', userId)
      .order('scheduled_date', { ascending: true })
      .order('created_at', { ascending: true });

    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      query = query.gte('scheduled_date', startDate);
    }
    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      query = query.lte('scheduled_date', endDate);
    }

    const { data: rows, error } = await query;
    if (error) throw error;

    const scheduleRows = rows || [];
    if (scheduleRows.length === 0) {
      return NextResponse.json([]);
    }

    const dayIds = Array.from(
      new Set(scheduleRows.map((r) => r.workout_day_id).filter((x): x is string => Boolean(x)))
    );

    const [{ data: wdeRows }, { data: allExercises }] = await Promise.all([
      dayIds.length > 0
        ? sb
            .from('workout_day_exercises')
            .select(
              `
              workout_day_id, sort_order,
              exercises!inner ( id, name, muscle_group, category )
            `
            )
            .in('workout_day_id', dayIds)
            .order('sort_order', { ascending: true })
        : Promise.resolve({ data: [] }),
      sb.from('exercises').select('id, name, muscle_group, category').eq('user_id', userId),
    ]);

    const exMap = new Map<string, { id: string; name: string; muscle_group: string; category: string }>();
    for (const e of allExercises || []) {
      exMap.set(e.id, e);
    }

    const dayExMap = new Map<string, Array<{ id: string; name: string; muscle_group: string; category: string }>>();
    for (const wde of (wdeRows || []) as any[]) {
      const list = dayExMap.get(wde.workout_day_id) || [];
      list.push(wde.exercises);
      dayExMap.set(wde.workout_day_id, list);
    }

    const today = getLocalToday();
    const enriched = scheduleRows.map((row) => {
      const dayExercises = row.workout_day_id ? dayExMap.get(row.workout_day_id) || [] : [];
      const extraIds = parseAssignedExerciseIds(row.assigned_exercise_ids_json);

      // When explicit exercises are set on the schedule row, they are authoritative (order & selection).
      // Otherwise fall back to the linked workout day template's exercises.
      const allAssigned: Array<{ id: string; name: string; muscle_group: string; category: string }> = [];
      if (extraIds.length > 0) {
        for (const eid of extraIds) {
          const ee = exMap.get(eid);
          if (ee && !allAssigned.some((a) => a.id === ee.id)) {
            allAssigned.push(ee);
          }
        }
      } else {
        allAssigned.push(...dayExercises);
      }

      let computedStatus = row.status;
      if (row.status === 'planned' && row.scheduled_date < today) {
        computedStatus = 'missed';
      }

      return {
        ...serializeScheduleRow(row),
        computedStatus,
        assignedExercises: allAssigned,
      };
    });

    return NextResponse.json(enriched);
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const body = await req.json().catch(() => ({}));
    const sb = getSupabaseAdmin();

    // MODE 1: Customizable Rotating Split Plan (with fixed rest days & optional Session A/B exercises)
    if (body?.mode === 'rotating_plan') {
      const {
        start_date,
        repeat_until,
        fixed_rest_weekdays = [0],
        replace_existing = true,
        auto_shift_on_absent = true,
        slots,
      } = body;

      const startDate = parseIsoDate(start_date);
      const endDate = parseIsoDate(repeat_until);
      if (!startDate || !endDate) {
        return jsonError('Valid start_date and repeat_until (YYYY-MM-DD) are required', 400);
      }

      const spanDays = Math.floor((endDate.getTime() - startDate.getTime()) / 86_400_000);
      if (spanDays < 0 || spanDays > MAX_SCHEDULE_SPAN_DAYS) {
        return jsonError('Repeat end date must be on or after start date and within 1 year', 400);
      }

      const restWeekdays: number[] = Array.isArray(fixed_rest_weekdays)
        ? Array.from(
            new Set(
              fixed_rest_weekdays.filter(
                (d: unknown): d is number => Number.isInteger(d) && Number(d) >= 0 && Number(d) <= 6
              )
            )
          )
        : [0];
      if (restWeekdays.length >= 7) {
        return jsonError('At least one training day per week is required', 400);
      }

      if (!Array.isArray(slots) || slots.length < 1 || slots.length > 14) {
        return jsonError('Between 1 and 14 workout split slots are required', 400);
      }

      // Fetch user's valid exercises & workout days once for validation
      const [{ data: userExercises }, { data: userDays }] = await Promise.all([
        sb.from('exercises').select('id').eq('user_id', userId),
        sb.from('workout_days').select('id, name, category').eq('user_id', userId),
      ]);
      const validExSet = new Set((userExercises || []).map((e: any) => e.id));
      const dayMap = new Map<string, { id: string; name: string; category: string }>(
        (userDays || []).map((d: any) => [d.id, d])
      );

      const filterValidIds = (raw: unknown): string[] =>
        parseAssignedExerciseIds(raw).filter((id) => validExSet.has(id));

      const normalizedSlots: PlannerRotationSlot[] = slots.map((rawSlot: any, index: number) => {
        const dayRef =
          typeof rawSlot?.workout_day_id === 'string' && dayMap.has(rawSlot.workout_day_id)
            ? dayMap.get(rawSlot.workout_day_id)!
            : typeof rawSlot?.workoutDayId === 'string' && dayMap.has(rawSlot.workoutDayId)
              ? dayMap.get(rawSlot.workoutDayId)!
              : null;
        const rawTitle = typeof rawSlot?.title === 'string' ? rawSlot.title.trim().slice(0, 80) : '';
        const rawCat = typeof rawSlot?.category === 'string' ? rawSlot.category.trim().slice(0, 40) : '';
        const exerciseIds = filterValidIds(rawSlot?.exercise_ids ?? rawSlot?.exerciseIds);
        const alternateExerciseIds = filterValidIds(
          rawSlot?.alternate_exercise_ids ?? rawSlot?.alternateExerciseIds
        );
        const alternateEnabled = Boolean(rawSlot?.alternate_enabled ?? rawSlot?.alternateEnabled);
        const alternateTitle =
          typeof (rawSlot?.alternate_title ?? rawSlot?.alternateTitle) === 'string'
            ? String(rawSlot?.alternate_title ?? rawSlot?.alternateTitle)
                .trim()
                .slice(0, 80)
            : '';

        return {
          title: rawTitle || dayRef?.name || `Workout Day ${index + 1}`,
          category: rawCat || dayRef?.category || 'Strength',
          workoutDayId: dayRef?.id || null,
          exerciseIds,
          alternateEnabled,
          alternateTitle,
          alternateExerciseIds,
          notes: typeof rawSlot?.notes === 'string' ? rawSlot.notes.slice(0, 300) : '',
        };
      });

      const { createdCount, savedConfig } = await runDbTransaction(userId, async () => {
        const blockedDates = new Set<string>();
        const { data: existingInRange, error: exRangeErr } = await sb
          .from('workout_schedules')
          .select('id, scheduled_date, status')
          .eq('user_id', userId)
          .gte('scheduled_date', start_date)
          .lte('scheduled_date', repeat_until);

        if (exRangeErr) throw exRangeErr;

        if (replace_existing !== false) {
          for (const r of existingInRange || []) {
            if (r.status === 'completed' || r.status === 'missed') {
              blockedDates.add(r.scheduled_date);
            }
          }

          const { error: delErr } = await sb
            .from('workout_schedules')
            .delete()
            .eq('user_id', userId)
            .gte('scheduled_date', start_date)
            .lte('scheduled_date', repeat_until)
            .in('status', ['planned', 'rest']);
          if (delErr) throw delErr;
        } else {
          for (const r of existingInRange || []) {
            blockedDates.add(r.scheduled_date);
          }
        }

        const generated = buildRotatingScheduleEntries({
          startDate: start_date,
          endDate: repeat_until,
          fixedRestWeekdays: restWeekdays,
          slots: normalizedSlots,
          blockedDates,
        });

        if (generated.length === 0) {
          throw Object.assign(new Error('No schedule days could be generated for the chosen range'), {
            status: 400,
          });
        }

        const now = new Date().toISOString();
        const scheduleRows = generated.map((item) => ({
          id: uid('sched'),
          user_id: userId,
          scheduled_date: item.scheduled_date,
          workout_day_id: item.workout_day_id,
          title: item.title,
          category: item.category,
          status: item.status,
          assigned_exercise_ids_json: item.exercise_ids,
          notes: item.notes,
          created_at: now,
        }));

        for (let i = 0; i < scheduleRows.length; i += 200) {
          const chunk = scheduleRows.slice(i, i + 200);
          const { error: insErr } = await sb.from('workout_schedules').insert(chunk);
          if (insErr) throw insErr;
        }

        const existingPlannerCfg = await getUserPlannerConfig(sb, userId);
        const cfg = await saveUserPlannerConfig(sb, userId, {
          ...existingPlannerCfg,
          fixedRestWeekdays: restWeekdays,
          autoShiftOnAbsent: Boolean(auto_shift_on_absent),
          repeatDaysSpan: Math.max(7, spanDays + 1),
          cycleSlots: normalizedSlots,
        });

        return { createdCount: scheduleRows.length, savedConfig: cfg };
      }).catch((err: any) => {
        if (err && typeof err.status === 'number') throw err;
        throw err;
      });

      return NextResponse.json(
        { created: createdCount, planner_config: savedConfig },
        { status: 201 }
      );
    }

    // MODE 2 & 3: Single Day OR Fixed Weekly Pattern
    const {
      scheduled_date,
      workout_day_id,
      title,
      category,
      status,
      assigned_exercise_ids,
      notes,
      repeat_weekly,
      repeat_until,
      replace_existing,
      fixed_rest_weekdays,
    } = body || {};

    const startDate = parseIsoDate(scheduled_date);
    if (!startDate) {
      return jsonError('Valid scheduled_date (YYYY-MM-DD) is required', 400);
    }

    const hasRepeatSettings = repeat_weekly !== undefined || repeat_until !== undefined;
    let repeatEndDate: Date | null = null;
    let weeklyPattern: Array<{
      status: 'planned' | 'rest';
      workout_day_id: string | null;
      title: string;
      category: string;
      weekdays: number[];
      exercise_ids: string[];
    }> | null = null;

    if (hasRepeatSettings) {
      repeatEndDate = parseIsoDate(repeat_until);
      if (
        !Array.isArray(repeat_weekly) ||
        repeat_weekly.length < 1 ||
        repeat_weekly.length > 7 ||
        !repeatEndDate
      ) {
        return jsonError('At least one weekly workout pattern and a valid end date are required', 400);
      }

      const spanDays = Math.floor((repeatEndDate.getTime() - startDate.getTime()) / 86_400_000);
      if (spanDays < 0 || spanDays > MAX_SCHEDULE_SPAN_DAYS) {
        return jsonError('Repeat end date must be on or after the scheduled date and within 1 year', 400);
      }

      const { data: userExercises } = await sb
        .from('exercises')
        .select('id')
        .eq('user_id', userId);
      const validExSet = new Set((userExercises || []).map((e: any) => e.id));

      const requestedWeeklyPattern: Array<{
        status: 'planned' | 'rest';
        workout_day_id: string | null;
        title: string;
        category: string;
        weekdays: number[];
        exercise_ids: string[];
      } | null> = repeat_weekly.map((entry: any) => {
        if (!entry || !['planned', 'rest'].includes(entry.status)) return null;
        const dayId = typeof entry.workout_day_id === 'string' ? entry.workout_day_id : '';
        const dayTitle = typeof entry.title === 'string' ? entry.title.trim().slice(0, 80) : '';
        const dayCategory = typeof entry.category === 'string' ? entry.category.trim().slice(0, 40) : '';
        const weekdays = Array.isArray(entry.weekdays) ? entry.weekdays : [];
        const exIds = parseAssignedExerciseIds(entry.assigned_exercise_ids).filter((id) =>
          validExSet.has(id)
        );
        if (
          (entry.status === 'planned' && !dayId && !dayTitle) ||
          weekdays.length === 0 ||
          weekdays.length > 7 ||
          weekdays.some((weekday: unknown) => !Number.isInteger(weekday) || Number(weekday) < 0 || Number(weekday) > 6) ||
          new Set(weekdays).size !== weekdays.length
        ) {
          return null;
        }
        return {
          status: entry.status as 'planned' | 'rest',
          workout_day_id: entry.status === 'planned' && dayId ? dayId : null,
          title: dayTitle,
          category: dayCategory,
          weekdays,
          exercise_ids: entry.status === 'rest' ? [] : exIds,
        };
      });
      if (requestedWeeklyPattern.some((entry) => !entry)) {
        return jsonError('Each weekly pattern needs a workout or rest day and at least one weekday', 400);
      }
      const validWeeklyPattern = requestedWeeklyPattern.filter(
        (entry): entry is NonNullable<typeof entry> => entry !== null
      );
      const assignedWeekdays = validWeeklyPattern.flatMap((entry) => entry.weekdays);
      if (new Set(assignedWeekdays).size !== assignedWeekdays.length) {
        return jsonError('A weekday can only be assigned to one workout pattern', 400);
      }

      const dayIds = Array.from(
        new Set(validWeeklyPattern.map((entry) => entry.workout_day_id).filter((id): id is string => Boolean(id)))
      );
      const daysById = new Map<string, { id: string; name: string; category: string }>();
      if (dayIds.length > 0) {
        const { data: days, error } = await sb
          .from('workout_days')
          .select('id, name, category')
          .eq('user_id', userId)
          .in('id', dayIds);
        if (error) throw error;
        for (const day of days || []) daysById.set(day.id, day);
        if (daysById.size !== dayIds.length) {
          return jsonError('One or more selected workout templates were not found', 400);
        }
      }

      weeklyPattern = validWeeklyPattern.map((item) => {
        if (item.status === 'rest') {
          return {
            status: 'rest',
            workout_day_id: null,
            title: 'Rest & Recovery',
            category: 'Rest',
            weekdays: item.weekdays,
            exercise_ids: [],
          };
        }
        const workoutDay = item.workout_day_id ? daysById.get(item.workout_day_id) : null;
        return {
          status: 'planned',
          workout_day_id: workoutDay?.id || null,
          title: item.title || workoutDay?.name || 'Planned Workout',
          category: item.category || workoutDay?.category || 'Strength',
          weekdays: item.weekdays,
          exercise_ids: item.exercise_ids,
        };
      });
    }

    let resolvedTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : 'Planned Workout';
    let resolvedCat = typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : 'Strength';
    let resolvedDayId: string | null = null;
    const validAssignedIds =
      assigned_exercise_ids !== undefined
        ? await validateUserExerciseIds(sb, userId, assigned_exercise_ids)
        : [];

    if (typeof workout_day_id === 'string' && workout_day_id) {
      const { data: day } = await sb
        .from('workout_days')
        .select('id, name, category')
        .eq('id', workout_day_id)
        .eq('user_id', userId)
        .maybeSingle();
      if (day) {
        resolvedDayId = day.id;
        if (!title) resolvedTitle = day.name;
        if (!category) resolvedCat = day.category;
        if (assigned_exercise_ids === undefined) {
          const { data: dayEx } = await sb
            .from('workout_day_exercises')
            .select('exercise_id')
            .eq('workout_day_id', day.id)
            .order('sort_order', { ascending: true });
          validAssignedIds.push(...(dayEx || []).map((x: any) => x.exercise_id));
        }
      }
    }

    const safeStatus = ['planned', 'rest', 'missed', 'completed'].includes(status) ? status : 'planned';
    if (safeStatus === 'rest' && !title) {
      resolvedTitle = 'Rest & Recovery';
      resolvedCat = 'Rest';
      resolvedDayId = null;
    }

    const spanDays = repeatEndDate
      ? Math.floor((repeatEndDate.getTime() - startDate.getTime()) / 86_400_000)
      : 0;

    return runDbTransaction(userId, async () => {
      const blockedDates = new Set<string>();
      if (hasRepeatSettings && repeat_until) {
        const { data: existingInRange } = await sb
          .from('workout_schedules')
          .select('id, scheduled_date, status')
          .eq('user_id', userId)
          .gte('scheduled_date', scheduled_date)
          .lte('scheduled_date', repeat_until);

        if (replace_existing) {
          for (const r of existingInRange || []) {
            if (r.status === 'completed' || r.status === 'missed') {
              blockedDates.add(r.scheduled_date);
            }
          }
          await sb
            .from('workout_schedules')
            .delete()
            .eq('user_id', userId)
            .gte('scheduled_date', scheduled_date)
            .lte('scheduled_date', repeat_until)
            .in('status', ['planned', 'rest']);
        } else {
          for (const r of existingInRange || []) {
            blockedDates.add(r.scheduled_date);
          }
        }

        if (Array.isArray(fixed_rest_weekdays)) {
          const existingCfg = await getUserPlannerConfig(sb, userId);
          await saveUserPlannerConfig(sb, userId, {
            ...existingCfg,
            fixedRestWeekdays: fixed_rest_weekdays,
          });
        }
      }

      const scheduleRows = [];
      const now = new Date().toISOString();
      for (let offset = 0; offset <= spanDays; offset += 1) {
        const date = new Date(startDate);
        date.setUTCDate(date.getUTCDate() + offset);
        const isoDate = date.toISOString().slice(0, 10);
        if (blockedDates.has(isoDate)) continue;
        const weekday = date.getUTCDay();
        const cycleItem = weeklyPattern?.find((item) => item.weekdays.includes(weekday)) || null;
        if (weeklyPattern && !cycleItem) continue;
        scheduleRows.push({
          id: uid('sched'),
          user_id: userId,
          scheduled_date: isoDate,
          workout_day_id: cycleItem ? cycleItem.workout_day_id : resolvedDayId,
          title: cycleItem ? cycleItem.title : resolvedTitle,
          category: cycleItem ? cycleItem.category : resolvedCat,
          status: cycleItem ? cycleItem.status : safeStatus,
          assigned_exercise_ids_json: cycleItem
            ? cycleItem.exercise_ids
            : safeStatus === 'rest'
              ? []
              : validAssignedIds,
          notes: typeof notes === 'string' ? notes.slice(0, 300) : '',
          created_at: now,
        });
      }

      if (scheduleRows.length === 0) {
        return jsonError('No selected weekdays fall within the chosen date range', 400);
      }

      // Single-day scheduling: update an existing pending planned/rest entry on that date rather than creating duplicates
      if (scheduleRows.length === 1 && !hasRepeatSettings) {
        const single = scheduleRows[0];
        if (replace_existing !== false && (single.status === 'planned' || single.status === 'rest')) {
          const { data: existingPending } = await sb
            .from('workout_schedules')
            .select('id')
            .eq('user_id', userId)
            .eq('scheduled_date', single.scheduled_date)
            .in('status', ['planned', 'rest'])
            .limit(1)
            .maybeSingle();

          if (existingPending) {
            const { data: updated, error: upErr } = await sb
              .from('workout_schedules')
              .update({
                workout_day_id: single.workout_day_id,
                title: single.title,
                category: single.category,
                status: single.status,
                assigned_exercise_ids_json: single.assigned_exercise_ids_json,
                notes: single.notes,
              })
              .eq('id', existingPending.id)
              .eq('user_id', userId)
              .select()
              .single();
            if (upErr) throw upErr;
            return NextResponse.json(serializeScheduleRow(updated), { status: 201 });
          }
        }

        const { data: created, error } = await sb
          .from('workout_schedules')
          .insert(scheduleRows)
          .select();
        if (error) throw error;
        if (!created || created.length === 0) {
          throw new Error('Schedule entry was not returned after insert');
        }
        return NextResponse.json(serializeScheduleRow(created[0]), { status: 201 });
      }

      for (let i = 0; i < scheduleRows.length; i += 200) {
        const chunk = scheduleRows.slice(i, i + 200);
        const { error } = await sb.from('workout_schedules').insert(chunk);
        if (error) throw error;
      }
      return NextResponse.json({ created: scheduleRows.length }, { status: 201 });
    });
  });
}
