import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { shiftScheduleOnAbsent, undoAbsentShift } from '@/lib/planner-server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const body = await req.json().catch(() => ({}));
    const {
      action = 'mark_absent',
      date,
      scheduleId,
      fixed_rest_weekdays,
      sync_attendance = true,
    } = body || {};

    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return jsonError('Valid date (YYYY-MM-DD) is required', 400);
    }

    const sb = getSupabaseAdmin();

    try {
      if (action === 'undo_absent') {
        const result = await undoAbsentShift({
          sb,
          userId,
          date,
          scheduleId: typeof scheduleId === 'string' ? scheduleId : undefined,
          fixedRestWeekdays: Array.isArray(fixed_rest_weekdays) ? fixed_rest_weekdays : undefined,
          syncAttendance: Boolean(sync_attendance),
        });
        return NextResponse.json(result);
      }

      const result = await shiftScheduleOnAbsent({
        sb,
        userId,
        date,
        scheduleId: typeof scheduleId === 'string' ? scheduleId : undefined,
        fixedRestWeekdays: Array.isArray(fixed_rest_weekdays) ? fixed_rest_weekdays : undefined,
        syncAttendance: Boolean(sync_attendance),
      });
      return NextResponse.json(result);
    } catch (err: any) {
      if (err && typeof err.status === 'number') {
        return jsonError(err.message || 'Could not shift workout schedule', err.status);
      }
      throw err;
    }
  });
}
