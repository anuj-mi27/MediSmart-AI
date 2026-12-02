import { createClient, type SupabaseClient, type User as SupabaseUser } from '@supabase/supabase-js';
import { env } from './env.js';

let cachedSupabaseClient: SupabaseClient | null = null;
let cachedSupabaseAdminClient: SupabaseClient | null = null;

export function isSupabaseAuthConfigured(): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_ANON_KEY);
}

export function getSupabaseAuthClient(): SupabaseClient | null {
  if (!isSupabaseAuthConfigured()) {
    return null;
  }

  if (!cachedSupabaseClient) {
    cachedSupabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        detectSessionInUrl: false,
      },
    });
  }

  return cachedSupabaseClient;
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY.trim()) {
    return null;
  }

  if (!cachedSupabaseAdminClient) {
    cachedSupabaseAdminClient = createClient(
      env.SUPABASE_URL,
      env.SUPABASE_SERVICE_ROLE_KEY.trim(),
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      }
    );
  }

  return cachedSupabaseAdminClient;
}

export async function verifySupabaseAccessToken(
  accessToken: string
): Promise<SupabaseUser | null> {
  const client = getSupabaseAuthClient();
  if (!client || !accessToken.trim()) {
    return null;
  }

  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) {
    return null;
  }

  return data.user;
}
