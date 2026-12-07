import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const supabaseUrl = (import.meta.env?.VITE_SUPABASE_URL ?? '').trim();
export const supabaseAnonKey = (import.meta.env?.VITE_SUPABASE_ANON_KEY ?? '').trim();
export const configuredSuperadminEmail = (import.meta.env?.VITE_SUPERADMIN_EMAIL ?? '')
  .trim()
  .toLowerCase();

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes('seu-projeto.supabase.co') &&
  !supabaseAnonKey.includes('sua-chave-anon');

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

