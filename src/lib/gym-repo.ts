import crypto from 'node:crypto';
import type { DashboardWidgets, PlannerConfig, PlannerRotationSlot } from '@/types';
import {
  doesSetBeatRecord,
  estimateOneRepMax,
  getBestWorkingSet,
  isValidPerformanceSet,
} from './performance';
import { getSupabaseAdmin } from './supabase-server';

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgets = {
  todayWorkout: true,
  attendance: true,
  lastWorkout: true,
  weeklyActivity: true,
  personalRecords: true,
  upcomingWorkout: true,
  quickAccess: true,
};

export const DEFAULT_PLANNER_CONFIG: PlannerConfig = {
  fixedRestWeekdays: [0], // Sunday is fixed rest day by default
  autoShiftOnAbsent: true,
  repeatDaysSpan: 90,
  cycleSlots: [],
};

export function pickDashboardWidgets(raw: any): DashboardWidgets {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    todayWorkout:
      typeof src.todayWorkout === 'boolean' ? src.todayWorkout : DEFAULT_DASHBOARD_WIDGETS.todayWorkout,
    attendance:
      typeof src.attendance === 'boolean' ? src.attendance : DEFAULT_DASHBOARD_WIDGETS.attendance,
    lastWorkout:
      typeof src.lastWorkout === 'boolean' ? src.lastWorkout : DEFAULT_DASHBOARD_WIDGETS.lastWorkout,
    weeklyActivity:
      typeof src.weeklyActivity === 'boolean'
        ? src.weeklyActivity
        : DEFAULT_DASHBOARD_WIDGETS.weeklyActivity,
    personalRecords:
      typeof src.personalRecords === 'boolean'
        ? src.personalRecords
        : DEFAULT_DASHBOARD_WIDGETS.personalRecords,
    upcomingWorkout:
      typeof src.upcomingWorkout === 'boolean'
        ? src.upcomingWorkout
        : DEFAULT_DASHBOARD_WIDGETS.upcomingWorkout,
    quickAccess:
      typeof src.quickAccess === 'boolean' ? src.quickAccess : DEFAULT_DASHBOARD_WIDGETS.quickAccess,
  };
}

export function normalizePlannerConfig(raw: any): PlannerConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawRest = Array.isArray(src.fixedRestWeekdays)
    ? Array.from(
        new Set<number>(
          src.fixedRestWeekdays.filter(
            (d: unknown): d is number => Number.isInteger(d) && Number(d) >= 0 && Number(d) <= 6
          )
        )
      )
    : DEFAULT_PLANNER_CONFIG.fixedRestWeekdays;

  const fixedRestWeekdays = rawRest.length >= 7 ? [0] : rawRest;

  const rawSlots = Array.isArray(src.cycleSlots) ? src.cycleSlots : [];
  const cycleSlots: PlannerRotationSlot[] = rawSlots
    .slice(0, 14)
    .map((slot: any) => ({
      title: typeof slot?.title === 'string' ? slot.title.trim().slice(0, 80) : 'Workout',
      category: typeof slot?.category === 'string' && slot.category.trim() ? slot.category.trim().slice(0, 40) : 'Strength',
      workoutDayId: typeof slot?.workoutDayId === 'string' && slot.workoutDayId ? slot.workoutDayId : null,
      exerciseIds: Array.isArray(slot?.exerciseIds)
        ? Array.from(new Set(slot.exerciseIds.filter((id: unknown): id is string => typeof id === 'string' && Boolean(id))))
        : [],
      alternateEnabled: Boolean(slot?.alternateEnabled),
      alternateTitle: typeof slot?.alternateTitle === 'string' ? slot.alternateTitle.trim().slice(0, 80) : '',
      alternateExerciseIds: Array.isArray(slot?.alternateExerciseIds)
        ? Array.from(
            new Set(slot.alternateExerciseIds.filter((id: unknown): id is string => typeof id === 'string' && Boolean(id)))
          )
        : [],
      notes: typeof slot?.notes === 'string' ? slot.notes.slice(0, 300) : '',
    }));

  const span = Number(src.repeatDaysSpan);
  const repeatDaysSpan = Number.isFinite(span) && span >= 7 && span <= 366 ? Math.round(span) : 90;

  return {
    fixedRestWeekdays,
    autoShiftOnAbsent:
      typeof src.autoShiftOnAbsent === 'boolean'
        ? src.autoShiftOnAbsent
        : DEFAULT_PLANNER_CONFIG.autoShiftOnAbsent,
    repeatDaysSpan,
    cycleSlots,
  };
}

export function uid(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function getLocalToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string' || !url.trim()) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/images/') || trimmed.startsWith('/src/assets/')) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}

export function normalizeSet(s: any) {
  return {
    ...s,
    completed: s.completed ? 1 : 0,
    is_pr: s.is_pr ? 1 : 0,
  };
}

export function formatSettingsRow(row: any) {
  const rawWidgets =
    typeof row.dashboard_widgets_json === 'string'
      ? JSON.parse(row.dashboard_widgets_json || '{}')
      : row.dashboard_widgets_json || {};

  return {
    ...row,
    welcome_screen_enabled: Boolean(row.welcome_screen_enabled),
    motivational_visuals_enabled: Boolean(row.motivational_visuals_enabled),
    sound_effects_enabled: Boolean(row.sound_effects_enabled),
    diet_tracker_enabled: Boolean(row.diet_tracker_enabled),
    attendance_tracking_enabled: Boolean(row.attendance_tracking_enabled),
    workout_reminders_enabled: Boolean(row.workout_reminders_enabled),
    performance_reminders_enabled: Boolean(row.performance_reminders_enabled),
    pr_notifications_enabled: Boolean(row.pr_notifications_enabled),
    persistent_reminders_enabled: Boolean(row.persistent_reminders_enabled),
    attendance_auto_on_workout: Boolean(row.attendance_auto_on_workout),
    location_checkin_enabled: Boolean(row.location_checkin_enabled),
    dashboard_widgets: pickDashboardWidgets(rawWidgets),
    planner_config: normalizePlannerConfig(rawWidgets.__planner_config),
  };
}

export async function ensureSeededDefaultUser(): Promise<void> {
  const sb = getSupabaseAdmin();
  const { data: existingUsers, error } = await sb.from('users').select('id').limit(1);
  if (error) throw error;

  if (!existingUsers || existingUsers.length === 0) {
    const { error: insErr } = await sb.from('users').insert({
      id: 'user_kunal',
      name: 'Kunal',
      email: 'bansalg6376@gmail.com',
      password_hash: null,
      avatar_url: '/images/profile_athlete_avatar_1796577770371.jpg',
      created_at: new Date().toISOString(),
    });
    if (insErr) throw insErr;
    await seedUserDefaults('user_kunal');
  }
}

export async function seedUserDefaults(userId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const now = new Date().toISOString();

  const { data: existingSettings } = await sb
    .from('user_settings')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle();

  if (!existingSettings) {
    const { error: sErr } = await sb.from('user_settings').insert({
      user_id: userId,
      theme: 'dark',
      welcome_screen_enabled: false, // Start directly on Dashboard
      motivational_visuals_enabled: true,
      sound_effects_enabled: true,
      diet_tracker_enabled: true,
      attendance_tracking_enabled: true,
      workout_reminders_enabled: true,
      performance_reminders_enabled: true,
      pr_notifications_enabled: true,
      persistent_reminders_enabled: true,
      min_comparison_reps: 1,
      attendance_auto_on_workout: true,
      location_checkin_enabled: false,
      dashboard_widgets_json: DEFAULT_DASHBOARD_WIDGETS,
      daily_protein_target: 150,
      daily_calorie_target: 2500,
      daily_carbs_target: 280,
      daily_fat_target: 75,
      daily_water_target_ml: 3500,
    });
    if (sErr) throw sErr;
  }

  const { data: existingExercises, error: exCheckErr } = await sb
    .from('exercises')
    .select('id')
    .eq('user_id', userId)
    .limit(1);
  if (exCheckErr) throw exCheckErr;

  if (!existingExercises || existingExercises.length === 0) {
    const IMG_BENCH = '/images/workout_strength_bench_1796577769543.jpg';
    const IMG_DUMBBELL = '/images/workout_dumbbell_rack_1796577769649.jpg';
    const IMG_PULL = '/images/workout_pull_back_1796577770506.jpg';
    const IMG_LEGS = '/images/workout_legs_squat_1796577769993.jpg';

    const prefix = userId === 'user_kunal' ? '' : `${userId}_`;
    const ex = (slug: string) => `${prefix}ex_${slug}`;

    const starterExercises = [
      { id: ex('bench_press'), name: 'Bench Press', category: 'Barbell', muscle_group: 'Chest', image_url: IMG_BENCH, notes: 'Retract shoulder blades, controlled descent to mid-chest.' },
      { id: ex('incline_db_press'), name: 'Incline Dumbbell Press', category: 'Dumbbell', muscle_group: 'Chest', image_url: IMG_DUMBBELL, notes: '30-degree bench angle for upper chest focus.' },
      { id: ex('shoulder_press'), name: 'Overhead Shoulder Press', category: 'Dumbbell', muscle_group: 'Shoulders', image_url: IMG_DUMBBELL, notes: 'Brace core, avoid excessive lower back arch.' },
      { id: ex('lateral_raises'), name: 'Lateral Raises', category: 'Dumbbell', muscle_group: 'Shoulders', image_url: IMG_DUMBBELL, notes: 'Lead with elbows, slight forward lean.' },
      { id: ex('tricep_pushdown'), name: 'Cable Tricep Pushdown', category: 'Cable', muscle_group: 'Arms', image_url: IMG_PULL, notes: 'Keep elbows pinned at sides.' },
      { id: ex('cable_chest_fly'), name: 'Cable Chest Fly', category: 'Cable', muscle_group: 'Chest', image_url: IMG_PULL, notes: 'Full stretch at top, squeeze across chest.' },
      { id: ex('lat_pulldown'), name: 'Lat Pulldown', category: 'Cable', muscle_group: 'Back', image_url: IMG_PULL, notes: 'Drive elbows down toward hips.' },
      { id: ex('barbell_row'), name: 'Barbell Bent-Over Row', category: 'Barbell', muscle_group: 'Back', image_url: IMG_BENCH, notes: 'Neutral spine, pull toward lower ribs.' },
      { id: ex('seated_cable_row'), name: 'Seated Cable Row', category: 'Cable', muscle_group: 'Back', image_url: IMG_PULL, notes: 'Pause briefly at full contraction.' },
      { id: ex('face_pulls'), name: 'Face Pulls', category: 'Cable', muscle_group: 'Shoulders', image_url: IMG_PULL, notes: 'External rotation at end range for rear delts.' },
      { id: ex('bicep_curl'), name: 'Dumbbell Bicep Curl', category: 'Dumbbell', muscle_group: 'Arms', image_url: IMG_DUMBBELL, notes: 'Controlled eccentric, zero swinging.' },
      { id: ex('hammer_curl'), name: 'Hammer Curl', category: 'Dumbbell', muscle_group: 'Arms', image_url: IMG_DUMBBELL, notes: 'Neutral grip for brachialis and forearm thickness.' },
      { id: ex('barbell_squat'), name: 'Barbell Back Squat', category: 'Barbell', muscle_group: 'Legs', image_url: IMG_LEGS, notes: 'Break at hips and knees together, hit parallel or below.' },
      { id: ex('romanian_deadlift'), name: 'Romanian Deadlift', category: 'Barbell', muscle_group: 'Legs', image_url: IMG_LEGS, notes: 'Hinge at hips, keep bar close to shins.' },
      { id: ex('leg_press'), name: 'Leg Press', category: 'Machine', muscle_group: 'Legs', image_url: IMG_LEGS, notes: 'Full knee flexion without lower back lifting off pad.' },
      { id: ex('leg_curl'), name: 'Seated Leg Curl', category: 'Machine', muscle_group: 'Legs', image_url: IMG_LEGS, notes: 'Control the return phase.' },
      { id: ex('calf_raise'), name: 'Standing Calf Raise', category: 'Machine', muscle_group: 'Legs', image_url: IMG_LEGS, notes: '2-second pause at bottom stretch.' },
      { id: ex('hanging_leg_raise'), name: 'Hanging Leg Raise', category: 'Bodyweight', muscle_group: 'Core', image_url: IMG_PULL, notes: 'Curl pelvis up, minimize swing.' },
    ].map((item) => ({ ...item, user_id: userId, created_at: now }));

    const { error: exErr } = await sb.from('exercises').insert(starterExercises);
    if (exErr) throw exErr;

    const sp = (slug: string) => `${prefix}split_${slug}`;
    const dy = (slug: string) => `${prefix}day_${slug}`;
    const wde = (slug: string) => `${prefix}wde_${slug}`;

    const splitsRows = [
      { id: sp('ppl'), user_id: userId, name: 'Push / Pull / Legs', description: 'High-frequency strength & hypertrophy split with varied Push rotations.', is_active: true, created_at: now },
      { id: sp('ul'), user_id: userId, name: 'Upper / Lower', description: '4-day balanced strength & hypertrophy split.', is_active: false, created_at: now },
      { id: sp('fb'), user_id: userId, name: 'Full Body', description: '3-day compound-focused strength routine.', is_active: false, created_at: now },
      { id: sp('bro'), user_id: userId, name: 'Bro Split', description: 'Dedicated body-part focus across the week.', is_active: false, created_at: now },
    ];
    await sb.from('workout_splits').insert(splitsRows);

    const daysRows = [
      { id: dy('push_1'), user_id: userId, split_id: sp('ppl'), name: 'Push Day 1', category: 'Push', sort_order: 0, notes: 'Heavy flat bench focus', created_at: now },
      { id: dy('push_2'), user_id: userId, split_id: sp('ppl'), name: 'Push Day 2', category: 'Push', sort_order: 1, notes: 'Overhead & lateral focus', created_at: now },
      { id: dy('push_3'), user_id: userId, split_id: sp('ppl'), name: 'Push Day 3', category: 'Push', sort_order: 2, notes: 'Bench & upper chest progression', created_at: now },
      { id: dy('pull_1'), user_id: userId, split_id: sp('ppl'), name: 'Pull Day 1', category: 'Pull', sort_order: 3, notes: 'Back width, thickness & biceps', created_at: now },
      { id: dy('legs_1'), user_id: userId, split_id: sp('ppl'), name: 'Leg Day 1', category: 'Legs', sort_order: 4, notes: 'Squats & posterior chain', created_at: now },
      { id: dy('upper_a'), user_id: userId, split_id: sp('ul'), name: 'Upper Body A', category: 'Upper', sort_order: 0, notes: 'Horizontal push/pull emphasis', created_at: now },
      { id: dy('lower_a'), user_id: userId, split_id: sp('ul'), name: 'Lower Body A', category: 'Lower', sort_order: 1, notes: 'Quad & hamstring strength', created_at: now },
      { id: dy('fb_a'), user_id: userId, split_id: sp('fb'), name: 'Full Body A', category: 'Full Body', sort_order: 0, notes: 'Core compound lifts', created_at: now },
      { id: dy('bro_chest'), user_id: userId, split_id: sp('bro'), name: 'Chest Day', category: 'Chest', sort_order: 0, notes: 'All chest angles', created_at: now },
      { id: dy('bro_back'), user_id: userId, split_id: sp('bro'), name: 'Back Day', category: 'Back', sort_order: 1, notes: 'Width & thickness', created_at: now },
    ];
    await sb.from('workout_days').insert(daysRows);

    const wdeRows = [
      { id: wde('p1_1'), workout_day_id: dy('push_1'), exercise_id: ex('bench_press'), sort_order: 0, target_sets: 3 },
      { id: wde('p1_2'), workout_day_id: dy('push_1'), exercise_id: ex('incline_db_press'), sort_order: 1, target_sets: 3 },
      { id: wde('p1_3'), workout_day_id: dy('push_1'), exercise_id: ex('shoulder_press'), sort_order: 2, target_sets: 3 },
      { id: wde('p1_4'), workout_day_id: dy('push_1'), exercise_id: ex('tricep_pushdown'), sort_order: 3, target_sets: 3 },

      { id: wde('p2_1'), workout_day_id: dy('push_2'), exercise_id: ex('shoulder_press'), sort_order: 0, target_sets: 3 },
      { id: wde('p2_2'), workout_day_id: dy('push_2'), exercise_id: ex('lateral_raises'), sort_order: 1, target_sets: 4 },
      { id: wde('p2_3'), workout_day_id: dy('push_2'), exercise_id: ex('cable_chest_fly'), sort_order: 2, target_sets: 3 },
      { id: wde('p2_4'), workout_day_id: dy('push_2'), exercise_id: ex('tricep_pushdown'), sort_order: 3, target_sets: 3 },

      { id: wde('p3_1'), workout_day_id: dy('push_3'), exercise_id: ex('bench_press'), sort_order: 0, target_sets: 3 },
      { id: wde('p3_2'), workout_day_id: dy('push_3'), exercise_id: ex('incline_db_press'), sort_order: 1, target_sets: 3 },
      { id: wde('p3_3'), workout_day_id: dy('push_3'), exercise_id: ex('lateral_raises'), sort_order: 2, target_sets: 3 },

      { id: wde('pl1_1'), workout_day_id: dy('pull_1'), exercise_id: ex('lat_pulldown'), sort_order: 0, target_sets: 3 },
      { id: wde('pl1_2'), workout_day_id: dy('pull_1'), exercise_id: ex('barbell_row'), sort_order: 1, target_sets: 3 },
      { id: wde('pl1_3'), workout_day_id: dy('pull_1'), exercise_id: ex('face_pulls'), sort_order: 2, target_sets: 3 },
      { id: wde('pl1_4'), workout_day_id: dy('pull_1'), exercise_id: ex('bicep_curl'), sort_order: 3, target_sets: 3 },

      { id: wde('lg1_1'), workout_day_id: dy('legs_1'), exercise_id: ex('barbell_squat'), sort_order: 0, target_sets: 3 },
      { id: wde('lg1_2'), workout_day_id: dy('legs_1'), exercise_id: ex('romanian_deadlift'), sort_order: 1, target_sets: 3 },
      { id: wde('lg1_3'), workout_day_id: dy('legs_1'), exercise_id: ex('leg_press'), sort_order: 2, target_sets: 3 },
      { id: wde('lg1_4'), workout_day_id: dy('legs_1'), exercise_id: ex('calf_raise'), sort_order: 3, target_sets: 4 },

      { id: wde('ua_1'), workout_day_id: dy('upper_a'), exercise_id: ex('bench_press'), sort_order: 0, target_sets: 3 },
      { id: wde('ua_2'), workout_day_id: dy('upper_a'), exercise_id: ex('barbell_row'), sort_order: 1, target_sets: 3 },
      { id: wde('ua_3'), workout_day_id: dy('upper_a'), exercise_id: ex('shoulder_press'), sort_order: 2, target_sets: 3 },
      { id: wde('ua_4'), workout_day_id: dy('upper_a'), exercise_id: ex('bicep_curl'), sort_order: 3, target_sets: 3 },

      { id: wde('la_1'), workout_day_id: dy('lower_a'), exercise_id: ex('barbell_squat'), sort_order: 0, target_sets: 3 },
      { id: wde('la_2'), workout_day_id: dy('lower_a'), exercise_id: ex('romanian_deadlift'), sort_order: 1, target_sets: 3 },
      { id: wde('la_3'), workout_day_id: dy('lower_a'), exercise_id: ex('leg_curl'), sort_order: 2, target_sets: 3 },
      { id: wde('la_4'), workout_day_id: dy('lower_a'), exercise_id: ex('calf_raise'), sort_order: 3, target_sets: 4 },

      { id: wde('fb_1'), workout_day_id: dy('fb_a'), exercise_id: ex('barbell_squat'), sort_order: 0, target_sets: 3 },
      { id: wde('fb_2'), workout_day_id: dy('fb_a'), exercise_id: ex('bench_press'), sort_order: 1, target_sets: 3 },
      { id: wde('fb_3'), workout_day_id: dy('fb_a'), exercise_id: ex('lat_pulldown'), sort_order: 2, target_sets: 3 },
      { id: wde('fb_4'), workout_day_id: dy('fb_a'), exercise_id: ex('hanging_leg_raise'), sort_order: 3, target_sets: 3 },

      { id: wde('bc_1'), workout_day_id: dy('bro_chest'), exercise_id: ex('bench_press'), sort_order: 0, target_sets: 4 },
      { id: wde('bc_2'), workout_day_id: dy('bro_chest'), exercise_id: ex('incline_db_press'), sort_order: 1, target_sets: 3 },
      { id: wde('bc_3'), workout_day_id: dy('bro_chest'), exercise_id: ex('cable_chest_fly'), sort_order: 2, target_sets: 3 },

      { id: wde('bb_1'), workout_day_id: dy('bro_back'), exercise_id: ex('lat_pulldown'), sort_order: 0, target_sets: 4 },
      { id: wde('bb_2'), workout_day_id: dy('bro_back'), exercise_id: ex('barbell_row'), sort_order: 1, target_sets: 3 },
      { id: wde('bb_3'), workout_day_id: dy('bro_back'), exercise_id: ex('seated_cable_row'), sort_order: 2, target_sets: 3 },
    ];
    await sb.from('workout_day_exercises').insert(wdeRows);
  }
}

export async function getLatestCompletedExercisePerformance(userId: string, exerciseId: string) {
  const sb = getSupabaseAdmin();
  const { data: rows, error } = await sb
    .from('session_exercises')
    .select(
      `
      id,
      notes,
      workout_sessions!inner (
        id,
        user_id,
        status,
        session_date,
        workout_day_name,
        completed_at,
        started_at
      )
    `
    )
    .eq('exercise_id', exerciseId)
    .eq('workout_sessions.user_id', userId)
    .eq('workout_sessions.status', 'completed');

  if (error) throw error;
  if (!rows || rows.length === 0) return null;

  const sorted = [...rows].sort((a: any, b: any) => {
    const wa = a.workout_sessions;
    const wb = b.workout_sessions;
    if (wb.session_date !== wa.session_date) return wb.session_date.localeCompare(wa.session_date);
    return String(wb.completed_at || wb.started_at).localeCompare(String(wa.completed_at || wa.started_at));
  });

  const latest = sorted[0] as any;
  const ws = latest.workout_sessions;

  const { data: sets, error: setsError } = await sb
    .from('exercise_sets')
    .select('id, set_number, weight, reps, completed, is_pr, notes')
    .eq('session_exercise_id', latest.id)
    .order('set_number', { ascending: true });

  if (setsError) throw setsError;
  return {
    sessionId: ws.id,
    sessionDate: ws.session_date,
    workoutDayName: ws.workout_day_name,
    completedAt: ws.completed_at,
    notes: latest.notes || '',
    sets: (sets || []).map(normalizeSet),
  };
}

export async function recalculatePersonalRecordForExercise(userId: string, exerciseId: string) {
  const sb = getSupabaseAdmin();
  const { data: seRows, error } = await sb
    .from('session_exercises')
    .select(
      `
      id,
      exercise_id,
      workout_sessions!inner (
        id,
        user_id,
        status,
        session_date,
        completed_at,
        started_at
      )
    `
    )
    .eq('exercise_id', exerciseId)
    .eq('workout_sessions.user_id', userId)
    .eq('workout_sessions.status', 'completed');

  if (error) throw error;

  if (!seRows || seRows.length === 0) {
    await sb.from('personal_records').delete().eq('user_id', userId).eq('exercise_id', exerciseId);
    return null;
  }

  const getWs = (row: any) =>
    Array.isArray(row.workout_sessions) ? row.workout_sessions[0] : row.workout_sessions;

  // Sort chronologically oldest -> newest so PR milestones progress naturally
  const sortedSes = [...seRows].sort((a: any, b: any) => {
    const wa = getWs(a);
    const wb = getWs(b);
    if (wa.session_date !== wb.session_date) return String(wa.session_date).localeCompare(String(wb.session_date));
    return String(wa.completed_at || wa.started_at || '').localeCompare(
      String(wb.completed_at || wb.started_at || '')
    );
  });

  const seIds = sortedSes.map((se: any) => se.id);
  const { data: allSets, error: setsErr } = await sb
    .from('exercise_sets')
    .select('id, session_exercise_id, set_number, weight, reps, is_pr')
    .in('session_exercise_id', seIds)
    .order('set_number', { ascending: true });

  if (setsErr) throw setsErr;

  const setsBySe = new Map<string, any[]>();
  for (const st of allSets || []) {
    const list = setsBySe.get(st.session_exercise_id) || [];
    list.push(st);
    setsBySe.set(st.session_exercise_id, list);
  }

  let runningBest: { max_weight: number; reps_at_max_weight: number } | null = null;
  let maxReps = 0;
  let best1RM = 0;
  let achievedAt = new Date().toISOString();
  let bestSessionId: string | null = null;
  const setFlagUpdates: Array<{ id: string; is_pr: boolean }> = [];

  for (const se of sortedSes as any[]) {
    const ws = getWs(se);
    const sessionSets = setsBySe.get(se.id) || [];
    const validSets = sessionSets.filter(isValidPerformanceSet);
    const sessionBest = getBestWorkingSet(validSets);

    let winningPrSetId: string | null = null;
    if (sessionBest && doesSetBeatRecord(sessionBest, runningBest)) {
      winningPrSetId = sessionBest.id;
      runningBest = {
        max_weight: Number(sessionBest.weight ?? 0),
        reps_at_max_weight: Math.round(Number(sessionBest.reps ?? 0)),
      };
      achievedAt = ws?.completed_at || ws?.session_date || achievedAt;
      bestSessionId = ws?.id || bestSessionId;
    }

    for (const st of sessionSets) {
      const shouldBePr = winningPrSetId !== null && st.id === winningPrSetId;
      if (Boolean(st.is_pr) !== shouldBePr) {
        setFlagUpdates.push({ id: st.id, is_pr: shouldBePr });
      }
      if (isValidPerformanceSet(st)) {
        const w = Number(st.weight ?? 0);
        const rep = Math.round(Number(st.reps ?? 0));
        if (rep > maxReps) maxReps = rep;
        const est1RM = estimateOneRepMax(w, rep);
        if (est1RM > best1RM) best1RM = est1RM;
      }
    }
  }

  if (setFlagUpdates.length > 0) {
    await Promise.all(
      setFlagUpdates.map((upd) =>
        sb.from('exercise_sets').update({ is_pr: upd.is_pr }).eq('id', upd.id)
      )
    );
  }

  if (!runningBest) {
    await sb.from('personal_records').delete().eq('user_id', userId).eq('exercise_id', exerciseId);
    return null;
  }

  const { data: saved, error: upErr } = await sb
    .from('personal_records')
    .upsert(
      {
        id: uid('pr'),
        user_id: userId,
        exercise_id: exerciseId,
        session_id: bestSessionId,
        max_weight: runningBest.max_weight,
        reps_at_max_weight: runningBest.reps_at_max_weight,
        max_reps: maxReps,
        estimated_1rm: best1RM,
        achieved_at: achievedAt,
      },
      { onConflict: 'user_id,exercise_id' }
    )
    .select()
    .single();

  if (upErr) throw upErr;
  return saved;
}

/**
 * Self-heals historical PR flags & personal_records if legacy data contains
 * 0-rep PRs or multiple PR flags inside a single session exercise.
 */
export async function reconcileCorruptedPersonalRecords(userId: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const [{ data: seRows }, { data: prRows }] = await Promise.all([
    sb
      .from('session_exercises')
      .select('id, exercise_id, workout_sessions!inner(user_id, status)')
      .eq('workout_sessions.user_id', userId)
      .eq('workout_sessions.status', 'completed'),
    sb.from('personal_records').select('exercise_id, reps_at_max_weight').eq('user_id', userId),
  ]);

  const affectedExerciseIds = new Set<string>();
  for (const pr of prRows || []) {
    if ((pr.reps_at_max_weight ?? 0) <= 0) {
      affectedExerciseIds.add(pr.exercise_id);
    }
  }

  const seIds = (seRows || []).map((se: any) => se.id);
  if (seIds.length > 0) {
    const seToEx = new Map<string, string>((seRows || []).map((se: any) => [se.id, se.exercise_id]));
    const { data: prSets } = await sb
      .from('exercise_sets')
      .select('session_exercise_id, reps, is_pr')
      .in('session_exercise_id', seIds);

    const prCountBySe = new Map<string, number>();
    for (const st of prSets || []) {
      if (!st.is_pr) continue;
      const exId = seToEx.get(st.session_exercise_id);
      if (!exId) continue;
      if ((st.reps ?? 0) <= 0) {
        affectedExerciseIds.add(exId);
      }
      const nextCount = (prCountBySe.get(st.session_exercise_id) || 0) + 1;
      prCountBySe.set(st.session_exercise_id, nextCount);
      if (nextCount > 1) {
        affectedExerciseIds.add(exId);
      }
    }
  }

  if (affectedExerciseIds.size > 0) {
    await Promise.all(
      Array.from(affectedExerciseIds).map((exId) =>
        recalculatePersonalRecordForExercise(userId, exId)
      )
    );
  }
}

export async function hydrateSession(userId: string, sessionRow: any) {
  const sb = getSupabaseAdmin();
  const { data: sessionExercises, error } = await sb
    .from('session_exercises')
    .select(
      `
      id, session_id, exercise_id, sort_order, notes,
      exercises!inner (
        name, category, muscle_group, image_url, notes
      )
    `
    )
    .eq('session_id', sessionRow.id)
    .order('sort_order', { ascending: true });

  if (error) throw error;

  const hydratedExercises = await Promise.all(
    (sessionExercises || []).map(async (se: any) => {
      const [{ data: sets }, previousSession, { data: personalRecord }, { data: dismissed }] =
        await Promise.all([
          sb
            .from('exercise_sets')
            .select('id, session_exercise_id, set_number, weight, reps, completed, is_pr, notes')
            .eq('session_exercise_id', se.id)
            .order('set_number', { ascending: true }),
          getLatestCompletedExercisePerformance(userId, se.exercise_id),
          sb
            .from('personal_records')
            .select('*')
            .eq('user_id', userId)
            .eq('exercise_id', se.exercise_id)
            .maybeSingle(),
          sb
            .from('dismissed_reminders')
            .select('dismissed_for_session_id')
            .eq('user_id', userId)
            .eq('exercise_id', se.exercise_id)
            .maybeSingle(),
        ]);

      return {
        id: se.id,
        session_id: se.session_id,
        exercise_id: se.exercise_id,
        sort_order: se.sort_order,
        notes: se.notes || '',
        exercise_name: se.exercises.name,
        exercise_category: se.exercises.category,
        muscle_group: se.exercises.muscle_group,
        image_url: se.exercises.image_url,
        library_notes: se.exercises.notes || '',
        sets: (sets || []).map(normalizeSet),
        previousSession,
        personalRecord: personalRecord || null,
        reminderDismissedForSessionId: dismissed?.dismissed_for_session_id || null,
      };
    })
  );

  return {
    ...sessionRow,
    exercises: hydratedExercises,
  };
}

export function toCsv(
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): string {
  const escape = (val: string | number | null | undefined) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}
