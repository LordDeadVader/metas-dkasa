import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useHouse, useMe, upsert } from '../data/store';
import { Button, Card, MoneyInput, NumberInput, Progress, Select, TagInput, TextInput } from '../components/ui';
import { DebtsEditor, ExtraDebtField, FixedExpensesEditor, IncomeSourcesEditor } from '../components/editors';
import type { MainGoal } from '../data/types';
import { brand } from '../config/brand';

const GOALS: { value: MainGoal; label: string }[] = [
  { value: 'emergencia', label: '🛟 Fundo de emergência' },
  { value: 'divida', label: '⛓️ Sair das dívidas' },
  { value: 'viagem', label: '✈️ Viagem' },
  { value: 'imovel', label: '🏠 Imóvel' },
  { value: 'investimento', label: '📈 Investir' },
  { value: 'outro', label: '✨ Outro' },
];

const SKILLS = ['design', 'programação', 'edição de vídeo', 'aulas particulares', 'cozinha', 'confeitaria', 'manutenção', 'redação', 'fotografia', 'vendas', 'redes sociais', 'idiomas', 'organização', 'artesanato'];

interface Step {
  key: string;
  title: string;
  subtitle: string;
  body: ReactNode;
  scope: 'house' | 'me';
}

export default function Onboarding({ onDone, standalone }: { onDone?: () => void; standalone?: boolean }) {
  const house = useHouse();
  const me = useMe();
  const navigate = useNavigate();
  const [i, setI] = useState(0);
  const includeHouse = standalone || !house?.onboarded;
  const includeMe = standalone || !me?.onboarded;

  const steps = useMemo<Step[]>(() => {
    if (!house || !me) return [];
    const h = (patch: Partial<typeof house>) => upsert('houses', { id: house.id, ...patch });
    const m = (patch: Partial<typeof me>) => upsert('members', { id: me.id, ...patch });
    const list: Step[] = [];
    if (includeHouse) {
      list.push(
        {
          key: 'casa',
          scope: 'house',
          title: 'A casa',
          subtitle: 'Como vocês querem chamar a casa e quantas pessoas moram nela?',
          body: (
            <div className="space-y-4">
              <TextInput label="Nome da casa" value={house.name} onChange={(e) => h({ name: e.target.value })} placeholder="Ex.: Casa Davi & Kauane" />
              <NumberInput label="Pessoas na casa" hint="Usado para comparar gastos como energia e mercado." value={house.people_count} min={1} max={20} onChange={(v) => h({ people_count: Math.max(1, Math.round(v)) })} />
            </div>
          ),
        },
        {
          key: 'fixos',
          scope: 'house',
          title: 'Gastos fixos',
          subtitle: 'Contas que se repetem todo mês: aluguel, condomínio, internet, assinaturas, escola…',
          body: <FixedExpensesEditor />,
        },
        {
          key: 'reserva',
          scope: 'house',
          title: 'Reserva e objetivo',
          subtitle: 'Quanto vocês já têm guardado e qual é o foco principal agora.',
          body: (
            <div className="space-y-4">
              <MoneyInput label="Reserva / poupança atual" value={house.reserve} onChange={(reserve) => h({ reserve })} />
              <MoneyInput label="Capital disponível para investir ou empreender" hint="Dinheiro que pode ser usado sem mexer na reserva." value={house.capital} onChange={(capital) => h({ capital })} />
              <Select label="Objetivo principal" value={house.main_goal ?? ''} onChange={(e) => h({ main_goal: (e.target.value || null) as MainGoal | null })} options={[{ value: '', label: 'Escolha…' }, ...GOALS]} />
              {house.main_goal === 'outro' && <TextInput label="Qual?" value={house.main_goal_note ?? ''} onChange={(e) => h({ main_goal_note: e.target.value })} />}
            </div>
          ),
        },
        {
          key: 'dividas',
          scope: 'house',
          title: 'Dívidas',
          subtitle: 'Cartão, empréstimos, financiamentos. Se não tiver, é só pular.',
          body: (
            <div className="space-y-4">
              <DebtsEditor />
              <ExtraDebtField />
            </div>
          ),
        },
      );
    }
    if (includeMe) {
      list.push(
        {
          key: 'eu',
          scope: 'me',
          title: 'Sobre você',
          subtitle: 'Cada um preenche esta parte no próprio celular.',
          body: (
            <div className="space-y-4">
              <TextInput label="Seu nome" value={me.name} onChange={(e) => m({ name: e.target.value })} />
              <MoneyInput label="Renda líquida mensal" hint="O que cai na conta. Se cadastrar fontes no próximo passo, elas substituem este valor." value={me.net_income} onChange={(net_income) => m({ net_income })} />
            </div>
          ),
        },
        {
          key: 'fontes',
          scope: 'me',
          title: 'Suas fontes de renda',
          subtitle: 'Salário, freelas, aluguéis, dividendos…',
          body: <IncomeSourcesEditor forMember={me.id} />,
        },
        {
          key: 'extra',
          scope: 'me',
          title: 'Tempo e habilidades',
          subtitle: 'Para sugerir formas de renda extra que combinem com você.',
          body: (
            <div className="space-y-4">
              <NumberInput label="Horas livres por semana para renda extra" suffix="h" value={me.hours_per_week} min={0} max={80} onChange={(hours_per_week) => m({ hours_per_week })} />
              <TagInput label="Habilidades" value={me.skills} onChange={(skills) => m({ skills })} placeholder="Digite e toque em Adicionar" suggestions={SKILLS} />
              <TagInput label="Ideias de renda extra que está considerando" value={me.ideas} onChange={(ideas) => m({ ideas })} placeholder="Ex.: vender bolos, aulas de inglês" />
            </div>
          ),
        },
      );
    }
    return list;
  }, [house, me, includeHouse, includeMe]);

  if (!house || !me) return null;

  const finish = () => {
    if (includeHouse) upsert('houses', { id: house.id, onboarded: true });
    if (includeMe) upsert('members', { id: me.id, onboarded: true });
    if (standalone) navigate('/config');
    else onDone?.();
  };

  const step = steps[i];
  if (!step) return null;
  const last = i === steps.length - 1;

  return (
    <div className={standalone ? '' : 'safe-top mx-auto flex min-h-dvh max-w-lg flex-col p-4'}>
      <div className="mb-4 flex items-center gap-3">
        {!standalone && <img src={brand.logo} alt="" className="size-10 rounded-xl" />}
        <div className="flex-1">
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>
              Passo {i + 1} de {steps.length}
            </span>
            <span>{step.scope === 'house' ? 'Dados da casa' : 'Seus dados'}</span>
          </div>
          <Progress value={(i + 1) / steps.length} label="Progresso do cadastro" />
        </div>
      </div>
      <Card key={step.key} className="flex-1">
        <h1 className="text-xl font-bold">{step.title}</h1>
        <p className="mb-4 mt-1 text-sm text-muted">{step.subtitle}</p>
        {step.body}
      </Card>
      <div className="safe-bottom sticky bottom-0 mt-4 flex gap-2 bg-bg py-3">
        {i > 0 && (
          <Button variant="ghost" onClick={() => setI(i - 1)}>
            Voltar
          </Button>
        )}
        <Button variant="secondary" className="ml-auto" onClick={() => (last ? finish() : setI(i + 1))}>
          Pular
        </Button>
        <Button onClick={() => (last ? finish() : setI(i + 1))}>{last ? 'Concluir' : 'Continuar'}</Button>
      </div>
      {!standalone && (
        <button type="button" className="mx-auto min-h-11 text-sm text-muted underline" onClick={finish}>
          Completar depois (tudo fica em Configurações)
        </button>
      )}
    </div>
  );
}
