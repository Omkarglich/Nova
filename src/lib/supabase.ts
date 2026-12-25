import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** True when `.env.local` has a Supabase URL + publishable/anon key. */
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

/** Raw URL captured before Supabase Auth consumes any email-confirmation hash tokens. */
export const initialAuthUrl = typeof window !== 'undefined' ? window.location.href : '';

/**
 * Browser Supabase client. When env vars are missing it points at a harmless
 * local placeholder so imports never throw; callers must check
 * `isSupabaseConfigured` before making requests.
 */
export const supabase = createClient(
  supabaseUrl ?? 'http://localhost:54321',
  supabaseKey ?? 'public-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
