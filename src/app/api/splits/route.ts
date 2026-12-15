import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  getLatestCompletedExercisePerformanceMap,
  getUserRoutineMetaMap,
  uid,
} from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const [{ data: splits, error: sErr }, { data: days, error: dErr }, { data: dayExRows }] =
      await Promise.all([
        sb
          .from('workout_splits')
          .select('*')
          .eq('user_id', userId)
          .order('is_active', { ascending: false })
          .order('created_at', { ascending: true }),
        sb
          .from('workout_days')
          .select('*')
          .eq('user_id', userId)
          .order('sort_order', { ascending: true })
          .order('created_at', { ascending: true }),
        sb
          .from('workout_day_exercises')
          .select(
            `
            id, workout_day_id, exercise_id, sort_order, target_sets, notes,
            exercises!inner(name, category, muscle_group, image_url, notes),
            workout_days!inner(user_id)
          `
          )
          .eq('workout_days.user_id', userId)
          .order('sort_order', { ascending: true }),
      ]);

    if (sErr) throw sErr;
    if (dErr) throw dErr;

    const uniqueExIds = Array.from(
      new Set<string>((dayExRows || []).map((r: any) => r.exercise_id)),
    );
    const [latestCache, routineMetaMap] = await Promise.all([
      getLatestCompletedExercisePerformanceMap(userId, uniqueExIds),
      getUserRoutineMetaMap(sb, userId),
    ]);

    const enrichedDays = (days || []).map((d: any) => {
      const rMeta = routineMetaMap[d.id];
      return {
        ...d,
        estimated_duration_minutes: rMeta?.estimated_duration_minutes ?? null,
        exercises: (dayExRows || [])
          .filter((de: any) => de.workout_day_id === d.id)
          .map((de: any) => {
            const targetMeta = rMeta?.exercises?.[de.exercise_id];
            return {
              id: de.id,
              workout_day_id: de.workout_day_id,
              exercise_id: de.exercise_id,
              sort_order: de.sort_order,
              target_sets: targetMeta?.target_sets ?? de.target_sets,
              target_reps: targetMeta?.target_reps ?? null,
              target_weight: targetMeta?.target_weight ?? null,
              target_duration_seconds: targetMeta?.target_duration_seconds ?? null,
              notes: de.notes || targetMeta?.notes || '',
              name: de.exercises.name,
              category: de.exercises.category,
              muscle_group: de.exercises.muscle_group,
              image_url: de.exercises.image_url,
              exercise_notes: de.exercises.notes || '',
              latestSession: latestCache.get(de.exercise_id) || null,
            };
          }),
      };
    });

    const enrichedSplits = (splits || []).map((sp: any) => ({
      ...sp,
      is_active: Boolean(sp.is_active),
      days: enrichedDays.filter((d: any) => d.split_id === sp.id),
    }));

    const standaloneDays = enrichedDays.filter((d: any) => !d.split_id);

    return NextResponse.json({ splits: enrichedSplits, standaloneDays, allDays: enrichedDays });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const { name, description, is_active } = await req.json();
    if (typeof name !== 'string' || !name.trim()) {
      return jsonError('Split name is required', 400);
    }
    const sb = getSupabaseAdmin();
    if (is_active) {
      await sb.from('workout_splits').update({ is_active: false }).eq('user_id', userId);
    }
    const id = uid('split');
    const { data: created, error } = await sb
      .from('workout_splits')
      .insert({
        id,
        user_id: userId,
        name: name.trim().slice(0, 80),
        description: typeof description === 'string' ? description.trim().slice(0, 300) : '',
        is_active: Boolean(is_active),
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(created, { status: 201 });
  });
}
