import { NextResponse, type NextRequest } from 'next/server';
import { handleRouteError, jsonError } from '@/lib/api-handler';
import { seedUserDefaults, uid } from '@/lib/gym-repo';
import { hashPassword, signAuthToken } from '@/lib/server-auth';
import { getSupabaseAdmin, isSupabaseConfigured } from '@/lib/supabase-server';

export async function POST(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return jsonError('Supabase is not configured yet.', 503, { code: 'SUPABASE_NOT_CONFIGURED' });
  }
  try {
    const { name, email, password } = await req.json();
    if (typeof name !== 'string' || !name.trim()) {
      return jsonError('Name is required', 400);
    }
    if (password !== undefined && password !== '' && (typeof password !== 'string' || password.length < 4)) {
      return jsonError('Password must be at least 4 characters', 400);
    }

    const newId = uid('user');
    const now = new Date().toISOString();
    const passHash = password ? hashPassword(password) : null;
    const avatar = '/images/profile_athlete_avatar_1796577770371.jpg';

    const sb = getSupabaseAdmin();
    const { error } = await sb.from('users').insert({
      id: newId,
      name: name.trim().slice(0, 80),
      email: typeof email === 'string' ? email.trim().slice(0, 120) : '',
      password_hash: passHash,
      avatar_url: avatar,
      created_at: now,
    });
    if (error) throw error;

    await seedUserDefaults(newId);

    const token = signAuthToken(newId);
    return NextResponse.json(
      {
        token,
        user: {
          id: newId,
          name: name.trim(),
          email: typeof email === 'string' ? email.trim() : '',
          avatar_url: avatar,
          hasPassword: Boolean(passHash),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleRouteError(err);
  }
}
