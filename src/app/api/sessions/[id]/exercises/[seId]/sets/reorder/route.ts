import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string; seId: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id, seId } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: se } = await sb
      .from('session_exercises')
      .select('id, workout_sessions!inner(id, user_id, status)')
      .eq('id', seId)
      .eq('workout_sessions.id', id)
      .eq('workout_sessions.user_id', userId)
      .eq('workout_sessions.status', 'in_progress')
      .maybeSingle();

    if (!se) return jsonError('Session exercise not found', 404);

    const { orderedSetIds } = await req.json();
    if (!Array.isArray(orderedSetIds)) {
      return jsonError('orderedSetIds array required', 400);
    }

    await Promise.all(
      orderedSetIds.map((setId: string, idx: number) =>
        sb
          .from('exercise_sets')
          .update({ set_number: idx + 1 })
          .eq('id', setId)
          .eq('session_exercise_id', seId)
      )
    );
    return NextResponse.json({ ok: true });
  });
}
