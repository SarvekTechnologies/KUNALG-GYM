import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { normalizeSet, uid } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(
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

    const { data: maxRows } = await sb
      .from('exercise_sets')
      .select('set_number')
      .eq('session_exercise_id', seId)
      .order('set_number', { ascending: false })
      .limit(1);

    const maxSet = maxRows?.[0]?.set_number ?? 0;
    const { data: created, error } = await sb
      .from('exercise_sets')
      .insert({
        id: uid('set'),
        session_exercise_id: seId,
        set_number: maxSet + 1,
        weight: null,
        reps: null,
        completed: false,
        is_pr: false,
        notes: '',
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(normalizeSet(created), { status: 201 });
  });
}
