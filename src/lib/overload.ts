import type { ComparisonMode, ExerciseSet, PreviousExerciseSession } from '../types';

export interface OverloadComparison {
  status: 'no_history' | 'pending' | 'improved' | 'matched' | 'heavier_fewer_reps' | 'needs_improvement';
  headline: string;
  detail: string;
  prevWeight: number | null;
  prevReps: number | null;
  currWeight: number | null;
  currReps: number | null;
  prevSetsCount: number;
  currSetsCount: number;
  weightDiff: number | null;
  repsDiff: number | null;
  shouldShowReminder: boolean;
}

function summarizeBestOrMatching(
  prevSets: ExerciseSet[],
  currSets: ExerciseSet[],
  mode: ComparisonMode
) {
  const validPrev = prevSets.filter((s) => (s.weight ?? 0) > 0 || (s.reps ?? 0) > 0);
  const validCurr = currSets.filter((s) => (s.weight ?? 0) > 0 || (s.reps ?? 0) > 0);

  if (validPrev.length === 0) {
    return null;
  }

  if (mode === 'matching_set') {
    // Compare set-by-set from first entered set or top matching index
    for (let i = validCurr.length - 1; i >= 0; i--) {
      const c = validCurr[i];
      const p = validPrev[i] || validPrev[validPrev.length - 1];
      if (c && p) {
        return { p, c, index: i + 1 };
      }
    }
  }

  // Default: find top working set in previous vs top working set in current (or same-weight match)
  const prevTop = validPrev.reduce((best, cur) => {
    const bw = best.weight ?? 0;
    const cw = cur.weight ?? 0;
    if (cw > bw) return cur;
    if (cw === bw && (cur.reps ?? 0) > (best.reps ?? 0)) return cur;
    return best;
  }, validPrev[0]);

  const currTop =
    validCurr.length > 0
      ? validCurr.reduce((best, cur) => {
          const bw = best.weight ?? 0;
          const cw = cur.weight ?? 0;
          if (cw > bw) return cur;
          if (cw === bw && (cur.reps ?? 0) > (best.reps ?? 0)) return cur;
          return best;
        }, validCurr[0])
      : null;

  // If user entered sets matching prevTop's exact weight, prioritize that direct comparison
  if (currTop && validCurr.some((s) => s.weight === prevTop.weight)) {
    const sameWeightCurr = validCurr
      .filter((s) => s.weight === prevTop.weight)
      .reduce((best, cur) => ((cur.reps ?? 0) > (best.reps ?? 0) ? cur : best));
    return { p: prevTop, c: sameWeightCurr, index: null };
  }

  return { p: prevTop, c: currTop, index: null };
}

export function analyzeProgressiveOverload(
  previousSession: PreviousExerciseSession | null,
  currentSets: ExerciseSet[],
  mode: ComparisonMode = 'combined',
  minComparisonReps = 1
): OverloadComparison {
  const validCurr = currentSets.filter((s) => (s.weight ?? 0) > 0 || (s.reps ?? 0) > 0);

  if (!previousSession || previousSession.sets.length === 0) {
    return {
      status: 'no_history',
      headline: 'No Previous Session',
      detail: 'Complete this exercise today to establish your baseline benchmark.',
      prevWeight: null,
      prevReps: null,
      currWeight: validCurr[0]?.weight ?? null,
      currReps: validCurr[0]?.reps ?? null,
      prevSetsCount: 0,
      currSetsCount: validCurr.length,
      weightDiff: null,
      repsDiff: null,
      shouldShowReminder: false,
    };
  }

  const pair = summarizeBestOrMatching(previousSession.sets, currentSets, mode);
  if (!pair) {
    return {
      status: 'no_history',
      headline: 'No Previous Session',
      detail: 'No numeric sets recorded in previous session.',
      prevWeight: null,
      prevReps: null,
      currWeight: null,
      currReps: null,
      prevSetsCount: previousSession.sets.length,
      currSetsCount: validCurr.length,
      weightDiff: null,
      repsDiff: null,
      shouldShowReminder: false,
    };
  }

  const prevW = pair.p.weight ?? 0;
  const prevR = pair.p.reps ?? 0;

  if (!pair.c) {
    return {
      status: 'pending',
      headline: `Target: ${prevW} kg × ${prevR} reps`,
      detail: `Last session (${previousSession.workoutDayName}): ${previousSession.sets.length} sets logged. Match or beat ${prevW} kg × ${prevR} reps.`,
      prevWeight: prevW,
      prevReps: prevR,
      currWeight: null,
      currReps: null,
      prevSetsCount: previousSession.sets.length,
      currSetsCount: 0,
      weightDiff: null,
      repsDiff: null,
      shouldShowReminder: false,
    };
  }

  const currW = pair.c.weight ?? 0;
  const currR = pair.c.reps ?? 0;
  const weightDiff = Math.round((currW - prevW) * 100) / 100;
  const repsDiff = currR - prevR;
  const setPrefix = pair.index ? `Set ${pair.index} · ` : '';

  if (mode === 'weight') {
    if (weightDiff > 0) {
      return {
        status: 'improved',
        headline: `${setPrefix}+${weightDiff} kg Weight Progression`,
        detail: `Up from ${prevW} kg to ${currW} kg today.`,
        prevWeight: prevW,
        prevReps: prevR,
        currWeight: currW,
        currReps: currR,
        prevSetsCount: previousSession.sets.length,
        currSetsCount: validCurr.length,
        weightDiff,
        repsDiff,
        shouldShowReminder: false,
      };
    }
    if (weightDiff === 0) {
      return {
        status: 'matched',
        headline: `${setPrefix}Matched ${currW} kg Load`,
        detail: `Same working weight as last session (${prevW} kg).`,
        prevWeight: prevW,
        prevReps: prevR,
        currWeight: currW,
        currReps: currR,
        prevSetsCount: previousSession.sets.length,
        currSetsCount: validCurr.length,
        weightDiff,
        repsDiff,
        shouldShowReminder: false,
      };
    }
    return {
      status: 'needs_improvement',
      headline: `${setPrefix}${Math.abs(weightDiff)} kg Lighter Than Last Time`,
      detail: `Previous: ${prevW} kg. Today: ${currW} kg. Aim to work back up to ${prevW} kg next session.`,
      prevWeight: prevW,
      prevReps: prevR,
      currWeight: currW,
      currReps: currR,
      prevSetsCount: previousSession.sets.length,
      currSetsCount: validCurr.length,
      weightDiff,
      repsDiff,
      shouldShowReminder: true,
    };
  }

  // Smart Combined / Reps / Matching Set Logic:
  // Rule 1: If weight increased, NEVER call fewer reps a failure!
  if (weightDiff > 0) {
    const repNote =
      repsDiff >= 0
        ? `and matched/beat reps (${currR} vs ${prevR})!`
        : `for ${currR} reps (last time ${prevW} kg × ${prevR}).`;
    return {
      status: 'heavier_fewer_reps',
      headline: `${setPrefix}Heavier Weight (+${weightDiff} kg)`,
      detail: `Moved up from ${prevW} kg to ${currW} kg ${repNote} Progressive load achieved — keep building reps at ${currW} kg.`,
      prevWeight: prevW,
      prevReps: prevR,
      currWeight: currW,
      currReps: currR,
      prevSetsCount: previousSession.sets.length,
      currSetsCount: validCurr.length,
      weightDiff,
      repsDiff,
      shouldShowReminder: false,
    };
  }

  // Rule 2: Equivalent weight condition (weightDiff === 0)
  if (weightDiff === 0) {
    if (repsDiff > 0) {
      return {
        status: 'improved',
        headline: `${setPrefix}+${repsDiff} Reps at ${currW} kg`,
        detail: `Last time you did ${prevR} reps. Today you hit ${currR} reps at ${currW} kg!`,
        prevWeight: prevW,
        prevReps: prevR,
        currWeight: currW,
        currReps: currR,
        prevSetsCount: previousSession.sets.length,
        currSetsCount: validCurr.length,
        weightDiff,
        repsDiff,
        shouldShowReminder: false,
      };
    }
    if (repsDiff === 0) {
      return {
        status: 'matched',
        headline: `${setPrefix}Matched ${currW} kg × ${currR} reps`,
        detail: `Matched previous benchmark (${prevW} kg × ${prevR}). Add 1 rep or 2.5 kg next time.`,
        prevWeight: prevW,
        prevReps: prevR,
        currWeight: currW,
        currReps: currR,
        prevSetsCount: previousSession.sets.length,
        currSetsCount: validCurr.length,
        weightDiff,
        repsDiff,
        shouldShowReminder: false,
      };
    }
    // Fewer reps at same weight
    const gap = Math.abs(repsDiff);
    const meetsMin = gap >= minComparisonReps;
    return {
      status: 'needs_improvement',
      headline: `${setPrefix}Beat ${prevR} Reps Next Time`,
      detail: `Last time you did ${prevR} reps at ${prevW} kg. Today you did ${currR}. Try to beat your previous performance next time!`,
      prevWeight: prevW,
      prevReps: prevR,
      currWeight: currW,
      currReps: currR,
      prevSetsCount: previousSession.sets.length,
      currSetsCount: validCurr.length,
      weightDiff,
      repsDiff,
      shouldShowReminder: meetsMin,
    };
  }

  // Rule 3: Lighter weight (weightDiff < 0)
  if (repsDiff > 0) {
    return {
      status: 'matched',
      headline: `${setPrefix}Higher Reps (${currR}) at Lighter Load (${currW} kg)`,
      detail: `Previous top set was ${prevW} kg × ${prevR}. Today: ${currW} kg × ${currR} (volume/technique focus).`,
      prevWeight: prevW,
      prevReps: prevR,
      currWeight: currW,
      currReps: currR,
      prevSetsCount: previousSession.sets.length,
      currSetsCount: validCurr.length,
      weightDiff,
      repsDiff,
      shouldShowReminder: false,
    };
  }

  return {
    status: 'needs_improvement',
    headline: `${setPrefix}Below Previous Load (${prevW} kg × ${prevR})`,
    detail: `Previous: ${prevW} kg × ${prevR}. Today: ${currW} kg × ${currR}. Aim to match ${prevW} kg × ${prevR} next session.`,
    prevWeight: prevW,
    prevReps: prevR,
    currWeight: currW,
    currReps: currR,
    prevSetsCount: previousSession.sets.length,
    currSetsCount: validCurr.length,
    weightDiff,
    repsDiff,
    shouldShowReminder: true,
  };
}
