import { NextResponse, type NextRequest } from 'next/server';
import { requireUserId } from './server-auth';
import { formatDbError, isSupabaseConfigured } from './supabase-server';

export function jsonError(message: string, status = 400, extra?: Record<string, unknown>) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export function handleRouteError(err: unknown) {
  const formatted = formatDbError(err);
  return NextResponse.json(
    { error: formatted.message, code: formatted.code },
    { status: formatted.status }
  );
}

export async function withAuth(
  req: NextRequest,
  handler: (userId: string) => Promise<NextResponse>
): Promise<NextResponse> {
  if (!isSupabaseConfigured()) {
    return jsonError(
      'Supabase environment variables are not configured yet.',
      503,
      { code: 'SUPABASE_NOT_CONFIGURED' }
    );
  }
  try {
    const userId = await requireUserId(req);
    if (!userId) {
      return jsonError('Authentication required', 401);
    }
    return await handler(userId);
  } catch (err) {
    return handleRouteError(err);
  }
}
