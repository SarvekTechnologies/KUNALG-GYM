import type { PlannerRotationSlot } from '@/types';

export const MAX_SCHEDULE_SPAN_DAYS = 366;

export const WEEKDAY_OPTIONS = [
  { value: 1, short: 'Mon', label: 'Monday' },
  { value: 2, short: 'Tue', label: 'Tuesday' },
  { value: 3, short: 'Wed', label: 'Wednesday' },
  { value: 4, short: 'Thu', label: 'Thursday' },
  { value: 5, short: 'Fri', label: 'Friday' },
  { value: 6, short: 'Sat', label: 'Saturday' },
  { value: 0, short: 'Sun', label: 'Sunday' },
] as const;

export function parseIsoDate(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addIsoDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDate(d);
}

export function getWeekdayIndex(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00.000Z`).getUTCDay();
}

export function getWeekdayShort(weekday: number): string {
  return WEEKDAY_OPTIONS.find((w) => w.value === weekday)?.short || '';
}

export function formatShortDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function parseAssignedExerciseIds(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(raw.filter((id): id is string => typeof id === 'string' && Boolean(id.trim())))
    );
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from(
          new Set(parsed.filter((id): id is string => typeof id === 'string' && Boolean(id.trim())))
        );
      }
    } catch {
      return [];
    }
  }
  return [];
}

export interface GeneratedRotationEntry {
  scheduled_date: string;
  status: 'planned' | 'rest';
  title: string;
  category: string;
  workout_day_id: string | null;
  exercise_ids: string[];
  notes: string;
  slotIndex: number | null;
  roundIndex: number | null;
  isAlternate: boolean;
}

export function buildRotatingScheduleEntries(params: {
  startDate: string;
  endDate: string;
  fixedRestWeekdays: number[];
  slots: PlannerRotationSlot[];
  blockedDates?: Set<string>;
}): GeneratedRotationEntry[] {
  const start = parseIsoDate(params.startDate);
  const end = parseIsoDate(params.endDate);
  if (!start || !end || end < start || params.slots.length === 0) return [];

  const restSet = new Set(params.fixedRestWeekdays);
  if (restSet.size >= 7) return [];

  const spanDays = Math.min(
    MAX_SCHEDULE_SPAN_DAYS,
    Math.floor((end.getTime() - start.getTime()) / 86_400_000)
  );

  const entries: GeneratedRotationEntry[] = [];
  let trainingIndex = 0;

  for (let offset = 0; offset <= spanDays; offset += 1) {
    const dateStr = addIsoDays(params.startDate, offset);
    if (params.blockedDates?.has(dateStr)) {
      continue;
    }

    const weekday = getWeekdayIndex(dateStr);
    if (restSet.has(weekday)) {
      entries.push({
        scheduled_date: dateStr,
        status: 'rest',
        title: 'Rest & Recovery',
        category: 'Rest',
        workout_day_id: null,
        exercise_ids: [],
        notes: 'Fixed Rest Day',
        slotIndex: null,
        roundIndex: null,
        isAlternate: false,
      });
      continue;
    }

    const slotIndex = trainingIndex % params.slots.length;
    const roundIndex = Math.floor(trainingIndex / params.slots.length);
    const slot = params.slots[slotIndex];
    const isAlternate = Boolean(slot.alternateEnabled) && roundIndex % 2 === 1;
    const chosenExerciseIds =
      isAlternate && slot.alternateExerciseIds.length > 0
        ? slot.alternateExerciseIds
        : slot.exerciseIds;
    const chosenTitle =
      isAlternate && slot.alternateTitle.trim() ? slot.alternateTitle.trim() : slot.title.trim();

    entries.push({
      scheduled_date: dateStr,
      status: 'planned',
      title: chosenTitle || `Workout Day ${slotIndex + 1}`,
      category: slot.category.trim() || 'Strength',
      workout_day_id: chosenExerciseIds.length > 0 ? null : slot.workoutDayId || null,
      exercise_ids: chosenExerciseIds,
      notes: slot.notes || '',
      slotIndex,
      roundIndex,
      isAlternate,
    });

    trainingIndex += 1;
  }

  return entries;
}

/**
 * Given a start date, fixed rest weekdays, and cycle length, returns the first
 * two upcoming dates for each slot index so the UI can show e.g.
 * "Slot 1: Mon, Dec 7 & Fri, Dec 11" or "Mon & Thu".
 */
export function getSlotOccurrencePreview(
  startDate: string,
  fixedRestWeekdays: number[],
  cycleLength: number
): Array<{ firstDate: string; secondDate: string; firstShort: string; secondShort: string }> {
  const start = parseIsoDate(startDate);
  if (!start || cycleLength < 1 || fixedRestWeekdays.length >= 7) {
    return Array.from({ length: Math.max(1, cycleLength) }, () => ({
      firstDate: '',
      secondDate: '',
      firstShort: '',
      secondShort: '',
    }));
  }

  const restSet = new Set(fixedRestWeekdays);
  const trainingDates: string[] = [];
  let cursor = startDate;
  let guard = 0;
  while (trainingDates.length < cycleLength * 2 && guard < 60) {
    if (!restSet.has(getWeekdayIndex(cursor))) {
      trainingDates.push(cursor);
    }
    cursor = addIsoDays(cursor, 1);
    guard += 1;
  }

  return Array.from({ length: cycleLength }, (_, idx) => {
    const firstDate = trainingDates[idx] || '';
    const secondDate = trainingDates[idx + cycleLength] || '';
    return {
      firstDate,
      secondDate,
      firstShort: firstDate ? getWeekdayShort(getWeekdayIndex(firstDate)) : '',
      secondShort: secondDate ? getWeekdayShort(getWeekdayIndex(secondDate)) : '',
    };
  });
}

const FOCUS_MUSCLE_MAP: Array<{ match: RegExp; muscles: string[] }> = [
  { match: /chest.*tricep|push/i, muscles: ['Chest', 'Shoulders', 'Arms'] },
  { match: /back.*bicep|pull/i, muscles: ['Back', 'Arms', 'Shoulders'] },
  { match: /leg|lower|squat/i, muscles: ['Legs', 'Core'] },
  { match: /shoulder|delt/i, muscles: ['Shoulders', 'Core'] },
  { match: /arm|bicep|tricep/i, muscles: ['Arms'] },
  { match: /chest/i, muscles: ['Chest'] },
  { match: /back/i, muscles: ['Back'] },
  { match: /upper/i, muscles: ['Chest', 'Back', 'Shoulders', 'Arms'] },
  { match: /full\s*body/i, muscles: ['Legs', 'Chest', 'Back', 'Shoulders'] },
];

export function suggestExercisesForFocus(
  title: string,
  category: string,
  allDays: Array<{ name: string; category: string; exercises: Array<{ exercise_id: string }> }>,
  exercises: Array<{ id: string; name: string; muscle_group: string }>
): { workoutDayId?: string | null; exerciseIds: string[] } {
  const t = title.trim().toLowerCase();
  const c = category.trim().toLowerCase();

  // 1. Exact or prefix match against existing workout day templates that have exercises
  const matchingDay = allDays.find((d) => {
    if (d.exercises.length === 0) return false;
    const dn = d.name.trim().toLowerCase();
    const dc = d.category.trim().toLowerCase();
    return dn === t || (t && dn.includes(t)) || (c && dc === c);
  });
  if (matchingDay) {
    return {
      exerciseIds: matchingDay.exercises.map((e) => e.exercise_id),
    };
  }

  // 2. Fallback: select exercises matching target muscle groups
  const combined = `${title} ${category}`;
  const rule = FOCUS_MUSCLE_MAP.find((r) => r.match.test(combined));
  if (rule) {
    const picked = exercises
      .filter((ex) => rule.muscles.includes(ex.muscle_group))
      .slice(0, 4)
      .map((ex) => ex.id);
    if (picked.length > 0) return { exerciseIds: picked };
  }

  return { exerciseIds: [] };
}

const GENERIC_WORKOUT_WORDS = new Set([
  'day',
  'workout',
  'session',
  'routine',
  'custom',
  'planned',
  'training',
  'and',
  'the',
  'my',
]);

export function extractFocusTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !GENERIC_WORKOUT_WORDS.has(w));
}

export function titlesShareWorkoutFocus(a: string, b: string): boolean {
  const na = a.trim().toLowerCase();
  const nb = b.trim().toLowerCase();
  if (!na || !nb) return false;
  if (na === nb) return true;
  const ta = extractFocusTokens(na);
  const tb = extractFocusTokens(nb);
  if (ta.length === 0 || tb.length === 0) return false;
  const setB = new Set(tb);
  const shared = ta.filter((t) => setB.has(t));
  if (shared.length === 0) return false;
  // Require majority of tokens of the shorter label to match
  return shared.length >= Math.min(ta.length, tb.length);
}

export function doesSessionMatchSchedule(params: {
  schedule: {
    id: string;
    title: string;
    category: string;
    workout_day_id: string | null;
    exerciseIds: string[];
  };
  session: {
    schedule_id?: string | null;
    workout_day_id: string | null;
    workout_day_name: string;
    category: string;
    exerciseIds: string[];
  };
}): boolean {
  const { schedule, session } = params;
  const plannedSet = new Set(schedule.exerciseIds);
  const performedSet = new Set(session.exerciseIds);
  let overlapCount = 0;
  for (const eid of performedSet) {
    if (plannedSet.has(eid)) overlapCount += 1;
  }

  const overlapRatio =
    plannedSet.size > 0 ? overlapCount / plannedSet.size : 0;

  if (session.schedule_id && session.schedule_id === schedule.id) {
    // User started from this exact schedule slot. Only treat as mismatch if they renamed it
    // to a clearly different workout focus AND replaced most exercises.
    const sameFocus = titlesShareWorkoutFocus(schedule.title, session.workout_day_name);
    if (sameFocus) return true;
    if (plannedSet.size > 0 && overlapRatio >= 0.5) return true;
    return false;
  }

  if (
    schedule.workout_day_id &&
    session.workout_day_id &&
    schedule.workout_day_id === session.workout_day_id &&
    titlesShareWorkoutFocus(schedule.title, session.workout_day_name)
  ) {
    return true;
  }

  if (titlesShareWorkoutFocus(schedule.title, session.workout_day_name)) {
    return true;
  }

  if (plannedSet.size >= 2 && overlapRatio >= 0.6) {
    return true;
  }

  return false;
}
