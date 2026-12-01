/**
 * Banco local (offline-first). Tudo é lido/escrito aqui; o módulo sync.ts
 * replica com o Supabase quando há conexão e recebe mudanças em tempo real.
 */
import { create } from 'zustand';
import { TABLES, type TableName, type Tables, type House, type Member } from './types';
import { uuid } from '../lib/id';

type TableMap = { [K in TableName]: Record<string, Tables[K]> };

export interface QueueItem {
  table: TableName;
  id: string;
}

export type SyncStatus = 'local' | 'online' | 'syncing' | 'offline' | 'error';

interface DBState {
  houseId: string | null;
  userId: string | null; // membro "eu" neste aparelho
  tables: TableMap;
  queue: QueueItem[];
  status: SyncStatus;
  lastSync: string | null;
  hydrated: boolean;
}

const STORAGE_KEY = 'dkasa:db:v1';

function emptyTables(): TableMap {
  const t = {} as TableMap;
  for (const name of TABLES) (t as Record<string, unknown>)[name] = {};
  return t;
}

function load(): Partial<DBState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const tables = emptyTables();
    for (const name of TABLES) if (parsed.tables?.[name]) (tables as Record<string, unknown>)[name] = parsed.tables[name];
    return { houseId: parsed.houseId ?? null, userId: parsed.userId ?? null, tables, queue: parsed.queue ?? [], lastSync: parsed.lastSync ?? null };
  } catch {
    return {};
  }
}

export const useDB = create<DBState>(() => ({
  houseId: null,
  userId: null,
  tables: emptyTables(),
  queue: [],
  status: 'local',
  lastSync: null,
  hydrated: false,
  ...load(),
}));
useDB.setState({ hydrated: true });

// Persiste com um pequeno atraso para não gravar a cada tecla.
let saveTimer: ReturnType<typeof setTimeout> | undefined;
useDB.subscribe((s) => {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ houseId: s.houseId, userId: s.userId, tables: s.tables, queue: s.queue, lastSync: s.lastSync }),
      );
    } catch (e) {
      console.warn('Falha ao salvar dados locais', e);
    }
  }, 250);
});

/** Ouvintes chamados quando há algo novo na fila (sync.ts se inscreve). */
const queueListeners = new Set<() => void>();
export const onQueueChange = (fn: () => void) => {
  queueListeners.add(fn);
  return () => queueListeners.delete(fn);
};

const now = () => new Date().toISOString();

function enqueue(table: TableName, id: string) {
  useDB.setState((s) => ({
    queue: s.queue.some((q) => q.table === table && q.id === id) ? s.queue : [...s.queue, { table, id }],
  }));
  queueListeners.forEach((fn) => fn());
}

/** Insere ou atualiza uma linha. Preenche id, house_id e datas. */
export function upsert<T extends TableName>(table: T, row: Partial<Tables[T]> & { id?: string }): Tables[T] {
  const s = useDB.getState();
  const id = row.id ?? uuid();
  const prev = s.tables[table][id] as Tables[T] | undefined;
  const full = {
    ...(prev ?? {}),
    ...row,
    id,
    ...(table === 'houses' ? {} : { house_id: (row as { house_id?: string }).house_id ?? (prev as { house_id?: string } | undefined)?.house_id ?? s.houseId }),
    created_at: prev?.created_at ?? now(),
    updated_at: now(),
    deleted: row.deleted ?? prev?.deleted ?? false,
  } as Tables[T];
  useDB.setState((st) => ({ tables: { ...st.tables, [table]: { ...st.tables[table], [id]: full } } }));
  enqueue(table, id);
  return full;
}

/** Exclusão lógica (sincroniza a exclusão para o outro celular). */
export function remove(table: TableName, id: string) {
  const row = useDB.getState().tables[table][id];
  if (!row) return;
  upsert(table, { id, deleted: true } as never);
}

/** Aplica linhas vindas do servidor sem gerar fila. */
export function applyRemote<T extends TableName>(table: T, rows: Tables[T][], replaceAll = false) {
  useDB.setState((s) => {
    const pending = new Set(s.queue.filter((q) => q.table === table).map((q) => q.id));
    const next: Record<string, Tables[T]> = replaceAll ? {} : { ...(s.tables[table] as Record<string, Tables[T]>) };
    if (replaceAll) {
      // mantém linhas locais ainda não enviadas
      for (const id of pending) {
        const local = s.tables[table][id] as Tables[T] | undefined;
        if (local) next[id] = local;
      }
    }
    for (const r of rows) {
      if (pending.has(r.id)) continue; // a alteração local vence (vai ser enviada)
      // eco atrasado de uma versão anterior (ex.: enquanto se digita): mantém a local, mais nova
      const local = next[r.id] as { updated_at?: string } | undefined;
      const remoteAt = (r as { updated_at?: string }).updated_at;
      if (local?.updated_at && remoteAt && new Date(remoteAt).getTime() < new Date(local.updated_at).getTime()) continue;
      next[r.id] = normalizeRow(r);
    }
    return { tables: { ...s.tables, [table]: next } };
  });
}

/** Postgres devolve numeric como string: converte para número. */
const NUMERIC_FIELDS = new Set([
  'people_count', 'reserve', 'capital', 'extra_debt', 'net_income', 'hours_per_week', 'amount', 'balance', 'start_balance', 'rate', 'min_payment',
  'target', 'current', 'value', 'assets', 'liabilities', 'priority', 'due_day',
]);
function normalizeRow<T>(r: T): T {
  const o = { ...(r as Record<string, unknown>) };
  for (const k of Object.keys(o)) if (NUMERIC_FIELDS.has(k) && typeof o[k] === 'string') o[k] = Number(o[k]);
  return o as T;
}

export function setContext(houseId: string, userId: string) {
  const s = useDB.getState();
  if (s.houseId && s.houseId !== houseId) {
    // trocou de casa/conta: limpa cache
    useDB.setState({ tables: emptyTables(), queue: [], lastSync: null });
  }
  useDB.setState({ houseId, userId });
}

export function clearLocal() {
  useDB.setState({ houseId: null, userId: null, tables: emptyTables(), queue: [], lastSync: null });
  localStorage.removeItem(STORAGE_KEY);
}

// ---------- Hooks de leitura ----------

/** Linhas não excluídas de uma tabela. */
export function useRows<T extends TableName>(table: T): Tables[T][] {
  const map = useDB((s) => s.tables[table]);
  return useMemoRows(map) as Tables[T][];
}

const rowsCache = new WeakMap<object, unknown[]>();
function useMemoRows(map: Record<string, { deleted?: boolean; created_at?: string }>) {
  let cached = rowsCache.get(map);
  if (!cached) {
    cached = Object.values(map)
      .filter((r) => !r.deleted)
      .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
    rowsCache.set(map, cached);
  }
  return cached;
}

export function useHouse(): House | null {
  const houseId = useDB((s) => s.houseId);
  return useDB((s) => (houseId ? (s.tables.houses[houseId] ?? null) : null));
}

export function useMembers(): Member[] {
  return useRows('members');
}

export function useMe(): Member | null {
  const userId = useDB((s) => s.userId);
  return useDB((s) => (userId ? (s.tables.members[userId] ?? null) : null));
}

export function getRows<T extends TableName>(table: T): Tables[T][] {
  return Object.values(useDB.getState().tables[table]).filter((r) => !(r as { deleted?: boolean }).deleted) as Tables[T][];
}
