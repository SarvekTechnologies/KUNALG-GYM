import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { sanitizeImageUrl } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();
    const { data: existing, error } = await sb
      .from('exercises')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!existing) return jsonError('Exercise not found', 404);

    const { name, category, muscle_group, image_url, notes } = await req.json();
    const { data: updated, error: uErr } = await sb
      .from('exercises')
      .update({
        name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : existing.name,
        category:
          typeof category === 'string' && category.trim() ? category.trim().slice(0, 50) : existing.category,
        muscle_group:
          typeof muscle_group === 'string' && muscle_group.trim()
            ? muscle_group.trim().slice(0, 50)
            : existing.muscle_group,
        image_url:
          image_url !== undefined ? sanitizeImageUrl(image_url) || existing.image_url : existing.image_url,
        notes: typeof notes === 'string' ? notes.trim().slice(0, 500) : existing.notes,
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
    const { data: existing, error } = await sb
      .from('exercises')
      .select('id')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!existing) return jsonError('Exercise not found', 404);

    const { data: usedRows, error: usedErr } = await sb
      .from('session_exercises')
      .select('id')
      .eq('exercise_id', id)
      .limit(1);
    if (usedErr) throw usedErr;

    if (usedRows && usedRows.length > 0) {
      return jsonError(
        'Cannot delete an exercise that has workout session history. Remove it from workout templates instead.',
        409
      );
    }

    await sb.from('workout_day_exercises').delete().eq('exercise_id', id);
    await sb.from('exercises').delete().eq('id', id).eq('user_id', userId);
    return NextResponse.json({ deleted: true });
  });
}
