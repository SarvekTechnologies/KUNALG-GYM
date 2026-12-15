import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  getSessionLinkMeta,
  hydrateSession,
  invalidatePrReconcileCache,
  recalculatePersonalRecordForExercise,
  saveSessionLinkMeta,
  uid,
} from '@/lib/gym-repo';
import { doesSetBeatRecord, getBestWorkingSet, isValidPerformanceSet } from '@/lib/performance';
import { detectWorkoutScheduleMismatch } from '@/lib/planner-server';
import { getSupabaseAdmin, runDbTransaction } from '@/lib/supabase-server';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const { duration_seconds, notes, workout_day_name, session_date, exercisesSnapshot } = body || {};
    const sb = getSupabaseAdmin();

    const finishOutcome = await runDbTransaction(userId, async () => {
      const { data: sess } = await sb
        .from('workout_sessions')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle();

      if (!sess) {
        return { notFound: true as const };
      }

      // Idempotent guard against duplicate / retried finish requests
      if (sess.status === 'completed') {
        return {
          alreadyCompleted: true as const,
          completedSession: sess,
          newPrs: [] as Array<{ exerciseId: string; exerciseName: string; maxWeight: number; reps: number }>,
          mismatch: null,
        };
      }

      const sessionLink = await getSessionLinkMeta(sb, userId, sess.id);

      const now = new Date().toISOString();
      const finalDate =
        typeof session_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(session_date)
          ? session_date
          : sess.session_date;
      const finalDuration =
        typeof duration_seconds === 'number' && Number.isFinite(duration_seconds) && duration_seconds >= 0
          ? Math.round(duration_seconds)
          : sess.duration_seconds;

      const { data: sessionExercises } = await sb
        .from('session_exercises')
        .select('id, exercise_id, sort_order, exercises!inner(name)')
        .eq('session_id', sess.id)
        .order('sort_order', { ascending: true });

      // Belt-and-suspenders flush: apply any latest client snapshot before finishing
      if (Array.isArray(exercisesSnapshot)) {
        const validSeMap = new Map<string, any>((sessionExercises || []).map((se: any) => [se.id, se]));
        for (const snapEx of exercisesSnapshot) {
          if (!snapEx || typeof snapEx.id !== 'string' || !validSeMap.has(snapEx.id)) continue;
          if (typeof snapEx.notes === 'string') {
            await sb
              .from('session_exercises')
              .update({ notes: snapEx.notes.slice(0, 500) })
              .eq('id', snapEx.id);
          }
          if (Array.isArray(snapEx.sets)) {
            const { data: existingSets } = await sb
              .from('exercise_sets')
              .select('id')
              .eq('session_exercise_id', snapEx.id);
            const validSetIds = new Set((existingSets || []).map((s: any) => s.id));
            for (const snapSet of snapEx.sets) {
              if (!snapSet || typeof snapSet.id !== 'string' || !validSetIds.has(snapSet.id)) continue;
              const rawW = snapSet.weight;
              const rawR = snapSet.reps;
              const w =
                rawW === null || rawW === undefined || rawW === ''
                  ? null
                  : Number.isFinite(Number(rawW)) && Number(rawW) >= 0 && Number(rawW) <= 2000
                    ? Math.round(Number(rawW) * 100) / 100
                    : null;
              const r =
                rawR === null || rawR === undefined || rawR === ''
                  ? null
                  : Number.isFinite(Number(rawR)) && Number(rawR) >= 0 && Number(rawR) <= 1000
                    ? Math.round(Number(rawR))
                    : null;
              await sb
                .from('exercise_sets')
                .update({
                  weight: w,
                  reps: r,
                  completed: Boolean(snapSet.completed),
                })
                .eq('id', snapSet.id);
            }
          }
        }
      }

      const newPrs: Array<{ exerciseId: string; exerciseName: string; maxWeight: number; reps: number }> = [];
      const keptSessionExercises: any[] = [];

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

        keptSessionExercises.push(se);

        const { data: prevPr } = await sb
          .from('personal_records')
          .select('max_weight, reps_at_max_weight')
          .eq('user_id', userId)
          .eq('exercise_id', se.exercise_id)
          .maybeSingle();

        const validSets = remainingSets.filter(isValidPerformanceSet);
        const bestValidSet = getBestWorkingSet(validSets);
        const winningPrSetId =
          bestValidSet && doesSetBeatRecord(bestValidSet, prevPr) ? bestValidSet.id : null;

        for (let idx = 0; idx < remainingSets.length; idx++) {
          const s = remainingSets[idx];
          const isPrSet = winningPrSetId !== null && s.id === winningPrSetId;
          await sb
            .from('exercise_sets')
            .update({ set_number: idx + 1, completed: true, is_pr: isPrSet })
            .eq('id', s.id);
        }

        if (winningPrSetId && bestValidSet) {
          newPrs.push({
            exerciseId: se.exercise_id,
            exerciseName: se.exercises.name,
            maxWeight: Number(bestValidSet.weight ?? 0),
            reps: Math.round(Number(bestValidSet.reps ?? 0)),
          });
        }
      }

      const finalDayName =
        typeof workout_day_name === 'string' && workout_day_name.trim()
          ? workout_day_name.trim().slice(0, 80)
          : sess.workout_day_name;

      const { data: completedSession, error: uErr } = await sb
        .from('workout_sessions')
        .update({
          status: 'completed',
          completed_at: now,
          duration_seconds: finalDuration,
          notes: typeof notes === 'string' ? notes.slice(0, 1000) : sess.notes,
          workout_day_name: finalDayName,
          session_date: finalDate,
        })
        .eq('id', sess.id)
        .eq('status', 'in_progress')
        .select()
        .single();

      if (uErr) throw uErr;

      for (const se of keptSessionExercises) {
        await recalculatePersonalRecordForExercise(userId, se.exercise_id);
        await sb.from('dismissed_reminders').delete().eq('user_id', userId).eq('exercise_id', se.exercise_id);
      }

      if (sessionLink) {
        await saveSessionLinkMeta(sb, userId, sess.id, null);
      }

      const { data: settings } = await sb
        .from('user_settings')
        .select('attendance_tracking_enabled, attendance_auto_on_workout')
        .eq('user_id', userId)
        .maybeSingle();

      if (settings?.attendance_tracking_enabled && settings?.attendance_auto_on_workout) {
        const { data: existingAtt } = await sb
          .from('attendance_records')
          .select('id, status')
          .eq('user_id', userId)
          .eq('date', finalDate)
          .maybeSingle();

        if (!existingAtt) {
          await sb.from('attendance_records').upsert(
            {
              id: uid('att'),
              user_id: userId,
              date: finalDate,
              status: 'present',
              arrival_time: '',
              departure_time: '',
              duration_minutes: Math.max(1, Math.round(finalDuration / 60)),
              notes: `Logged ${finalDayName}`,
              updated_at: now,
            },
            { onConflict: 'user_id,date' }
          );
        }
      }

      const performedForMatch = (keptSessionExercises.length > 0 ? keptSessionExercises : sessionExercises || []).map(
        (se: any) => ({
          exercise_id: se.exercise_id,
          name: se.exercises?.name || '',
        })
      );

      const { matchedScheduleIds, mismatch } = await detectWorkoutScheduleMismatch({
        sb,
        userId,
        session: {
          id: completedSession.id,
          session_date: completedSession.session_date,
          workout_day_id: completedSession.workout_day_id || null,
          workout_day_name: completedSession.workout_day_name,
          category: completedSession.category || 'Strength',
          schedule_id: sessionLink?.scheduleId ?? null,
        },
        performedExercises: performedForMatch,
      });

      if (matchedScheduleIds.length > 0) {
        await sb
          .from('workout_schedules')
          .update({ status: 'completed' })
          .in('id', matchedScheduleIds)
          .eq('user_id', userId);
      }

      invalidatePrReconcileCache(userId);

      return {
        alreadyCompleted: false as const,
        completedSession,
        newPrs,
        mismatch,
      };
    });

    if ('notFound' in finishOutcome) {
      return jsonError('Active session not found', 404);
    }

    return NextResponse.json({
      session: await hydrateSession(userId, finishOutcome.completedSession),
      newPrs: finishOutcome.newPrs,
      mismatch: finishOutcome.mismatch,
    });
  });
}
