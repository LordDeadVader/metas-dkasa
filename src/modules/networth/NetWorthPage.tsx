import { useEffect, useMemo, useState } from 'react';
import { useSummary } from '../../data/derived';
import { useRows, upsert, remove, useMembers, useDB } from '../../data/store';
import { ownerName, ownerOptions, useViewInfo } from '../../data/view';
import { compoundSeries, requiredMonthly, monthsToReach } from '../../lib/finance/compound';
import { annualToMonthly } from '../../lib/finance/rates';
import { formatBRL, formatDate, monthKey, monthName, monthsLabel } from '../../lib/format';
import { stableUuid } from '../../lib/id';
import { Badge, Button, Card, Disclaimer, EmptyState, IconButton, MoneyInput, NumberInput, PageHeader, Progress, Select, Sheet, Stat, TextInput } from '../../components/ui';
import { DonutChart, MoneyLineChart, PALETTE } from '../../components/charts';
import { AIPanel } from '../../components/AIPanel';
import { Icon } from '../../components/icons';
import { useDefaultOwner } from '../../components/editors';
import type { Asset, AssetKind, Goal, GoalKind } from '../../data/types';

const ASSET_KINDS: { value: AssetKind; label: string }[] = [
  { value: 'renda_fixa', label: '🏦 Renda fixa' },
  { value: 'renda_variavel', label: '📈 Renda variável' },
  { value: 'previdencia', label: '🧓 Previdência' },
  { value: 'imovel', label: '🏠 Imóvel' },
  { value: 'veiculo', label: '🚗 Veículo' },
  { value: 'reserva', label: '🛟 Outra reserva' },
  { value: 'outros', label: '📦 Outros bens' },
];
const GOAL_KINDS: { value: GoalKind; label: string }[] = [
  { value: 'imovel', label: '🏠 Imóvel (entrada)' },
  { value: 'viagem', label: '✈️ Viagem' },
  { value: 'carro', label: '🚗 Carro' },
  { value: 'estudos', label: '🎓 Estudos' },
  { value: 'investimento', label: '📈 Investimento' },
  { value: 'outro', label: '✨ Outro' },
];
const kindLabel = (k: string) => (ASSET_KINDS.find((a) => a.value === k)?.label ?? k).replace(/^\S+\s/, '');

function monthsUntil(date: string | null): number | null {
  if (!date) return null;
  const d = new Date(date + 'T12:00:00');
  const now = new Date();
  return Math.max(0, (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth());
}

export default function NetWorthPage() {
  const s = useSummary();
  const { label, isHouse } = useViewInfo();
  const members = useMembers();
  const houseId = useDB((st) => st.houseId);
  const snapshots = useRows('net_worth_snapshots');
  const owner = useDefaultOwner();
  const rateAA = s.house?.settings?.investRate ?? 10;
  const monthlyRate = annualToMonthly(rateAA / 100);
  const [assetEdit, setAssetEdit] = useState<Partial<Asset> | null>(null);
  const [goalEdit, setGoalEdit] = useState<Partial<Goal> | null>(null);
  const [sim, setSim] = useState({ initial: 1000, monthly: 300, rate: rateAA, years: 10 });

  const assetsTotal = s.assetsTotal + s.reserve;
  const liabilities = s.debtBalance;
  const netWorth = assetsTotal - liabilities;

  // Foto mensal do patrimônio da casa (um registro por mês, mesmo id nos dois celulares)
  useEffect(() => {
    if (!isHouse || !houseId) return;
    const mk = monthKey();
    const id = stableUuid(`${houseId}:nw:${mk}`);
    const cur = useDB.getState().tables.net_worth_snapshots[id];
    if (!cur || Math.abs(cur.assets - assetsTotal) > 0.5 || Math.abs(cur.liabilities - liabilities) > 0.5) {
      if (assetsTotal === 0 && liabilities === 0 && !cur) return;
      upsert('net_worth_snapshots', { id, month: mk, assets: assetsTotal, liabilities });
    }
  }, [isHouse, houseId, assetsTotal, liabilities]);

  const history = useMemo(
    () =>
      [...snapshots]
        .sort((a, b) => a.month.localeCompare(b.month))
        .slice(-24)
        .map((x) => ({ m: x.month, ativos: x.assets, dividas: x.liabilities, liquido: x.assets - x.liabilities })),
    [snapshots],
  );

  const distribution = useMemo(() => {
    const m = new Map<string, number>();
    if (s.reserve > 0) m.set('Reserva de emergência', s.reserve);
    for (const a of s.assets) m.set(kindLabel(a.kind), (m.get(kindLabel(a.kind)) ?? 0) + a.value);
    return [...m.entries()].map(([name, value]) => ({ name, value })).filter((x) => x.value > 0).sort((a, b) => b.value - a.value);
  }, [s.assets, s.reserve]);

  const simSeries = useMemo(() => compoundSeries(sim.initial, sim.monthly, annualToMonthly(sim.rate / 100), Math.round(sim.years * 12)).filter((p) => p.month % 12 === 0 || p.month === Math.round(sim.years * 12)), [sim]);
  const simEnd = simSeries[simSeries.length - 1];

  const saveAsset = () => {
    if (!assetEdit) return;
    upsert('assets', { kind: 'renda_fixa', ...assetEdit, name: assetEdit.name?.trim() || kindLabel(assetEdit.kind ?? 'outros'), value: assetEdit.value ?? 0, owner_id: assetEdit.owner_id ?? null } as Asset);
    setAssetEdit(null);
  };
  const saveGoal = () => {
    if (!goalEdit?.target) return;
    upsert('goals', { kind: 'outro', current: 0, deadline: null, account: null, priority: 10, ...goalEdit, name: goalEdit.name?.trim() || 'Meta', owner_id: goalEdit.owner_id ?? null } as Goal);
    setGoalEdit(null);
  };

  const aiData = () => ({
    visao: label,
    patrimonio_liquido: Math.round(netWorth),
    ativos: [{ tipo: 'Reserva de emergência', valor: s.reserve }, ...s.assets.map((a) => ({ tipo: kindLabel(a.kind), descricao: a.name, valor: a.value }))],
    dividas_total: Math.round(liabilities),
    evolucao_mensal: history.map((h) => ({ mes: h.m, liquido: Math.round(h.liquido) })),
    metas: s.goals.map((g) => {
      const n = monthsUntil(g.deadline);
      return { meta: g.name, alvo: g.target, atual: g.current, prazo: g.deadline ? formatDate(g.deadline) : null, aporte_mensal_necessario: n != null ? Math.round(requiredMonthly(g.target, g.current, monthlyRate, n)) : null };
    }),
    rendimento_estimado_aa: `${rateAA}%`,
  });

  return (
    <div className="space-y-4">
      <PageHeader emoji="📊" title="Patrimônio e Metas" subtitle="O que vocês têm, o que devem e quanto falta para cada sonho." />
      <Disclaimer>⚠️ Ferramenta de planejamento, não é recomendação de investimento.</Disclaimer>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Ativos" value={formatBRL(assetsTotal)} />
        <Stat label="Dívidas" value={formatBRL(liabilities)} tone={liabilities ? 'bad' : undefined} />
        <Stat label="Patrimônio líquido" value={formatBRL(netWorth)} tone={netWorth >= 0 ? 'good' : 'bad'} />
      </div>

      <Card title="Evolução mensal (casa)">
        {history.length >= 2 ? (
          <MoneyLineChart
            data={history}
            xKey="m"
            xFormatter={(m) => monthName(String(m))}
            series={[
              { key: 'liquido', name: 'Patrimônio líquido', color: PALETTE[0] },
              { key: 'ativos', name: 'Ativos', color: PALETTE[1], dashed: true },
              { key: 'dividas', name: 'Dívidas', color: '#ef4444', dashed: true },
            ]}
          />
        ) : (
          <p className="text-sm text-muted">O app guarda uma foto do patrimônio da casa a cada mês. O gráfico aparece a partir do 2º mês. {history[0] && `Foto de ${monthName(history[0].m)}: ${formatBRL(history[0].liquido)}.`}</p>
        )}
      </Card>

      <Card
        title="Ativos e bens"
        action={
          <Button size="sm" onClick={() => setAssetEdit({ kind: 'renda_fixa', owner_id: owner, value: 0, name: '' })}>
            <Icon name="plus" className="size-5" /> Ativo
          </Button>
        }
      >
        {isHouse && (
          <div className="mb-3">
            <MoneyInput label="Reserva de emergência (da casa)" value={s.house?.reserve ?? 0} onChange={(reserve) => s.house && upsert('houses', { id: s.house.id, reserve })} />
          </div>
        )}
        {distribution.length > 0 && <DonutChart data={distribution} />}
        <ul className="mt-3 divide-y divide-line">
          {s.assets.map((a) => (
            <li key={a.id} className="flex items-center gap-2 py-1">
              <button type="button" onClick={() => setAssetEdit(a)} className="flex min-h-11 flex-1 items-center justify-between gap-2 rounded-lg px-2 text-left hover:bg-surface-2">
                <span>
                  <span className="block text-sm">{a.name}</span>
                  <span className="flex gap-1 text-xs text-muted">
                    {kindLabel(a.kind)} <Badge>{ownerName(a.owner_id, members)}</Badge>
                  </span>
                </span>
                <span className="tabular text-sm font-semibold">{formatBRL(a.value)}</span>
              </button>
              <IconButton label={`Apagar ${a.name}`} onClick={() => remove('assets', a.id)} className="hover:text-danger">
                <Icon name="trash" className="size-5" />
              </IconButton>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted">Distribuição educativa por tipo — não indica quais ativos comprar.</p>
      </Card>

      <Card
        title="Metas"
        action={
          <Button size="sm" onClick={() => setGoalEdit({ kind: 'viagem', owner_id: owner, target: 0, current: 0, name: '' })}>
            <Icon name="plus" className="size-5" /> Meta
          </Button>
        }
      >
        {s.goals.length === 0 ? (
          <EmptyState emoji="🎯" title="Nenhuma meta ainda" text="Entrada do imóvel, viagem, carro… Defina valor e prazo e o app calcula quanto guardar por mês." />
        ) : (
          <ul className="space-y-4">
            {[...s.goals].sort((a, b) => a.priority - b.priority).map((g) => {
              const n = monthsUntil(g.deadline);
              const need = n != null ? requiredMonthly(g.target, g.current, monthlyRate, n) : null;
              return (
                <li key={g.id}>
                  <button type="button" className="w-full rounded-xl p-2 text-left hover:bg-surface-2" onClick={() => setGoalEdit(g)}>
                    <div className="mb-1 flex items-baseline justify-between gap-2">
                      <span className="font-medium">{g.name}</span>
                      <span className="tabular text-sm text-muted">
                        {formatBRL(g.current)} / {formatBRL(g.target)}
                      </span>
                    </div>
                    <Progress value={g.target ? g.current / g.target : 0} tone="secondary" label={g.name} />
                    <div className="mt-1 text-xs text-muted">
                      {g.deadline ? (
                        <>
                          Prazo {formatDate(g.deadline)} ({monthsLabel(n)}) · aportar <strong className="tabular text-ink">{formatBRL(need ?? 0)}/mês</strong>
                        </>
                      ) : (
                        'Sem prazo definido'
                      )}
                      {isHouse && ` · ${ownerName(g.owner_id, members)}`}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs text-muted">Cálculo com rendimento estimado de {rateAA}% a.a. (ajuste em Poupança).</p>
      </Card>

      <Card title="Simulador de juros compostos">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <MoneyInput label="Aporte inicial" value={sim.initial} onChange={(initial) => setSim({ ...sim, initial })} />
          <MoneyInput label="Aporte mensal" value={sim.monthly} onChange={(monthly) => setSim({ ...sim, monthly })} />
          <NumberInput label="Taxa" suffix="% a.a." value={sim.rate} min={0} max={100} onChange={(rate) => setSim({ ...sim, rate })} />
          <NumberInput label="Prazo" suffix="anos" value={sim.years} min={1} max={60} onChange={(years) => setSim({ ...sim, years: Math.max(1, years) })} />
        </div>
        <div className="my-3 grid grid-cols-2 gap-2 md:grid-cols-3">
          <Stat label="Total aportado" value={formatBRL(simEnd.invested)} />
          <Stat label="Juros ganhos" value={formatBRL(simEnd.interest)} tone="good" />
          <Stat label="Saldo final" value={formatBRL(simEnd.balance)} />
        </div>
        <MoneyLineChart
          area
          data={simSeries.map((p) => ({ ano: Math.round(p.month / 12), aportado: p.invested, saldo: p.balance }))}
          xKey="ano"
          xFormatter={(a) => `${a} ano${Number(a) === 1 ? '' : 's'}`}
          series={[
            { key: 'saldo', name: 'Saldo com juros', color: PALETTE[0] },
            { key: 'aportado', name: 'Total aportado', color: PALETTE[1] },
          ]}
        />
        {sim.monthly > 0 && (
          <p className="mt-2 text-xs text-muted">
            Para juntar R$ 100 mil nesse ritmo: {monthsLabel(monthsToReach(100000, sim.initial, sim.monthly, annualToMonthly(sim.rate / 100)))}.
          </p>
        )}
      </Card>

      <AIPanel module="patrimonio" getData={aiData} />

      <Sheet open={!!assetEdit} onClose={() => setAssetEdit(null)} title={assetEdit?.id ? 'Editar ativo' : 'Novo ativo'} footer={<Button className="flex-1" onClick={saveAsset}>Salvar</Button>}>
        {assetEdit && (
          <>
            <Select label="Tipo" value={assetEdit.kind} onChange={(e) => setAssetEdit({ ...assetEdit, kind: e.target.value as AssetKind })} options={ASSET_KINDS} />
            <TextInput label="Descrição" value={assetEdit.name ?? ''} onChange={(e) => setAssetEdit({ ...assetEdit, name: e.target.value })} placeholder="Ex.: CDB banco X, Carro" />
            <MoneyInput label="Valor atual" value={assetEdit.value ?? 0} onChange={(value) => setAssetEdit({ ...assetEdit, value })} />
            <Select label="De quem é?" value={assetEdit.owner_id ?? ''} onChange={(e) => setAssetEdit({ ...assetEdit, owner_id: e.target.value || null })} options={ownerOptions(members)} />
          </>
        )}
      </Sheet>

      <Sheet
        open={!!goalEdit}
        onClose={() => setGoalEdit(null)}
        title={goalEdit?.id ? 'Editar meta' : 'Nova meta'}
        footer={
          <>
            {goalEdit?.id && (
              <Button
                variant="danger"
                onClick={() => {
                  remove('goals', goalEdit.id!);
                  setGoalEdit(null);
                }}
              >
                Apagar
              </Button>
            )}
            <Button className="flex-1" onClick={saveGoal} disabled={!goalEdit?.target}>
              Salvar
            </Button>
          </>
        }
      >
        {goalEdit && (
          <>
            <TextInput label="Nome" value={goalEdit.name ?? ''} onChange={(e) => setGoalEdit({ ...goalEdit, name: e.target.value })} placeholder="Ex.: Entrada do apartamento" />
            <Select label="Tipo" value={goalEdit.kind} onChange={(e) => setGoalEdit({ ...goalEdit, kind: e.target.value as GoalKind })} options={GOAL_KINDS} />
            <MoneyInput label="Valor-alvo" value={goalEdit.target ?? 0} onChange={(target) => setGoalEdit({ ...goalEdit, target })} error={goalEdit.target ? null : 'Informe o valor-alvo'} />
            <MoneyInput label="Já guardado" value={goalEdit.current ?? 0} onChange={(current) => setGoalEdit({ ...goalEdit, current })} />
            <TextInput label="Prazo" type="date" value={goalEdit.deadline ?? ''} onChange={(e) => setGoalEdit({ ...goalEdit, deadline: e.target.value || null })} />
            <NumberInput label="Prioridade (1 = primeiro)" value={goalEdit.priority ?? 10} min={1} max={99} onChange={(priority) => setGoalEdit({ ...goalEdit, priority: Math.round(priority) || 1 })} />
            <Select label="De quem é?" value={goalEdit.owner_id ?? ''} onChange={(e) => setGoalEdit({ ...goalEdit, owner_id: e.target.value || null })} options={ownerOptions(members)} />
          </>
        )}
      </Sheet>
    </div>
  );
}
