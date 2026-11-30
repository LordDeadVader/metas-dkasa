/**
 * Sincronização offline-first com o Supabase:
 * - fila local de alterações (store.ts) enviada quando há conexão;
 * - download completo ao abrir/voltar online;
 * - Realtime: o que um edita aparece na hora no celular do outro.
 * Conflitos: vence a última alteração (cada linha é independente).
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { useDB, applyRemote, onQueueChange } from './store';
import { TABLES, houseColumn, type TableName } from './types';

let channel: RealtimeChannel | null = null;
let flushing = false;
let flushAgain = false;
let currentHouse: string | null = null;
let unsubQueue: (() => void) | null = null;

const setStatus = (status: ReturnType<typeof useDB.getState>['status']) => useDB.setState({ status });

function isNetworkError(err: unknown): boolean {
  const e = err as { message?: string; code?: string } | null;
  if (!navigator.onLine) return true;
  if (!e) return false;
  return !e.code && /fetch|network|Failed|timeout|Load failed/i.test(e.message ?? '');
}

export async function pullAll(): Promise<void> {
  if (!supabase || !currentHouse) return;
  const houseId = currentHouse;
  setStatus('syncing');
  try {
    const results = await Promise.all(
      TABLES.map((t) => supabase!.from(t).select('*').eq(houseColumn(t), houseId).eq('deleted', false)),
    );
    results.forEach((res, i) => {
      if (res.error) throw res.error;
      applyRemote(TABLES[i], res.data as never[], true);
    });
    useDB.setState({ lastSync: new Date().toISOString() });
    setStatus('online');
  } catch (err) {
    console.warn('Falha ao baixar dados', err);
    setStatus(isNetworkError(err) ? 'offline' : 'error');
  }
}

export async function flush(): Promise<void> {
  if (!supabase || !currentHouse) return;
  if (flushing) {
    flushAgain = true;
    return;
  }
  flushing = true;
  try {
    do {
      flushAgain = false;
      const { queue, tables } = useDB.getState();
      if (!queue.length) break;
      if (!navigator.onLine) {
        setStatus('offline');
        break;
      }
      setStatus('syncing');
      // agrupa por tabela
      const byTable = new Map<TableName, { id: string; row: Record<string, unknown>; sentAt?: string }[]>();
      for (const q of queue) {
        const row = tables[q.table][q.id] as unknown as Record<string, unknown> | undefined;
        if (!row) continue;
        const list = byTable.get(q.table) ?? [];
        list.push({ id: q.id, row, sentAt: row.updated_at as string | undefined });
        byTable.set(q.table, list);
      }
      const done: { table: TableName; id: string; sentAt?: string }[] = [];
      // houses e members primeiro (chaves estrangeiras)
      const order = [...byTable.keys()].sort((a, b) => TABLES.indexOf(a) - TABLES.indexOf(b));
      for (const t of order) {
        const items = byTable.get(t)!;
        const { error } = await supabase.from(t).upsert(items.map((i) => i.row), { onConflict: 'id' });
        if (error) {
          if (isNetworkError(error)) {
            setStatus('offline');
            return;
          }
          console.error(`Erro ao sincronizar ${t}:`, error);
          // erro permanente (ex.: permissão): descarta para não travar a fila
          items.forEach((i) => done.push({ table: t, id: i.id, sentAt: i.sentAt }));
          setStatus('error');
          continue;
        }
        items.forEach((i) => done.push({ table: t, id: i.id, sentAt: i.sentAt }));
      }
      // remove da fila só o que não mudou de novo durante o envio
      useDB.setState((s) => ({
        queue: s.queue.filter((q) => {
          const d = done.find((x) => x.table === q.table && x.id === q.id);
          if (!d) return true;
          const cur = s.tables[q.table][q.id] as { updated_at?: string } | undefined;
          return cur?.updated_at !== d.sentAt;
        }),
      }));
      if (useDB.getState().status === 'syncing') setStatus('online');
    } while (flushAgain || useDB.getState().queue.length > 0);
  } catch (err) {
    setStatus(isNetworkError(err) ? 'offline' : 'error');
  } finally {
    flushing = false;
  }
}

function subscribe(houseId: string) {
  if (!supabase) return;
  channel?.unsubscribe();
  let ch = supabase.channel(`house-${houseId}`);
  for (const t of TABLES) {
    ch = ch.on(
      'postgres_changes' as never,
      { event: '*', schema: 'public', table: t, filter: `${houseColumn(t)}=eq.${houseId}` },
      (payload: { new?: Record<string, unknown> }) => {
        if (payload.new && payload.new.id) applyRemote(t, [payload.new as never]);
      },
    );
  }
  channel = ch.subscribe((status) => {
    if (status === 'SUBSCRIBED') void pullAll();
  });
}

const onOnline = () => {
  void flush().then(pullAll);
};
const onOffline = () => setStatus('offline');
const onVisible = () => {
  if (document.visibilityState === 'visible') onOnline();
};

export function startSync(houseId: string) {
  if (!supabase) {
    setStatus('local');
    return;
  }
  if (currentHouse === houseId) return;
  stopSync();
  currentHouse = houseId;
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  document.addEventListener('visibilitychange', onVisible);
  unsubQueue = onQueueChange(() => {
    void flush();
  });
  void flush().then(pullAll);
  subscribe(houseId);
}

export function stopSync() {
  channel?.unsubscribe();
  channel = null;
  currentHouse = null;
  unsubQueue?.();
  unsubQueue = null;
  window.removeEventListener('online', onOnline);
  window.removeEventListener('offline', onOffline);
  document.removeEventListener('visibilitychange', onVisible);
}
