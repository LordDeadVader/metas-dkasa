import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSummary } from '../data/derived';
import { useRows, useMe } from '../data/store';
import { useChecks } from '../data/checks';
import { useViewInfo } from '../data/view';
import { detectLeaks, thirtyDayPlan } from '../lib/finance/leaks';
import { RESILIENCE } from '../lib/finance/income';
import { recommendedSavingsRate } from '../lib/finance/savings';
import { toMonthlyRate } from '../lib/finance/rates';
import { LAUNCH_PLAN_30D } from '../lib/finance/ideas';
import { formatBRL, formatPct, monthKey } from '../lib/format';
import { Card, Progress, Stat, cx } from '../components/ui';
import { Icon, type IconName } from '../components/icons';
import { useCanShowInstall } from '../pwa/install';

interface Action {
  key: string;
  text: string;
  to: string;
  icon: IconName;
}

export default function Dashboard() {
  const s = useSummary();
  const me = useMe();
  const { label } = useViewInfo();
  const canInstall = useCanShowInstall();
  const ideas = useRows('ideas');
  const ralos = useChecks('ralos');
  const fontes = useChecks('fontes');
  const chosen = ideas.find((i) => i.chosen);
  const launch = useChecks(chosen ? `renda_extra:${chosen.id}` : 'renda_extra:none');

  const st = s.house?.settings ?? {};
  const hasExpensiveDebt = s.debts.some((d) => d.balance > 0 && toMonthlyRate(d.rate, d.rate_period) >= 0.02);
  const savingsRate =
    st.savingsRate ??
    (s.income > 0 ? recommendedSavingsRate({ income: s.income, fixedExpenses: s.fixedTotal, variableExpenses: s.variableAvg, currentReserve: s.reserve, monthlyDebtPayments: s.debtMin }, hasExpensiveDebt) : 0.1);
  const toSave = s.income * savingsRate;
  const spent = s.fixedTotal + s.variableThisMonth;
  const left = s.income - spent - s.debtMin;
  const emergencyTarget = s.essential * (st.emergencyMonths ?? 6);
  const emergencyPct = emergencyTarget > 0 ? s.reserve / emergencyTarget : 0;
  const debtPct = s.debtStart > 0 ? 1 - s.debtBalance / s.debtStart : null;
  const goalsPct = s.goals.length ? s.goals.reduce((a, g) => a + Math.min(1, g.target ? g.current / g.target : 0), 0) / s.goals.length : null;

  const actions = useMemo(() => {
    const list: Action[] = [];
    if (s.income === 0) list.push({ key: 'renda', text: 'Cadastrar a renda mensal', to: '/config', icon: 'income' });
    if (s.fixed.length === 0) list.push({ key: 'fixos', text: 'Cadastrar os gastos fixos', to: '/gastos', icon: 'receipt' });
    if (!s.variable.some((v) => v.date.startsWith(monthKey()))) list.push({ key: 'var', text: 'Lançar ou importar os gastos deste mês', to: '/gastos', icon: 'receipt' });
    const payday = st.payday ?? 5;
    const today = new Date().getDate();
    if (s.income > 0 && today >= payday - 2 && today <= payday + 3) list.push({ key: 'transf', text: `Transferir ${formatBRL(toSave)} para as metas (dia ${payday})`, to: '/poupanca', icon: 'piggy' });
    const leaks = detectLeaks({
      income: s.income,
      people: s.house?.people_count ?? 2,
      fixed: s.fixed.map((e) => ({ id: e.id, category: e.category, description: e.name, amount: e.amount, fixed: true })),
      variable: s.variable.map((e) => ({ id: e.id, category: e.category, description: e.description, amount: e.amount, date: e.date })),
    });
    if (s.fixed.length || s.variable.length)
      thirtyDayPlan(leaks)
        .filter((t) => !ralos.isDone(t.key))
        .slice(0, 2)
        .forEach((t) => list.push({ key: `r-${t.key}`, text: t.title.split(':')[0], to: '/ralos', icon: 'drain' }));
    if (chosen) {
      const next = LAUNCH_PLAN_30D.find((d) => !launch.isDone(`d${d.day}`));
      if (next) list.push({ key: 'launch', text: `${chosen.name}: ${next.title}`, to: '/renda-extra', icon: 'rocket' });
    }
    const res = RESILIENCE.find((r) => !fontes.isDone(r.key));
    if (res) list.push({ key: 'res', text: res.text, to: '/renda', icon: 'income' });
    if (s.debts.some((d) => d.balance > 0)) list.push({ key: 'div', text: 'Registrar os pagamentos de dívidas do mês', to: '/dividas', icon: 'debt' });
    return list.slice(0, 6);
  }, [s, st.payday, toSave, ralos, fontes, launch, chosen]);

  const hello = new Date().getHours() < 12 ? 'Bom dia' : new Date().getHours() < 18 ? 'Boa tarde' : 'Boa noite';

  return (
    <div className="space-y-4">
      <div className="animate-in">
        <p className="text-sm text-muted">
          {hello}
          {me?.name ? `, ${me.name}` : ''} 👋
        </p>
        <h1 className="text-2xl font-bold tracking-tight">
          {new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, (c) => c.toUpperCase())} · {label}
        </h1>
      </div>

      {canInstall && (
        <Link to="/instalar" className="flex min-h-14 items-center gap-3 rounded-2xl bg-gradient-to-r from-primary to-secondary p-4 font-semibold text-white shadow-lg animate-in">
          <Icon name="install" />
          <span className="flex-1">Instalar o app no celular</span>
          <Icon name="arrow" />
        </Link>
      )}

      <Card title="Resumo do mês">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Renda" value={formatBRL(s.income)} />
          <Stat label="Gastos" value={formatBRL(spent)} hint={`fixos ${formatBRL(s.fixedTotal)} + variáveis ${formatBRL(s.variableThisMonth)}`} />
          <Stat label="Sobrou" value={formatBRL(left)} tone={left >= 0 ? 'good' : 'bad'} hint={s.debtMin ? `após ${formatBRL(s.debtMin)} de parcelas` : undefined} />
          <Stat label="Guardar (plano)" value={formatBRL(toSave)} hint={`${formatPct(savingsRate)} da renda`} />
        </div>
        {s.income > 0 && (
          <div className="mt-3">
            <div className="mb-1 flex justify-between text-xs text-muted">
              <span>Renda usada no mês</span>
              <span>{formatPct(Math.min(9.99, (spent + s.debtMin) / s.income))}</span>
            </div>
            <Progress value={(spent + s.debtMin) / s.income} tone={(spent + s.debtMin) / s.income > 0.9 ? 'danger' : 'primary'} label="Renda usada no mês" />
          </div>
        )}
      </Card>

      <div className="grid gap-3 md:grid-cols-3">
        <ProgressCard to="/dividas" icon="debt" title="Dívidas quitadas" value={debtPct} empty="Sem dívidas 🎉" hint={s.debtBalance ? `faltam ${formatBRL(s.debtBalance)}` : undefined} tone="success" />
        <ProgressCard to="/poupanca" icon="piggy" title="Reserva de emergência" value={s.isHouse ? emergencyPct : null} empty={s.isHouse ? 'Cadastre gastos e reserva' : 'Veja na visão Casa'} hint={emergencyTarget ? `${formatBRL(s.reserve)} de ${formatBRL(emergencyTarget)}` : undefined} tone="primary" />
        <ProgressCard to="/patrimonio" icon="chart" title="Metas" value={goalsPct} empty="Crie a primeira meta" hint={s.goals.length ? `${s.goals.length} meta(s) — média de progresso` : undefined} tone="secondary" />
      </div>

      <Card title="Próximas ações">
        {actions.length === 0 ? (
          <p className="text-sm text-muted">Tudo em dia! ✨</p>
        ) : (
          <ul className="space-y-1">
            {actions.map((a) => (
              <li key={a.key}>
                <Link to={a.to} className="flex min-h-12 items-center gap-3 rounded-xl px-2 hover:bg-surface-2">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    <Icon name={a.icon} className="size-5" />
                  </span>
                  <span className="flex-1 text-sm">{a.text}</span>
                  <Icon name="arrow" className="size-4 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function ProgressCard({ to, icon, title, value, empty, hint, tone }: { to: string; icon: IconName; title: string; value: number | null; empty: string; hint?: string; tone: 'primary' | 'secondary' | 'success' }) {
  return (
    <Link to={to} className="block rounded-2xl border border-line bg-surface p-4 transition hover:border-muted animate-in">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium">
        <Icon name={icon} className="size-5 text-muted" /> {title}
      </div>
      {value === null ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <>
          <div className={cx('tabular mb-2 text-2xl font-bold')}>{formatPct(Math.min(1, Math.max(0, value)))}</div>
          <Progress value={value} tone={tone} label={title} />
          {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
        </>
      )}
    </Link>
  );
}
