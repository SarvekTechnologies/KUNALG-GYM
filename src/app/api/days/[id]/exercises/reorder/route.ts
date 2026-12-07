import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PUT(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: day } = await sb
      .from('workout_days')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();
    if (!day) return jsonError('Workout day not found', 404);

    const { orderedLinkIds } = await req.json();
    if (!Array.isArray(orderedLinkIds)) {
      return jsonError('orderedLinkIds array required', 400);
    }

    await Promise.all(
      orderedLinkIds.map((linkId: string, idx: number) =>
        sb
          .from('workout_day_exercises')
          .update({ sort_order: idx })
          .eq('id', linkId)
          .eq('workout_day_id', id)
      )
    );
    return NextResponse.json({ ok: true });
  });
}
