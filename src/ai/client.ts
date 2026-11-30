import { create } from 'zustand';
import { supabase } from '../data/supabase';
import type { AiModule } from './prompts';

/** Descobre (uma vez) se a Edge Function de IA está publicada e com chave configurada. */
interface AiState {
  configured: boolean | null;
}
export const useAi = create<AiState>(() => ({ configured: null }));

let checking: Promise<void> | null = null;
export function checkAi(): Promise<void> {
  if (!supabase) {
    useAi.setState({ configured: false });
    return Promise.resolve();
  }
  if (checking) return checking;
  const cached = sessionStorage.getItem('dkasa:ai');
  if (cached) {
    useAi.setState({ configured: cached === '1' });
    return Promise.resolve();
  }
  checking = supabase.functions
    .invoke('analyze', { body: { ping: true } })
    .then(({ data, error }) => {
      const ok = !error && !!(data as { configured?: boolean })?.configured;
      sessionStorage.setItem('dkasa:ai', ok ? '1' : '0');
      useAi.setState({ configured: ok });
    })
    .catch(() => useAi.setState({ configured: false }));
  return checking;
}

export async function analyze(module: AiModule, data: unknown): Promise<{ text: string; model: string }> {
  if (!supabase) throw new Error('IA indisponível no modo local.');
  const { data: res, error } = await supabase.functions.invoke('analyze', { body: { module, data } });
  if (error) {
    let msg = error.message;
    try {
      const body = await (error as { context?: Response }).context?.json();
      if (body?.error) msg = body.error;
    } catch {
      /* ignora */
    }
    throw new Error(msg);
  }
  return res as { text: string; model: string };
}
