import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDB, useHouse, useMe, useMembers, upsert, clearLocal } from '../data/store';
import { supabase, isLocalMode } from '../data/supabase';
import { flush, pullAll, stopSync } from '../data/sync';
import { exportBackup, importBackup } from '../data/backup';
import { useView } from '../data/view';
import { Button, Card, MoneyInput, NumberInput, PageHeader, Segmented, Select, TagInput, TextInput } from '../components/ui';
import { ExtraDebtField, IncomeSourcesEditor } from '../components/editors';
import { Icon } from '../components/icons';
import { AccessCode } from '../components/AccessCode';
import { brand } from '../config/brand';
import type { MainGoal } from '../data/types';

const GOALS: { value: string; label: string }[] = [
  { value: '', label: 'Não definido' },
  { value: 'emergencia', label: '🛟 Fundo de emergência' },
  { value: 'divida', label: '⛓️ Sair das dívidas' },
  { value: 'viagem', label: '✈️ Viagem' },
  { value: 'imovel', label: '🏠 Imóvel' },
  { value: 'investimento', label: '📈 Investir' },
  { value: 'outro', label: '✨ Outro' },
];

export default function Settings() {
  const house = useHouse();
  const me = useMe();
  const members = useMembers();
  const status = useDB((s) => s.status);
  const lastSync = useDB((s) => s.lastSync);
  const queue = useDB((s) => s.queue.length);
  const { theme, setTheme } = useView();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const person = members.find((m) => m.id === (editing ?? me?.id)) ?? me;

  if (!house || !me || !person) return null;
  const h = (patch: Partial<typeof house>) => upsert('houses', { id: house.id, ...patch });
  const p = (patch: Partial<typeof person>) => upsert('members', { id: person.id, ...patch });

  const onImport = async (f?: File) => {
    if (!f) return;
    if (!confirm('Importar este backup? Registros com o mesmo id serão substituídos.')) return;
    try {
      const n = await importBackup(f);
      setMsg(`Backup importado: ${n} registros.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const logout = async () => {
    if (queue > 0 && !confirm(`Há ${queue} alteração(ões) ainda não sincronizada(s). Sair mesmo assim?`)) return;
    stopSync();
    await supabase?.auth.signOut();
    clearLocal();
    location.reload();
  };

  return (
    <div className="space-y-4">
      <PageHeader emoji="⚙️" title="Configurações" subtitle="Meus dados, casa, aparência e backup." />

      <Card title="Meus dados">
        {(isLocalMode || editing) && (
          <div className="mb-4">
            <Segmented label="Pessoa" value={person.id} onChange={setEditing} options={members.map((m) => ({ value: m.id, label: m.name || 'Pessoa' }))} />
            {!isLocalMode && person.id !== me.id && <p className="mt-2 text-xs text-muted">Editando os dados de {person.name}.</p>}
          </div>
        )}
        <div className="space-y-4">
          <TextInput label="Nome" value={person.name} onChange={(e) => p({ name: e.target.value })} />
          <MoneyInput label="Renda líquida mensal" hint="Usada quando não há fontes de renda cadastradas." value={person.net_income} onChange={(net_income) => p({ net_income })} />
          <div>
            <p className="mb-2 text-sm font-medium">Fontes de renda</p>
            <IncomeSourcesEditor forMember={person.id} />
          </div>
          <NumberInput label="Horas por semana para renda extra" suffix="h" value={person.hours_per_week} min={0} max={80} onChange={(hours_per_week) => p({ hours_per_week })} />
          <TagInput label="Habilidades" value={person.skills} onChange={(skills) => p({ skills })} />
          <TagInput label="Ideias de renda extra" value={person.ideas} onChange={(ideas) => p({ ideas })} />
        </div>
        {!isLocalMode && !editing && members.length > 1 && (
          <Button variant="ghost" size="sm" className="mt-2" onClick={() => setEditing(members.find((m) => m.id !== me.id)!.id)}>
            Editar dados de {members.find((m) => m.id !== me.id)?.name}
          </Button>
        )}
      </Card>

      <Card title="Casa">
        <div className="space-y-4">
          <TextInput label="Nome da casa" value={house.name} onChange={(e) => h({ name: e.target.value })} />
          <NumberInput label="Pessoas na casa" value={house.people_count} min={1} max={20} onChange={(v) => h({ people_count: Math.max(1, Math.round(v)) })} />
          <MoneyInput label="Reserva / poupança atual" value={house.reserve} onChange={(reserve) => h({ reserve })} />
          <MoneyInput label="Capital para investir/empreender" value={house.capital} onChange={(capital) => h({ capital })} />
          <Select label="Objetivo principal" value={house.main_goal ?? ''} onChange={(e) => h({ main_goal: (e.target.value || null) as MainGoal | null })} options={GOALS} />
          {house.main_goal === 'outro' && <TextInput label="Qual?" value={house.main_goal_note ?? ''} onChange={(e) => h({ main_goal_note: e.target.value })} />}
          <ExtraDebtField />
          <div className="flex flex-wrap gap-2">
            <Link to="/gastos" className="inline-flex min-h-11 items-center rounded-xl bg-surface-2 px-4 text-sm font-semibold">
              Gastos fixos e variáveis
            </Link>
            <Link to="/dividas" className="inline-flex min-h-11 items-center rounded-xl bg-surface-2 px-4 text-sm font-semibold">
              Dívidas
            </Link>
            <Link to="/cadastro" className="inline-flex min-h-11 items-center rounded-xl bg-surface-2 px-4 text-sm font-semibold">
              Refazer cadastro guiado
            </Link>
          </div>
        </div>
      </Card>

      {!isLocalMode && <AccessCode />}

      <Card title="Aparência">
        <Segmented label="Tema" value={theme} onChange={setTheme} options={[{ value: 'dark', label: '🌙 Escuro' }, { value: 'light', label: '☀️ Claro' }]} />
      </Card>

      <Card title="Sincronização e backup">
        <p className="text-sm text-muted">
          {isLocalMode
            ? 'Modo local: os dados ficam só neste aparelho. Configure o Supabase para sincronizar entre os celulares.'
            : `Status: ${status}${lastSync ? ` · última sincronização ${new Date(lastSync).toLocaleString('pt-BR')}` : ''}${queue ? ` · ${queue} pendente(s)` : ''}`}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {!isLocalMode && (
            <Button variant="secondary" onClick={() => flush().then(pullAll)}>
              Sincronizar agora
            </Button>
          )}
          <Button variant="secondary" onClick={exportBackup}>
            <Icon name="download" className="size-5" /> Exportar backup (JSON)
          </Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" className="size-5" /> Importar backup
          </Button>
          <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" aria-label="Arquivo de backup" onChange={(e) => onImport(e.target.files?.[0])} />
        </div>
        {msg && <p className="mt-2 text-sm" role="status">{msg}</p>}
      </Card>

      <Card title="Conta">
        <div className="flex flex-wrap gap-2">
          <Link to="/instalar" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-surface-2 px-4 text-sm font-semibold">
            <Icon name="install" className="size-5" /> Instalar app
          </Link>
          {!isLocalMode && (
            <Button variant="danger" onClick={logout}>
              <Icon name="logout" className="size-5" /> Sair
            </Button>
          )}
        </div>
        <p className="mt-3 text-xs text-muted">
          {brand.appName} · v{__APP_VERSION__}
        </p>
      </Card>
    </div>
  );
}
