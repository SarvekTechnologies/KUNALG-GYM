import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { uid } from '@/lib/gym-repo';
import { parseAssignedExerciseIds } from '@/lib/planner-utils';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: primaryDay } = await sb
      .from('workout_days')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!primaryDay) return jsonError('Workout day not found', 404);

    const { exercise_id, target_sets, repeat_day_ids, schedule_dates } = await req.json();
    const { data: exercise } = await sb
      .from('exercises')
      .select('*')
      .eq('id', exercise_id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!exercise) return jsonError('Exercise not found', 404);

    const dayIds = Array.from(
      new Set([
        primaryDay.id,
        ...(Array.isArray(repeat_day_ids) ? repeat_day_ids.filter((d): d is string => typeof d === 'string') : []),
      ])
    );

    const setsNum =
      Number.isFinite(Number(target_sets)) && Number(target_sets) > 0
        ? Math.min(12, Math.round(Number(target_sets)))
        : 3;

    let addedToDays = 0;
    for (const dayId of dayIds) {
      const { data: validDay } = await sb
        .from('workout_days')
        .select('id')
        .eq('id', dayId)
        .eq('user_id', userId)
        .maybeSingle();
      if (!validDay) continue;

      const { data: already } = await sb
        .from('workout_day_exercises')
        .select('id')
        .eq('workout_day_id', dayId)
        .eq('exercise_id', exercise.id)
        .maybeSingle();
      if (already) continue;

      const { data: maxRows } = await sb
        .from('workout_day_exercises')
        .select('sort_order')
        .eq('workout_day_id', dayId)
        .order('sort_order', { ascending: false })
        .limit(1);

      const maxOrd = maxRows?.[0]?.sort_order ?? -1;
      await sb.from('workout_day_exercises').insert({
        id: uid('wde'),
        workout_day_id: dayId,
        exercise_id: exercise.id,
        sort_order: maxOrd + 1,
        target_sets: setsNum,
      });
      addedToDays += 1;
    }

    if (Array.isArray(schedule_dates)) {
      const now = new Date().toISOString();
      for (const dt of schedule_dates) {
        if (typeof dt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dt)) continue;
        const { data: existingSchedule } = await sb
          .from('workout_schedules')
          .select('*')
          .eq('user_id', userId)
          .eq('scheduled_date', dt)
          .eq('status', 'planned')
          .limit(1)
          .maybeSingle();

        if (existingSchedule) {
          const ids = parseAssignedExerciseIds(existingSchedule.assigned_exercise_ids_json);
          if (!ids.includes(exercise.id)) {
            await sb
              .from('workout_schedules')
              .update({ assigned_exercise_ids_json: [...ids, exercise.id] })
              .eq('id', existingSchedule.id);
          }
        } else {
          const { data: nonPlanned } = await sb
            .from('workout_schedules')
            .select('id')
            .eq('user_id', userId)
            .eq('scheduled_date', dt)
            .in('status', ['completed', 'missed', 'rest'])
            .limit(1)
            .maybeSingle();
          if (nonPlanned) continue;

          await sb.from('workout_schedules').insert({
            id: uid('sched'),
            user_id: userId,
            scheduled_date: dt,
            workout_day_id: null,
            title: `${exercise.name} Session`,
            category: exercise.muscle_group,
            status: 'planned',
            assigned_exercise_ids_json: [exercise.id],
            notes: 'Scheduled exercise',
            created_at: now,
          });
        }
      }
    }

    return NextResponse.json({ addedToDays }, { status: 201 });
  });
}
