import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  getUserRoutineMetaMap,
  normalizeRoutineExerciseTarget,
  saveUserRoutineMeta,
  uid,
} from '@/lib/gym-repo';
import { getSupabaseAdmin, runDbTransaction } from '@/lib/supabase-server';
import type { RoutineExerciseTarget } from '@/types';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: existing, error } = await sb
      .from('workout_days')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!existing) return jsonError('Workout day not found', 404);

    const body = await req.json().catch(() => ({}));
    const { name, category, notes, sort_order, estimated_duration_minutes, exercises } = body || {};

    const validExSet = new Set<string>();
    const requestedExercises = Array.isArray(exercises) ? exercises : null;
    if (requestedExercises && requestedExercises.length > 0) {
      const ids = Array.from(
        new Set<string>(
          requestedExercises
            .map((item: any) => (typeof item === 'string' ? item : item?.exercise_id))
            .filter((eid: unknown): eid is string => typeof eid === 'string' && Boolean(eid))
        )
      );
      if (ids.length > 0) {
        const { data: validRows } = await sb
          .from('exercises')
          .select('id')
          .eq('user_id', userId)
          .in('id', ids);
        for (const r of validRows || []) validExSet.add(r.id);
      }
    }

    const updated = await runDbTransaction(userId, async () => {
      const { data: updDay, error: uErr } = await sb
        .from('workout_days')
        .update({
          name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : existing.name,
          category:
            typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : existing.category,
          notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : existing.notes,
          sort_order: typeof sort_order === 'number' ? sort_order : existing.sort_order,
        })
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .single();

      if (uErr) throw uErr;

      const metaMap = await getUserRoutineMetaMap(sb, userId);
      const currentMeta = metaMap[id] || { estimated_duration_minutes: null, exercises: {} };

      let nextEstDuration = currentMeta.estimated_duration_minutes;
      if (estimated_duration_minutes !== undefined) {
        if (
          estimated_duration_minutes === null ||
          estimated_duration_minutes === '' ||
          !Number.isFinite(Number(estimated_duration_minutes)) ||
          Number(estimated_duration_minutes) <= 0
        ) {
          nextEstDuration = null;
        } else {
          nextEstDuration = Math.min(600, Math.round(Number(estimated_duration_minutes)));
        }
      }

      let nextMetaExercises = { ...currentMeta.exercises };

      if (requestedExercises !== null) {
        await sb.from('workout_day_exercises').delete().eq('workout_day_id', id);

        nextMetaExercises = {};
        const wdeRows: any[] = [];
        const seen = new Set<string>();
        for (const item of requestedExercises) {
          const exId = typeof item === 'string' ? item : item?.exercise_id;
          if (typeof exId !== 'string' || !validExSet.has(exId) || seen.has(exId)) continue;
          seen.add(exId);
          const target: RoutineExerciseTarget = normalizeRoutineExerciseTarget(
            typeof item === 'object' ? item : {}
          );
          nextMetaExercises[exId] = target;
          wdeRows.push({
            id: uid('wde'),
            workout_day_id: id,
            exercise_id: exId,
            sort_order: wdeRows.length,
            target_sets: target.target_sets,
            notes: target.notes,
          });
        }
        if (wdeRows.length > 0) {
          const { error: insErr } = await sb.from('workout_day_exercises').insert(wdeRows);
          if (insErr) throw insErr;
        }
      }

      if (estimated_duration_minutes !== undefined || requestedExercises !== null) {
        await saveUserRoutineMeta(sb, userId, id, {
          estimated_duration_minutes: nextEstDuration,
          exercises: nextMetaExercises,
        });
      }

      return { ...updDay, estimated_duration_minutes: nextEstDuration };
    });

    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    await runDbTransaction(userId, async () => {
      const { error } = await sb.from('workout_days').delete().eq('id', id).eq('user_id', userId);
      if (error) throw error;
      await saveUserRoutineMeta(sb, userId, id, null);
    });
    return NextResponse.json({ deleted: true });
  });
}
