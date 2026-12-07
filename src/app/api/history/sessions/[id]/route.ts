import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { recalculatePersonalRecordForExercise } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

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
    const { workout_day_name, session_date, notes, setsUpdates } = body || {};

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
        if (w !== null && (!Number.isFinite(w) || w < 0)) continue;
        if (r !== null && (!Number.isFinite(r) || r < 0)) continue;

        await sb
          .from('exercise_sets')
          .update({
            weight: w !== null ? Math.round(w * 100) / 100 : null,
            reps: r !== null ? Math.round(r) : null,
          })
          .eq('id', su.id);
      }
    }

    const distinctExIds = Array.from(
      new Set<string>((seRows || []).map((r: any) => r.exercise_id)),
    );
    for (const exId of distinctExIds) {
      await recalculatePersonalRecordForExercise(userId, exId);
    }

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

    return NextResponse.json({ deleted: true });
  });
}
