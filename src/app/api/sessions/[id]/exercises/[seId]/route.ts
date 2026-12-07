import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(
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

    const { notes } = await req.json();
    if (typeof notes === 'string') {
      await sb.from('session_exercises').update({ notes: notes.slice(0, 500) }).eq('id', seId);
    }
    return NextResponse.json({ ok: true });
  });
}

export async function DELETE(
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

    await sb.from('session_exercises').delete().eq('id', seId);
    return NextResponse.json({ deleted: true });
  });
}
