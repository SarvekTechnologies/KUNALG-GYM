import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getUserPlannerConfig, saveUserPlannerConfig, validateUserExerciseIds } from '@/lib/planner-server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();

    const { data: existing } = await sb
      .from('workout_schedules')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!existing) {
      return jsonError('Schedule entry not found', 404);
    }

    const body = await req.json().catch(() => ({}));
    const {
      scheduled_date,
      workout_day_id,
      title,
      category,
      status,
      notes,
      assigned_exercise_ids,
      apply_to_upcoming,
    } = body || {};

    const nextStatus = ['planned', 'rest', 'missed', 'completed'].includes(status)
      ? status
      : existing.status;

    let nextTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : existing.title;
    let nextCat = typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : existing.category;
    let nextDayId = existing.workout_day_id;

    let nextExerciseIds = existing.assigned_exercise_ids_json;
    if (assigned_exercise_ids !== undefined) {
      nextExerciseIds = await validateUserExerciseIds(sb, userId, assigned_exercise_ids);
    }

    if (nextStatus === 'rest') {
      nextDayId = null;
      nextExerciseIds = [];
      if (!title) nextTitle = 'Rest & Recovery';
      if (!category) nextCat = 'Rest';
    } else if (workout_day_id !== undefined) {
      if (!workout_day_id) {
        nextDayId = null;
      } else {
        const { data: day } = await sb
          .from('workout_days')
          .select('id, name, category')
          .eq('id', workout_day_id)
          .eq('user_id', userId)
          .maybeSingle();
        if (day) {
          nextDayId = day.id;
          if (!title) nextTitle = day.name;
          if (!category) nextCat = day.category;
        }
      }
    }

    const finalDate =
      typeof scheduled_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(scheduled_date)
        ? scheduled_date
        : existing.scheduled_date;

    const { data: updated, error } = await sb
      .from('workout_schedules')
      .update({
        scheduled_date: finalDate,
        workout_day_id: nextDayId,
        title: nextTitle,
        category: nextCat,
        status: nextStatus,
        notes: typeof notes === 'string' ? notes.slice(0, 300) : existing.notes,
        assigned_exercise_ids_json: nextExerciseIds,
      })
      .eq('id', existing.id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;

    let propagatedCount = 0;
    if (
      apply_to_upcoming &&
      nextStatus === 'planned' &&
      Array.isArray(nextExerciseIds)
    ) {
      const targetTitleLower = nextTitle.trim().toLowerCase();
      const { data: upcomingRows } = await sb
        .from('workout_schedules')
        .select('id, title')
        .eq('user_id', userId)
        .eq('status', 'planned')
        .gte('scheduled_date', finalDate);

      const matchingIds = (upcomingRows || [])
        .filter(
          (r: any) =>
            r.id !== existing.id &&
            typeof r.title === 'string' &&
            r.title.trim().toLowerCase() === targetTitleLower
        )
        .map((r: any) => r.id);

      if (matchingIds.length > 0) {
        await sb
          .from('workout_schedules')
          .update({
            workout_day_id: null,
            category: nextCat,
            assigned_exercise_ids_json: nextExerciseIds,
          })
          .in('id', matchingIds)
          .eq('user_id', userId);
        propagatedCount = matchingIds.length;
      }

      // Also sync matching slot in planner_config so future plan expansions remember these exercises
      const cfg = await getUserPlannerConfig(sb, userId);
      if (cfg.cycleSlots.length > 0) {
        let cfgUpdated = false;
        const nextSlots = cfg.cycleSlots.map((slot) => {
          const updatedSlot = { ...slot };
          let touched = false;
          if (slot.title.trim().toLowerCase() === targetTitleLower) {
            updatedSlot.exerciseIds = nextExerciseIds as string[];
            if (slot.alternateEnabled && !slot.alternateTitle.trim() && slot.alternateExerciseIds.length === 0) {
              updatedSlot.alternateExerciseIds = nextExerciseIds as string[];
            }
            touched = true;
          }
          if (
            slot.alternateEnabled &&
            slot.alternateTitle.trim().toLowerCase() === targetTitleLower
          ) {
            updatedSlot.alternateExerciseIds = nextExerciseIds as string[];
            touched = true;
          }
          if (touched) cfgUpdated = true;
          return updatedSlot;
        });
        if (cfgUpdated) {
          await saveUserPlannerConfig(sb, userId, { ...cfg, cycleSlots: nextSlots });
        }
      }
    }

    return NextResponse.json({
      ...updated,
      propagatedCount,
      assigned_exercise_ids_json:
        typeof updated.assigned_exercise_ids_json === 'string'
          ? updated.assigned_exercise_ids_json
          : JSON.stringify(updated.assigned_exercise_ids_json || []),
    });
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();

    const { data: existing } = await sb
      .from('workout_schedules')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!existing) {
      return jsonError('Schedule entry not found', 404);
    }

    const { error } = await sb
      .from('workout_schedules')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;

    return NextResponse.json({ deleted: true });
  });
}
