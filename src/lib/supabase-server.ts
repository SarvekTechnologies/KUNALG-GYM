import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getLocalDatabaseClient } from './local-database';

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
      if (typeof value === 'string') return value;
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
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : getStringField('message') ||
          getStringField('error_description') ||
          getStringField('error') ||
          getStringField('details') ||
          getStringField('hint') ||
          getStringField('statusText') ||
          fallbackMessage;

  if (message === 'SUPABASE_NOT_CONFIGURED') {
    return {
      status: 503,
      code: 'SUPABASE_NOT_CONFIGURED',
      message:
        'Supabase is not configured for production. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in the deployment environment.',
    };
  }
  if (message === 'SESSION_SECRET_NOT_CONFIGURED') {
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

  return { status: 500, message, code };
}
