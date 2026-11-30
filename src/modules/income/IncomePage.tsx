import { useMemo } from 'react';
import { useSummary } from '../../data/derived';
import { useMembers } from '../../data/store';
import { useChecks } from '../../data/checks';
import { useViewInfo } from '../../data/view';
import { INCOME_CATALOG, RESILIENCE, concentration, dependence, incomeTypeName, suggestOrder, type IncomeTypeInfo } from '../../lib/finance/income';
import { toMonthlyAmount } from '../../lib/finance/rates';
import { formatBRL, formatPct, monthsFromNow } from '../../lib/format';
import { Badge, Card, CheckItem, PageHeader, Progress, Stat, cx } from '../../components/ui';
import { IncomeSourcesEditor } from '../../components/editors';
import { DonutChart } from '../../components/charts';
import { AIPanel } from '../../components/AIPanel';

function Dots({ n, label, invert }: { n: number; label: string; invert?: boolean }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${label}: ${n} de 5`} role="img">
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} className={cx('size-2 rounded-full', i <= n ? (invert ? 'bg-warning' : 'bg-primary') : 'bg-line')} />
      ))}
    </span>
  );
}



function buildPlan(top: IncomeTypeInfo[]) {
  const [a, b, c] = top;
  const months: { m: number; text: string }[] = [];
  if (a) {
    months.push({ m: 1, text: `Pesquisar e definir a oferta de "${a.name}"` });
    months.push({ m: 2, text: `Começar "${a.name}" em pequena escala (primeiro dinheiro)` });
    months.push({ m: 3, text: `Ajustar preço/processo de "${a.name}" e medir o ganho por hora` });
  }
  if (b) {
    months.push({ m: 4, text: `Estudar "${b.name}": custos, riscos e primeiros passos` });
    months.push({ m: 5, text: `Iniciar "${b.name}" com o mínimo possível` });
    months.push({ m: 6, text: 'Revisão do semestre: o que manter, ampliar ou cortar' });
  }
  if (c) {
    months.push({ m: 7, text: `Planejar "${c.name}"` });
    months.push({ m: 8, text: `Testar "${c.name}"` });
    months.push({ m: 9, text: 'Reinvestir parte dos ganhos extras nas fontes que mais rendem' });
  }
  months.push({ m: 10, text: 'Automatizar ou padronizar o que der (menos horas, mesmo ganho)' });
  months.push({ m: 11, text: 'Direcionar renda extra para reserva e metas' });
  months.push({ m: 12, text: 'Revisão anual: comparar a concentração de renda com o início' });
  return months.sort((x, y) => x.m - y.m);
}

export default function IncomePage() {
  const s = useSummary();
  const { view, label, isHouse } = useViewInfo();
  const members = useMembers();
  const checks = useChecks('fontes');
  const viewMembers = isHouse ? members : members.filter((m) => m.id === view);

  const byType = useMemo(() => {
    const m = new Map<string, number>();
    for (const src of s.sources) m.set(src.type, (m.get(src.type) ?? 0) + toMonthlyAmount(src.amount, src.frequency));
    // membros sem fontes cadastradas: renda líquida conta como salário
    for (const mem of viewMembers) if (!s.sources.some((x) => x.owner_id === mem.id) && mem.net_income > 0) m.set('salario', (m.get('salario') ?? 0) + mem.net_income);
    return [...m.entries()].map(([type, monthly]) => ({ type: type as IncomeTypeInfo['type'], monthly }));
  }, [s.sources, viewMembers]);

  const dep = dependence(byType);
  const conc = concentration(byType);
  const suggestions = suggestOrder({
    capital: s.house?.capital ?? 0,
    hoursPerWeek: viewMembers.reduce((a, m) => a + (m.hours_per_week || 0), 0),
    skills: viewMembers.flatMap((m) => m.skills),
    existing: byType.map((b) => b.type),
  });
  const newOnes = suggestions.filter((x) => !byType.some((b) => b.type === x.info.type)).map((x) => x.info);
  const plan = buildPlan(newOnes.slice(0, 3));

  const aiData = () => ({
    visao: label,
    fontes: dep.map((d) => ({ tipo: incomeTypeName(d.type), mensal: Math.round(d.monthly), dependencia: formatPct(d.share) })),
    concentracao: { indice_hhi: conc.hhi.toFixed(2), nivel: conc.level },
    capital_disponivel: s.house?.capital ?? 0,
    horas_semana: viewMembers.reduce((a, m) => a + (m.hours_per_week || 0), 0),
    habilidades: [...new Set(viewMembers.flatMap((m) => m.skills))],
    ideias: [...new Set(viewMembers.flatMap((m) => m.ideas))],
    sugestao_do_app: suggestions.slice(0, 4).map((x) => ({ fonte: x.info.name, motivos: x.reasons })),
  });

  return (
    <div className="space-y-4">
      <PageHeader emoji="🗺️" title="Mapa de Fontes de Renda" subtitle="Mais fontes, menos dependência de uma só." />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Renda mensal" value={formatBRL(s.income)} />
        <Stat label="Fontes" value={dep.length} />
        <Stat label="Concentração" value={conc.level === 'alta' ? 'Alta' : conc.level === 'media' ? 'Média' : 'Baixa'} tone={conc.level === 'alta' ? 'bad' : conc.level === 'media' ? 'warn' : 'good'} hint={`índice ${conc.hhi.toFixed(2)} (0 a 1)`} />
      </div>

      <Card title="Dependência de cada fonte">
        {dep.length ? (
          <>
            <DonutChart data={dep.map((d) => ({ name: incomeTypeName(d.type), value: d.monthly }))} />
            <div className="mt-4">
              <div className="mb-1 flex justify-between text-xs text-muted">
                <span>Diversificada</span>
                <span>Concentrada</span>
              </div>
              <Progress value={conc.hhi} tone={conc.level === 'alta' ? 'danger' : conc.level === 'media' ? 'secondary' : 'success'} label="Concentração de renda" />
              <p className="mt-2 text-sm">{conc.label}</p>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">Cadastre as fontes de renda abaixo.</p>
        )}
        <div className="mt-4 border-t border-line pt-4">
          <IncomeSourcesEditor />
        </div>
      </Card>

      <Card title="Ordem sugerida para vocês">
        <p className="mb-3 text-sm text-muted">Cruzando capital ({formatBRL(s.house?.capital ?? 0)}), horas livres e habilidades cadastradas.</p>
        <ol className="space-y-2">
          {suggestions.map((x, i) => (
            <li key={x.info.type} className="flex gap-3 rounded-xl bg-surface-2 p-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/15 font-bold text-primary">{i + 1}</span>
              <div>
                <div className="font-medium">
                  {x.info.emoji} {x.info.name} {byType.some((b) => b.type === x.info.type) && <Badge tone="good">já tem</Badge>}
                </div>
                {x.reasons.length > 0 && <div className="text-xs text-muted">{x.reasons.join(' · ')}</div>}
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Catálogo de fontes de renda">
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="py-2 font-medium">Fonte</th>
                <th className="py-2 font-medium">Dificuldade</th>
                <th className="py-2 font-medium">Custo inicial</th>
                <th className="py-2 font-medium">Tempo até render</th>
                <th className="py-2 font-medium">Risco</th>
                <th className="py-2 font-medium">Escala</th>
                <th className="py-2 font-medium">Ordem</th>
              </tr>
            </thead>
            <tbody>
              {INCOME_CATALOG.map((c) => (
                <tr key={c.type} className="border-t border-line align-top">
                  <td className="py-2 pr-2">
                    <div className="font-medium">
                      {c.emoji} {c.name}
                    </div>
                    <div className="max-w-56 text-xs text-muted">{c.description}</div>
                  </td>
                  <td className="py-2">
                    <Dots n={c.difficulty} label="Dificuldade" invert />
                  </td>
                  <td className="py-2">
                    <Dots n={c.initialCost} label="Custo" invert />
                  </td>
                  <td className="py-2 text-xs">{c.timeToIncome}</td>
                  <td className="py-2">
                    <Dots n={c.risk} label="Risco" invert />
                  </td>
                  <td className="py-2">
                    <Dots n={c.scalability} label="Escalabilidade" />
                  </td>
                  <td className="py-2 text-center font-bold">{c.recommendedOrder}º</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Plano de 12 meses">
        <ol className="relative ml-3 border-l-2 border-line">
          {plan.map((p) => (
            <li key={p.m} className="relative pb-1 pl-4">
              <span className={cx('absolute -left-[7px] top-4 size-3 rounded-full', checks.isDone(`m${p.m}`) ? 'bg-primary' : 'bg-line')} aria-hidden />
              <CheckItem checked={checks.isDone(`m${p.m}`)} onChange={(v) => checks.toggle(`m${p.m}`, v)} sub={`Mês ${p.m} · ${monthsFromNow(p.m - 1)}`}>
                {p.text}
              </CheckItem>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="Checklist de resistência financeira">
        <Progress value={checks.count(RESILIENCE.map((r) => r.key)) / RESILIENCE.length} label="Checklist de resistência" />
        <ul className="mt-3">
          {RESILIENCE.map((r) => (
            <li key={r.key}>
              <CheckItem checked={checks.isDone(r.key)} onChange={(v) => checks.toggle(r.key, v)}>
                {r.text}
              </CheckItem>
            </li>
          ))}
        </ul>
      </Card>
      <AIPanel module="fontes" getData={aiData} />
    </div>
  );
}
