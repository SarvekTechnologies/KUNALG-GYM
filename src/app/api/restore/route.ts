import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { sanitizeImageUrl } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const body = await req.json().catch(() => ({}));
    const payload = body?.data;
    if (!payload || typeof payload !== 'object' || !Array.isArray(payload.exercises)) {
      return jsonError('Invalid backup file format', 400);
    }

    const sb = getSupabaseAdmin();
    const now = new Date().toISOString();

    // Clear user's domain tables in foreign-key safe order
    await sb.from('water_logs').delete().eq('user_id', userId);
    await sb.from('nutrition_entries').delete().eq('user_id', userId);
    await sb.from('attendance_records').delete().eq('user_id', userId);
    await sb.from('workout_schedules').delete().eq('user_id', userId);
    await sb.from('personal_records').delete().eq('user_id', userId);
    await sb.from('dismissed_reminders').delete().eq('user_id', userId);
    await sb.from('workout_sessions').delete().eq('user_id', userId);
    await sb.from('workout_days').delete().eq('user_id', userId);
    await sb.from('workout_splits').delete().eq('user_id', userId);
    await sb.from('exercises').delete().eq('user_id', userId);

    const insertChunked = async (table: string, rows: any[]) => {
      if (rows.length === 0) return;
      for (let i = 0; i < rows.length; i += 200) {
        const chunk = rows.slice(i, i + 200);
        const { error } = await sb.from(table).insert(chunk);
        if (error) throw error;
      }
    };

    await insertChunked(
      'exercises',
      (payload.exercises || []).map((e: any) => ({
        id: e.id,
        user_id: userId,
        name: e.name,
        category: e.category || 'Barbell',
        muscle_group: e.muscle_group || 'Chest',
        image_url: sanitizeImageUrl(e.image_url),
        notes: e.notes || '',
        created_at: e.created_at || now,
      }))
    );

    await insertChunked(
      'workout_splits',
      (payload.splits || []).map((sp: any) => ({
        id: sp.id,
        user_id: userId,
        name: sp.name,
        description: sp.description || '',
        is_active: Boolean(sp.is_active),
        created_at: sp.created_at || now,
      }))
    );

    await insertChunked(
      'workout_days',
      (payload.days || []).map((d: any) => ({
        id: d.id,
        user_id: userId,
        split_id: d.split_id || null,
        name: d.name,
        category: d.category || 'Strength',
        sort_order: d.sort_order || 0,
        notes: d.notes || '',
        created_at: d.created_at || now,
      }))
    );

    await insertChunked(
      'workout_day_exercises',
      (payload.dayExercises || []).map((de: any) => ({
        id: de.id,
        workout_day_id: de.workout_day_id,
        exercise_id: de.exercise_id,
        sort_order: de.sort_order || 0,
        target_sets: de.target_sets || 3,
        notes: de.notes || '',
      }))
    );

    await insertChunked(
      'workout_sessions',
      (payload.sessions || []).map((s: any) => ({
        id: s.id,
        user_id: userId,
        workout_day_id: s.workout_day_id || null,
        workout_day_name: s.workout_day_name,
        category: s.category || 'Strength',
        status: s.status || 'completed',
        started_at: s.started_at || now,
        completed_at: s.completed_at || null,
        session_date: s.session_date,
        duration_seconds: s.duration_seconds || 0,
        notes: s.notes || '',
      }))
    );

    await insertChunked(
      'session_exercises',
      (payload.sessionExercises || []).map((se: any) => ({
        id: se.id,
        session_id: se.session_id,
        exercise_id: se.exercise_id,
        sort_order: se.sort_order || 0,
        notes: se.notes || '',
      }))
    );

    await insertChunked(
      'exercise_sets',
      (payload.exerciseSets || []).map((st: any) => ({
        id: st.id,
        session_exercise_id: st.session_exercise_id,
        set_number: st.set_number,
        weight: st.weight ?? null,
        reps: st.reps ?? null,
        completed: Boolean(st.completed),
        is_pr: Boolean(st.is_pr),
        notes: st.notes || '',
      }))
    );

    await insertChunked(
      'personal_records',
      (payload.personalRecords || []).map((pr: any) => ({
        id: pr.id,
        user_id: userId,
        exercise_id: pr.exercise_id,
        session_id: pr.session_id || null,
        max_weight: pr.max_weight ?? 0,
        reps_at_max_weight: pr.reps_at_max_weight ?? 0,
        max_reps: pr.max_reps ?? 0,
        estimated_1rm: pr.estimated_1rm ?? 0,
        achieved_at: pr.achieved_at || now,
      }))
    );

    await insertChunked(
      'workout_schedules',
      (payload.schedules || []).map((sc: any) => ({
        id: sc.id,
        user_id: userId,
        scheduled_date: sc.scheduled_date,
        workout_day_id: sc.workout_day_id || null,
        title: sc.title,
        category: sc.category || 'Strength',
        status: sc.status || 'planned',
        assigned_exercise_ids_json:
          typeof sc.assigned_exercise_ids_json === 'string'
            ? JSON.parse(sc.assigned_exercise_ids_json || '[]')
            : sc.assigned_exercise_ids_json || [],
        notes: sc.notes || '',
        created_at: sc.created_at || now,
      }))
    );

    await insertChunked(
      'attendance_records',
      (payload.attendance || []).map((att: any) => ({
        id: att.id,
        user_id: userId,
        date: att.date,
        status: att.status || 'present',
        arrival_time: att.arrival_time || '',
        departure_time: att.departure_time || '',
        duration_minutes: att.duration_minutes ?? null,
        notes: att.notes || '',
        updated_at: att.updated_at || now,
      }))
    );

    await insertChunked(
      'nutrition_entries',
      (payload.nutrition || []).map((nut: any) => ({
        id: nut.id,
        user_id: userId,
        entry_date: nut.entry_date,
        meal_type: nut.meal_type || 'Snacks',
        food_name: nut.food_name,
        quantity: nut.quantity || '1 serving',
        protein: nut.protein || 0,
        calories: nut.calories || 0,
        carbs: nut.carbs || 0,
        fats: nut.fats || 0,
        notes: nut.notes || '',
        created_at: nut.created_at || now,
      }))
    );

    await insertChunked(
      'water_logs',
      (payload.waterLogs || []).map((w: any) => ({
        id: w.id,
        user_id: userId,
        log_date: w.log_date,
        amount_ml: w.amount_ml || 0,
      }))
    );

    return NextResponse.json({ restored: true });
  });
}
