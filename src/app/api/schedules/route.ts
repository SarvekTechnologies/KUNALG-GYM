import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getLocalToday, uid } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

function serializeScheduleRow(row: any) {
  return {
    ...row,
    assigned_exercise_ids_json:
      typeof row.assigned_exercise_ids_json === 'string'
        ? row.assigned_exercise_ids_json
        : JSON.stringify(row.assigned_exercise_ids_json || []),
  };
}

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const sp = req.nextUrl.searchParams;
    const startDate = sp.get('startDate');
    const endDate = sp.get('endDate');

    let query = sb
      .from('workout_schedules')
      .select('*')
      .eq('user_id', userId)
      .order('scheduled_date', { ascending: true })
      .order('created_at', { ascending: true });

    if (startDate && /^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      query = query.gte('scheduled_date', startDate);
    }
    if (endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      query = query.lte('scheduled_date', endDate);
    }

    const { data: rows, error } = await query;
    if (error) throw error;

    const scheduleRows = rows || [];
    if (scheduleRows.length === 0) {
      return NextResponse.json([]);
    }

    const dayIds = Array.from(
      new Set(scheduleRows.map((r) => r.workout_day_id).filter((x): x is string => Boolean(x)))
    );

    const [{ data: wdeRows }, { data: allExercises }] = await Promise.all([
      dayIds.length > 0
        ? sb
            .from('workout_day_exercises')
            .select(
              `
              workout_day_id, sort_order,
              exercises!inner ( id, name, muscle_group, category )
            `
            )
            .in('workout_day_id', dayIds)
            .order('sort_order', { ascending: true })
        : Promise.resolve({ data: [] }),
      sb.from('exercises').select('id, name, muscle_group, category').eq('user_id', userId),
    ]);

    const exMap = new Map<string, { id: string; name: string; muscle_group: string; category: string }>();
    for (const e of allExercises || []) {
      exMap.set(e.id, e);
    }

    const dayExMap = new Map<string, Array<{ id: string; name: string; muscle_group: string; category: string }>>();
    for (const wde of (wdeRows || []) as any[]) {
      const list = dayExMap.get(wde.workout_day_id) || [];
      list.push(wde.exercises);
      dayExMap.set(wde.workout_day_id, list);
    }

    const today = getLocalToday();
    const enriched = scheduleRows.map((row) => {
      const dayExercises = row.workout_day_id ? dayExMap.get(row.workout_day_id) || [] : [];
      const extraIds: string[] = Array.isArray(row.assigned_exercise_ids_json)
        ? row.assigned_exercise_ids_json
        : typeof row.assigned_exercise_ids_json === 'string'
        ? JSON.parse(row.assigned_exercise_ids_json || '[]')
        : [];

      const allAssigned = [...dayExercises];
      for (const eid of extraIds) {
        const ee = exMap.get(eid);
        if (ee && !allAssigned.some((a) => a.id === ee.id)) {
          allAssigned.push(ee);
        }
      }

      let computedStatus = row.status;
      if (row.status === 'planned' && row.scheduled_date < today) {
        computedStatus = 'missed';
      }

      return {
        ...serializeScheduleRow(row),
        computedStatus,
        assignedExercises: allAssigned,
      };
    });

    return NextResponse.json(enriched);
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const body = await req.json().catch(() => ({}));
    const { scheduled_date, workout_day_id, title, category, status, assigned_exercise_ids, notes } = body || {};
    if (typeof scheduled_date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(scheduled_date)) {
      return jsonError('Valid scheduled_date (YYYY-MM-DD) is required', 400);
    }

    const sb = getSupabaseAdmin();
    let resolvedTitle = typeof title === 'string' && title.trim() ? title.trim().slice(0, 80) : 'Planned Workout';
    let resolvedCat = typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : 'Strength';
    let resolvedDayId: string | null = null;

    if (typeof workout_day_id === 'string' && workout_day_id) {
      const { data: day } = await sb
        .from('workout_days')
        .select('id, name, category')
        .eq('id', workout_day_id)
        .eq('user_id', userId)
        .maybeSingle();
      if (day) {
        resolvedDayId = day.id;
        if (!title) resolvedTitle = day.name;
        if (!category) resolvedCat = day.category;
      }
    }

    const safeStatus = ['planned', 'rest', 'missed', 'completed'].includes(status) ? status : 'planned';
    if (safeStatus === 'rest' && !title) {
      resolvedTitle = 'Rest & Recovery';
      resolvedCat = 'Rest';
    }

    const id = uid('sched');
    const { data: created, error } = await sb
      .from('workout_schedules')
      .insert({
        id,
        user_id: userId,
        scheduled_date,
        workout_day_id: resolvedDayId,
        title: resolvedTitle,
        category: resolvedCat,
        status: safeStatus,
        assigned_exercise_ids_json: Array.isArray(assigned_exercise_ids) ? assigned_exercise_ids : [],
        notes: typeof notes === 'string' ? notes.slice(0, 300) : '',
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(serializeScheduleRow(created), { status: 201 });
  });
}
