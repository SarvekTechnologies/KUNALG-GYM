import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { hydrateSession, recalculatePersonalRecordForExercise, uid } from '@/lib/gym-repo';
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

    const { duration_seconds, notes, workout_day_name, session_date } = await req.json();
    const now = new Date().toISOString();
    const finalDate =
      typeof session_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(session_date)
        ? session_date
        : sess.session_date;
    const finalDuration =
      typeof duration_seconds === 'number' && duration_seconds >= 0
        ? Math.round(duration_seconds)
        : sess.duration_seconds;

    const { data: sessionExercises } = await sb
      .from('session_exercises')
      .select('id, exercise_id, exercises!inner(name)')
      .eq('session_id', sess.id);

    const newPrs: Array<{ exerciseId: string; exerciseName: string; maxWeight: number; reps: number }> = [];

    for (const se of (sessionExercises || []) as any[]) {
      await sb
        .from('exercise_sets')
        .delete()
        .eq('session_exercise_id', se.id)
        .is('weight', null)
        .is('reps', null);

      const { data: remainingSets } = await sb
        .from('exercise_sets')
        .select('*')
        .eq('session_exercise_id', se.id)
        .order('set_number', { ascending: true });

      if (!remainingSets || remainingSets.length === 0) {
        await sb.from('session_exercises').delete().eq('id', se.id);
        continue;
      }

      const { data: prevPr } = await sb
        .from('personal_records')
        .select('max_weight, reps_at_max_weight')
        .eq('user_id', userId)
        .eq('exercise_id', se.exercise_id)
        .maybeSingle();

      let exerciseBestSetWeight = -1;
      let exerciseBestSetReps = 0;

      for (let idx = 0; idx < remainingSets.length; idx++) {
        const s = remainingSets[idx];
        const w = s.weight ?? 0;
        const r = s.reps ?? 0;
        const isPrSet = !prevPr
          ? w > 0 || r > 0
          : w > prevPr.max_weight || (w === prevPr.max_weight && r > prevPr.reps_at_max_weight);

        await sb
          .from('exercise_sets')
          .update({ set_number: idx + 1, completed: true, is_pr: isPrSet })
          .eq('id', s.id);

        if (isPrSet && (w > exerciseBestSetWeight || (w === exerciseBestSetWeight && r > exerciseBestSetReps))) {
          exerciseBestSetWeight = w;
          exerciseBestSetReps = r;
        }
      }

      if (exerciseBestSetWeight >= 0) {
        newPrs.push({
          exerciseId: se.exercise_id,
          exerciseName: se.exercises.name,
          maxWeight: exerciseBestSetWeight,
          reps: exerciseBestSetReps,
        });
      }
    }

    const { data: completedSession, error: uErr } = await sb
      .from('workout_sessions')
      .update({
        status: 'completed',
        completed_at: now,
        duration_seconds: finalDuration,
        notes: typeof notes === 'string' ? notes.slice(0, 1000) : sess.notes,
        workout_day_name:
          typeof workout_day_name === 'string' && workout_day_name.trim()
            ? workout_day_name.trim().slice(0, 80)
            : sess.workout_day_name,
        session_date: finalDate,
      })
      .eq('id', sess.id)
      .select()
      .single();

    if (uErr) throw uErr;

    for (const se of (sessionExercises || []) as any[]) {
      await recalculatePersonalRecordForExercise(userId, se.exercise_id);
      await sb.from('dismissed_reminders').delete().eq('user_id', userId).eq('exercise_id', se.exercise_id);
    }

    const { data: settings } = await sb
      .from('user_settings')
      .select('attendance_tracking_enabled, attendance_auto_on_workout')
      .eq('user_id', userId)
      .maybeSingle();

    if (settings?.attendance_tracking_enabled && settings?.attendance_auto_on_workout) {
      const { data: existingAtt } = await sb
        .from('attendance_records')
        .select('id')
        .eq('user_id', userId)
        .eq('date', finalDate)
        .maybeSingle();

      if (!existingAtt) {
        await sb.from('attendance_records').insert({
          id: uid('att'),
          user_id: userId,
          date: finalDate,
          status: 'present',
          arrival_time: '',
          departure_time: '',
          duration_minutes: Math.max(1, Math.round(finalDuration / 60)),
          notes: `Logged ${sess.workout_day_name}`,
          updated_at: now,
        });
      }
    }

    const { data: daySchedules } = await sb
      .from('workout_schedules')
      .select('id, workout_day_id, title')
      .eq('user_id', userId)
      .eq('scheduled_date', finalDate)
      .eq('status', 'planned');

    const finalDayNameLower = completedSession.workout_day_name.trim().toLowerCase();
    const matchingScheduleIds = (daySchedules || [])
      .filter(
        (sc: any) =>
          (sess.workout_day_id && sc.workout_day_id === sess.workout_day_id) ||
          sc.title.trim().toLowerCase() === finalDayNameLower ||
          sc.title.trim().toLowerCase() === sess.workout_day_name.trim().toLowerCase()
      )
      .map((sc: any) => sc.id);

    if (matchingScheduleIds.length > 0) {
      await sb
        .from('workout_schedules')
        .update({ status: 'completed' })
        .in('id', matchingScheduleIds)
        .eq('user_id', userId);
    }

    return NextResponse.json({
      session: await hydrateSession(userId, completedSession),
      newPrs,
    });
  });
}
