/** Exportar e importar backup em JSON. */
import { useDB, upsert, getRows } from './store';
import { TABLES, type TableName } from './types';
import { brand } from '../config/brand';

export function exportBackup() {
  const { tables, houseId } = useDB.getState();
  const data: Record<string, unknown[]> = {};
  for (const t of TABLES) data[t] = Object.values(tables[t]).filter((r) => !(r as { deleted?: boolean }).deleted);
  const payload = { app: brand.appName, version: 1, exportedAt: new Date().toISOString(), houseId, data };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-${brand.shortName.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Importa um backup para a casa atual. Os ids das pessoas do backup são mapeados para as
 * pessoas atuais na mesma ordem de cadastro. Registros com o mesmo id são substituídos.
 */
export async function importBackup(file: File): Promise<number> {
  const json = JSON.parse(await file.text());
  if (!json?.data || json.version !== 1) throw new Error('Arquivo de backup inválido.');
  const { houseId } = useDB.getState();
  if (!houseId) throw new Error('Casa não carregada.');
  const data = json.data as Record<TableName, Record<string, unknown>[]>;

  const oldMembers = [...(data.members ?? [])].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const curMembers = [...getRows('members')].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
  const memberMap = new Map<string, string>();
  oldMembers.forEach((m, i) => curMembers[i] && memberMap.set(String(m.id), curMembers[i].id));

  let count = 0;
  const strip = (r: Record<string, unknown>) => {
    const { created_at: _c, updated_at: _u, ...rest } = r;
    void _c;
    void _u;
    return rest;
  };

  const oldHouse = data.houses?.[0];
  if (oldHouse) {
    const rest = strip(oldHouse);
    upsert('houses', { ...rest, id: houseId } as never);
    count++;
  }
  for (const m of oldMembers) {
    const target = memberMap.get(String(m.id));
    if (!target) continue;
    const rest = strip(m);
    upsert('members', { ...rest, id: target, house_id: houseId } as never);
    count++;
  }
  for (const t of TABLES) {
    if (t === 'houses' || t === 'members') continue;
    for (const r of data[t] ?? []) {
      const row: Record<string, unknown> = { ...strip(r), house_id: houseId };
      if ('owner_id' in row && row.owner_id) row.owner_id = memberMap.get(String(row.owner_id)) ?? null;
      for (const k of ['done_by', 'created_by']) if (row[k]) row[k] = memberMap.get(String(row[k])) ?? null;
      upsert(t, row as never);
      count++;
    }
  }
  return count;
}
