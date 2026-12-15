import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  getLatestCompletedExercisePerformanceMap,
  reconcileCorruptedPersonalRecords,
  sanitizeImageUrl,
  uid,
} from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    await reconcileCorruptedPersonalRecords(userId);
    const sb = getSupabaseAdmin();
    const [{ data: exercises, error }, { data: prs }, { data: dayLinks }, { data: completedSessions }] =
      await Promise.all([
        sb.from('exercises').select('*').eq('user_id', userId).order('name', { ascending: true }),
        sb.from('personal_records').select('*').eq('user_id', userId),
        sb
          .from('workout_day_exercises')
          .select('exercise_id, workout_days!inner(id, name, user_id)')
          .eq('workout_days.user_id', userId),
        sb
          .from('session_exercises')
          .select('exercise_id, session_id, workout_sessions!inner(user_id, status)')
          .eq('workout_sessions.user_id', userId)
          .eq('workout_sessions.status', 'completed'),
      ]);

    if (error) throw error;

    const prMap = new Map((prs || []).map((p: any) => [p.exercise_id, p]));
    const latestMap = await getLatestCompletedExercisePerformanceMap(
      userId,
      (exercises || []).map((ex: any) => ex.id)
    );

    const enriched = (exercises || []).map((ex: any) => {
      const latestSession = latestMap.get(ex.id) || null;
      const templateDays = (dayLinks || [])
        .filter((l: any) => l.exercise_id === ex.id)
        .map((l: any) => ({ id: l.workout_days.id, name: l.workout_days.name }));
      const distinctSessions = new Set(
        (completedSessions || [])
          .filter((s: any) => s.exercise_id === ex.id)
          .map((s: any) => s.session_id)
      );

      return {
        ...ex,
        latestSession,
        personalRecord: prMap.get(ex.id) || null,
        templateDays,
        completedSessionsCount: distinctSessions.size,
      };
    });

    return NextResponse.json(enriched);
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const { name, category, muscle_group, image_url, notes } = await req.json();
    if (typeof name !== 'string' || !name.trim()) {
      return jsonError('Exercise name is required', 400);
    }
    const id = uid('ex');
    const now = new Date().toISOString();
    const safeImg =
      sanitizeImageUrl(image_url) || '/images/workout_strength_bench_1796577769543.jpg';

    const sb = getSupabaseAdmin();
    const { data: created, error } = await sb
      .from('exercises')
      .insert({
        id,
        user_id: userId,
        name: name.trim().slice(0, 100),
        category: typeof category === 'string' && category.trim() ? category.trim().slice(0, 50) : 'Barbell',
        muscle_group:
          typeof muscle_group === 'string' && muscle_group.trim() ? muscle_group.trim().slice(0, 50) : 'Chest',
        image_url: safeImg,
        notes: typeof notes === 'string' ? notes.trim().slice(0, 500) : '',
        created_at: now,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json(
      { ...created, latestSession: null, personalRecord: null, templateDays: [], completedSessionsCount: 0 },
      { status: 201 }
    );
  });
}
