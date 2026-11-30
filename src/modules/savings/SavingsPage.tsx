import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSummary } from '../../data/derived';
import { upsert } from '../../data/store';
import { useViewInfo } from '../../data/view';
import { emergencyTargets, gradualPlan, monthlySurplus, recommendedSavingsRate, scenarioAmounts, simulateSequential, type SavingsGoal } from '../../lib/finance/savings';
import { annualToMonthly, toMonthlyRate } from '../../lib/finance/rates';
import { formatBRL, formatPct, monthsLabel, monthsFromNow } from '../../lib/format';
import { uuid } from '../../lib/id';
import { Badge, Button, Card, EmptyState, IconButton, NumberInput, PageHeader, Progress, Stat, TextInput } from '../../components/ui';
import { MoneyLineChart, PALETTE } from '../../components/charts';
import { AIPanel } from '../../components/AIPanel';
import { Icon } from '../../components/icons';
import { downloadICS, requestNotifications } from './reminders';
import type { CoupleRule, HouseSettings } from '../../data/types';

const DEFAULT_RULES: CoupleRule[] = [
  { id: 'r1', text: 'A reserva de emergência só é usada para emergência de verdade: saúde, perda de renda ou conserto essencial.' },
  { id: 'r2', text: 'Gastos acima de R$ 500 fora do planejado são conversados antes.' },
  { id: 'r3', text: 'A transferência para as metas acontece no dia do pagamento, antes de qualquer outro gasto.' },
  { id: 'r4', text: 'Se tirar da reserva, a prioridade número 1 é repor.' },
  { id: 'r5', text: 'Cada um tem um valor livre por mês, sem precisar explicar.' },
];

function accountFor(kind: string, months?: number | null): string {
  if (kind === 'emergencia' || kind === 'reserva') return 'Caixinha separada com liquidez diária e baixo risco (renda fixa pós-fixada)';
  if (months != null && months <= 24) return 'Caixinha separada em renda fixa, resgatável perto do prazo';
  return 'Conta de investimentos separada, de acordo com o prazo da meta';
}

export default function SavingsPage() {
  const s = useSummary();
  const { label } = useViewInfo();
  const house = s.house;
  const st: HouseSettings = house?.settings ?? {};
  const setSt = (patch: Partial<HouseSettings>) => house && upsert('houses', { id: house.id, settings: { ...st, ...patch } });
  const [newRule, setNewRule] = useState('');
  const [notifMsg, setNotifMsg] = useState<string | null>(null);

  const emergencyMonths = st.emergencyMonths ?? 6;
  const investRateAA = st.investRate ?? 10;
  const monthlyRate = annualToMonthly(investRateAA / 100);
  const essential = s.essential;
  const targets = emergencyTargets(essential);
  const reserve = s.house?.reserve ?? 0;
  const hasExpensiveDebt = s.debts.some((d) => d.balance > 0 && toMonthlyRate(d.rate, d.rate_period) >= 0.02);
  const profile = { income: s.income, fixedExpenses: s.fixedTotal, variableExpenses: s.variableAvg, currentReserve: reserve, monthlyDebtPayments: s.debtMin };
  const surplus = monthlySurplus(profile);
  const recRate = recommendedSavingsRate(profile, hasExpensiveDebt);
  const rate = st.savingsRate ?? recRate;
  const monthlyAmount = s.income * rate;

  const ladder: (SavingsGoal & { kind: string; months?: number | null })[] = useMemo(() => {
    const t1 = targets.starter;
    const t2 = essential * emergencyMonths;
    const list: (SavingsGoal & { kind: string; months?: number | null })[] = [
      { id: 'e1', name: '1ª meta: 1 mês de gastos', target: t1, current: Math.min(reserve, t1), kind: 'emergencia' },
      { id: 'e2', name: `Reserva de ${emergencyMonths} meses`, target: Math.max(0, t2 - t1), current: Math.max(0, Math.min(reserve - t1, t2 - t1)), kind: 'reserva' },
    ];
    const goals = [...s.goals].filter((g) => g.kind !== 'emergencia' && g.kind !== 'reserva').sort((a, b) => a.priority - b.priority);
    for (const g of goals) {
      const months = g.deadline ? Math.max(0, Math.round((new Date(g.deadline).getTime() - Date.now()) / (30.44 * 86400000))) : null;
      list.push({ id: g.id, name: g.name, target: g.target, current: g.current, kind: g.kind, months });
    }
    return list;
  }, [targets.starter, essential, emergencyMonths, reserve, s.goals]);

  const scenarios = useMemo(() => {
    const amounts = scenarioAmounts(s.income, surplus, recRate);
    return (['pequeno', 'medio', 'agressivo'] as const).map((k) => ({ key: k, ...simulateSequential(ladder, amounts[k], monthlyRate, 600, k) }));
  }, [s.income, surplus, recRate, ladder, monthlyRate]);

  const chart = useMemo(() => {
    const maxM = Math.min(120, Math.max(12, ...scenarios.flatMap((sc) => Object.values(sc.monthsPerGoal).filter((v): v is number => v != null))));
    const rows: Record<string, number>[] = [];
    for (let m = 0; m <= maxM; m++) {
      const row: Record<string, number> = { m };
      for (const sc of scenarios) row[sc.key] = sc.series.find((p) => p.month === m)?.total ?? sc.series[sc.series.length - 1].total;
      rows.push(row);
    }
    return rows;
  }, [scenarios]);

  const gradual = gradualPlan(rate, st.increaseStep ?? 0.01, st.increaseEveryMonths ?? 3, 0.3, 24);
  const rules = st.rules ?? DEFAULT_RULES;
  const totalTarget = targets.starter + Math.max(0, essential * emergencyMonths - targets.starter);
  const emergencyPct = totalTarget > 0 ? Math.min(1, reserve / totalTarget) : 0;

  const enableReminders = async (on: boolean) => {
    if (on) {
      const ok = await requestNotifications();
      setNotifMsg(ok ? 'Lembretes ativados. Eles aparecem quando o app é aberto no dia do pagamento.' : 'Notificações bloqueadas neste aparelho. Use "Adicionar ao calendário".');
      setSt({ reminders: ok, payday: st.payday ?? 5 });
    } else setSt({ reminders: false });
  };

  const aiData = () => ({
    visao: label,
    renda_mensal: Math.round(s.income),
    gastos_fixos: Math.round(s.fixedTotal),
    media_gastos_variaveis: Math.round(s.variableAvg),
    parcelas_dividas: Math.round(s.debtMin),
    sobra_mensal_estimada: Math.round(surplus),
    reserva_atual: reserve,
    objetivo_principal: house?.main_goal,
    porcentagem_recomendada_pelo_app: formatPct(recRate),
    porcentagem_escolhida: formatPct(rate),
    metas_em_ordem: ladder.map((g) => ({ meta: g.name, alvo: Math.round(g.target), atual: Math.round(g.current) })),
    cenarios: scenarios.map((sc) => ({ cenario: sc.key, aporte_mensal: sc.monthly, meses_por_meta: Object.fromEntries(ladder.map((g) => [g.name, sc.monthsPerGoal[g.id]])) })),
    regras_do_casal: rules.map((r) => r.text),
  });

  if (!house) return null;

  return (
    <div className="space-y-4">
      <PageHeader emoji="🐷" title="Poupança no Automático" subtitle="Quanto guardar, para onde e em que ordem — decidido uma vez, repetido todo mês." />

      {s.income === 0 ? (
        <EmptyState emoji="💸" title="Cadastre a renda primeiro" text="Com renda e gastos fixos o app calcula quanto dá para guardar." to="/config" cta="Ir para Meus dados" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Sobra estimada/mês" value={formatBRL(surplus)} tone={surplus >= 0 ? 'good' : 'bad'} />
            <Stat label="% recomendada" value={formatPct(recRate)} hint={hasExpensiveDebt ? 'menor por causa de dívidas caras' : 'da renda líquida'} />
            <Stat label="Guardar por mês" value={formatBRL(monthlyAmount)} tone="good" />
            <Stat label="Reserva de emergência" value={formatPct(emergencyPct)} hint={`${formatBRL(reserve)} de ${formatBRL(totalTarget)}`} />
          </div>

          <Card title="Quanto e quando guardar">
            <div className="grid gap-4 sm:grid-cols-3">
              <NumberInput label="% da renda para guardar" suffix="%" value={Math.round(rate * 1000) / 10} min={0} max={90} onChange={(v) => setSt({ savingsRate: v / 100 })} hint={`Recomendado: ${formatPct(recRate)}`} />
              <NumberInput label="Dia da transferência" value={st.payday ?? 5} min={1} max={31} onChange={(v) => setSt({ payday: Math.max(1, Math.min(31, Math.round(v))) })} hint="De preferência o dia do pagamento" />
              <NumberInput label="Rendimento estimado" suffix="% a.a." value={investRateAA} min={0} max={50} onChange={(v) => setSt({ investRate: v })} hint="Usado só nas simulações" />
            </div>
            {surplus > 0 && monthlyAmount > surplus && <p className="mt-3 text-sm text-warning">Atenção: o valor escolhido é maior que a sobra estimada ({formatBRL(surplus)}).</p>}
            {surplus <= 0 && <p className="mt-3 text-sm text-warning">Os gastos já consomem toda a renda. Comecem com 1% (o hábito importa) e vejam o Detector de Ralos.</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant={st.reminders ? 'secondary' : 'primary'} onClick={() => enableReminders(!st.reminders)}>
                <Icon name="bell" className="size-5" /> {st.reminders ? 'Desativar lembretes' : 'Ativar lembretes'}
              </Button>
              <Button variant="secondary" onClick={() => downloadICS(st.payday ?? 5, Math.round(rate * 100))}>
                <Icon name="calendar" className="size-5" /> Adicionar ao calendário
              </Button>
            </div>
            {notifMsg && <p className="mt-2 text-xs text-muted">{notifMsg}</p>}
          </Card>

          <Card title="Ordem das metas" action={<Link to="/patrimonio" className="min-h-11 content-center text-sm font-medium text-primary">+ Metas</Link>}>
            <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
              Reserva ideal:
              {[3, 4, 5, 6].map((n) => (
                <button key={n} type="button" onClick={() => setSt({ emergencyMonths: n })} className={`min-h-11 rounded-lg px-3 ${emergencyMonths === n ? 'bg-primary text-white' : 'bg-surface-2'}`}>
                  {n} meses
                </button>
              ))}
            </div>
            <ol className="space-y-4">
              {ladder.map((g, i) => {
                const med = scenarios[1].monthsPerGoal[g.id];
                return (
                  <li key={g.id}>
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <span className="font-medium">
                        {i + 1}. {g.name}
                      </span>
                      <span className="tabular text-sm text-muted">
                        {formatBRL(g.current)} / {formatBRL(g.target)}
                      </span>
                    </div>
                    <Progress value={g.target ? g.current / g.target : 1} tone={i < 2 ? 'primary' : 'secondary'} label={g.name} />
                    <div className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted">
                      <Badge>{accountFor(g.kind, g.months)}</Badge>
                      <span>Cenário médio: {med === 0 ? 'concluída ✅' : med == null ? '—' : `${monthsLabel(med)} (${monthsFromNow(med)})`}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
            {essential === 0 && <p className="mt-3 text-sm text-warning">Sem gastos cadastrados, a reserva de emergência fica em R$ 0. Cadastre os gastos fixos.</p>}
          </Card>

          <Card title="Pequeno × médio × agressivo">
            <div className="mb-3 grid grid-cols-3 gap-2">
              {scenarios.map((sc, i) => (
                <div key={sc.key} className="rounded-xl bg-surface-2 p-2 text-center">
                  <div className="text-xs capitalize text-muted">{sc.key === 'medio' ? 'médio' : sc.key}</div>
                  <div className="tabular font-bold" style={{ color: PALETTE[i] }}>
                    {formatBRL(sc.monthly)}
                  </div>
                  <div className="text-[11px] text-muted">{s.income ? formatPct(sc.monthly / s.income) : ''}/mês</div>
                </div>
              ))}
            </div>
            <MoneyLineChart
              data={chart}
              xKey="m"
              xFormatter={(m) => (Number(m) === 0 ? 'hoje' : `mês ${m}`)}
              series={scenarios.map((sc, i) => ({ key: sc.key, name: sc.key === 'medio' ? 'Médio' : sc.key === 'pequeno' ? 'Pequeno' : 'Agressivo', color: PALETTE[i] }))}
            />
            <div className="-mx-4 mt-3 overflow-x-auto px-4">
              <table className="w-full min-w-[380px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted">
                    <th className="py-1 font-medium">Meta</th>
                    <th className="py-1 font-medium">Pequeno</th>
                    <th className="py-1 font-medium">Médio</th>
                    <th className="py-1 font-medium">Agressivo</th>
                  </tr>
                </thead>
                <tbody>
                  {ladder.map((g) => (
                    <tr key={g.id} className="border-t border-line">
                      <td className="py-2 pr-2">{g.name}</td>
                      {scenarios.map((sc) => (
                        <td key={sc.key} className="py-2 pr-2 text-xs">
                          {monthsLabel(sc.monthsPerGoal[g.id])}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Aumentar aos poucos">
            <p className="mb-3 text-sm text-muted">
              Subir {formatPct(st.increaseStep ?? 0.01)} a cada {st.increaseEveryMonths ?? 3} meses quase não se sente no dia a dia.
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {gradual.map((g) => (
                <div key={g.month} className="min-w-20 rounded-xl bg-surface-2 p-2 text-center">
                  <div className="text-[11px] text-muted">{g.month === 0 ? 'agora' : monthsFromNow(g.month)}</div>
                  <div className="font-bold">{formatPct(g.rate)}</div>
                  <div className="tabular text-[11px] text-muted">{formatBRL(s.income * g.rate)}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card title="🤝 Acordo do casal">
            <ul className="space-y-1">
              {rules.map((r) => (
                <li key={r.id} className="flex items-start gap-2">
                  <input
                    aria-label="Regra"
                    className="min-h-11 flex-1 rounded-lg bg-transparent px-2 text-sm hover:bg-surface-2 focus:bg-surface-2"
                    value={r.text}
                    onChange={(e) => setSt({ rules: rules.map((x) => (x.id === r.id ? { ...x, text: e.target.value } : x)) })}
                  />
                  <IconButton label="Remover regra" onClick={() => setSt({ rules: rules.filter((x) => x.id !== r.id) })}>
                    <Icon name="trash" className="size-5" />
                  </IconButton>
                </li>
              ))}
            </ul>
            <form
              className="mt-2 flex items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newRule.trim()) return;
                setSt({ rules: [...rules, { id: uuid(), text: newRule.trim() }] });
                setNewRule('');
              }}
            >
              <div className="flex-1">
                <TextInput label="Nova regra" value={newRule} onChange={(e) => setNewRule(e.target.value)} placeholder="Ex.: Bônus e 13º: metade vai para as metas" />
              </div>
              <Button type="submit" variant="secondary" disabled={!newRule.trim()}>
                Adicionar
              </Button>
            </form>
          </Card>
          <AIPanel module="poupanca" getData={aiData} />
        </>
      )}
    </div>
  );
}
