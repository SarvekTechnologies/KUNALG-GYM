import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { uid } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ date: string }> }
) {
  return withAuth(req, async (userId) => {
    const { date } = await context.params;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return jsonError('Invalid date format (YYYY-MM-DD)', 400);
    }
    const body = await req.json().catch(() => ({}));
    const { status, arrival_time, departure_time, duration_minutes, notes } = body || {};
    const validStatus = ['present', 'rest', 'missed'].includes(status) ? status : 'present';
    const now = new Date().toISOString();

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('attendance_records')
      .upsert(
        {
          id: uid('att'),
          user_id: userId,
          date,
          status: validStatus,
          arrival_time: typeof arrival_time === 'string' ? arrival_time.slice(0, 20) : '',
          departure_time: typeof departure_time === 'string' ? departure_time.slice(0, 20) : '',
          duration_minutes:
            duration_minutes !== undefined &&
            duration_minutes !== null &&
            Number.isFinite(Number(duration_minutes)) &&
            Number(duration_minutes) >= 0
              ? Math.round(Number(duration_minutes))
              : null,
          notes: typeof notes === 'string' ? notes.slice(0, 300) : '',
          updated_at: now,
        },
        { onConflict: 'user_id,date' }
      )
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(data);
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ date: string }> }
) {
  return withAuth(req, async (userId) => {
    const { date } = await context.params;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return jsonError('Invalid date', 400);
    }
    const sb = getSupabaseAdmin();
    // Strictly deletes ONLY attendance record — NEVER touches workout_sessions
    const { error } = await sb
      .from('attendance_records')
      .delete()
      .eq('user_id', userId)
      .eq('date', date);
    if (error) throw error;

    return NextResponse.json({ deleted: true });
  });
}
