import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getLocalDatabaseClient, runLocalTransaction } from './local-database';

const globalForLocks = globalThis as typeof globalThis & {
  __kunalGymUserLocks?: Map<string, Promise<void>>;
};

export async function withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  if (!globalForLocks.__kunalGymUserLocks) {
    globalForLocks.__kunalGymUserLocks = new Map();
  }
  const locks = globalForLocks.__kunalGymUserLocks;
  const previous = locks.get(userId) || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chained = previous.then(() => gate, () => gate);
  locks.set(userId, chained);
  await previous;
  try {
    return await fn();
  } finally {
    release();
    if (locks.get(userId) === chained) {
      locks.delete(userId);
    }
  }
}

export async function runDbTransaction<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  if (getStorageMode() === 'local') {
    return withUserLock(userId, () => runLocalTransaction(fn));
  }
  return withUserLock(userId, fn);
}

export function getSupabaseEnv() {
  const url = (
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ''
  ).trim();
  const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const configured =
    Boolean(url && key) &&
    url.startsWith('https://') &&
    !url.includes('YOUR_SUPABASE') &&
    !key.includes('YOUR_SUPABASE');

  return { url, key, configured };
}

export function isSupabaseConfigured(): boolean {
  return process.env.NODE_ENV !== 'production' || getSupabaseEnv().configured;
}

export function getStorageMode(): 'local' | 'supabase' {
  return process.env.NODE_ENV === 'production' ? 'supabase' : 'local';
}

let cachedClient: SupabaseClient | null = null;
let cachedSignature = '';

export function getSupabaseAdmin() {
  if (getStorageMode() === 'local') {
    return getLocalDatabaseClient();
  }

  const { url, key, configured } = getSupabaseEnv();
  if (!configured) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }

  const signature = `${url}::${key}`;
  if (!cachedClient || cachedSignature !== signature) {
    cachedClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    cachedSignature = signature;
  }
  return cachedClient;
}

export function formatDbError(err: unknown): {
  status: number;
  message: string;
  code?: string;
} {
  const errorRecords: Record<string, unknown>[] = [];
  let currentError: unknown = err;
  for (let depth = 0; depth < 3; depth += 1) {
    if (typeof currentError !== 'object' || currentError === null) break;
    const record = currentError as Record<string, unknown>;
    errorRecords.push(record);
    currentError = record.error ?? record.cause;
  }

  const getStringField = (field: string) => {
    for (const record of errorRecords) {
      const value = record[field];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return undefined;
  };
  const code = getStringField('code');
  const unknownErrorFields = errorRecords[0] ? Object.keys(errorRecords[0]) : [];
  const fallbackMessage = errorRecords.length
    ? `Database request failed (unrecognized error fields: ${
        unknownErrorFields.join(', ') || 'none'
      })`
    : 'Database request failed';
  const rawMessage =
    err instanceof Error && err.message.trim()
      ? err.message.trim()
      : typeof err === 'string' && err.trim()
        ? err.trim()
        : getStringField('message') ||
          getStringField('error_description') ||
          getStringField('error') ||
          getStringField('details') ||
          getStringField('hint') ||
          getStringField('statusText') ||
          fallbackMessage;

  if (rawMessage === 'SUPABASE_NOT_CONFIGURED') {
    return {
      status: 503,
      code: 'SUPABASE_NOT_CONFIGURED',
      message:
        'Supabase is not configured for production. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the deployment environment.',
    };
  }
  if (rawMessage === 'SESSION_SECRET_NOT_CONFIGURED') {
    return {
      status: 503,
      code: 'SESSION_SECRET_NOT_CONFIGURED',
      message:
        'Set SESSION_SECRET in the production environment so sessions work across Vercel functions.',
    };
  }
  if (code === '42P01' || code === 'PGRST205') {
    return {
      status: 503,
      code: 'SUPABASE_SCHEMA_MISSING',
      message:
        'Supabase database tables were not found. Run supabase/schema.sql in your Supabase SQL Editor.',
    };
  }
  if (code === '42501' || /permission denied/i.test(rawMessage)) {
    return {
      status: 503,
      code: 'SUPABASE_PERMISSION_DENIED',
      message:
        'Supabase denied permission on database tables for service_role. Run the GRANT SQL snippet from supabase/schema.sql in your Supabase SQL Editor.',
    };
  }

  return { status: 500, message: rawMessage, code };
}
