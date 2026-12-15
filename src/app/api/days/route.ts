import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  MAX_QUICK_ROUTINES,
  normalizeRoutineExerciseTarget,
  saveUserRoutineMeta,
  uid,
} from '@/lib/gym-repo';
import { getSupabaseAdmin, runDbTransaction } from '@/lib/supabase-server';
import type { RoutineExerciseTarget } from '@/types';

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const body = await req.json().catch(() => ({}));
    const {
      split_id,
      name,
      category,
      notes,
      estimated_duration_minutes,
      exercises,
    } = body || {};

    if (typeof name !== 'string' || !name.trim()) {
      return jsonError('Workout day / routine name is required', 400);
    }

    const sb = getSupabaseAdmin();
    if (split_id) {
      const { data: sp } = await sb
        .from('workout_splits')
        .select('id')
        .eq('id', split_id)
        .eq('user_id', userId)
        .maybeSingle();
      if (!sp) return jsonError('Target split not found', 404);
    } else {
      // Enforce quick daily routine template limit (up to 10 standalone routines)
      const { data: allUserDays } = await sb
        .from('workout_days')
        .select('id, split_id')
        .eq('user_id', userId);
      const standaloneCount = (allUserDays || []).filter((d: any) => !d.split_id).length;
      if (standaloneCount >= MAX_QUICK_ROUTINES) {
        return jsonError(
          `Maximum of ${MAX_QUICK_ROUTINES} quick daily routines reached. Delete or edit an existing routine first.`,
          400
        );
      }
    }

    const estMins =
      estimated_duration_minutes !== undefined &&
      estimated_duration_minutes !== null &&
      estimated_duration_minutes !== '' &&
      Number.isFinite(Number(estimated_duration_minutes)) &&
      Number(estimated_duration_minutes) > 0
        ? Math.min(600, Math.round(Number(estimated_duration_minutes)))
        : null;

    const requestedExercises = Array.isArray(exercises) ? exercises : [];
    const requestedIds = Array.from(
      new Set<string>(
        requestedExercises
          .map((item: any) => (typeof item === 'string' ? item : item?.exercise_id))
          .filter((eid: unknown): eid is string => typeof eid === 'string' && Boolean(eid))
      )
    );

    const validExSet = new Set<string>();
    if (requestedIds.length > 0) {
      const { data: validRows } = await sb
        .from('exercises')
        .select('id')
        .eq('user_id', userId)
        .in('id', requestedIds);
      for (const r of validRows || []) validExSet.add(r.id);
    }

    const created = await runDbTransaction(userId, async () => {
      const { data: maxRows } = await sb
        .from('workout_days')
        .select('sort_order')
        .eq('user_id', userId)
        .order('sort_order', { ascending: false })
        .limit(1);

      const maxOrder = maxRows?.[0]?.sort_order ?? -1;
      const id = uid('day');

      const { data: dayRow, error } = await sb
        .from('workout_days')
        .insert({
          id,
          user_id: userId,
          split_id: split_id || null,
          name: name.trim().slice(0, 80),
          category: typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : 'Strength',
          sort_order: maxOrder + 1,
          notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : '',
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) throw error;

      const metaExercises: Record<string, RoutineExerciseTarget> = {};
      const wdeRows: any[] = [];
      const seenEx = new Set<string>();

      for (const item of requestedExercises) {
        const exId = typeof item === 'string' ? item : item?.exercise_id;
        if (typeof exId !== 'string' || !validExSet.has(exId) || seenEx.has(exId)) continue;
        seenEx.add(exId);
        const normalized = normalizeRoutineExerciseTarget(typeof item === 'object' ? item : {});
        metaExercises[exId] = normalized;
        wdeRows.push({
          id: uid('wde'),
          workout_day_id: id,
          exercise_id: exId,
          sort_order: wdeRows.length,
          target_sets: normalized.target_sets,
          notes: normalized.notes,
        });
      }

      if (wdeRows.length > 0) {
        const { error: wdeErr } = await sb.from('workout_day_exercises').insert(wdeRows);
        if (wdeErr) throw wdeErr;
      }

      if (estMins !== null || Object.keys(metaExercises).length > 0) {
        await saveUserRoutineMeta(sb, userId, id, {
          estimated_duration_minutes: estMins,
          exercises: metaExercises,
        });
      }

      return dayRow;
    });

    return NextResponse.json(
      { ...created, estimated_duration_minutes: estMins },
      { status: 201 }
    );
  });
}
