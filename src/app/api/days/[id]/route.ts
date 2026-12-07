import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: existing, error } = await sb
      .from('workout_days')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!existing) return jsonError('Workout day not found', 404);

    const { name, category, notes, sort_order } = await req.json();
    const { data: updated, error: uErr } = await sb
      .from('workout_days')
      .update({
        name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : existing.name,
        category:
          typeof category === 'string' && category.trim() ? category.trim().slice(0, 40) : existing.category,
        notes: typeof notes === 'string' ? notes.trim().slice(0, 300) : existing.notes,
        sort_order: typeof sort_order === 'number' ? sort_order : existing.sort_order,
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single();

    if (uErr) throw uErr;
    return NextResponse.json(updated);
  });
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { error } = await sb.from('workout_days').delete().eq('id', id).eq('user_id', userId);
    if (error) throw error;
    return NextResponse.json({ deleted: true });
  });
}
