import { useMemo, useState } from 'react';
import { useRows, upsert, remove, useMembers, useHouse } from '../../data/store';
import { useChecks } from '../../data/checks';
import { filterByView, ownerName, useViewInfo } from '../../data/view';
import { CRITERIA, LAUNCH_PLAN_30D, ideaScore, suggestScores, type Scores } from '../../lib/finance/ideas';
import { formatDate, todayISO } from '../../lib/format';
import { Badge, Button, Card, CheckItem, EmptyState, IconButton, PageHeader, Progress, TextInput, cx } from '../../components/ui';
import { AIPanel } from '../../components/AIPanel';
import { Icon } from '../../components/icons';
import { useDefaultOwner } from '../../components/editors';
import type { Idea } from '../../data/types';

const MAX_IDEAS = 5;

function ScoreRow({ label, value, onChange, inverse }: { label: string; value: number; onChange: (v: number) => void; inverse: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="flex-1 text-xs">
        {label}
        {inverse && <span className="text-muted"> (5 = alto)</span>}
      </span>
      <div className="flex gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${label}: ${n}`}
            onClick={() => onChange(n)}
            className={cx('size-9 rounded-lg text-xs font-semibold transition sm:size-10', value === n ? (inverse ? 'bg-warning text-black' : 'bg-primary text-white') : 'bg-surface-2 text-muted hover:text-ink')}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

function LaunchPlan({ idea }: { idea: Idea }) {
  const checks = useChecks(`renda_extra:${idea.id}`);
  const start = idea.launch_start ?? todayISO();
  const day = Math.max(1, Math.min(30, Math.floor((Date.now() - new Date(start + 'T00:00:00').getTime()) / 86400000) + 1));
  const done = checks.count(LAUNCH_PLAN_30D.map((d) => `d${d.day}`));
  return (
    <Card title={`🚀 Plano de lançamento: ${idea.name}`}>
      <p className="mb-2 text-sm text-muted">
        Começou em {formatDate(start)} · hoje é o dia {day} de 30. Meta: o 1º cliente ou a 1ª venda.
      </p>
      <div className="mb-3 flex items-center gap-3">
        <Progress value={done / 30} label="Progresso do plano de lançamento" />
        <span className="tabular shrink-0 text-sm text-muted">{done}/30</span>
      </div>
      <ul>
        {LAUNCH_PLAN_30D.map((t) => (
          <li key={t.day} className={cx(t.day === day && 'rounded-xl ring-2 ring-primary/40')}>
            <CheckItem checked={checks.isDone(`d${t.day}`)} onChange={(v) => checks.toggle(`d${t.day}`, v)} sub={`Dia ${t.day}${t.detail ? ` · ${t.detail}` : ''}`}>
              {t.title}
            </CheckItem>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function SideHustlePage() {
  const { view, label, isHouse } = useViewInfo();
  const members = useMembers();
  const house = useHouse();
  const all = useRows('ideas');
  const ideas = useMemo(() => filterByView(all, view), [all, view]);
  const owner = useDefaultOwner();
  const [name, setName] = useState('');
  const viewMembers = isHouse ? members : members.filter((m) => m.id === view);
  const skills = [...new Set(viewMembers.flatMap((m) => m.skills))];
  const hours = viewMembers.reduce((a, m) => a + (m.hours_per_week || 0), 0);
  const budget = house?.capital ?? 0;
  const pending = viewMembers
    .flatMap((m) => m.ideas.map((idea) => ({ idea, owner: m.id })))
    .filter((p, i, arr) => arr.findIndex((x) => x.idea.toLowerCase() === p.idea.toLowerCase()) === i)
    .filter((p) => !all.some((x) => x.name.toLowerCase() === p.idea.toLowerCase()));
  const ranked = [...ideas].map((i) => ({ i, score: ideaScore(i.scores) })).sort((a, b) => b.score - a.score);
  const chosen = ideas.find((i) => i.chosen);

  const add = (n: string, ownerId: string | null = owner) => {
    if (!n.trim() || ideas.length >= MAX_IDEAS) return;
    upsert('ideas', { name: n.trim(), scores: suggestScores(n, skills, hours, budget), chosen: false, launch_start: null, notes: null, owner_id: ownerId });
  };
  const setScore = (idea: Idea, key: keyof Scores, v: number) => upsert('ideas', { id: idea.id, scores: { ...idea.scores, [key]: v } });
  const choose = (idea: Idea) => {
    for (const i of all) if (i.chosen && i.id !== idea.id) upsert('ideas', { id: i.id, chosen: false });
    upsert('ideas', { id: idea.id, chosen: true, launch_start: idea.launch_start ?? todayISO() });
  };

  const aiData = () => ({
    visao: label,
    habilidades: skills,
    horas_por_semana: hours,
    orcamento_inicial: budget,
    ideias: ranked.map(({ i, score }) => ({ ideia: i.name, nota_final: score, notas: i.scores })),
    escolhida: chosen?.name ?? null,
  });

  return (
    <div className="space-y-4">
      <PageHeader emoji="🚀" title="Validador de Renda Extra" subtitle="Compare até 5 ideias, escolha uma e lance em 30 dias." />

      <Card title="Ideias">
        <p className="mb-3 text-sm text-muted">
          As notas iniciais são sugeridas a partir das habilidades ({skills.length ? skills.join(', ') : 'nenhuma cadastrada'}) e de {hours}h/semana. Ajustem à vontade.
        </p>
        {pending.length > 0 && ideas.length < MAX_IDEAS && (
          <div className="mb-3 flex flex-wrap gap-2">
            {pending.map((p) => (
              <button key={p.idea} type="button" onClick={() => add(p.idea, p.owner)} className="min-h-11 rounded-full border border-dashed border-primary px-3 text-sm text-primary hover:bg-primary/10">
                + Avaliar “{p.idea}”
              </button>
            ))}
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add(name);
            setName('');
          }}
        >
          <div className="flex-1">
            <TextInput label="Nova ideia" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Vender bolos de pote" disabled={ideas.length >= MAX_IDEAS} />
          </div>
          <Button type="submit" disabled={!name.trim() || ideas.length >= MAX_IDEAS}>
            Avaliar
          </Button>
        </form>
        {ideas.length >= MAX_IDEAS && <p className="mt-2 text-xs text-muted">Limite de {MAX_IDEAS} ideias. Remova uma para adicionar outra.</p>}
      </Card>

      {ranked.length === 0 ? (
        <EmptyState emoji="💡" title="Nenhuma ideia avaliada ainda" text="Adicione uma ideia acima ou cadastre ideias em Configurações > Meus dados." />
      ) : (
        <>
          <Card title="Ranking">
            <ol className="space-y-2">
              {ranked.map(({ i, score }, idx) => (
                <li key={i.id} className="flex items-center gap-3">
                  <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-full font-bold', idx === 0 ? 'bg-primary text-white' : 'bg-surface-2')}>{idx + 1}</span>
                  <div className="flex-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">
                        {i.name} {i.chosen && <Badge tone="primary">escolhida</Badge>}
                      </span>
                      <span className="tabular font-bold">{score}</span>
                    </div>
                    <Progress value={score / 100} tone={idx === 0 ? 'primary' : 'secondary'} label={`Nota ${i.name}`} />
                  </div>
                </li>
              ))}
            </ol>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            {ranked.map(({ i, score }) => (
              <Card
                key={i.id}
                title={
                  <span>
                    {i.name} <span className="tabular text-primary">· {score}</span>
                  </span>
                }
                action={
                  <IconButton label={`Remover ${i.name}`} onClick={() => remove('ideas', i.id)} className="hover:text-danger">
                    <Icon name="trash" className="size-5" />
                  </IconButton>
                }
              >
                {isHouse && <p className="-mt-2 mb-2 text-xs text-muted">{ownerName(i.owner_id, members)}</p>}
                <div className="space-y-2">
                  {CRITERIA.map((c) => (
                    <ScoreRow key={c.key} label={c.label} inverse={c.inverse} value={i.scores[c.key] ?? 3} onChange={(v) => setScore(i, c.key, v)} />
                  ))}
                </div>
                <Button className="mt-4 w-full" variant={i.chosen ? 'secondary' : 'primary'} onClick={() => choose(i)} disabled={i.chosen}>
                  {i.chosen ? 'Ideia escolhida ✓' : 'Escolher esta ideia'}
                </Button>
              </Card>
            ))}
          </div>
        </>
      )}

      {chosen && <LaunchPlan idea={chosen} />}
      <AIPanel module="renda_extra" getData={aiData} />
    </div>
  );
}
