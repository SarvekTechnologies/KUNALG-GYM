import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { uid } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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
    if (!existing) return jsonError('Split not found', 404);

    const newSplitId = uid('split');
    const now = new Date().toISOString();

    await sb.from('workout_splits').insert({
      id: newSplitId,
      user_id: userId,
      name: `${existing.name} (Copy)`,
      description: existing.description,
      is_active: false,
      created_at: now,
    });

    const { data: days } = await sb
      .from('workout_days')
      .select('*')
      .eq('split_id', existing.id)
      .order('sort_order', { ascending: true });

    for (const day of days || []) {
      const newDayId = uid('day');
      await sb.from('workout_days').insert({
        id: newDayId,
        user_id: userId,
        split_id: newSplitId,
        name: day.name,
        category: day.category,
        sort_order: day.sort_order,
        notes: day.notes,
        created_at: now,
      });

      const { data: links } = await sb
        .from('workout_day_exercises')
        .select('*')
        .eq('workout_day_id', day.id)
        .order('sort_order', { ascending: true });

      if (links && links.length > 0) {
        await sb.from('workout_day_exercises').insert(
          links.map((l: any) => ({
            id: uid('wde'),
            workout_day_id: newDayId,
            exercise_id: l.exercise_id,
            sort_order: l.sort_order,
            target_sets: l.target_sets,
            notes: l.notes || '',
          }))
        );
      }
    }

    return NextResponse.json({ id: newSplitId }, { status: 201 });
  });
}
