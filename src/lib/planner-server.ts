import type {
  PlannerConfig,
  ReschedulePreviewDay,
  WorkoutMismatchInfo,
} from '@/types';
import {
  DEFAULT_PLANNER_CONFIG,
  mergeDashboardWidgetsJson,
  normalizePlannerConfig,
  parseRawDashboardWidgets,
  uid,
} from './gym-repo';
import {
  addIsoDays,
  doesSessionMatchSchedule,
  getWeekdayIndex,
  getWeekdayShort,
  parseAssignedExerciseIds,
  parseIsoDate,
  titlesShareWorkoutFocus,
} from './planner-utils';
import { getSupabaseAdmin, runDbTransaction } from './supabase-server';

type DbClient = ReturnType<typeof getSupabaseAdmin>;

export async function getUserPlannerConfig(sb: DbClient, userId: string): Promise<PlannerConfig> {
  const { data } = await sb
    .from('user_settings')
    .select('dashboard_widgets_json')
    .eq('user_id', userId)
    .maybeSingle();

  if (!data) return { ...DEFAULT_PLANNER_CONFIG };
  const raw =
    typeof data.dashboard_widgets_json === 'string'
      ? JSON.parse(data.dashboard_widgets_json || '{}')
      : data.dashboard_widgets_json || {};

  return normalizePlannerConfig(raw.__planner_config);
}

export async function saveUserPlannerConfig(
  sb: DbClient,
  userId: string,
  config: PlannerConfig
): Promise<PlannerConfig> {
  const normalized = normalizePlannerConfig(config);
  const { data: current } = await sb
    .from('user_settings')
    .select('dashboard_widgets_json')
    .eq('user_id', userId)
    .maybeSingle();

  if (!current) return normalized;

  const raw = parseRawDashboardWidgets(current.dashboard_widgets_json);
  const nextJson = mergeDashboardWidgetsJson(raw, { plannerConfig: normalized });

  const { error } = await sb
    .from('user_settings')
    .update({ dashboard_widgets_json: nextJson })
    .eq('user_id', userId);

  if (error) throw error;
  return normalized;
}

export async function validateUserExerciseIds(
  sb: DbClient,
  userId: string,
  requestedIds: unknown
): Promise<string[]> {
  const ids = parseAssignedExerciseIds(requestedIds);
  if (ids.length === 0) return [];

  const { data: rows, error } = await sb
    .from('exercises')
    .select('id')
    .eq('user_id', userId)
    .in('id', ids);

  if (error) throw error;
  const validSet = new Set((rows || []).map((r: any) => r.id));
  return ids.filter((id) => validSet.has(id));
}

function stripAbsentTag(notes: unknown): string {
  if (typeof notes !== 'string') return '';
  return notes.replace(/\s*\[Absent -> shifted to \d{4}-\d{2}-\d{2}\]/g, '').trim();
}

export async function shiftScheduleOnAbsent(params: {
  sb: DbClient;
  userId: string;
  date: string;
  scheduleId?: string;
  fixedRestWeekdays?: number[];
  syncAttendance?: boolean;
}): Promise<{
  shiftedCount: number;
  absentDate: string;
  shiftedToDate: string;
  fixedRestWeekdays: number[];
}> {
  const { sb, userId, date, scheduleId, fixedRestWeekdays, syncAttendance = true } = params;
  if (!parseIsoDate(date)) {
    throw Object.assign(new Error('Valid date (YYYY-MM-DD) is required'), { status: 400 });
  }

  return runDbTransaction(userId, async () => {
    const plannerConfig = await getUserPlannerConfig(sb, userId);
    const restWeekdays = Array.isArray(fixedRestWeekdays)
      ? Array.from(
          new Set(
            fixedRestWeekdays.filter(
              (d) => Number.isInteger(d) && Number(d) >= 0 && Number(d) <= 6
            )
          )
        )
      : plannerConfig.fixedRestWeekdays;

    if (restWeekdays.length >= 7) {
      throw Object.assign(new Error('Cannot have all 7 days as fixed rest days'), { status: 400 });
    }
    const restSet = new Set<number>(restWeekdays);

    const { data: futureRows, error } = await sb
      .from('workout_schedules')
      .select('*')
      .eq('user_id', userId)
      .gte('scheduled_date', date)
      .order('scheduled_date', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) throw error;
    const rows = (futureRows || []) as any[];

    const sameDateRows = rows.filter((r) => r.scheduled_date === date);
    const targetRow = scheduleId
      ? sameDateRows.find((r) => r.id === scheduleId)
      : sameDateRows.find((r) => r.status === 'planned') || sameDateRows[0];

    if (!targetRow) {
      if (restSet.has(getWeekdayIndex(date))) {
        throw Object.assign(new Error('This date is a fixed rest day and cannot be marked absent'), {
          status: 400,
        });
      }
      throw Object.assign(new Error('No planned workout found on this date to shift'), {
        status: 404,
      });
    }

    if (targetRow.status === 'rest') {
      throw Object.assign(new Error('Rest days cannot be marked absent'), { status: 400 });
    }
    if (targetRow.status === 'completed') {
      throw Object.assign(new Error('Completed workouts cannot be marked absent'), { status: 400 });
    }
    if (targetRow.status === 'missed') {
      throw Object.assign(new Error('This day is already marked absent/missed'), { status: 400 });
    }

    const movable = [
      targetRow,
      ...rows.filter((r) => r.scheduled_date > date && r.status === 'planned'),
    ];

    const blockedDates = new Set<string>(
      rows
        .filter(
          (r) =>
            r.scheduled_date > date &&
            (r.status === 'rest' || r.status === 'completed' || r.status === 'missed')
        )
        .map((r) => r.scheduled_date)
    );
    const existingRowDates = new Set<string>(rows.map((r) => r.scheduled_date));
    const missingRestDates: string[] = [];

    const targetDates: string[] = [];
    let cursor = date;

    for (let i = 0; i < movable.length; i += 1) {
      const item = movable[i];
      const minFromItem = addIsoDays(item.scheduled_date, 1);
      const minFromCursor = addIsoDays(cursor, 1);
      let candidate = minFromItem > minFromCursor ? minFromItem : minFromCursor;

      let guard = 0;
      while (
        (restSet.has(getWeekdayIndex(candidate)) || blockedDates.has(candidate)) &&
        guard < 420
      ) {
        if (
          restSet.has(getWeekdayIndex(candidate)) &&
          !existingRowDates.has(candidate) &&
          !missingRestDates.includes(candidate)
        ) {
          missingRestDates.push(candidate);
        }
        candidate = addIsoDays(candidate, 1);
        guard += 1;
      }

      targetDates.push(candidate);
      cursor = candidate;
    }

    const now = new Date().toISOString();
    const shiftedToDate = targetDates[0];

    const cleanOriginalNotes = stripAbsentTag(targetRow.notes);
    const missedNotes = cleanOriginalNotes
      ? `${cleanOriginalNotes} [Absent -> shifted to ${shiftedToDate}]`
      : `[Absent -> shifted to ${shiftedToDate}]`;

    const { error: missErr } = await sb
      .from('workout_schedules')
      .update({ status: 'missed', notes: missedNotes.slice(0, 300) })
      .eq('id', targetRow.id)
      .eq('user_id', userId);
    if (missErr) throw missErr;

    const rowsToUpsert: any[] = [
      {
        id: uid('sched'),
        user_id: userId,
        scheduled_date: shiftedToDate,
        workout_day_id: targetRow.workout_day_id || null,
        title: targetRow.title,
        category: targetRow.category || 'Strength',
        status: 'planned',
        assigned_exercise_ids_json: parseAssignedExerciseIds(targetRow.assigned_exercise_ids_json),
        notes: cleanOriginalNotes.slice(0, 300),
        created_at: now,
      },
    ];

    for (let i = 1; i < movable.length; i += 1) {
      const row = movable[i];
      rowsToUpsert.push({
        id: row.id,
        user_id: userId,
        scheduled_date: targetDates[i],
        workout_day_id: row.workout_day_id || null,
        title: row.title,
        category: row.category || 'Strength',
        status: row.status,
        assigned_exercise_ids_json: parseAssignedExerciseIds(row.assigned_exercise_ids_json),
        notes: typeof row.notes === 'string' ? row.notes : '',
        created_at: row.created_at || now,
      });
    }

    for (const rd of missingRestDates) {
      rowsToUpsert.push({
        id: uid('sched'),
        user_id: userId,
        scheduled_date: rd,
        workout_day_id: null,
        title: 'Rest & Recovery',
        category: 'Rest',
        status: 'rest',
        assigned_exercise_ids_json: [],
        notes: 'Fixed Rest Day',
        created_at: now,
      });
    }

    for (let i = 0; i < rowsToUpsert.length; i += 200) {
      const chunk = rowsToUpsert.slice(i, i + 200);
      const { error: upErr } = await sb
        .from('workout_schedules')
        .upsert(chunk, { onConflict: 'id' });
      if (upErr) throw upErr;
    }

    if (syncAttendance) {
      const { data: existingAtt } = await sb
        .from('attendance_records')
        .select('id, status')
        .eq('user_id', userId)
        .eq('date', date)
        .maybeSingle();

      if (!existingAtt || existingAtt.status !== 'present') {
        await sb.from('attendance_records').upsert(
          {
            id: existingAtt?.id || uid('att'),
            user_id: userId,
            date,
            status: 'missed',
            arrival_time: '',
            departure_time: '',
            duration_minutes: null,
            notes: `Absent — shifted to ${shiftedToDate}`,
            updated_at: now,
          },
          { onConflict: 'user_id,date' }
        );
      }
    }

    return {
      shiftedCount: movable.length,
      absentDate: date,
      shiftedToDate,
      fixedRestWeekdays: restWeekdays,
    };
  });
}

export async function undoAbsentShift(params: {
  sb: DbClient;
  userId: string;
  date: string;
  scheduleId?: string;
  fixedRestWeekdays?: number[];
  syncAttendance?: boolean;
}): Promise<{ restored: boolean; date: string; pulledBackCount: number }> {
  const { sb, userId, date, scheduleId, fixedRestWeekdays, syncAttendance = true } = params;
  if (!parseIsoDate(date)) {
    throw Object.assign(new Error('Valid date (YYYY-MM-DD) is required'), { status: 400 });
  }

  return runDbTransaction(userId, async () => {
    const plannerConfig = await getUserPlannerConfig(sb, userId);
    const restWeekdays = Array.isArray(fixedRestWeekdays)
      ? fixedRestWeekdays
      : plannerConfig.fixedRestWeekdays;
    const restSet = new Set<number>(restWeekdays);

    const { data: futureRows, error } = await sb
      .from('workout_schedules')
      .select('*')
      .eq('user_id', userId)
      .gte('scheduled_date', date)
      .order('scheduled_date', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) throw error;
    const rows = (futureRows || []) as any[];

    const missedRow = scheduleId
      ? rows.find((r) => r.id === scheduleId && r.scheduled_date === date && r.status === 'missed')
      : rows.find((r) => r.scheduled_date === date && r.status === 'missed');

    if (!missedRow) {
      throw Object.assign(new Error('No absent/missed entry found on this date to undo'), {
        status: 404,
      });
    }

    const plannedAfter = rows.filter((r) => r.scheduled_date > date && r.status === 'planned');

    if (plannedAfter.length === 0) {
      const { error: uErr } = await sb
        .from('workout_schedules')
        .update({
          status: 'planned',
          notes: stripAbsentTag(missedRow.notes).slice(0, 300),
        })
        .eq('id', missedRow.id)
        .eq('user_id', userId);
      if (uErr) throw uErr;
    } else {
      const blockedDates = new Set<string>(
        rows
          .filter(
            (r) =>
              r.scheduled_date > date &&
              (r.status === 'rest' || r.status === 'completed' || r.status === 'missed')
          )
          .map((r) => r.scheduled_date)
      );

      const targetDates: string[] = [date];
      let prevAssigned = date;

      for (let j = 1; j < plannedAfter.length; j += 1) {
        let cand = addIsoDays(plannedAfter[j].scheduled_date, -1);
        while (
          cand > prevAssigned &&
          (restSet.has(getWeekdayIndex(cand)) || blockedDates.has(cand))
        ) {
          cand = addIsoDays(cand, -1);
        }
        if (cand <= prevAssigned) {
          cand = plannedAfter[j - 1].scheduled_date;
        }
        targetDates.push(cand);
        prevAssigned = cand;
      }

      const { error: delErr } = await sb
        .from('workout_schedules')
        .delete()
        .eq('id', missedRow.id)
        .eq('user_id', userId);
      if (delErr) throw delErr;

      const now = new Date().toISOString();
      const pullBackRows = plannedAfter.map((row, j) => ({
        id: row.id,
        user_id: userId,
        scheduled_date: targetDates[j],
        workout_day_id: row.workout_day_id || null,
        title: row.title,
        category: row.category || 'Strength',
        status: row.status,
        assigned_exercise_ids_json: parseAssignedExerciseIds(row.assigned_exercise_ids_json),
        notes: typeof row.notes === 'string' ? row.notes : '',
        created_at: row.created_at || now,
      }));

      for (let i = 0; i < pullBackRows.length; i += 200) {
        const chunk = pullBackRows.slice(i, i + 200);
        const { error: mvErr } = await sb
          .from('workout_schedules')
          .upsert(chunk, { onConflict: 'id' });
        if (mvErr) throw mvErr;
      }
    }

    if (syncAttendance) {
      await sb
        .from('attendance_records')
        .delete()
        .eq('user_id', userId)
        .eq('date', date)
        .eq('status', 'missed');
    }

    return { restored: true, date, pulledBackCount: plannedAfter.length };
  });
}

async function resolveScheduleRowExerciseIdsMap(
  sb: DbClient,
  rows: any[]
): Promise<Map<string, string[]>> {
  const dayIds = Array.from(
    new Set(
      rows
        .filter((r) => parseAssignedExerciseIds(r.assigned_exercise_ids_json).length === 0 && r.workout_day_id)
        .map((r) => String(r.workout_day_id))
    )
  );
  const dayMap = new Map<string, string[]>();
  if (dayIds.length > 0) {
    const { data: wdeRows } = await sb
      .from('workout_day_exercises')
      .select('workout_day_id, exercise_id, sort_order')
      .in('workout_day_id', dayIds)
      .order('sort_order', { ascending: true });
    for (const row of wdeRows || []) {
      const list = dayMap.get(row.workout_day_id) || [];
      list.push(row.exercise_id);
      dayMap.set(row.workout_day_id, list);
    }
  }
  const result = new Map<string, string[]>();
  for (const r of rows) {
    const explicit = parseAssignedExerciseIds(r.assigned_exercise_ids_json);
    if (explicit.length > 0) {
      result.set(r.id, explicit);
    } else if (r.workout_day_id && dayMap.has(r.workout_day_id)) {
      result.set(r.id, dayMap.get(r.workout_day_id)!);
    } else {
      result.set(r.id, []);
    }
  }
  return result;
}

export async function detectWorkoutScheduleMismatch(params: {
  sb: DbClient;
  userId: string;
  session: {
    id: string;
    session_date: string;
    workout_day_id: string | null;
    workout_day_name: string;
    category: string;
    schedule_id?: string | null;
  };
  performedExercises: Array<{ exercise_id: string; name?: string }>;
}): Promise<{
  matchedScheduleIds: string[];
  mismatch: WorkoutMismatchInfo | null;
}> {
  const { sb, userId, session, performedExercises } = params;
  const { data: daySchedules, error } = await sb
    .from('workout_schedules')
    .select('*')
    .eq('user_id', userId)
    .eq('scheduled_date', session.session_date)
    .eq('status', 'planned')
    .order('created_at', { ascending: true });

  if (error) throw error;
  const plannedRows = daySchedules || [];
  if (plannedRows.length === 0) {
    return { matchedScheduleIds: [], mismatch: null };
  }

  const rowExMap = await resolveScheduleRowExerciseIdsMap(sb, plannedRows);
  const performedIds = performedExercises.map((e) => e.exercise_id);

  const matchingIds = plannedRows
    .filter((sc: any) =>
      doesSessionMatchSchedule({
        schedule: {
          id: sc.id,
          title: sc.title,
          category: sc.category || 'Strength',
          workout_day_id: sc.workout_day_id || null,
          exerciseIds: rowExMap.get(sc.id) || [],
        },
        session: {
          schedule_id: session.schedule_id ?? null,
          workout_day_id: session.workout_day_id || null,
          workout_day_name: session.workout_day_name,
          category: session.category || 'Strength',
          exerciseIds: performedIds,
        },
      })
    )
    .map((sc: any) => sc.id);

  if (matchingIds.length > 0) {
    return { matchedScheduleIds: matchingIds, mismatch: null };
  }

  // Pick primary planned row for today
  const primaryPlanned =
    plannedRows.find((r: any) => (rowExMap.get(r.id) || []).length > 0) || plannedRows[0];

  // Check if the workout performed today matches an upcoming planned workout in the next 14 days
  const horizonEnd = addIsoDays(session.session_date, 14);
  const { data: upcomingRows } = await sb
    .from('workout_schedules')
    .select('id, scheduled_date, title, category, workout_day_id, assigned_exercise_ids_json')
    .eq('user_id', userId)
    .eq('status', 'planned')
    .gt('scheduled_date', session.session_date)
    .lte('scheduled_date', horizonEnd)
    .order('scheduled_date', { ascending: true });

  const upcomingList = upcomingRows || [];
  const upcomingExMap = await resolveScheduleRowExerciseIdsMap(sb, upcomingList);
  const matchingUpcoming = upcomingList.find((u: any) =>
    doesSessionMatchSchedule({
      schedule: {
        id: u.id,
        title: u.title,
        category: u.category || 'Strength',
        workout_day_id: u.workout_day_id || null,
        exerciseIds: upcomingExMap.get(u.id) || [],
      },
      session: {
        schedule_id: null,
        workout_day_id: session.workout_day_id || null,
        workout_day_name: session.workout_day_name,
        category: session.category || 'Strength',
        exerciseIds: performedIds,
      },
    })
  );

  return {
    matchedScheduleIds: [],
    mismatch: {
      scheduleId: primaryPlanned.id,
      scheduledDate: primaryPlanned.scheduled_date,
      plannedTitle: primaryPlanned.title,
      plannedCategory: primaryPlanned.category || 'Strength',
      plannedWorkoutDayId: primaryPlanned.workout_day_id || null,
      plannedExerciseCount: (rowExMap.get(primaryPlanned.id) || []).length,
      performedSessionId: session.id,
      performedTitle: session.workout_day_name,
      performedCategory: session.category || 'Strength',
      performedWorkoutDayId: session.workout_day_id || null,
      performedExerciseIds: performedIds,
      performedExerciseNames: performedExercises.map((e) => e.name || '').filter(Boolean),
      matchingUpcomingSchedule: matchingUpcoming
        ? {
            id: matchingUpcoming.id,
            scheduled_date: matchingUpcoming.scheduled_date,
            title: matchingUpcoming.title,
          }
        : null,
    },
  };
}

export type MismatchResolutionMode =
  | 'keep_planned'
  | 'replace_today'
  | 'reschedule_plan'
  | 'delete_planned';

export type RescheduleStrategy = 'smart_absorb' | 'shift_all';

export async function resolveWorkoutMismatch(params: {
  sb: DbClient;
  userId: string;
  scheduleId: string;
  sessionId?: string;
  mode: MismatchResolutionMode;
  rescheduleStrategy?: RescheduleStrategy;
  preview?: boolean;
}): Promise<{
  applied: boolean;
  preview: boolean;
  mode: MismatchResolutionMode;
  rescheduleStrategy: RescheduleStrategy;
  absorbedScheduleDate: string | null;
  absorbedScheduleTitle: string | null;
  shiftedToDate: string | null;
  affectedCount: number;
  previewDays: ReschedulePreviewDay[];
}> {
  const {
    sb,
    userId,
    scheduleId,
    sessionId,
    mode,
    rescheduleStrategy = 'smart_absorb',
    preview = false,
  } = params;

  const executeOrPreview = async (): Promise<{
    applied: boolean;
    preview: boolean;
    mode: MismatchResolutionMode;
    rescheduleStrategy: RescheduleStrategy;
    absorbedScheduleDate: string | null;
    absorbedScheduleTitle: string | null;
    shiftedToDate: string | null;
    affectedCount: number;
    previewDays: ReschedulePreviewDay[];
  }> => {
    const { data: targetRow, error: tErr } = await sb
      .from('workout_schedules')
      .select('*')
      .eq('id', scheduleId)
      .eq('user_id', userId)
      .maybeSingle();

    if (tErr) throw tErr;
    if (!targetRow) {
      throw Object.assign(new Error('Scheduled workout not found'), { status: 404 });
    }
    if (targetRow.status !== 'planned') {
      throw Object.assign(new Error('This scheduled entry is no longer pending'), { status: 400 });
    }

    const targetDate = targetRow.scheduled_date;

    let sessionRow: any = null;
    let performedExerciseIds: string[] = [];
    if (sessionId) {
      const { data: sData, error: sErr } = await sb
        .from('workout_sessions')
        .select('*')
        .eq('id', sessionId)
        .eq('user_id', userId)
        .maybeSingle();
      if (sErr) throw sErr;
      sessionRow = sData;
      if (sessionRow) {
        const { data: seRows } = await sb
          .from('session_exercises')
          .select('exercise_id')
          .eq('session_id', sessionRow.id)
          .order('sort_order', { ascending: true });
        performedExerciseIds = (seRows || []).map((r: any) => r.exercise_id);
      }
    }

    if (mode === 'keep_planned') {
      return {
        applied: !preview,
        preview,
        mode,
        rescheduleStrategy,
        absorbedScheduleDate: null,
        absorbedScheduleTitle: null,
        shiftedToDate: null,
        affectedCount: 0,
        previewDays: [],
      };
    }

    if (mode === 'delete_planned') {
      const rowExMap = await resolveScheduleRowExerciseIdsMap(sb, [targetRow]);
      if (!preview) {
        const { error: delErr } = await sb
          .from('workout_schedules')
          .delete()
          .eq('id', targetRow.id)
          .eq('user_id', userId);
        if (delErr) throw delErr;
      }
      return {
        applied: !preview,
        preview,
        mode,
        rescheduleStrategy,
        absorbedScheduleDate: null,
        absorbedScheduleTitle: null,
        shiftedToDate: null,
        affectedCount: 1,
        previewDays: [
          {
            date: targetDate,
            weekdayShort: getWeekdayShort(getWeekdayIndex(targetDate)),
            isRestDay: false,
            before: {
              id: targetRow.id,
              title: targetRow.title,
              category: targetRow.category || 'Strength',
              status: 'planned',
              exerciseCount: (rowExMap.get(targetRow.id) || []).length,
            },
            after: {
              title: sessionRow ? `${sessionRow.workout_day_name} (Logged in History)` : 'Removed',
              category: sessionRow?.category || 'Strength',
              status: (sessionRow ? 'completed' : 'none') as 'completed' | 'none',
              exerciseCount: performedExerciseIds.length,
              changeNote: 'Planned workout deleted; history preserved',
            },
            changed: true,
          },
        ],
      };
    }

    if (mode === 'replace_today') {
      if (!sessionRow) {
        throw Object.assign(new Error('Completed workout session is required to replace today'), {
          status: 400,
        });
      }
      const rowExMap = await resolveScheduleRowExerciseIdsMap(sb, [targetRow]);
      if (!preview) {
        const { error: upErr } = await sb
          .from('workout_schedules')
          .update({
            workout_day_id: sessionRow.workout_day_id || null,
            title: sessionRow.workout_day_name,
            category: sessionRow.category || 'Strength',
            status: 'completed',
            assigned_exercise_ids_json: performedExerciseIds,
          })
          .eq('id', targetRow.id)
          .eq('user_id', userId);
        if (upErr) throw upErr;
      }
      return {
        applied: !preview,
        preview,
        mode,
        rescheduleStrategy,
        absorbedScheduleDate: null,
        absorbedScheduleTitle: null,
        shiftedToDate: null,
        affectedCount: 1,
        previewDays: [
          {
            date: targetDate,
            weekdayShort: getWeekdayShort(getWeekdayIndex(targetDate)),
            isRestDay: false,
            before: {
              id: targetRow.id,
              title: targetRow.title,
              category: targetRow.category || 'Strength',
              status: 'planned',
              exerciseCount: (rowExMap.get(targetRow.id) || []).length,
            },
            after: {
              title: sessionRow.workout_day_name,
              category: sessionRow.category || 'Strength',
              status: 'completed',
              exerciseCount: performedExerciseIds.length,
              changeNote: 'Replaced with performed workout',
            },
            changed: true,
          },
        ],
      };
    }

    // mode === 'reschedule_plan'
    const plannerConfig = await getUserPlannerConfig(sb, userId);
    const restSet = new Set<number>(plannerConfig.fixedRestWeekdays);

    const { data: futureRows, error: fErr } = await sb
      .from('workout_schedules')
      .select('*')
      .eq('user_id', userId)
      .gte('scheduled_date', targetDate)
      .order('scheduled_date', { ascending: true })
      .order('created_at', { ascending: true });
    if (fErr) throw fErr;

    const allFuture = (futureRows || []) as any[];
    const rowExMap = await resolveScheduleRowExerciseIdsMap(sb, allFuture);

    const futurePlanned = allFuture.filter(
      (r) => r.scheduled_date > targetDate && r.status === 'planned'
    );

    const fixedBlockedDates = new Set<string>(
      allFuture
        .filter(
          (r) =>
            r.scheduled_date > targetDate &&
            (r.status === 'rest' || r.status === 'completed' || r.status === 'missed')
        )
        .map((r) => r.scheduled_date)
    );

    // Determine if Smart Absorb finds a matching upcoming workout within next 14 days
    let absorbedRow: any = null;
    if (rescheduleStrategy === 'smart_absorb' && sessionRow) {
      const horizonEnd = addIsoDays(targetDate, 14);
      absorbedRow =
        futurePlanned.find(
          (u) =>
            u.scheduled_date <= horizonEnd &&
            (doesSessionMatchSchedule({
              schedule: {
                id: u.id,
                title: u.title,
                category: u.category || 'Strength',
                workout_day_id: u.workout_day_id || null,
                exerciseIds: rowExMap.get(u.id) || [],
              },
              session: {
                schedule_id: null,
                workout_day_id: sessionRow.workout_day_id || null,
                workout_day_name: sessionRow.workout_day_name,
                category: sessionRow.category || 'Strength',
                exerciseIds: performedExerciseIds,
              },
            }) ||
              titlesShareWorkoutFocus(u.title, sessionRow.workout_day_name))
        ) || null;
    }

    // Build movement plan:
    // - If absorbedRow exists: rows strictly after absorbedRow keep their existing dates (blocked for earlier items),
    //   and [targetRow, ...rowsBeforeAbsorbed] fill non-rest, non-blocked slots starting tomorrow.
    // - Otherwise (shift_all or no match): [targetRow, ...futurePlanned] each shift forward to next available training day.
    const keptAfterAbsorbed = absorbedRow
      ? futurePlanned.filter((r) => r.scheduled_date > absorbedRow.scheduled_date)
      : [];
    const keptAfterDates = new Set<string>(keptAfterAbsorbed.map((r) => r.scheduled_date));

    const queueToMove = absorbedRow
      ? [
          targetRow,
          ...futurePlanned.filter(
            (r) => r.id !== absorbedRow.id && r.scheduled_date <= absorbedRow.scheduled_date
          ),
        ]
      : [targetRow, ...futurePlanned];

    const assignedDateById = new Map<string, string>();
    const newlyOccupiedDates = new Set<string>();
    const existingRowDates = new Set<string>(allFuture.map((r) => r.scheduled_date));
    const missingRestDates: string[] = [];

    let cursor = targetDate;
    for (let i = 0; i < queueToMove.length; i += 1) {
      const item = queueToMove[i];
      const minFromItem =
        absorbedRow && i > 0
          ? addIsoDays(cursor, 1)
          : addIsoDays(item.scheduled_date, 1);
      const minFromCursor = addIsoDays(cursor, 1);
      let candidate = minFromItem > minFromCursor ? minFromItem : minFromCursor;

      let guard = 0;
      while (
        (restSet.has(getWeekdayIndex(candidate)) ||
          fixedBlockedDates.has(candidate) ||
          keptAfterDates.has(candidate) ||
          newlyOccupiedDates.has(candidate)) &&
        guard < 420
      ) {
        if (
          restSet.has(getWeekdayIndex(candidate)) &&
          !existingRowDates.has(candidate) &&
          !missingRestDates.includes(candidate)
        ) {
          missingRestDates.push(candidate);
        }
        candidate = addIsoDays(candidate, 1);
        guard += 1;
      }

      assignedDateById.set(item.id, candidate);
      newlyOccupiedDates.add(candidate);
      cursor = candidate;
    }

    const shiftedToDate = assignedDateById.get(targetRow.id) || addIsoDays(targetDate, 1);

    // Build clear 7-to-14-day before/after preview
    const previewLastDateCandidates = [
      addIsoDays(targetDate, 6),
      ...Array.from(assignedDateById.values()).filter((d) => d <= addIsoDays(targetDate, 13)),
    ];
    const previewEndDate = previewLastDateCandidates.sort().pop() || addIsoDays(targetDate, 6);

    const beforeByDate = new Map<string, any>();
    for (const r of allFuture) {
      if (!beforeByDate.has(r.scheduled_date)) {
        beforeByDate.set(r.scheduled_date, r);
      }
    }

    const afterByDate = new Map<
      string,
      {
        title: string;
        category: string;
        status: 'planned' | 'rest' | 'missed' | 'completed';
        exerciseCount: number;
        changeNote?: string;
      }
    >();

    afterByDate.set(targetDate, {
      title: sessionRow ? sessionRow.workout_day_name : targetRow.title,
      category: sessionRow?.category || targetRow.category || 'Strength',
      status: 'completed',
      exerciseCount: sessionRow ? performedExerciseIds.length : (rowExMap.get(targetRow.id) || []).length,
      changeNote: `Completed instead of ${targetRow.title}`,
    });

    for (const r of allFuture) {
      if (r.scheduled_date > targetDate && r.status !== 'planned') {
        afterByDate.set(r.scheduled_date, {
          title: r.title,
          category: r.category || 'Strength',
          status: r.status,
          exerciseCount: (rowExMap.get(r.id) || []).length,
        });
      }
    }

    for (const r of keptAfterAbsorbed) {
      afterByDate.set(r.scheduled_date, {
        title: r.title,
        category: r.category || 'Strength',
        status: 'planned',
        exerciseCount: (rowExMap.get(r.id) || []).length,
      });
    }

    for (const item of queueToMove) {
      const destDate = assignedDateById.get(item.id)!;
      afterByDate.set(destDate, {
        title: item.title,
        category: item.category || 'Strength',
        status: 'planned',
        exerciseCount: (rowExMap.get(item.id) || []).length,
        changeNote: `Moved from ${getWeekdayShort(getWeekdayIndex(item.scheduled_date))} ${item.scheduled_date.slice(5)}`,
      });
    }

    const previewDays: ReschedulePreviewDay[] = [];
    for (
      let d = targetDate;
      d <= previewEndDate;
      d = addIsoDays(d, 1)
    ) {
      const weekdayShort = getWeekdayShort(getWeekdayIndex(d));
      const isFixedRest = restSet.has(getWeekdayIndex(d));
      const beforeRow = beforeByDate.get(d);
      const beforeState = beforeRow
        ? {
            id: beforeRow.id,
            title: beforeRow.title,
            category: beforeRow.category || 'Strength',
            status: beforeRow.status as 'planned' | 'rest' | 'missed' | 'completed',
            exerciseCount: (rowExMap.get(beforeRow.id) || []).length,
          }
        : isFixedRest
          ? {
              id: null,
              title: 'Rest & Recovery',
              category: 'Rest',
              status: 'rest' as const,
              exerciseCount: 0,
            }
          : {
              id: null,
              title: 'Unscheduled',
              category: 'None',
              status: 'none' as const,
              exerciseCount: 0,
            };

      const afterEntry = afterByDate.get(d);
      const afterState: ReschedulePreviewDay['after'] = afterEntry
        ? afterEntry
        : isFixedRest
          ? {
              title: 'Rest & Recovery',
              category: 'Rest',
              status: 'rest',
              exerciseCount: 0,
            }
          : {
              title: 'Unscheduled',
              category: 'None',
              status: 'none',
              exerciseCount: 0,
            };

      const changed =
        beforeState.title !== afterState.title ||
        beforeState.status !== afterState.status ||
        Boolean(afterState.changeNote);

      previewDays.push({
        date: d,
        weekdayShort,
        isRestDay: isFixedRest || afterState.status === 'rest',
        before: beforeState,
        after: afterState,
        changed,
      });
    }

    if (!preview) {
      const now = new Date().toISOString();

      // 1. Delete absorbed upcoming workout if smart_absorb matched one
      if (absorbedRow) {
        const { error: delAbsErr } = await sb
          .from('workout_schedules')
          .delete()
          .eq('id', absorbedRow.id)
          .eq('user_id', userId);
        if (delAbsErr) throw delAbsErr;
      }

      // 2. Move queueToMove rows (including targetRow -> shiftedToDate) to their new dates
      const movedUpserts = queueToMove.map((item) => ({
        id: item.id,
        user_id: userId,
        scheduled_date: assignedDateById.get(item.id)!,
        workout_day_id: item.workout_day_id || null,
        title: item.title,
        category: item.category || 'Strength',
        status: 'planned',
        assigned_exercise_ids_json: parseAssignedExerciseIds(item.assigned_exercise_ids_json),
        notes: typeof item.notes === 'string' ? item.notes : '',
        created_at: item.created_at || now,
      }));

      // 3. Insert completed entry for today reflecting the actual performed workout
      const todayCompletedRow = {
        id: uid('sched'),
        user_id: userId,
        scheduled_date: targetDate,
        workout_day_id: sessionRow?.workout_day_id || null,
        title: sessionRow ? sessionRow.workout_day_name : targetRow.title,
        category: sessionRow?.category || targetRow.category || 'Strength',
        status: 'completed',
        assigned_exercise_ids_json: sessionRow
          ? performedExerciseIds
          : parseAssignedExerciseIds(targetRow.assigned_exercise_ids_json),
        notes: `Replaced ${targetRow.title} (shifted to ${shiftedToDate})`,
        created_at: now,
      };

      const restRows = missingRestDates.map((rd) => ({
        id: uid('sched'),
        user_id: userId,
        scheduled_date: rd,
        workout_day_id: null,
        title: 'Rest & Recovery',
        category: 'Rest',
        status: 'rest',
        assigned_exercise_ids_json: [],
        notes: 'Fixed Rest Day',
        created_at: now,
      }));

      const allUpserts = [...movedUpserts, todayCompletedRow, ...restRows];
      for (let i = 0; i < allUpserts.length; i += 200) {
        const chunk = allUpserts.slice(i, i + 200);
        const { error: upErr } = await sb
          .from('workout_schedules')
          .upsert(chunk, { onConflict: 'id' });
        if (upErr) throw upErr;
      }
    }

    return {
      applied: !preview,
      preview,
      mode,
      rescheduleStrategy: absorbedRow ? 'smart_absorb' : 'shift_all',
      absorbedScheduleDate: absorbedRow?.scheduled_date || null,
      absorbedScheduleTitle: absorbedRow?.title || null,
      shiftedToDate,
      affectedCount: queueToMove.length + 1,
      previewDays,
    };
  };

  if (preview) {
    return executeOrPreview();
  }
  return runDbTransaction(userId, executeOrPreview);
}
