import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: sess } = await sb
      .from('workout_sessions')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .eq('status', 'in_progress')
      .maybeSingle();

    if (!sess) return jsonError('Active session not found', 404);

    const { workout_day_name, notes, duration_seconds } = await req.json();
    const { error } = await sb
      .from('workout_sessions')
      .update({
        workout_day_name:
          typeof workout_day_name === 'string' && workout_day_name.trim()
            ? workout_day_name.trim().slice(0, 80)
            : sess.workout_day_name,
        notes: typeof notes === 'string' ? notes.slice(0, 1000) : sess.notes,
        duration_seconds:
          typeof duration_seconds === 'number' && duration_seconds >= 0
            ? Math.round(duration_seconds)
            : sess.duration_seconds,
      })
      .eq('id', id);

    if (error) throw error;
    return NextResponse.json({ ok: true });
  });
}
