import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();

    const { data: existing } = await sb
      .from('nutrition_entries')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .maybeSingle();

    if (!existing) {
      return jsonError('Nutrition entry not found', 404);
    }

    const b = await req.json().catch(() => ({}));
    const num = (v: unknown, fb: number) => {
      const n = Number(v);
      return v !== undefined && Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : fb;
    };

    const { data, error } = await sb
      .from('nutrition_entries')
      .update({
        meal_type: ['Breakfast', 'Lunch', 'Dinner', 'Snacks'].includes(b.meal_type) ? b.meal_type : existing.meal_type,
        food_name:
          typeof b.food_name === 'string' && b.food_name.trim()
            ? b.food_name.trim().slice(0, 120)
            : existing.food_name,
        quantity:
          typeof b.quantity === 'string' && b.quantity.trim()
            ? b.quantity.trim().slice(0, 60)
            : existing.quantity,
        protein: num(b.protein, existing.protein),
        calories: num(b.calories, existing.calories),
        carbs: num(b.carbs, existing.carbs),
        fats: num(b.fats, existing.fats),
        notes: typeof b.notes === 'string' ? b.notes.slice(0, 300) : existing.notes,
      })
      .eq('id', existing.id)
      .eq('user_id', userId)
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(data);
  });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAuth(req, async (userId) => {
    const { id } = await context.params;
    const sb = getSupabaseAdmin();

    const { error } = await sb
      .from('nutrition_entries')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw error;

    return NextResponse.json({ deleted: true });
  });
}
