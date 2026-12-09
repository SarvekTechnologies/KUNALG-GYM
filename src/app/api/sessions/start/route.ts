import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getLocalToday, hydrateSession, uid } from '@/lib/gym-repo';
import { parseAssignedExerciseIds } from '@/lib/planner-utils';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const { data: existingActive } = await sb
      .from('workout_sessions')
      .select('id')
      .eq('user_id', userId)
      .eq('status', 'in_progress')
      .limit(1)
      .maybeSingle();

    if (existingActive) {
      return NextResponse.json(
        {
          error: 'An active workout session is already in progress. Resume or discard it first.',
          activeSessionId: existingActive.id,
        },
        { status: 409 }
      );
    }

    const { workoutDayId, scheduleId, customName, category, exerciseIds, sessionDate } = await req.json();
    const sessionId = uid('sess');
    const now = new Date().toISOString();
    const targetDate =
      typeof sessionDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sessionDate)
        ? sessionDate
        : getLocalToday();

    let dayName =
      typeof customName === 'string' && customName.trim() ? customName.trim().slice(0, 80) : 'Custom Workout';
    let dayCategory =
      typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : 'Strength';
    let resolvedDayId: string | null = null;
    let initialExercises: Array<{ exercise_id: string; target_sets: number }> = [];

    if (typeof scheduleId === 'string' && scheduleId) {
      const { data: sched } = await sb
        .from('workout_schedules')
        .select('*')
        .eq('id', scheduleId)
        .eq('user_id', userId)
        .maybeSingle();
      if (sched) {
        dayName = sched.title;
        dayCategory = sched.category;

        let templateExercises: Array<{ exercise_id: string; target_sets: number }> = [];
        if (sched.workout_day_id) {
          const { data: day } = await sb
            .from('workout_days')
            .select('*')
            .eq('id', sched.workout_day_id)
            .eq('user_id', userId)
            .maybeSingle();
          if (day) {
            resolvedDayId = day.id;
            const { data: dayEx } = await sb
              .from('workout_day_exercises')
              .select('exercise_id, target_sets')
              .eq('workout_day_id', day.id)
              .order('sort_order', { ascending: true });
            templateExercises = (dayEx || []) as any[];
          }
        }

        const extraIds = parseAssignedExerciseIds(sched.assigned_exercise_ids_json);
        if (extraIds.length > 0) {
          // Use exact Planner exercises in Planner order, preserving template target_sets when available
          const targetSetsMap = new Map(templateExercises.map((t) => [t.exercise_id, t.target_sets]));
          initialExercises = extraIds.map((eid) => ({
            exercise_id: eid,
            target_sets: targetSetsMap.get(eid) || 3,
          }));
        } else {
          initialExercises = templateExercises;
        }
      }
    } else if (typeof workoutDayId === 'string' && workoutDayId) {
      const { data: day } = await sb
        .from('workout_days')
        .select('*')
        .eq('id', workoutDayId)
        .eq('user_id', userId)
        .maybeSingle();
      if (day) {
        resolvedDayId = day.id;
        dayName = day.name;
        dayCategory = day.category;
        const { data: dayEx } = await sb
          .from('workout_day_exercises')
          .select('exercise_id, target_sets')
          .eq('workout_day_id', day.id)
          .order('sort_order', { ascending: true });
        initialExercises = (dayEx || []) as any[];
      }
    }

    if (Array.isArray(exerciseIds)) {
      for (const eid of exerciseIds) {
        if (typeof eid === 'string' && !initialExercises.some((ie) => ie.exercise_id === eid)) {
          initialExercises.push({ exercise_id: eid, target_sets: 3 });
        }
      }
    }

    const { data: created, error: cErr } = await sb
      .from('workout_sessions')
      .insert({
        id: sessionId,
        user_id: userId,
        workout_day_id: resolvedDayId,
        workout_day_name: dayName,
        category: dayCategory,
        status: 'in_progress',
        started_at: now,
        completed_at: null,
        session_date: targetDate,
        duration_seconds: 0,
        notes: '',
      })
      .select()
      .single();

    if (cErr) throw cErr;

    if (initialExercises.length > 0) {
      const { data: validExercises } = await sb
        .from('exercises')
        .select('id')
        .eq('user_id', userId)
        .in(
          'id',
          initialExercises.map((e) => e.exercise_id)
        );
      const validSet = new Set((validExercises || []).map((v: any) => v.id));

      const seRows: any[] = [];
      const setRows: any[] = [];
      let order = 0;

      for (const ex of initialExercises) {
        if (!validSet.has(ex.exercise_id)) continue;
        const seId = uid('se');
        seRows.push({
          id: seId,
          session_id: sessionId,
          exercise_id: ex.exercise_id,
          sort_order: order++,
          notes: '',
        });
        const numSets = Math.max(1, Math.min(10, ex.target_sets || 3));
        for (let s = 1; s <= numSets; s++) {
          setRows.push({
            id: uid('set'),
            session_exercise_id: seId,
            set_number: s,
            weight: null,
            reps: null,
            completed: false,
            is_pr: false,
            notes: '',
          });
        }
      }

      if (seRows.length > 0) await sb.from('session_exercises').insert(seRows);
      if (setRows.length > 0) await sb.from('exercise_sets').insert(setRows);
    }

    return NextResponse.json(await hydrateSession(userId, created), { status: 201 });
  });
}
