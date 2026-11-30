import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** null quando o app roda em "modo local" (sem Supabase configurado). */
export const supabase: SupabaseClient | null =
  url && anon
    ? createClient(url, anon, {
        auth: {
          // PKCE: o magic link volta com ?code= (não conflita com as rotas em #/ do HashRouter)
          flowType: 'pkce',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'dkasa:auth',
        },
        realtime: { params: { eventsPerSecond: 10 } },
      })
    : null;

export const isLocalMode = !supabase;
