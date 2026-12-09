import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { normalizeSet, reconcileCorruptedPersonalRecords } from '@/lib/gym-repo';
import { estimateOneRepMax } from '@/lib/performance';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ exerciseId: string }> }
) {
  return withAuth(req, async (userId) => {
    const { exerciseId } = await context.params;
    const sb = getSupabaseAdmin();

    const { data: exercise } = await sb
      .from('exercises')
      .select('*')
      .eq('id', exerciseId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!exercise) {
      return jsonError('Exercise not found', 404);
    }

    await reconcileCorruptedPersonalRecords(userId);

    const { data: seRows, error: seErr } = await sb
      .from('session_exercises')
      .select(
        `
        id, notes,
        workout_sessions!inner (
          id, session_date, workout_day_name, completed_at, user_id, status
        )
      `
      )
      .eq('exercise_id', exercise.id)
      .eq('workout_sessions.user_id', userId)
      .eq('workout_sessions.status', 'completed');

    if (seErr) throw seErr;

    const sortedRows = [...(seRows || [])].sort((a: any, b: any) => {
      const wa = a.workout_sessions;
      const wb = b.workout_sessions;
      if (wa.session_date !== wb.session_date) return wa.session_date.localeCompare(wb.session_date);
      return String(wa.completed_at || '').localeCompare(String(wb.completed_at || ''));
    });

    const seIds = sortedRows.map((r: any) => r.id);
    const { data: setRows } =
      seIds.length > 0
        ? await sb
            .from('exercise_sets')
            .select('session_exercise_id, set_number, weight, reps, is_pr')
            .in('session_exercise_id', seIds)
            .order('set_number', { ascending: true })
        : { data: [] };

    const setsBySe = new Map<string, any[]>();
    for (const st of setRows || []) {
      const list = setsBySe.get(st.session_exercise_id) || [];
      list.push(normalizeSet(st));
      setsBySe.set(st.session_exercise_id, list);
    }

    const historyPoints = sortedRows.map((s: any) => {
      const ws = s.workout_sessions;
      const sets = setsBySe.get(s.id) || [];

      let maxWeight = 0;
      let totalReps = 0;
      let maxReps = 0;
      let totalVolume = 0;
      let best1RM = 0;

      for (const st of sets) {
        const w = st.weight ?? 0;
        const r = st.reps ?? 0;
        if (r > 0) {
          if (w > maxWeight) maxWeight = w;
          if (r > maxReps) maxReps = r;
          totalReps += r;
          totalVolume += w * r;
          const est = estimateOneRepMax(w, r);
          if (est > best1RM) best1RM = est;
        }
      }

      return {
        sessionId: ws.id,
        date: ws.session_date,
        workoutDayName: ws.workout_day_name,
        maxWeight,
        totalReps,
        maxReps,
        totalSets: sets.length,
        totalVolume: Math.round(totalVolume * 10) / 10,
        estimated1RM: Math.round(best1RM * 10) / 10,
        sets,
        notes: s.notes || '',
      };
    });

    const { data: pr } = await sb
      .from('personal_records')
      .select('*')
      .eq('user_id', userId)
      .eq('exercise_id', exercise.id)
      .maybeSingle();

    return NextResponse.json({
      exercise,
      personalRecord: pr || null,
      historyPoints,
    });
  });
}
