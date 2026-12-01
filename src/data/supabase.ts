import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** null quando o app roda em "modo local" (sem Supabase configurado). */
export const supabase: SupabaseClient | null =
  url && anon
    ? createClient(url, anon, {
        auth: {
          // Fluxo implícito: o link do e-mail funciona mesmo aberto em outro navegador/app
          // (PKCE exigiria abrir no mesmo navegador que pediu o link). O token chega em #access_token
          // e é lido antes do HashRouter montar (ver main.tsx).
          flowType: 'implicit',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: 'dkasa:auth',
        },
        realtime: { params: { eventsPerSecond: 10 } },
      })
    : null;

export const isLocalMode = !supabase;
