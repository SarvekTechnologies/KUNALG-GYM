import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  resolveWorkoutMismatch,
  type MismatchResolutionMode,
  type RescheduleStrategy,
} from '@/lib/planner-server';
import { getSupabaseAdmin } from '@/lib/supabase-server';

const VALID_MODES = new Set<MismatchResolutionMode>([
  'keep_planned',
  'replace_today',
  'reschedule_plan',
  'delete_planned',
]);

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const body = await req.json().catch(() => ({}));
    const {
      scheduleId,
      sessionId,
      mode,
      rescheduleStrategy = 'smart_absorb',
      preview = false,
    } = body || {};

    if (typeof scheduleId !== 'string' || !scheduleId.trim()) {
      return jsonError('scheduleId is required', 400);
    }
    if (typeof mode !== 'string' || !VALID_MODES.has(mode as MismatchResolutionMode)) {
      return jsonError('Valid resolution mode is required', 400);
    }

    const strategy: RescheduleStrategy =
      rescheduleStrategy === 'shift_all' ? 'shift_all' : 'smart_absorb';

    const sb = getSupabaseAdmin();
    try {
      const result = await resolveWorkoutMismatch({
        sb,
        userId,
        scheduleId: scheduleId.trim(),
        sessionId: typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : undefined,
        mode: mode as MismatchResolutionMode,
        rescheduleStrategy: strategy,
        preview: Boolean(preview),
      });
      return NextResponse.json(result);
    } catch (err: any) {
      if (err && typeof err.status === 'number') {
        return jsonError(err.message || 'Could not resolve workout mismatch', err.status);
      }
      throw err;
    }
  });
}
