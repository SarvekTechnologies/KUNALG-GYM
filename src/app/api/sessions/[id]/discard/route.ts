import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { saveSessionLinkMeta } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: sess } = await sb
      .from('workout_sessions')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .eq('status', 'in_progress')
      .maybeSingle();

    if (!sess) return jsonError('Active session not found', 404);

    await sb.from('workout_sessions').delete().eq('id', id).eq('user_id', userId);
    await saveSessionLinkMeta(sb, userId, id, null);
    return NextResponse.json({ discarded: true });
  });
}
