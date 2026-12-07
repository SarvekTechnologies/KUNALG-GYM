import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { hashPassword, verifyPassword } from '@/lib/server-auth';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const { currentPassword, newPassword } = await req.json();
    const sb = getSupabaseAdmin();
    const { data: user, error } = await sb.from('users').select('*').eq('id', userId).maybeSingle();
    if (error) throw error;
    if (!user) return jsonError('User not found', 404);

    if (user.password_hash) {
      if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, user.password_hash)) {
        return jsonError('Current password is incorrect', 401);
      }
    }

    if (!newPassword) {
      const { error: uErr } = await sb.from('users').update({ password_hash: null }).eq('id', userId);
      if (uErr) throw uErr;
      return NextResponse.json({ hasPassword: false });
    }

    if (typeof newPassword !== 'string' || newPassword.length < 4) {
      return jsonError('New password must be at least 4 characters', 400);
    }

    const { error: uErr } = await sb
      .from('users')
      .update({ password_hash: hashPassword(newPassword) })
      .eq('id', userId);
    if (uErr) throw uErr;

    return NextResponse.json({ hasPassword: true });
  });
}
