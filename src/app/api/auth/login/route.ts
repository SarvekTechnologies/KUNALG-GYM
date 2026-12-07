import { NextResponse, type NextRequest } from 'next/server';
import { handleRouteError, jsonError } from '@/lib/api-handler';
import { signAuthToken, verifyPassword } from '@/lib/server-auth';
import { getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return jsonError('Supabase is not configured yet.', 503, { code: 'SUPABASE_NOT_CONFIGURED' });
  }
  try {
    const { userId, password } = await req.json();
    if (typeof userId !== 'string' || !userId.trim()) {
      return jsonError('User account selection required', 400);
    }
    const sb = getSupabaseAdmin();
    const { data: user, error } = await sb
      .from('users')
      .select('*')
      .eq('id', userId.trim())
      .maybeSingle();

    if (error) throw error;
    if (!user) return jsonError('Account not found', 404);

    if (user.password_hash) {
      if (typeof password !== 'string' || !verifyPassword(password, user.password_hash)) {
        return jsonError('Incorrect password', 401);
      }
    }

    const token = signAuthToken(user.id);
    return NextResponse.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar_url: user.avatar_url,
        hasPassword: Boolean(user.password_hash),
      },
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
