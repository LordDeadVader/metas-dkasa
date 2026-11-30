import { useMemo, useState } from 'react';
import { useSummary } from '../../data/derived';
import { useChecks } from '../../data/checks';
import { useViewInfo } from '../../data/view';
import { detectLeaks, thirtyDayPlan, type Leak } from '../../lib/finance/leaks';
import { categoryName } from '../../lib/finance/categories';
import { formatBRL, formatPct } from '../../lib/format';
import { Badge, Button, Card, CheckItem, EmptyState, PageHeader, Progress, Stat, cx } from '../../components/ui';
import { MoneyBarChart } from '../../components/charts';
import { AIPanel } from '../../components/AIPanel';

const LEVEL = ['', 'baixo', 'médio', 'alto'];
const DIFF = ['', 'fácil', 'média', 'difícil'];

function LeakCard({ l }: { l: Leak }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-xl border border-line p-3 animate-in">
      <button type="button" className="flex min-h-11 w-full items-start gap-3 text-left" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className={cx('mt-1 size-2.5 shrink-0 rounded-full', l.priority === 'alta' ? 'bg-danger' : l.priority === 'media' ? 'bg-warning' : 'bg-muted')} aria-hidden />
        <span className="flex-1">
          <span className="block font-medium">{l.title}</span>
          <span className="mt-1 flex flex-wrap gap-1.5">
            <Badge tone={l.priority === 'alta' ? 'bad' : l.priority === 'media' ? 'warn' : 'neutral'}>prioridade {l.priority === 'media' ? 'média' : l.priority}</Badge>
            <Badge>{DIFF[l.difficulty]} de cortar</Badge>
            <Badge>impacto {LEVEL[l.lifeImpact]} na rotina</Badge>
          </span>
        </span>
        <span className="text-right">
          <span className="tabular block font-bold text-success">{formatBRL(l.monthlySaving)}/mês</span>
          <span className="tabular block text-xs text-muted">{formatBRL(l.monthlySaving * 12)}/ano</span>
        </span>
      </button>
      {open && (
        <div className="mt-2 space-y-2 border-t border-line pt-2 text-sm">
          <p className="text-muted">{l.detail}</p>
          <p>
            Custo atual: <strong className="tabular">{formatBRL(l.monthlyCost)}/mês</strong>
          </p>
          <p>💡 {l.tip}</p>
          {l.items && <p className="text-xs text-muted">Itens: {l.items.join(', ')}</p>}
        </div>
      )}
    </li>
  );
}

export default function LeaksPage() {
  const s = useSummary();
  const { label } = useViewInfo();
  const people = s.house?.people_count ?? 2;
  const checks = useChecks('ralos');

  const leaks = useMemo(
    () =>
      detectLeaks({
        income: s.income,
        people: s.isHouse ? people : 1,
        fixed: s.fixed.map((e) => ({ id: e.id, category: e.category, description: e.name, amount: e.amount, fixed: true })),
        variable: s.variable.map((e) => ({ id: e.id, category: e.category, description: e.description, amount: e.amount, date: e.date })),
      }),
    [s.income, s.isHouse, people, s.fixed, s.variable],
  );
  const plan = useMemo(() => thirtyDayPlan(leaks), [leaks]);
  const totalSaving = leaks.reduce((a, l) => a + l.monthlySaving, 0);
  const spent = s.fixedTotal + s.variableAvg;

  const catData = useMemo(() => {
    const m: Record<string, number> = {};
    for (const e of s.fixed) m[e.category] = (m[e.category] ?? 0) + e.amount;
    // média mensal dos variáveis
    const months = new Set(s.variable.map((e) => e.date.slice(0, 7))).size || 1;
    for (const e of s.variable) m[e.category] = (m[e.category] ?? 0) + e.amount / Math.min(3, months);
    return Object.entries(m)
      .map(([k, v]) => ({ cat: categoryName(k).split(' (')[0], valor: Math.round(v) }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 8);
  }, [s.fixed, s.variable]);

  const done = checks.count(plan.map((p) => p.key));

  const aiData = () => ({
    visao: label,
    renda_mensal: Math.round(s.income),
    pessoas_na_casa: people,
    gastos_fixos: s.fixed.map((e) => ({ categoria: categoryName(e.category), descricao: e.name, valor: e.amount })),
    media_variaveis_por_categoria: catData,
    ralos_detectados: leaks.map((l) => ({ ralo: l.title, custo_mes: Math.round(l.monthlyCost), economia_mes: Math.round(l.monthlySaving), dificuldade: DIFF[l.difficulty], impacto: LEVEL[l.lifeImpact], prioridade: l.priority })),
  });

  const noData = s.fixed.length === 0 && s.variable.length === 0;

  return (
    <div className="space-y-4">
      <PageHeader emoji="🕳️" title="Detector de Ralos" subtitle="Onde o dinheiro escapa sem vocês perceberem — sem culpa, só escolhas." />
      {noData ? (
        <EmptyState emoji="🔍" title="Ainda não há gastos para analisar" text="Cadastre os gastos fixos e lance (ou importe) os gastos do dia a dia." to="/gastos" cta="Cadastrar gastos" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Renda mensal" value={formatBRL(s.income)} />
            <Stat label="Gastos (média/mês)" value={formatBRL(spent)} hint={s.income ? `${formatPct(spent / s.income)} da renda` : undefined} />
            <Stat label="Economia possível" value={`${formatBRL(totalSaving)}/mês`} tone="good" />
            <Stat label="Em 1 ano" value={formatBRL(totalSaving * 12)} tone="good" />
          </div>
          {s.income === 0 && <p className="rounded-xl bg-warning/10 p-3 text-sm text-warning">Sem renda cadastrada, a comparação com referências fica limitada. Cadastre a renda em Configurações.</p>}

          <Card title="Para onde vai o dinheiro">
            <MoneyBarChart data={catData} xKey="cat" series={[{ key: 'valor', name: 'Média mensal' }]} height={240} />
          </Card>

          <Card title={`Ralos encontrados (${leaks.length})`}>
            {leaks.length === 0 ? (
              <p className="text-sm text-muted">Nenhum ralo relevante! 🎉 Continuem lançando os gastos para o detector ficar mais preciso.</p>
            ) : (
              <ul className="space-y-2">
                {leaks.map((l) => (
                  <LeakCard key={l.id} l={l} />
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="Plano leve de 30 dias"
            action={
              done > 0 ? (
                <Button size="sm" variant="ghost" onClick={() => checks.reset(plan.map((p) => p.key))}>
                  Recomeçar
                </Button>
              ) : undefined
            }
          >
            <div className="mb-3 flex items-center gap-3">
              <Progress value={done / plan.length} label="Progresso do plano de 30 dias" />
              <span className="tabular shrink-0 text-sm text-muted">
                {done}/{plan.length}
              </span>
            </div>
            <ul>
              {plan.map((t) => (
                <li key={t.key}>
                  <CheckItem checked={checks.isDone(t.key)} onChange={(v) => checks.toggle(t.key, v)} sub={`Dia ${t.day}${t.weekly ? ' · semanal' : ''}`}>
                    {t.title}
                  </CheckItem>
                </li>
              ))}
            </ul>
          </Card>
          <AIPanel module="ralos" getData={aiData} />
        </>
      )}
    </div>
  );
}
