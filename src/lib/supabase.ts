import { createClient } from '@supabase/supabase-js';

const env = (import.meta as any).env || {};

const supabaseUrl = String(env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co').trim();
const supabaseAnonKey = String(env.VITE_SUPABASE_ANON_KEY || 'placeholder-anon-key').trim();

export const isSupabaseConfigured = Boolean(
  env.VITE_SUPABASE_URL &&
  env.VITE_SUPABASE_ANON_KEY &&
  !supabaseUrl.includes('placeholder.supabase.co') &&
  !supabaseUrl.includes('YOUR_PROJECT_REF')
);

if (!isSupabaseConfigured) {
  console.warn(
    'Supabase environment variables (VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY) are missing. Please configure them in the Secrets / Environment panel.'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
