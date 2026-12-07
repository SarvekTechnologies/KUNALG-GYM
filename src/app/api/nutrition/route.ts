import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getLocalToday, uid } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const qDate = req.nextUrl.searchParams.get('date');
    const date = qDate && /^\d{4}-\d{2}-\d{2}$/.test(qDate) ? qDate : getLocalToday();
    const sb = getSupabaseAdmin();

    const [{ data: entries, error: eErr }, { data: water }, { data: recentMeals, error: rErr }] =
      await Promise.all([
        sb
          .from('nutrition_entries')
          .select('*')
          .eq('user_id', userId)
          .eq('entry_date', date)
          .order('created_at', { ascending: true }),
        sb
          .from('water_logs')
          .select('amount_ml')
          .eq('user_id', userId)
          .eq('log_date', date)
          .maybeSingle(),
        sb
          .from('nutrition_entries')
          .select('food_name, meal_type, quantity, protein, calories, carbs, fats')
          .eq('user_id', userId)
          .order('created_at', { ascending: false })
          .limit(25),
      ]);

    if (eErr) throw eErr;
    if (rErr) throw rErr;

    const list = entries || [];
    const totals = list.reduce(
      (acc, e) => ({
        protein: Math.round((acc.protein + (e.protein || 0)) * 10) / 10,
        calories: Math.round(acc.calories + (e.calories || 0)),
        carbs: Math.round((acc.carbs + (e.carbs || 0)) * 10) / 10,
        fats: Math.round((acc.fats + (e.fats || 0)) * 10) / 10,
      }),
      { protein: 0, calories: 0, carbs: 0, fats: 0 }
    );

    return NextResponse.json({
      date,
      entries: list,
      totals,
      waterMl: water?.amount_ml ?? 0,
      recentMeals: recentMeals || [],
    });
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const body = await req.json().catch(() => ({}));
    const { entry_date, meal_type, food_name, quantity, protein, calories, carbs, fats, notes } = body || {};
    if (typeof food_name !== 'string' || !food_name.trim()) {
      return jsonError('Food name is required', 400);
    }

    const date =
      typeof entry_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry_date)
        ? entry_date
        : getLocalToday();
    const meal = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'].includes(meal_type) ? meal_type : 'Snacks';
    const num = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.round(n * 10) / 10 : 0;
    };

    const sb = getSupabaseAdmin();
    const { data, error } = await sb
      .from('nutrition_entries')
      .insert({
        id: uid('nut'),
        user_id: userId,
        entry_date: date,
        meal_type: meal,
        food_name: food_name.trim().slice(0, 120),
        quantity: typeof quantity === 'string' && quantity.trim() ? quantity.trim().slice(0, 60) : '1 serving',
        protein: num(protein),
        calories: num(calories),
        carbs: num(carbs),
        fats: num(fats),
        notes: typeof notes === 'string' ? notes.slice(0, 300) : '',
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) throw error;
    return NextResponse.json(data, { status: 201 });
  });
}
