import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import {
  getUserRoutineMetaMap,
  MAX_QUICK_ROUTINES,
  saveUserRoutineMeta,
  uid,
} from '@/lib/gym-repo';
import { getSupabaseAdmin, runDbTransaction } from '@/lib/supabase-server';

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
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

    if (!existing.split_id) {
      const { data: allUserDays } = await sb
        .from('workout_days')
        .select('id, split_id')
        .eq('user_id', userId);
      const standaloneCount = (allUserDays || []).filter((d: any) => !d.split_id).length;
      if (standaloneCount >= MAX_QUICK_ROUTINES) {
        return jsonError(
          `Maximum of ${MAX_QUICK_ROUTINES} quick daily routines reached. Delete an existing routine before duplicating.`,
          400
        );
      }
    }

    const created = await runDbTransaction(userId, async () => {
      const newId = uid('day');
      const now = new Date().toISOString();
      const { data: createdDay, error: cErr } = await sb
        .from('workout_days')
        .insert({
          id: newId,
          user_id: userId,
          split_id: existing.split_id,
          name: `${existing.name} (Copy)`.slice(0, 80),
          category: existing.category,
          sort_order: existing.sort_order + 1,
          notes: existing.notes,
          created_at: now,
        })
        .select()
        .single();

      if (cErr) throw cErr;

      const { data: links } = await sb
        .from('workout_day_exercises')
        .select('*')
        .eq('workout_day_id', existing.id)
        .order('sort_order', { ascending: true });

      if (links && links.length > 0) {
        await sb.from('workout_day_exercises').insert(
          links.map((l: any) => ({
            id: uid('wde'),
            workout_day_id: newId,
            exercise_id: l.exercise_id,
            sort_order: l.sort_order,
            target_sets: l.target_sets,
            notes: l.notes || '',
          }))
        );
      }

      const metaMap = await getUserRoutineMetaMap(sb, userId);
      if (metaMap[existing.id]) {
        await saveUserRoutineMeta(sb, userId, newId, metaMap[existing.id]);
      }

      return createdDay;
    });

    return NextResponse.json(created, { status: 201 });
  });
}
