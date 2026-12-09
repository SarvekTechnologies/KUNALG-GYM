import { NextResponse, type NextRequest } from 'next/server';
import { withAuth } from '@/lib/api-handler';
import { hydrateSession, reconcileCorruptedPersonalRecords } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    await reconcileCorruptedPersonalRecords(userId);
    const sb = getSupabaseAdmin();

    const [{ data: prRows, error: prErr }, { data: completedSessions, error: csErr }] = await Promise.all([
      sb
        .from('personal_records')
        .select(
          `
          *,
          exercises!inner (
            name, muscle_group, category, image_url
          )
        `
        )
        .eq('user_id', userId)
        .order('achieved_at', { ascending: false }),
      sb
        .from('workout_sessions')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .order('session_date', { ascending: false })
        .order('completed_at', { ascending: false }),
    ]);

    if (prErr) throw prErr;
    if (csErr) throw csErr;

    const personalRecords = (prRows || []).map((row: any) => ({
      id: row.id,
      user_id: row.user_id,
      exercise_id: row.exercise_id,
      session_id: row.session_id,
      max_weight: row.max_weight,
      reps_at_max_weight: row.reps_at_max_weight,
      max_reps: row.max_reps,
      estimated_1rm: row.estimated_1rm,
      achieved_at: row.achieved_at,
      exercise_name: row.exercises.name,
      muscle_group: row.exercises.muscle_group,
      category: row.exercises.category,
      image_url: row.exercises.image_url,
    }));

    const sessions = completedSessions || [];
    const freqMap = new Map<string, { session_date: string; sessions_count: number; total_duration: number }>();
    for (const s of sessions) {
      const existing = freqMap.get(s.session_date) || {
        session_date: s.session_date,
        sessions_count: 0,
        total_duration: 0,
      };
      existing.sessions_count += 1;
      existing.total_duration += s.duration_seconds || 0;
      freqMap.set(s.session_date, existing);
    }

    const weeklyFrequency = Array.from(freqMap.values()).sort((a, b) =>
      a.session_date.localeCompare(b.session_date)
    );

    const lastWorkout = sessions[0] ? await hydrateSession(userId, sessions[0]) : null;

    return NextResponse.json({
      personalRecords,
      totalSessions: sessions.length,
      weeklyFrequency,
      lastWorkout,
    });
  });
}
