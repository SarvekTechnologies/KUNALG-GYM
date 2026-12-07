import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: existing, error } = await sb
      .from('workout_splits')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!existing) return jsonError('Workout split not found', 404);

    const { name, description, is_active } = await req.json();
    if (is_active === true) {
      await sb.from('workout_splits').update({ is_active: false }).eq('user_id', userId);
    }

    const { data: updated, error: uErr } = await sb
      .from('workout_splits')
      .update({
        name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : existing.name,
        description: typeof description === 'string' ? description.trim().slice(0, 300) : existing.description,
        is_active: typeof is_active === 'boolean' ? is_active : existing.is_active,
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
    const { error } = await sb.from('workout_splits').delete().eq('id', id).eq('user_id', userId);
    if (error) throw error;
    return NextResponse.json({ deleted: true });
  });
}
