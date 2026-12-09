import { NextResponse, type NextRequest } from 'next/server';
import { withAuth } from '@/lib/api-handler';
import { normalizeSet, reconcileCorruptedPersonalRecords } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    await reconcileCorruptedPersonalRecords(userId);
    const sb = getSupabaseAdmin();
    const sp = req.nextUrl.searchParams;
    const exerciseId = sp.get('exerciseId');
    const workoutDayName = sp.get('workoutDayName');
    const category = sp.get('category');
    const startDate = sp.get('startDate');
    const endDate = sp.get('endDate');
    const search = sp.get('search');

    let query = sb
      .from('workout_sessions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'completed')
      .order('session_date', { ascending: false })
      .order('completed_at', { ascending: false })
      .order('started_at', { ascending: false });

    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      query = query.gte('session_date', startDate);
    }
    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      query = query.lte('session_date', endDate);
    }
    if (workoutDayName && workoutDayName.trim()) {
      query = query.ilike('workout_day_name', `%${workoutDayName.trim()}%`);
    }
    if (category && category.trim() && category !== 'all') {
      query = query.ilike('category', category.trim());
    }

    const { data: sessions, error } = await query;
    if (error) throw error;

    const sessionList = sessions || [];
    if (sessionList.length === 0) {
      return NextResponse.json([]);
    }

    const sessionIds = sessionList.map((s) => s.id);
    const { data: seRows, error: seErr } = await sb
      .from('session_exercises')
      .select(
        `
        id, session_id, exercise_id, sort_order, notes,
        exercises!inner (
          name, category, muscle_group, image_url
        )
      `
      )
      .in('session_id', sessionIds)
      .order('sort_order', { ascending: true });
    if (seErr) throw seErr;

    const seIds = (seRows || []).map((se: any) => se.id);
    const { data: setRows, error: setErr } =
      seIds.length > 0
        ? await sb
            .from('exercise_sets')
            .select('id, session_exercise_id, set_number, weight, reps, completed, is_pr, notes')
            .in('session_exercise_id', seIds)
            .order('set_number', { ascending: true })
        : { data: [], error: null };
    if (setErr) throw setErr;

    const setsBySe = new Map<string, any[]>();
    for (const st of setRows || []) {
      const list = setsBySe.get(st.session_exercise_id) || [];
      list.push(normalizeSet(st));
      setsBySe.set(st.session_exercise_id, list);
    }

    const sesBySess = new Map<string, any[]>();
    for (const se of (seRows || []) as any[]) {
      const list = sesBySess.get(se.session_id) || [];
      list.push({
        id: se.id,
        session_id: se.session_id,
        exercise_id: se.exercise_id,
        sort_order: se.sort_order,
        notes: se.notes || '',
        exercise_name: se.exercises.name,
        exercise_category: se.exercises.category,
        muscle_group: se.exercises.muscle_group,
        image_url: se.exercises.image_url,
        sets: setsBySe.get(se.id) || [],
      });
      sesBySess.set(se.session_id, list);
    }

    const q = search?.trim().toLowerCase() || '';
    const hydrated = sessionList
      .map((s) => {
        const exercises = (sesBySess.get(s.id) || []).filter((ex) => {
          if (exerciseId && exerciseId !== 'all' && ex.exercise_id !== exerciseId) {
            return false;
          }
          if (q) {
            return (
              ex.exercise_name.toLowerCase().includes(q) ||
              s.workout_day_name.toLowerCase().includes(q) ||
              ex.muscle_group.toLowerCase().includes(q)
            );
          }
          return true;
        });

        return {
          ...s,
          exercises,
        };
      })
      .filter((s) => s.exercises.length > 0 || (!exerciseId && !q));

    return NextResponse.json(hydrated);
  });
}
