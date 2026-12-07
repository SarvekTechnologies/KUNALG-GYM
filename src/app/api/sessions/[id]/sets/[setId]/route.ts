import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { normalizeSet } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; setId: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id, setId } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: setRow } = await sb
      .from('exercise_sets')
      .select('*, session_exercises!inner(id, workout_sessions!inner(id, user_id, status))')
      .eq('id', setId)
      .eq('session_exercises.workout_sessions.id', id)
      .eq('session_exercises.workout_sessions.user_id', userId)
      .eq('session_exercises.workout_sessions.status', 'in_progress')
      .maybeSingle();

    if (!setRow) return jsonError('Set not found', 404);

    const b = await req.json();
    let nextWeight = setRow.weight;
    if ('weight' in b) {
      if (b.weight === null || b.weight === '') {
        nextWeight = null;
      } else {
        const w = Number(b.weight);
        if (!Number.isFinite(w) || w < 0 || w > 2000) {
          return jsonError('Invalid weight value', 400);
        }
        nextWeight = Math.round(w * 100) / 100;
      }
    }

    let nextReps = setRow.reps;
    if ('reps' in b) {
      if (b.reps === null || b.reps === '') {
        nextReps = null;
      } else {
        const r = Number(b.reps);
        if (!Number.isFinite(r) || r < 0 || r > 1000) {
          return jsonError('Invalid rep count', 400);
        }
        nextReps = Math.round(r);
      }
    }

    const nextCompleted = typeof b.completed === 'boolean' ? b.completed : Boolean(setRow.completed);
    const nextNotes = typeof b.notes === 'string' ? b.notes.slice(0, 200) : setRow.notes;

    const { data: updated, error } = await sb
      .from('exercise_sets')
      .update({
        weight: nextWeight,
        reps: nextReps,
        completed: nextCompleted,
        notes: nextNotes,
      })
      .eq('id', setId)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(normalizeSet(updated));
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; setId: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id, setId } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: setRow } = await sb
      .from('exercise_sets')
      .select('id, session_exercise_id, session_exercises!inner(id, workout_sessions!inner(id, user_id, status))')
      .eq('id', setId)
      .eq('session_exercises.workout_sessions.id', id)
      .eq('session_exercises.workout_sessions.user_id', userId)
      .eq('session_exercises.workout_sessions.status', 'in_progress')
      .maybeSingle();

    if (!setRow) return jsonError('Set not found', 404);

    await sb.from('exercise_sets').delete().eq('id', setId);

    const { data: remaining } = await sb
      .from('exercise_sets')
      .select('id')
      .eq('session_exercise_id', setRow.session_exercise_id)
      .order('set_number', { ascending: true });

    await Promise.all(
      (remaining || []).map((r: any, idx: number) =>
        sb.from('exercise_sets').update({ set_number: idx + 1 }).eq('id', r.id)
      )
    );

    return NextResponse.json({ deleted: true });
  });
}
