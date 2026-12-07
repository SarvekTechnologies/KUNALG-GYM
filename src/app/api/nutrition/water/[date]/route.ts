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
      return jsonError('Invalid date', 400);
    }

    const body = await req.json().catch(() => ({}));
    const amount = Number(body?.amount_ml);
    if (!Number.isFinite(amount) || amount < 0 || amount > 30000) {
      return jsonError('Invalid water amount', 400);
    }

    const rounded = Math.round(amount);
    const sb = getSupabaseAdmin();
    const { error } = await sb
      .from('water_logs')
      .upsert(
        {
          id: uid('water'),
          user_id: userId,
          log_date: date,
          amount_ml: rounded,
        },
        { onConflict: 'user_id,log_date' }
      );
    if (error) throw error;

    return NextResponse.json({ date, amount_ml: rounded });
  });
}
