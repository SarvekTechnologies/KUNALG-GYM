import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  invalidatePrReconcileCache,
  recalculatePersonalRecordForExercise,
  uid,
} from '@/lib/gym-repo';
import { getSupabaseAdmin, runDbTransaction } from '@/lib/supabase-server';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();

    const { data: sess } = await sb
      .from('workout_sessions')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .eq('status', 'completed')
      .maybeSingle();

    if (!sess) {
      return jsonError('Historical session not found', 404);
    }

    const body = await req.json().catch(() => ({}));
    const {
      workout_day_name,
      session_date,
      duration_seconds,
      notes,
      setsUpdates,
      deletedSetIds,
      addedSets,
    } = body || {};

    const nextDuration =
      typeof duration_seconds === 'number' && Number.isFinite(duration_seconds) && duration_seconds >= 0
        ? Math.round(duration_seconds)
        : sess.duration_seconds;

    await runDbTransaction(userId, async () => {
      const { error: updErr } = await sb
        .from('workout_sessions')
        .update({
          workout_day_name:
            typeof workout_day_name === 'string' && workout_day_name.trim()
              ? workout_day_name.trim().slice(0, 80)
              : sess.workout_day_name,
          session_date:
            typeof session_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(session_date)
              ? session_date
              : sess.session_date,
          duration_seconds: nextDuration,
          notes: typeof notes === 'string' ? notes.slice(0, 1000) : sess.notes,
        })
        .eq('id', sess.id)
        .eq('user_id', userId);
      if (updErr) throw updErr;

      const { data: seRows } = await sb
        .from('session_exercises')
        .select('id, exercise_id')
        .eq('session_id', sess.id);
      const validSeIds = new Set((seRows || []).map((r) => r.id));

      if (Array.isArray(deletedSetIds)) {
        for (const setId of deletedSetIds) {
          if (typeof setId !== 'string') continue;
          const { data: setRow } = await sb
            .from('exercise_sets')
            .select('id, session_exercise_id')
            .eq('id', setId)
            .maybeSingle();
          if (setRow && validSeIds.has(setRow.session_exercise_id)) {
            await sb.from('exercise_sets').delete().eq('id', setId);
          }
        }
      }

      if (Array.isArray(setsUpdates)) {
        for (const su of setsUpdates) {
          if (!su || typeof su.id !== 'string') continue;
          const { data: setRow } = await sb
            .from('exercise_sets')
            .select('id, session_exercise_id')
            .eq('id', su.id)
            .maybeSingle();
          if (!setRow || !validSeIds.has(setRow.session_exercise_id)) continue;

          const w = su.weight === null || su.weight === '' ? null : Number(su.weight);
          const r = su.reps === null || su.reps === '' ? null : Number(su.reps);
          if (w !== null && (!Number.isFinite(w) || w < 0 || w > 2000)) continue;
          if (r !== null && (!Number.isFinite(r) || r < 0 || r > 1000)) continue;

          await sb
            .from('exercise_sets')
            .update({
              weight: w !== null ? Math.round(w * 100) / 100 : null,
              reps: r !== null ? Math.round(r) : null,
            })
            .eq('id', su.id);
        }
      }

      if (Array.isArray(addedSets)) {
        for (const addItem of addedSets) {
          if (!addItem || typeof addItem.sessionExerciseId !== 'string') continue;
          if (!validSeIds.has(addItem.sessionExerciseId)) continue;
          const w = addItem.weight === null || addItem.weight === '' ? null : Number(addItem.weight);
          const r = addItem.reps === null || addItem.reps === '' ? null : Number(addItem.reps);
          if (w === null && r === null) continue;
          if (w !== null && (!Number.isFinite(w) || w < 0 || w > 2000)) continue;
          if (r !== null && (!Number.isFinite(r) || r < 0 || r > 1000)) continue;

          await sb.from('exercise_sets').insert({
            id: uid('set'),
            session_exercise_id: addItem.sessionExerciseId,
            set_number: 999,
            weight: w !== null ? Math.round(w * 100) / 100 : null,
            reps: r !== null ? Math.round(r) : null,
            completed: true,
            is_pr: false,
            notes: '',
          });
        }
      }

      // Renumber remaining sets sequentially and remove empty session exercises
      for (const se of seRows || []) {
        const { data: remSets } = await sb
          .from('exercise_sets')
          .select('id')
          .eq('session_exercise_id', se.id)
          .order('set_number', { ascending: true });
        if (!remSets || remSets.length === 0) {
          await sb.from('session_exercises').delete().eq('id', se.id);
        } else {
          await Promise.all(
            remSets.map((s: any, idx: number) =>
              sb.from('exercise_sets').update({ set_number: idx + 1 }).eq('id', s.id)
            )
          );
        }
      }

      const distinctExIds = Array.from(
        new Set<string>((seRows || []).map((r: any) => r.exercise_id)),
      );
      for (const exId of distinctExIds) {
        await recalculatePersonalRecordForExercise(userId, exId);
      }
      invalidatePrReconcileCache(userId);
    });

    return NextResponse.json({ updated: true });
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();

    const { data: sess } = await sb
      .from('workout_sessions')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .eq('status', 'completed')
      .maybeSingle();

    if (!sess) {
      return jsonError('Historical session not found', 404);
    }

    await runDbTransaction(userId, async () => {
      const { data: seRows } = await sb
        .from('session_exercises')
        .select('exercise_id')
        .eq('session_id', id);
      const distinctExIds = Array.from(
        new Set<string>((seRows || []).map((r: any) => r.exercise_id)),
      );

      const { error: delErr } = await sb
        .from('workout_sessions')
        .delete()
        .eq('id', id)
        .eq('user_id', userId);
      if (delErr) throw delErr;

      for (const exId of distinctExIds) {
        await recalculatePersonalRecordForExercise(userId, exId);
      }
      invalidatePrReconcileCache(userId);
    });

    return NextResponse.json({ deleted: true });
  });
}
