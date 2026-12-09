import type { ExerciseSet, PersonalRecord } from '../types';

export interface SetLike {
  id?: string;
  set_number?: number;
  weight?: number | null;
  reps?: number | null;
  is_pr?: number | boolean;
  completed?: number | boolean;
}

export function isValidPerformanceSet(set: SetLike | null | undefined): boolean {
  if (!set) return false;
  const reps = Number(set.reps ?? 0);
  const weight = Number(set.weight ?? 0);
  return Number.isFinite(reps) && reps > 0 && Number.isFinite(weight) && weight >= 0;
}

export function estimateOneRepMax(weight: number | null | undefined, reps: number | null | undefined): number {
  const w = Math.max(0, Number(weight ?? 0));
  const r = Math.max(0, Math.round(Number(reps ?? 0)));
  if (r <= 0 || w <= 0) return 0;
  if (r === 1) return Math.round(w * 10) / 10;
  return Math.round(w * (1 + r / 30) * 10) / 10;
}

/**
 * Positive return means `a` ranks strictly better than `b`.
 * Valid sets (reps > 0) always beat 0-rep incomplete sets.
 */
export function compareWorkingSets(a: SetLike, b: SetLike): number {
  const aValid = isValidPerformanceSet(a);
  const bValid = isValidPerformanceSet(b);
  if (aValid !== bValid) return aValid ? 1 : -1;

  const aw = Number(a.weight ?? 0);
  const bw = Number(b.weight ?? 0);
  if (aw !== bw) return aw - bw;

  const ar = Number(a.reps ?? 0);
  const br = Number(b.reps ?? 0);
  if (ar !== br) return ar - br;

  return 0;
}

export function getBestWorkingSet<T extends SetLike>(sets: T[] | null | undefined): T | null {
  if (!sets || sets.length === 0) return null;
  let best = sets[0];
  for (let i = 1; i < sets.length; i += 1) {
    if (compareWorkingSets(sets[i], best) > 0) {
      best = sets[i];
    }
  }
  return best;
}

export function doesSetBeatRecord(
  set: SetLike,
  record: Pick<PersonalRecord, 'max_weight' | 'reps_at_max_weight'> | null | undefined
): boolean {
  if (!isValidPerformanceSet(set)) return false;
  const w = Number(set.weight ?? 0);
  const r = Math.round(Number(set.reps ?? 0));
  if (!record) return true;
  if (w > record.max_weight) return true;
  if (w === record.max_weight && r > record.reps_at_max_weight) return true;
  return false;
}

export function computeExerciseSetStats<T extends SetLike>(sets: T[] | null | undefined) {
  const list = sets || [];
  const bestSet = getBestWorkingSet(list);
  let totalReps = 0;
  let totalVolume = 0;
  let validSetsCount = 0;
  let maxWeight = 0;
  let maxReps = 0;
  let best1RM = 0;

  for (const st of list) {
    const w = Math.max(0, Number(st.weight ?? 0));
    const r = Math.max(0, Math.round(Number(st.reps ?? 0)));
    if (r > 0) {
      validSetsCount += 1;
      totalReps += r;
      totalVolume += w * r;
      if (w > maxWeight) maxWeight = w;
      if (r > maxReps) maxReps = r;
      const e1rm = estimateOneRepMax(w, r);
      if (e1rm > best1RM) best1RM = e1rm;
    }
  }

  return {
    bestSet,
    totalSets: list.length,
    validSetsCount,
    totalReps,
    totalVolume: Math.round(totalVolume * 10) / 10,
    maxWeight,
    maxReps,
    best1RM,
  };
}

export function formatDurationCompact(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
}

export function formatVolumeKg(volume: number): string {
  const rounded = Math.round(volume * 10) / 10;
  return `${rounded.toLocaleString('en-US')} kg`;
}

export function formatSessionDateLabel(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const d = new Date(`${isoDate}T12:00:00Z`);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function isLegacyCorruptPrSet(set: ExerciseSet): boolean {
  return Number(set.is_pr) === 1 && !isValidPerformanceSet(set);
}
