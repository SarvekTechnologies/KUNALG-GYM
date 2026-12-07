import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string; linkId: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id, linkId } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: day } = await sb
      .from('workout_days')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (!day) return jsonError('Workout day not found', 404);

    await sb.from('workout_day_exercises').delete().eq('id', linkId).eq('workout_day_id', id);
    return NextResponse.json({ deleted: true });
  });
}
