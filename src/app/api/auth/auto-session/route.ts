import { NextResponse } from 'next/server';
import { handleRouteError, jsonError } from '@/lib/api-handler';
import { ensureSeededDefaultUser } from '@/lib/gym-repo';
import { signAuthToken } from '@/lib/server-auth';
import { getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabase-server';

export async function POST() {
  if (!isSupabaseConfigured()) {
    return jsonError('Supabase is not configured yet.', 503, { code: 'SUPABASE_NOT_CONFIGURED' });
  }
  try {
    await ensureSeededDefaultUser();
    const sb = getSupabaseAdmin();
    const { data: defaultUser, error } = await sb
      .from('users')
      .select('id, name, email, avatar_url, password_hash')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    if (!defaultUser) return jsonError('No user account found', 404);

    if (defaultUser.password_hash) {
      return NextResponse.json(
        { requiresPassword: true, userId: defaultUser.id, name: defaultUser.name },
        { status: 401 }
      );
    }

    const token = signAuthToken(defaultUser.id);
    return NextResponse.json({
      token,
      user: {
        id: defaultUser.id,
        name: defaultUser.name,
        email: defaultUser.email,
        avatar_url: defaultUser.avatar_url,
        hasPassword: false,
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
