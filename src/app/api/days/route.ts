import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { uid } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const { split_id, name, category, notes } = await req.json();
    if (typeof name !== 'string' || !name.trim()) {
      return jsonError('Workout day name is required', 400);
    }

    const sb = getSupabaseAdmin();
    if (split_id) {
      const { data: sp } = await sb
        .from('workout_splits')
        .select('id')
        .eq('id', split_id)
        .eq('user_id', userId)
        .maybeSingle();
      if (!sp) return jsonError('Target split not found', 404);
    }

    const { data: maxRows } = await sb
      .from('workout_days')
      .select('sort_order')
      .eq('user_id', userId)
      .order('sort_order', { ascending: false })
      .limit(1);

    const maxOrder = maxRows?.[0]?.sort_order ?? -1;
    const id = uid('day');

    const { data: created, error } = await sb
      .from('workout_days')
      .insert({
        id,
        user_id: userId,
        split_id: split_id || null,
        name: name.trim().slice(0, 80),
        category: typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : 'Strength',
        sort_order: maxOrder + 1,
        notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : '',
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(created, { status: 201 });
  });
}
