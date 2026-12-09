import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function GET(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const sb = getSupabaseAdmin();
    const { data: user, error } = await sb
      .from('users')
      .select('id, name, email, avatar_url, password_hash')
      .eq('id', userId)
      .maybeSingle();

    if (error) throw error;
    if (!user) return jsonError('Account not found', 404);

    return NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        avatar_url: user.avatar_url,
        hasPassword: Boolean(user.password_hash),
      },
    });
  });
}
