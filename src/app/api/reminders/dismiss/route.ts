import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const body = await req.json().catch(() => ({}));
    const { exerciseId, previousSessionId } = body || {};
    if (typeof exerciseId !== 'string' || typeof previousSessionId !== 'string') {
      return jsonError('exerciseId and previousSessionId required', 400);
    }

    const sb = getSupabaseAdmin();
    const { error } = await sb
      .from('dismissed_reminders')
      .upsert(
        {
          user_id: userId,
          exercise_id: exerciseId,
          dismissed_for_session_id: previousSessionId,
        },
        { onConflict: 'user_id,exercise_id' }
      );
    if (error) throw error;

    return NextResponse.json({ dismissed: true });
  });
}
