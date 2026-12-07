import type { PlannerConfig } from '@/types';
import {
  DEFAULT_PLANNER_CONFIG,
  normalizePlannerConfig,
  pickDashboardWidgets,
  uid,
} from './gym-repo';
import {
  addIsoDays,
  getWeekdayIndex,
  parseAssignedExerciseIds,
  parseIsoDate,
} from './planner-utils';
import { getSupabaseAdmin } from './supabase-server';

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

  const raw =
    typeof current.dashboard_widgets_json === 'string'
      ? JSON.parse(current.dashboard_widgets_json || '{}')
      : current.dashboard_widgets_json || {};

  const nextJson = {
    ...pickDashboardWidgets(raw),
    __planner_config: normalized,
  };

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

  // 1. Mark the absent date row as 'missed' while preserving its title/exercises for display & undo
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

  // 2. Move movable[1..k-1] to targetDates[1..k-1] and insert shifted copy of targetRow on targetDates[0]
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

  // 4. Populate any newly crossed fixed rest days (e.g. next Sunday) so the calendar shows Rest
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

  // 5. Keep attendance synced unless already marked present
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
}
