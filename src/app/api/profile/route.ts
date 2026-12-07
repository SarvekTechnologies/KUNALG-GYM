import { NextResponse, type NextRequest } from 'next/server';
import { jsonError, withAuth } from '@/lib/api-handler';
import { sanitizeImageUrl } from '@/lib/gym-repo';
import { getSupabaseAdmin } from '@/lib/supabase-server';

export async function PATCH(req: NextRequest) {
  return withAuth(req, async (userId) => {
    const { name, email, avatar_url } = await req.json();
    const sb = getSupabaseAdmin();
    const { data: existing, error } = await sb.from('users').select('*').eq('id', userId).maybeSingle();
    if (error) throw error;
    if (!existing) return jsonError('User not found', 404);

    const nextName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : existing.name;
    const nextEmail = typeof email === 'string' ? email.trim().slice(0, 120) : existing.email;
    const nextAvatar =
      avatar_url !== undefined ? sanitizeImageUrl(avatar_url) || existing.avatar_url : existing.avatar_url;

    const { error: upErr } = await sb
      .from('users')
      .update({ name: nextName, email: nextEmail, avatar_url: nextAvatar })
      .eq('id', userId);
    if (upErr) throw upErr;

    return NextResponse.json({
      id: existing.id,
      name: nextName,
      email: nextEmail,
      avatar_url: nextAvatar,
      hasPassword: Boolean(existing.password_hash),
    });
  });
}
