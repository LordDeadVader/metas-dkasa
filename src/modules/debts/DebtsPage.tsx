import { useMemo, useState } from 'react';
import { useHouse, useRows, upsert, remove, getRows } from '../../data/store';
import { filterByView, useViewInfo } from '../../data/view';
import { simulateAll, recommend, strategyInfo, type Strategy, type DebtInput } from '../../lib/finance/debts';
import { toMonthlyRate } from '../../lib/finance/rates';
import { formatBRL, formatDate, formatPct, monthsFromNow, monthsLabel, todayISO, monthName } from '../../lib/format';
import { Badge, Button, Card, EmptyState, MoneyInput, PageHeader, Progress, Segmented, Select, Sheet, Stat, TextInput, cx } from '../../components/ui';
import { DebtsEditor, ExtraDebtField } from '../../components/editors';
import { MoneyLineChart, PALETTE } from '../../components/charts';
import { AIPanel } from '../../components/AIPanel';
import { Icon } from '../../components/icons';
import type { Debt } from '../../data/types';

function toInput(d: Debt): DebtInput {
  return { id: d.id, name: d.name, balance: d.balance, ratePercent: d.rate, ratePeriod: d.rate_period, interestType: d.interest_type, minPayment: d.min_payment };
}

export default function DebtsPage() {
  const { view, label } = useViewInfo();
  const house = useHouse();
  const all = useRows('debts');
  const payments = useRows('debt_payments');
  const debts = useMemo(() => filterByView(all, view), [all, view]);
  const active = debts.filter((d) => d.balance > 0);
  const extra = house?.extra_debt ?? 0;
  const [showList, setShowList] = useState(false);
  const [pick, setPick] = useState<Strategy | null>(null);
  const [payOpen, setPayOpen] = useState(false);

  const results = useMemo(() => (active.length ? simulateAll(active.map(toInput), extra) : null), [active, extra]);
  const rec = useMemo(() => (results ? recommend(results) : null), [results]);
  const selected: Strategy = pick ?? rec?.best ?? 'avalanche';
  const nameOf = (id: string) => debts.find((d) => d.id === id)?.name ?? '—';

  const startTotal = debts.reduce((s, d) => s + Math.max(d.start_balance || 0, d.balance), 0);
  const nowTotal = debts.reduce((s, d) => s + d.balance, 0);
  const paidPct = startTotal > 0 ? 1 - nowTotal / startTotal : 0;

  const chartData = useMemo(() => {
    if (!results) return [];
    const len = Math.min(240, Math.max(...(['snowball', 'avalanche', 'hybrid'] as const).map((s) => results[s].timeline.length)));
    const rows: Record<string, number | string>[] = [{ m: 0, snowball: nowTotal, avalanche: nowTotal, hybrid: nowTotal }];
    for (let i = 0; i < len; i++) {
      rows.push({
        m: i + 1,
        snowball: results.snowball.timeline[i]?.total ?? 0,
        avalanche: results.avalanche.timeline[i]?.total ?? 0,
        hybrid: results.hybrid.timeline[i]?.total ?? 0,
      });
    }
    return rows;
  }, [results, nowTotal]);

  const aiData = () => ({
    visao: label,
    dividas: active.map((d) => ({ nome: d.name, saldo: d.balance, juros: `${d.rate}% ${d.rate_period === 'am' ? 'a.m.' : 'a.a.'}`, juros_mensal_equivalente: formatPct(toMonthlyRate(d.rate, d.rate_period)), tipo_juros: d.interest_type, parcela_minima: d.min_payment })),
    valor_extra_mensal: extra,
    simulacoes: results
      ? Object.fromEntries(
          (['snowball', 'avalanche', 'hybrid'] as const).map((s) => [
            strategyInfo[s].name,
            { ordem: results[s].order.map(nameOf), parcela_mensal: results[s].monthlyPayment, meses: results[s].feasible ? results[s].months : 'não quita', juros_totais: Math.round(results[s].totalInterest) },
          ]),
        )
      : null,
    recomendacao_do_app: rec ? { estrategia: strategyInfo[rec.best].name, motivo: rec.reason } : null,
  });

  return (
    <div className="space-y-4">
      <PageHeader emoji="⛓️" title="Máquina de Acabar com Dívidas" subtitle="Compare bola de neve, avalanche e híbrida e siga o plano mês a mês." />

      {debts.length === 0 ? (
        <Card>
          <EmptyState emoji="🎉" title="Nenhuma dívida cadastrada" text="Se vocês têm cartão, empréstimo ou financiamento, cadastre aqui para montar o plano de quitação." />
          <div className="mt-4">
            <DebtsEditor />
          </div>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Saldo devedor" value={formatBRL(nowTotal)} tone="bad" />
            <Stat label="Parcelas mínimas" value={formatBRL(active.reduce((s, d) => s + d.min_payment, 0))} />
            <Stat label="Extra por mês" value={formatBRL(extra)} />
            <Stat label="Já quitado" value={formatPct(paidPct)} tone="good" hint={`${debts.filter((d) => d.balance <= 0).length} de ${debts.length} dívidas`} />
          </div>
          <Progress value={paidPct} tone="success" label="Progresso de quitação" />

          <Card
            title={`Dívidas (${debts.length})`}
            action={
              <Button variant="ghost" size="sm" onClick={() => setShowList((v) => !v)}>
                {showList ? 'Fechar' : 'Editar'}
              </Button>
            }
          >
            {showList ? (
              <div className="space-y-4">
                <DebtsEditor />
                <ExtraDebtField />
              </div>
            ) : (
              <ul className="space-y-2">
                {debts.map((d) => {
                  const start = Math.max(d.start_balance || 0, d.balance);
                  return (
                    <li key={d.id}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span>
                          {d.name} {d.balance <= 0 && <Badge tone="good">quitada</Badge>}
                        </span>
                        <span className="tabular text-muted">{formatBRL(d.balance)}</span>
                      </div>
                      <Progress value={start ? 1 - d.balance / start : 1} tone="success" label={`Progresso ${d.name}`} />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {results && rec && (
            <>
              <Card className="border-primary/40 bg-primary/5">
                <div className="flex items-start gap-3">
                  <span className="text-3xl" aria-hidden>🏆</span>
                  <div>
                    <p className="text-sm text-muted">Recomendação para {label}</p>
                    <h2 className="text-lg font-bold">{strategyInfo[rec.best].name}</h2>
                    <p className="mt-1 text-sm">{rec.reason}</p>
                  </div>
                </div>
              </Card>

              <Segmented label="Estratégia" value={selected} onChange={setPick} options={(['snowball', 'avalanche', 'hybrid'] as const).map((s) => ({ value: s, label: <>{strategyInfo[s].name}{s === rec.best ? ' ⭐' : ''}</> }))} />

              <div className="grid gap-3 md:grid-cols-3">
                {(['snowball', 'avalanche', 'hybrid'] as const).map((s) => {
                  const r = results[s];
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setPick(s)}
                      aria-pressed={selected === s}
                      className={cx('rounded-2xl border bg-surface p-4 text-left transition', selected === s ? 'border-primary ring-2 ring-primary/30' : 'border-line hover:border-muted')}
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold">{strategyInfo[s].name}</h3>
                        {s === rec.best && <Badge tone="primary">recomendada</Badge>}
                      </div>
                      <p className="text-xs text-muted">{strategyInfo[s].short}</p>
                      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <dt className="text-xs text-muted">Quitação</dt>
                          <dd className="font-semibold">{r.feasible ? monthsFromNow(r.months - 1) : 'não quita'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Prazo</dt>
                          <dd className="font-semibold">{r.feasible ? monthsLabel(r.months) : '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Juros totais</dt>
                          <dd className="tabular font-semibold text-danger">{formatBRL(r.totalInterest)}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-muted">Parcela/mês</dt>
                          <dd className="tabular font-semibold">{formatBRL(r.monthlyPayment)}</dd>
                        </div>
                      </dl>
                      <ol className="mt-3 space-y-0.5 text-xs text-muted">
                        {r.order.map((id, i) => (
                          <li key={id}>
                            {i + 1}. {nameOf(id)} {r.payoffMonth[id] ? `— mês ${r.payoffMonth[id]}` : ''}
                          </li>
                        ))}
                      </ol>
                    </button>
                  );
                })}
              </div>

              <Card title={`Vantagens e desvantagens — ${strategyInfo[selected].name}`}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ul className="space-y-1 text-sm">
                    {strategyInfo[selected].pros.map((p) => (
                      <li key={p}>✅ {p}</li>
                    ))}
                  </ul>
                  <ul className="space-y-1 text-sm">
                    {strategyInfo[selected].cons.map((p) => (
                      <li key={p}>⚠️ {p}</li>
                    ))}
                  </ul>
                </div>
              </Card>

              <Card title="Saldo devedor ao longo do tempo">
                <MoneyLineChart
                  data={chartData}
                  xKey="m"
                  xFormatter={(m) => (Number(m) === 0 ? 'hoje' : `mês ${m}`)}
                  series={[
                    { key: 'snowball', name: 'Bola de neve', color: PALETTE[2] },
                    { key: 'avalanche', name: 'Avalanche', color: PALETTE[1] },
                    { key: 'hybrid', name: 'Híbrida', color: PALETTE[0], dashed: true },
                  ]}
                />
              </Card>

              <Card title="Plano mensal">
                {!results[selected].feasible && <p className="mb-2 text-sm text-danger">Com este valor, os juros crescem mais rápido que os pagamentos. Aumente o extra mensal ou renegocie.</p>}
                <div className="-mx-4 overflow-x-auto px-4">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="text-left text-xs text-muted">
                        <th className="py-2 pr-2 font-medium">Mês</th>
                        <th className="py-2 pr-2 font-medium">Onde pagar</th>
                        <th className="py-2 pr-2 text-right font-medium">Pago</th>
                        <th className="py-2 text-right font-medium">Saldo após</th>
                      </tr>
                    </thead>
                    <tbody>
                      {results[selected].timeline.slice(0, 24).map((row) => (
                        <tr key={row.month} className="border-t border-line align-top">
                          <td className="py-2 pr-2 whitespace-nowrap">{monthsFromNow(row.month - 1)}</td>
                          <td className="py-2 pr-2 text-xs">
                            {Object.entries(row.payments)
                              .filter(([, v]) => v > 0.5)
                              .sort((a, b) => b[1] - a[1])
                              .map(([id, v]) => (
                                <div key={id}>
                                  {nameOf(id)}: <span className="tabular">{formatBRL(v)}</span>
                                  {results[selected].payoffMonth[id] === row.month && ' 🎉'}
                                </div>
                              ))}
                          </td>
                          <td className="tabular py-2 pr-2 text-right">{formatBRL(row.paid)}</td>
                          <td className="tabular py-2 text-right">{formatBRL(row.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {results[selected].timeline.length > 24 && <p className="mt-2 text-xs text-muted">Mostrando os primeiros 24 meses de {results[selected].timeline.length}.</p>}
              </Card>
            </>
          )}

          <Tracking debts={debts} payments={payments} planned={results?.[selected].monthlyPayment ?? 0} onAdd={() => setPayOpen(true)} />
          <PaymentSheet open={payOpen} onClose={() => setPayOpen(false)} debts={active} />
          <AIPanel module="dividas" getData={aiData} />
        </>
      )}
    </div>
  );
}

function Tracking({ debts, payments, planned, onAdd }: { debts: Debt[]; payments: { id: string; debt_id: string; date: string; amount: number; note: string | null }[]; planned: number; onAdd: () => void }) {
  const ids = new Set(debts.map((d) => d.id));
  const mine = payments.filter((p) => ids.has(p.debt_id)).sort((a, b) => b.date.localeCompare(a.date));
  const byMonth = new Map<string, number>();
  for (const p of mine) byMonth.set(p.date.slice(0, 7), (byMonth.get(p.date.slice(0, 7)) ?? 0) + p.amount);
  const months = [...byMonth.keys()].sort().reverse().slice(0, 6);
  const undo = (id: string) => {
    const p = getRows('debt_payments').find((x) => x.id === id);
    const d = p && getRows('debts').find((x) => x.id === p.debt_id);
    if (p && d) upsert('debts', { id: d.id, balance: d.balance + p.amount });
    remove('debt_payments', id);
  };
  return (
    <Card
      title="Acompanhamento: real × planejado"
      action={
        <Button size="sm" onClick={onAdd}>
          <Icon name="plus" className="size-5" /> Pagamento
        </Button>
      }
    >
      {months.length === 0 ? (
        <p className="text-sm text-muted">Registre os pagamentos feitos para comparar com o plano. O saldo da dívida é atualizado automaticamente.</p>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-1 font-medium">Mês</th>
                <th className="py-1 text-right font-medium">Planejado</th>
                <th className="py-1 text-right font-medium">Real</th>
                <th className="py-1 text-right font-medium">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {months.map((m) => {
                const real = byMonth.get(m) ?? 0;
                const diff = real - planned;
                return (
                  <tr key={m} className="border-t border-line">
                    <td className="py-2 capitalize">{monthName(m)}</td>
                    <td className="tabular py-2 text-right">{formatBRL(planned)}</td>
                    <td className="tabular py-2 text-right">{formatBRL(real)}</td>
                    <td className={cx('tabular py-2 text-right font-medium', diff >= 0 ? 'text-success' : 'text-warning')}>{diff >= 0 ? '+' : ''}{formatBRL(diff)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <h3 className="mb-1 mt-4 text-sm font-semibold">Últimos pagamentos</h3>
          <ul className="divide-y divide-line text-sm">
            {mine.slice(0, 10).map((p) => (
              <li key={p.id} className="flex items-center gap-2 py-1">
                <span className="flex-1">
                  {formatDate(p.date)} · {debts.find((d) => d.id === p.debt_id)?.name}
                  {p.note && <span className="text-muted"> — {p.note}</span>}
                </span>
                <span className="tabular font-medium">{formatBRL(p.amount)}</span>
                <button type="button" className="min-h-11 px-2 text-xs text-muted hover:text-danger" onClick={() => undo(p.id)}>
                  desfazer
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function PaymentSheet({ open, onClose, debts }: { open: boolean; onClose: () => void; debts: Debt[] }) {
  const [debtId, setDebtId] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const id = debtId || debts[0]?.id || '';
  const save = () => {
    const d = debts.find((x) => x.id === id);
    if (!d || amount <= 0) return;
    upsert('debt_payments', { debt_id: d.id, amount, date, note: note.trim() || null });
    upsert('debts', { id: d.id, balance: Math.max(0, d.balance - amount) });
    setAmount(0);
    setNote('');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Registrar pagamento" footer={<Button className="flex-1" onClick={save} disabled={!id || amount <= 0}>Salvar</Button>}>
      <Select label="Dívida" value={id} onChange={(e) => setDebtId(e.target.value)} options={debts.map((d) => ({ value: d.id, label: `${d.name} (${formatBRL(d.balance)})` }))} />
      <MoneyInput label="Valor pago" value={amount} onChange={setAmount} hint="Desconta do saldo devedor. Se a parcela tiver juros, ajuste o saldo depois em Editar." />
      <TextInput label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <TextInput label="Observação (opcional)" value={note} onChange={(e) => setNote(e.target.value)} />
    </Sheet>
  );
}
