import { useState } from 'react';
import { useRows, upsert, remove, useMembers, useDB } from '../data/store';
import { filterByView, ownerName, ownerOptions, useViewInfo } from '../data/view';
import type { Debt, FixedExpense, IncomeSource } from '../data/types';
import { CATEGORIES, categoryEmoji, categoryName } from '../lib/finance/categories';
import { INCOME_CATALOG, incomeTypeName, type IncomeType } from '../lib/finance/income';
import { toMonthlyAmount, type Frequency } from '../lib/finance/rates';
import { formatBRL } from '../lib/format';
import { Button, MoneyInput, NumberInput, Select, Sheet, TextInput, Badge, IconButton, cx } from './ui';
import { Icon } from './icons';

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'mensal', label: 'Mensal' },
  { value: 'quinzenal', label: 'Quinzenal' },
  { value: 'semanal', label: 'Semanal' },
  { value: 'bimestral', label: 'Bimestral' },
  { value: 'trimestral', label: 'Trimestral' },
  { value: 'semestral', label: 'Semestral' },
  { value: 'anual', label: 'Anual' },
  { value: 'eventual', label: 'Eventual (não conta na média)' },
];

/** Dono padrão para novos registros: a pessoa da visão atual, ou casal na visão Casa. */
export function useDefaultOwner(): string | null {
  const { view } = useViewInfo();
  return view === 'casa' ? null : view;
}

function OwnerField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const members = useMembers();
  return <Select label="De quem é?" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} options={ownerOptions(members)} />;
}

function Row({ title, sub, value, onEdit, onDelete, owner }: { title: string; sub?: string; value: string; onEdit: () => void; onDelete: () => void; owner?: string }) {
  return (
    <li className="flex items-center gap-2 rounded-xl px-1 py-1 animate-in">
      <button type="button" onClick={onEdit} className="flex min-h-11 flex-1 items-center gap-3 rounded-lg px-2 text-left hover:bg-surface-2">
        <span className="flex-1">
          <span className="block text-sm font-medium">{title}</span>
          {(sub || owner) && (
            <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
              {sub}
              {owner && <Badge>{owner}</Badge>}
            </span>
          )}
        </span>
        <span className="tabular text-sm font-semibold">{value}</span>
      </button>
      <IconButton label={`Apagar ${title}`} onClick={onDelete} className="hover:text-danger">
        <Icon name="trash" className="size-5" />
      </IconButton>
    </li>
  );
}

// ---------- Gastos fixos ----------

export function FixedExpensesEditor({ compact }: { compact?: boolean }) {
  const { view } = useViewInfo();
  const members = useMembers();
  const all = useRows('fixed_expenses');
  const rows = filterByView(all, view);
  const owner = useDefaultOwner();
  const [edit, setEdit] = useState<Partial<FixedExpense> | null>(null);
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const save = () => {
    if (!edit) return;
    upsert('fixed_expenses', { category: 'outros', due_day: null, ...edit, name: edit.name?.trim() || categoryName(edit.category ?? 'outros'), amount: edit.amount ?? 0, owner_id: edit.owner_id ?? null } as FixedExpense);
    setEdit(null);
  };
  return (
    <div>
      {rows.length > 0 && (
        <ul className="mb-2 divide-y divide-line">
          {rows.map((r) => (
            <Row key={r.id} title={`${categoryEmoji(r.category)} ${r.name}`} sub={r.due_day ? `vence dia ${r.due_day}` : categoryName(r.category)} owner={ownerName(r.owner_id, members)} value={formatBRL(r.amount)} onEdit={() => setEdit(r)} onDelete={() => remove('fixed_expenses', r.id)} />
          ))}
        </ul>
      )}
      <div className={cx('flex items-center justify-between gap-2', rows.length > 0 && 'border-t border-line pt-3')}>
        <Button variant="secondary" onClick={() => setEdit({ category: 'moradia', owner_id: owner, amount: 0, name: '' })}>
          <Icon name="plus" className="size-5" /> Gasto fixo
        </Button>
        {!compact && rows.length > 0 && (
          <span className="text-sm text-muted">
            Total: <strong className="tabular text-ink">{formatBRL(total)}</strong>/mês
          </span>
        )}
      </div>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar gasto fixo' : 'Novo gasto fixo'} footer={<Button className="flex-1" onClick={save} disabled={!edit?.amount}>Salvar</Button>}>
        {edit && (
          <>
            <Select label="Categoria" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} options={CATEGORIES.map((c) => ({ value: c.key, label: `${c.emoji} ${c.name}` }))} />
            <TextInput label="Descrição" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Ex.: Aluguel, Netflix, Internet" />
            <MoneyInput label="Valor mensal" value={edit.amount ?? 0} onChange={(amount) => setEdit({ ...edit, amount })} error={edit.amount === 0 ? 'Informe o valor' : null} />
            <NumberInput label="Dia do vencimento (opcional)" value={edit.due_day ?? 0} min={0} max={31} onChange={(v) => setEdit({ ...edit, due_day: v ? Math.round(v) : null })} />
            <OwnerField value={edit.owner_id ?? null} onChange={(owner_id) => setEdit({ ...edit, owner_id })} />
          </>
        )}
      </Sheet>
    </div>
  );
}

// ---------- Fontes de renda ----------

export function IncomeSourcesEditor({ forMember }: { forMember?: string }) {
  const { view } = useViewInfo();
  const members = useMembers();
  const all = useRows('income_sources');
  const rows = forMember ? all.filter((r) => r.owner_id === forMember) : filterByView(all, view);
  const owner = forMember ?? useDefaultOwnerSafe(view);
  const [edit, setEdit] = useState<Partial<IncomeSource> | null>(null);
  const save = () => {
    if (!edit) return;
    upsert('income_sources', { type: 'salario', frequency: 'mensal', ...edit, name: edit.name?.trim() || incomeTypeName(edit.type ?? 'salario'), amount: edit.amount ?? 0, owner_id: edit.owner_id ?? null } as IncomeSource);
    setEdit(null);
  };
  return (
    <div>
      {rows.length > 0 && (
        <ul className="mb-2 divide-y divide-line">
          {rows.map((r) => (
            <Row
              key={r.id}
              title={`${INCOME_CATALOG.find((c) => c.type === r.type)?.emoji ?? '💰'} ${r.name}`}
              sub={`${FREQUENCIES.find((f) => f.value === r.frequency)?.label} · ${formatBRL(toMonthlyAmount(r.amount, r.frequency))}/mês`}
              owner={forMember ? undefined : ownerName(r.owner_id, members)}
              value={formatBRL(r.amount)}
              onEdit={() => setEdit(r)}
              onDelete={() => remove('income_sources', r.id)}
            />
          ))}
        </ul>
      )}
      <Button variant="secondary" onClick={() => setEdit({ type: 'salario', frequency: 'mensal', owner_id: owner, amount: 0, name: '' })}>
        <Icon name="plus" className="size-5" /> Fonte de renda
      </Button>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar fonte' : 'Nova fonte de renda'} footer={<Button className="flex-1" onClick={save} disabled={!edit?.amount}>Salvar</Button>}>
        {edit && (
          <>
            <Select label="Tipo" value={edit.type} onChange={(e) => setEdit({ ...edit, type: e.target.value as IncomeType })} options={INCOME_CATALOG.map((c) => ({ value: c.type, label: `${c.emoji} ${c.name}` }))} />
            <TextInput label="Descrição" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Ex.: Salário empresa X, Freela de design" />
            <MoneyInput label="Valor líquido" value={edit.amount ?? 0} onChange={(amount) => setEdit({ ...edit, amount })} />
            <Select label="Frequência" value={edit.frequency} onChange={(e) => setEdit({ ...edit, frequency: e.target.value as Frequency })} options={FREQUENCIES} />
            {!forMember && <OwnerField value={edit.owner_id ?? null} onChange={(owner_id) => setEdit({ ...edit, owner_id })} />}
          </>
        )}
      </Sheet>
    </div>
  );
}
function useDefaultOwnerSafe(view: string) {
  return view === 'casa' ? null : view;
}

// ---------- Dívidas ----------

export function DebtsEditor() {
  const { view } = useViewInfo();
  const members = useMembers();
  const all = useRows('debts');
  const rows = filterByView(all, view);
  const owner = useDefaultOwner();
  const [edit, setEdit] = useState<Partial<Debt> | null>(null);
  const save = () => {
    if (!edit) return;
    const balance = edit.balance ?? 0;
    upsert('debts', {
      rate_period: 'am',
      interest_type: 'composto',
      ...edit,
      name: edit.name?.trim() || 'Dívida',
      balance,
      start_balance: Math.max(edit.start_balance ?? 0, balance),
      rate: edit.rate ?? 0,
      min_payment: edit.min_payment ?? 0,
      owner_id: edit.owner_id ?? null,
    } as Debt);
    setEdit(null);
  };
  return (
    <div>
      {rows.length > 0 && (
        <ul className="mb-2 divide-y divide-line">
          {rows.map((r) => (
            <Row
              key={r.id}
              title={r.name}
              sub={`${String(r.rate).replace('.', ',')}% ${r.rate_period === 'am' ? 'a.m.' : 'a.a.'} · mín. ${formatBRL(r.min_payment)}${r.balance <= 0 ? ' · quitada 🎉' : ''}`}
              owner={ownerName(r.owner_id, members)}
              value={formatBRL(r.balance)}
              onEdit={() => setEdit(r)}
              onDelete={() => remove('debts', r.id)}
            />
          ))}
        </ul>
      )}
      <Button variant="secondary" onClick={() => setEdit({ owner_id: owner, rate_period: 'am', interest_type: 'composto', balance: 0, rate: 0, min_payment: 0, name: '' })}>
        <Icon name="plus" className="size-5" /> Dívida
      </Button>
      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Editar dívida' : 'Nova dívida'} footer={<Button className="flex-1" onClick={save} disabled={!edit?.balance && !edit?.id}>Salvar</Button>}>
        {edit && (
          <>
            <TextInput label="Nome" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} placeholder="Ex.: Cartão Nubank, Empréstimo" />
            <MoneyInput label="Saldo devedor atual" value={edit.balance ?? 0} onChange={(balance) => setEdit({ ...edit, balance })} />
            <div className="grid grid-cols-2 gap-3">
              <NumberInput label="Taxa de juros" suffix="%" value={edit.rate ?? 0} min={0} max={1000} onChange={(rate) => setEdit({ ...edit, rate })} />
              <Select label="Período" value={edit.rate_period} onChange={(e) => setEdit({ ...edit, rate_period: e.target.value as 'am' | 'aa' })} options={[{ value: 'am', label: 'ao mês' }, { value: 'aa', label: 'ao ano' }]} />
            </div>
            <Select
              label="Tipo de juros"
              value={edit.interest_type}
              hint="Na dúvida, use compostos (cartão, cheque especial e a maioria dos empréstimos)."
              onChange={(e) => setEdit({ ...edit, interest_type: e.target.value as 'composto' | 'simples' })}
              options={[{ value: 'composto', label: 'Compostos (juros sobre juros)' }, { value: 'simples', label: 'Simples' }]}
            />
            <MoneyInput label="Parcela mínima mensal" value={edit.min_payment ?? 0} onChange={(min_payment) => setEdit({ ...edit, min_payment })} />
            <OwnerField value={edit.owner_id ?? null} onChange={(owner_id) => setEdit({ ...edit, owner_id })} />
          </>
        )}
      </Sheet>
    </div>
  );
}

/** Valor extra mensal para dívidas (fica na casa). */
export function ExtraDebtField() {
  const houseId = useDB((s) => s.houseId);
  const extra = useDB((s) => (houseId ? (s.tables.houses[houseId]?.extra_debt ?? 0) : 0));
  return <MoneyInput label="Valor extra por mês para quitar dívidas" hint="Além das parcelas mínimas. Pode ser R$ 0 para começar." value={extra} onChange={(v) => houseId && upsert('houses', { id: houseId, extra_debt: v })} />;
}
