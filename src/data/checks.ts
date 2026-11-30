import { useMemo } from 'react';
import { useRows, upsert, useDB } from './store';
import { stableUuid } from '../lib/id';

/** Checklists marcáveis e sincronizados (um id fixo por casa+módulo+item). */
export function useChecks(module: string) {
  const rows = useRows('checks');
  const houseId = useDB((s) => s.houseId);
  const userId = useDB((s) => s.userId);
  const map = useMemo(() => {
    const m = new Map<string, boolean>();
    for (const r of rows) if (r.module === module) m.set(r.key, r.done);
    return m;
  }, [rows, module]);
  return {
    isDone: (key: string) => map.get(key) ?? false,
    toggle: (key: string, done: boolean) =>
      upsert('checks', {
        id: stableUuid(`${houseId}:${module}:${key}`),
        module,
        key,
        done,
        done_by: done ? userId : null,
        done_at: done ? new Date().toISOString() : null,
      }),
    count: (keys: string[]) => keys.filter((k) => map.get(k)).length,
    reset: (keys: string[]) => keys.forEach((k) => map.get(k) && upsert('checks', { id: stableUuid(`${houseId}:${module}:${k}`), module, key: k, done: false, done_by: null, done_at: null })),
  };
}
