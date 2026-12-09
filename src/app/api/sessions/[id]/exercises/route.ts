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

    const { exercise_id, exercise_ids, initialSets } = await req.json();
    const requestedIds: string[] = Array.isArray(exercise_ids)
      ? Array.from(new Set(exercise_ids.filter((x: unknown): x is string => typeof x === 'string' && Boolean(x))))
      : typeof exercise_id === 'string' && exercise_id
        ? [exercise_id]
        : [];

    if (requestedIds.length === 0) return jsonError('Exercise ID required', 400);

    const { data: validExercises } = await sb
      .from('exercises')
      .select('id')
      .eq('user_id', userId)
      .in('id', requestedIds);
    const validSet = new Set((validExercises || []).map((v: any) => v.id));
    const filteredIds = requestedIds.filter((eid) => validSet.has(eid));
    if (filteredIds.length === 0) return jsonError('Exercise not found', 404);

    const { data: existingSessionExercises } = await sb
      .from('session_exercises')
      .select('exercise_id, sort_order')
      .eq('session_id', id)
      .order('sort_order', { ascending: false });

    const alreadyInSession = new Set((existingSessionExercises || []).map((r: any) => r.exercise_id));
    let nextOrd = (existingSessionExercises?.[0]?.sort_order ?? -1) + 1;
    const setsCount = Number.isFinite(Number(initialSets))
      ? Math.max(1, Math.min(10, Number(initialSets)))
      : 3;

    const seRows: any[] = [];
    const setsRows: any[] = [];

    for (const eid of filteredIds) {
      // Allow explicit single-exercise re-add, skip duplicates on batch sync
      if (Array.isArray(exercise_ids) && alreadyInSession.has(eid)) continue;
      const seId = uid('se');
      seRows.push({
        id: seId,
        session_id: id,
        exercise_id: eid,
        sort_order: nextOrd++,
        notes: '',
      });
      for (let idx = 0; idx < setsCount; idx++) {
        setsRows.push({
          id: uid('set'),
          session_exercise_id: seId,
          set_number: idx + 1,
          weight: null,
          reps: null,
          completed: false,
          is_pr: false,
          notes: '',
        });
      }
    }

    if (seRows.length > 0) await sb.from('session_exercises').insert(seRows);
    if (setsRows.length > 0) await sb.from('exercise_sets').insert(setsRows);

    return NextResponse.json(await hydrateSession(userId, sess), { status: 201 });
  });
}
