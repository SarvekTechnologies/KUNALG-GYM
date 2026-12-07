import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { hydrateSession, uid } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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

    const { exercise_id, initialSets } = await req.json();
    const { data: validEx } = await sb
      .from('exercises')
      .select('id')
      .eq('id', exercise_id)
      .eq('user_id', userId)
      .maybeSingle();
    if (!validEx) return jsonError('Exercise not found', 404);

    const { data: maxRows } = await sb
      .from('session_exercises')
      .select('sort_order')
      .eq('session_id', id)
      .order('sort_order', { ascending: false })
      .limit(1);

    const maxOrd = maxRows?.[0]?.sort_order ?? -1;
    const seId = uid('se');
    const setsCount = Number.isFinite(Number(initialSets))
      ? Math.max(1, Math.min(10, Number(initialSets)))
      : 3;

    await sb.from('session_exercises').insert({
      id: seId,
      session_id: id,
      exercise_id,
      sort_order: maxOrd + 1,
      notes: '',
    });

    const setsRows = Array.from({ length: setsCount }, (_, idx) => ({
      id: uid('set'),
      session_exercise_id: seId,
      set_number: idx + 1,
      weight: null,
      reps: null,
      completed: false,
      is_pr: false,
      notes: '',
    }));
    await sb.from('exercise_sets').insert(setsRows);

    return NextResponse.json(await hydrateSession(userId, sess), { status: 201 });
  });
}
