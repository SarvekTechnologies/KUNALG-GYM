import { NextResponse, type NextRequest } from 'next/server';
import { withAuth } from '@/lib/api-handler';
import { hydrateSession } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const { data: active, error } = await sb
      .from('workout_sessions')
      .select('*')
      .eq('user_id', userId)
      .eq('status', 'in_progress')
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    if (!active) return NextResponse.json(null);
    return NextResponse.json(await hydrateSession(userId, active));
  });
}
