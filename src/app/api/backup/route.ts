import { NextResponse, type NextRequest } from 'next/server';
import { withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();

    const [
      { data: user },
      { data: settings },
      { data: exercises },
      { data: splits },
      { data: days },
      { data: sessions },
      { data: personalRecords },
      { data: schedules },
      { data: attendance },
      { data: nutrition },
      { data: waterLogs },
    ] = await Promise.all([
      sb.from('users').select('id, name, email, avatar_url, created_at').eq('id', userId).maybeSingle(),
      sb.from('user_settings').select('*').eq('user_id', userId).maybeSingle(),
      sb.from('exercises').select('*').eq('user_id', userId),
      sb.from('workout_splits').select('*').eq('user_id', userId),
      sb.from('workout_days').select('*').eq('user_id', userId),
      sb.from('workout_sessions').select('*').eq('user_id', userId),
      sb.from('personal_records').select('*').eq('user_id', userId),
      sb.from('workout_schedules').select('*').eq('user_id', userId),
      sb.from('attendance_records').select('*').eq('user_id', userId),
      sb.from('nutrition_entries').select('*').eq('user_id', userId),
      sb.from('water_logs').select('*').eq('user_id', userId),
    ]);

    const dayIds = (days || []).map((d) => d.id);
    const sessionIds = (sessions || []).map((s) => s.id);

    const [{ data: dayExercises }, { data: sessionExercises }] = await Promise.all([
      dayIds.length > 0
        ? sb.from('workout_day_exercises').select('*').in('workout_day_id', dayIds)
        : Promise.resolve({ data: [] }),
      sessionIds.length > 0
        ? sb.from('session_exercises').select('*').in('session_id', sessionIds)
        : Promise.resolve({ data: [] }),
    ]);

    const seIds = (sessionExercises || []).map((se) => se.id);
    const { data: exerciseSets } =
      seIds.length > 0
        ? await sb.from('exercise_sets').select('*').in('session_exercise_id', seIds)
        : { data: [] };

    return NextResponse.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      data: {
        user,
        settings,
        exercises: exercises || [],
        splits: splits || [],
        days: days || [],
        dayExercises: dayExercises || [],
        sessions: sessions || [],
        sessionExercises: sessionExercises || [],
        exerciseSets: exerciseSets || [],
        personalRecords: personalRecords || [],
        schedules: schedules || [],
        attendance: attendance || [],
        nutrition: nutrition || [],
        waterLogs: waterLogs || [],
      },
    });
  });
}
