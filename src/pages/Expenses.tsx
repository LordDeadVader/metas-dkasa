import { useMemo, useRef, useState } from 'react';
import { useRows, upsert, remove, useMembers } from '../data/store';
import { filterByView, ownerName, ownerOptions, useViewInfo } from '../data/view';
import { CATEGORIES, categoryEmoji, categoryName } from '../lib/finance/categories';
import { parseStatementFile, type ImportedTx } from '../lib/importers';
import { formatBRL, formatDate, monthKey, monthName, todayISO } from '../lib/format';
import { Badge, Button, Card, EmptyState, IconButton, MoneyInput, PageHeader, Select, Sheet, TextInput } from '../components/ui';
import { FixedExpensesEditor, useDefaultOwner } from '../components/editors';
import { DonutChart } from '../components/charts';
import { Icon } from '../components/icons';
import type { VariableExpense } from '../data/types';

export default function Expenses() {
  const { view } = useViewInfo();
  const members = useMembers();
  const all = useRows('variable_expenses');
  const rows = useMemo(() => filterByView(all, view).sort((a, b) => b.date.localeCompare(a.date)), [all, view]);
  const months = useMemo(() => [...new Set([monthKey(), ...rows.map((r) => r.date.slice(0, 7))])].sort().reverse(), [rows]);
  const [month, setMonth] = useState(monthKey());
  const owner = useDefaultOwner();
  const [edit, setEdit] = useState<Partial<VariableExpense> | null>(null);
  const [imported, setImported] = useState<(ImportedTx & { keep: boolean })[] | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  const [importSource, setImportSource] = useState<'csv' | 'ofx'>('csv');
  const fileRef = useRef<HTMLInputElement>(null);

  const monthRows = rows.filter((r) => r.date.startsWith(month));
  const total = monthRows.reduce((s, r) => s + r.amount, 0);
  const byCat = Object.entries(
    monthRows.reduce<Record<string, number>>((acc, r) => {
      acc[r.category] = (acc[r.category] ?? 0) + r.amount;
      return acc;
    }, {}),
  )
    .map(([k, v]) => ({ name: `${categoryEmoji(k)} ${categoryName(k)}`, value: v }))
    .sort((a, b) => b.value - a.value);

  const save = () => {
    if (!edit?.amount) return;
    upsert('variable_expenses', { source: 'manual', import_hash: null, category: 'outros', ...edit, description: edit.description?.trim() || categoryName(edit.category ?? 'outros'), date: edit.date || todayISO(), owner_id: edit.owner_id ?? null } as VariableExpense);
    setEdit(null);
  };

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    setImportErr(null);
    try {
      const txs = await parseStatementFile(f);
      const existing = new Set(all.map((r) => r.import_hash).filter(Boolean));
      setImportSource(/\.ofx$/i.test(f.name) ? 'ofx' : 'csv');
      setImported(txs.map((t) => ({ ...t, keep: !existing.has(t.hash) })));
      if (!txs.length) setImportErr('Nenhum gasto encontrado no arquivo.');
    } catch (e) {
      setImportErr((e as Error).message);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const confirmImport = () => {
    if (!imported) return;
    for (const t of imported.filter((x) => x.keep)) {
      upsert('variable_expenses', { date: t.date, description: t.description, amount: t.amount, category: t.category, source: importSource, import_hash: t.hash, owner_id: owner });
    }
    setImported(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader emoji="🧾" title="Gastos" subtitle="Fixos do mês e gastos do dia a dia. Quanto mais completo, melhor o detector de ralos." />

      <Card title="Gastos fixos mensais">
        <FixedExpensesEditor />
      </Card>

      <Card
        title="Gastos variáveis"
        action={
          <div className="flex gap-1">
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
              <Icon name="upload" className="size-5" /> Importar
            </Button>
            <Button size="sm" onClick={() => setEdit({ date: todayISO(), category: 'mercado', owner_id: owner, amount: 0 })}>
              <Icon name="plus" className="size-5" /> Gasto
            </Button>
          </div>
        }
      >
        <input ref={fileRef} type="file" accept=".csv,.ofx,text/csv" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} aria-label="Arquivo de extrato CSV ou OFX" />
        {importErr && <p className="mb-2 text-sm text-danger" role="alert">{importErr}</p>}
        <div className="mb-3 flex items-center gap-2">
          <Select label="Mês" value={month} onChange={(e) => setMonth(e.target.value)} options={months.map((m) => ({ value: m, label: monthName(m) }))} />
          <div className="ml-auto text-right">
            <div className="text-xs text-muted">Total do mês</div>
            <div className="tabular text-lg font-bold">{formatBRL(total)}</div>
          </div>
        </div>
        {monthRows.length === 0 ? (
          <EmptyState emoji="🛒" title="Nenhum gasto neste mês" text="Lance gastos manualmente ou importe o extrato do banco (CSV ou OFX)." />
        ) : (
          <>
            <DonutChart data={byCat} />
            <ul className="mt-4 divide-y divide-line">
              {monthRows.map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-1">
                  <button type="button" onClick={() => setEdit(r)} className="flex min-h-11 flex-1 items-center gap-3 rounded-lg px-2 text-left hover:bg-surface-2">
                    <span className="text-xl" aria-hidden>{categoryEmoji(r.category)}</span>
                    <span className="flex-1">
                      <span className="block text-sm">{r.description}</span>
                      <span className="flex items-center gap-1.5 text-xs text-muted">
                        {formatDate(r.date)} {view === 'casa' && <Badge>{ownerName(r.owner_id, members)}</Badge>} {r.source !== 'manual' && <Badge>{r.source.toUpperCase()}</Badge>}
                      </span>
                    </span>
                    <span className="tabular text-sm font-semibold">{formatBRL(r.amount)}</span>
                  </button>
                  <IconButton label={`Apagar ${r.description}`} onClick={() => remove('variable_expenses', r.id)} className="hover:text-danger">
                    <Icon name="trash" className="size-5" />
                  </IconButton>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar gasto' : 'Novo gasto'} footer={<Button className="flex-1" onClick={save} disabled={!edit?.amount}>Salvar</Button>}>
        {edit && (
          <>
            <MoneyInput label="Valor" value={edit.amount ?? 0} onChange={(amount) => setEdit({ ...edit, amount })} />
            <Select label="Categoria" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} options={CATEGORIES.map((c) => ({ value: c.key, label: `${c.emoji} ${c.name}` }))} />
            <TextInput label="Descrição" value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="Ex.: iFood, Mercado, Uber" />
            <TextInput label="Data" type="date" value={edit.date ?? todayISO()} onChange={(e) => setEdit({ ...edit, date: e.target.value })} />
            <Select label="De quem é?" value={edit.owner_id ?? ''} onChange={(e) => setEdit({ ...edit, owner_id: e.target.value || null })} options={ownerOptions(members)} />
          </>
        )}
      </Sheet>

      <Sheet
        open={!!imported}
        onClose={() => setImported(null)}
        title="Revisar importação"
        footer={
          <Button className="flex-1" onClick={confirmImport} disabled={!imported?.some((x) => x.keep)}>
            Importar {imported?.filter((x) => x.keep).length ?? 0} gastos
          </Button>
        }
      >
        <p className="text-sm text-muted">Gastos já importados antes vêm desmarcados. Ajuste as categorias se precisar.</p>
        <ul className="divide-y divide-line">
          {imported?.map((t, i) => (
            <li key={t.hash + i} className="flex items-center gap-2 py-2">
              <input
                type="checkbox"
                className="size-5 accent-[var(--brand-primary)]"
                checked={t.keep}
                aria-label={`Importar ${t.description}`}
                onChange={(e) => setImported(imported.map((x, j) => (j === i ? { ...x, keep: e.target.checked } : x)))}
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{t.description}</div>
                <div className="text-xs text-muted">{formatDate(t.date)}</div>
              </div>
              <select
                aria-label="Categoria"
                className="min-h-11 max-w-32 rounded-lg border border-line bg-surface-2 px-1 text-xs"
                value={t.category}
                onChange={(e) => setImported(imported.map((x, j) => (j === i ? { ...x, category: e.target.value } : x)))}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.emoji} {c.name}
                  </option>
                ))}
              </select>
              <span className="tabular w-20 text-right text-sm">{formatBRL(t.amount)}</span>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}
