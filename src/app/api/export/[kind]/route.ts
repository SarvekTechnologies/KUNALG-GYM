import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { toCsv } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ kind: string }> }
) {
  return withAuth(req, async (userId) => {
    const { kind } = await context.params;
    const format = req.nextUrl.searchParams.get('format') === 'csv' ? 'csv' : 'json';
    const sb = getSupabaseAdmin();

    if (kind === 'workouts') {
      const { data: sessions, error: sErr } = await sb
        .from('workout_sessions')
        .select('id, session_date, workout_day_name, category, duration_seconds')
        .eq('user_id', userId)
        .eq('status', 'completed')
        .order('session_date', { ascending: false });
      if (sErr) throw sErr;

      const rows: any[] = [];
      const sessionIds = (sessions || []).map((s) => s.id);
      if (sessionIds.length > 0) {
        const { data: seRows, error: seErr } = await sb
          .from('session_exercises')
          .select(
            `
            id, session_id, exercise_id, sort_order, notes,
            exercises!inner ( name, muscle_group )
          `
          )
          .in('session_id', sessionIds)
          .order('sort_order', { ascending: true });
        if (seErr) throw seErr;

        const seIds = (seRows || []).map((se: any) => se.id);
        const { data: setRows } =
          seIds.length > 0
            ? await sb
                .from('exercise_sets')
                .select('session_exercise_id, set_number, weight, reps, is_pr')
                .in('session_exercise_id', seIds)
                .order('set_number', { ascending: true })
            : { data: [] };

        const sessMap = new Map<
          string,
          {
            session_date: string;
            workout_day_name: string;
            category: string;
            duration_seconds: number;
          }
        >(
          (sessions || []).map((s: any) => [
            s.id,
            {
              session_date: s.session_date,
              workout_day_name: s.workout_day_name,
              category: s.category,
              duration_seconds: s.duration_seconds,
            },
          ]),
        );
        const setsBySe = new Map<string, any[]>();
        for (const st of setRows || []) {
          const list = setsBySe.get(st.session_exercise_id) || [];
          list.push(st);
          setsBySe.set(st.session_exercise_id, list);
        }

        for (const s of sessions || []) {
          const sesForSess = (seRows || []).filter((se: any) => se.session_id === s.id);
          for (const se of sesForSess as any[]) {
            const stList = setsBySe.get(se.id) || [];
            for (const st of stList) {
              const sess = sessMap.get(se.session_id)!;
              rows.push({
                session_date: sess.session_date,
                workout_day_name: sess.workout_day_name,
                category: sess.category,
                duration_seconds: sess.duration_seconds,
                exercise_id: se.exercise_id,
                exercise_name: se.exercises.name,
                muscle_group: se.exercises.muscle_group,
                set_number: st.set_number,
                weight: st.weight,
                reps: st.reps,
                is_pr: st.is_pr ? 1 : 0,
                notes: se.notes || '',
              });
            }
          }
        }
      }

      if (format === 'csv') {
        const csv = toCsv(
          ['Date', 'Workout Day', 'Category', 'Duration (s)', 'Exercise ID', 'Exercise', 'Muscle Group', 'Set', 'Weight (kg)', 'Reps', 'PR', 'Notes'],
          rows.map((r) => [
            r.session_date,
            r.workout_day_name,
            r.category,
            r.duration_seconds,
            r.exercise_id,
            r.exercise_name,
            r.muscle_group,
            r.set_number,
            r.weight,
            r.reps,
            r.is_pr ? 'Yes' : 'No',
            r.notes,
          ])
        );
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="kunal-workouts.csv"',
          },
        });
      }
      return NextResponse.json(rows);
    }

    if (kind === 'attendance') {
      const { data: rows, error } = await sb
        .from('attendance_records')
        .select('date, status, arrival_time, departure_time, duration_minutes, notes')
        .eq('user_id', userId)
        .order('date', { ascending: false });
      if (error) throw error;

      const list = rows || [];
      if (format === 'csv') {
        const csv = toCsv(
          ['Date', 'Status', 'Arrival Time', 'Departure Time', 'Duration (min)', 'Notes'],
          list.map((r) => [r.date, r.status, r.arrival_time, r.departure_time, r.duration_minutes, r.notes])
        );
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="kunal-attendance.csv"',
          },
        });
      }
      return NextResponse.json(list);
    }

    if (kind === 'nutrition') {
      const { data: rows, error } = await sb
        .from('nutrition_entries')
        .select('entry_date, meal_type, food_name, quantity, protein, calories, carbs, fats, notes')
        .eq('user_id', userId)
        .order('entry_date', { ascending: false })
        .order('created_at', { ascending: true });
      if (error) throw error;

      const list = rows || [];
      if (format === 'csv') {
        const csv = toCsv(
          ['Date', 'Meal', 'Food', 'Quantity', 'Protein (g)', 'Calories', 'Carbs (g)', 'Fats (g)', 'Notes'],
          list.map((r) => [r.entry_date, r.meal_type, r.food_name, r.quantity, r.protein, r.calories, r.carbs, r.fats, r.notes])
        );
        return new NextResponse(csv, {
          status: 200,
          headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="kunal-nutrition.csv"',
          },
        });
      }
      return NextResponse.json(list);
    }

    return jsonError('Unsupported export type', 404);
  });
}
