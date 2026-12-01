import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import { supabase, isLocalMode } from './data/supabase';
import { useDB, setContext, upsert, useHouse, useMe } from './data/store';
import { startSync } from './data/sync';
import { uuid } from './lib/id';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import { Button } from './components/ui';
import { AppHandoff } from './components/AppHandoff';

const Debts = lazy(() => import('./modules/debts/DebtsPage'));
const Leaks = lazy(() => import('./modules/leaks/LeaksPage'));
const Savings = lazy(() => import('./modules/savings/SavingsPage'));
const Income = lazy(() => import('./modules/income/IncomePage'));
const SideHustle = lazy(() => import('./modules/sidehustle/SideHustlePage'));
const NetWorth = lazy(() => import('./modules/networth/NetWorthPage'));
const Expenses = lazy(() => import('./pages/Expenses'));
const More = lazy(() => import('./pages/More'));
const Settings = lazy(() => import('./pages/Settings'));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const Install = lazy(() => import('./pages/Install'));

function Splash({ text = 'Carregando…' }: { text?: string }) {
  return (
    <div className="flex min-h-dvh items-center justify-center text-muted" role="status">
      <div className="flex flex-col items-center gap-3">
        <div className="size-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <span className="text-sm">{text}</span>
      </div>
    </div>
  );
}

/** Modo local (sem Supabase): cria uma casa com 2 pessoas neste aparelho. */
function ensureLocalHouse() {
  const s = useDB.getState();
  if (s.houseId && s.userId && s.tables.houses[s.houseId]) return;
  const houseId = uuid();
  const me = uuid();
  const other = uuid();
  setContext(houseId, me);
  upsert('houses', { id: houseId, name: 'Nossa Casa', people_count: 2, reserve: 0, capital: 0, main_goal: null, main_goal_note: null, extra_debt: 0, onboarded: false, settings: {} });
  upsert('members', { id: me, house_id: houseId, name: 'Pessoa 1', net_income: 0, hours_per_week: 0, skills: [], ideas: [], onboarded: false });
  upsert('members', { id: other, house_id: houseId, name: 'Pessoa 2', net_income: 0, hours_per_week: 0, skills: [], ideas: [], onboarded: false });
  // modo local não tem servidor: a fila não é usada
  useDB.setState({ queue: [] });
}

function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(isLocalMode ? null : undefined);
  const [joinError, setJoinError] = useState<string | null>(null);
  const houseId = useDB((s) => s.houseId);
  const userId = useDB((s) => s.userId);

  useEffect(() => {
    if (isLocalMode) {
      ensureLocalHouse();
      useDB.setState({ status: 'local' });
      return;
    }
    supabase!.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase!.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // Entra na casa (cria no 1º acesso) e inicia a sincronização
  useEffect(() => {
    if (isLocalMode || !session) return;
    const uid = session.user.id;
    const cached = useDB.getState();
    if (cached.houseId && cached.userId === uid) startSync(cached.houseId);
    if (!navigator.onLine && cached.userId === uid) return;
    supabase!.rpc('join_house').then(({ data, error }) => {
      if (error) {
        if (!cached.houseId || cached.userId !== uid) setJoinError(/EMAIL_NAO_AUTORIZADO/.test(error.message) ? 'Este e-mail não está autorizado.' : /CASA_CHEIA/.test(error.message) ? 'A casa já tem 2 pessoas.' : error.message);
        return;
      }
      setContext(data as string, uid);
      startSync(data as string);
    });
  }, [session]);

  if (isLocalMode) return houseId ? <>{children}</> : <Splash />;
  if (session === undefined) return <Splash />;
  if (!session) return <Login />;
  if (joinError)
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="text-lg font-semibold">Não foi possível entrar na casa</p>
        <p className="text-sm text-muted">{joinError}</p>
        <Button variant="secondary" onClick={() => supabase!.auth.signOut()}>
          Sair
        </Button>
      </div>
    );
  if (!houseId || userId !== session.user.id) return <Splash text={navigator.onLine ? 'Preparando sua casa…' : 'Conecte-se à internet no primeiro acesso.'} />;
  return <>{children}</>;
}

/** Mostra o onboarding na primeira vez (dá para pular). */
function OnboardingGate({ children }: { children: ReactNode }) {
  const house = useHouse();
  const me = useMe();
  const [skipped, setSkipped] = useState(() => sessionStorage.getItem('dkasa:skip-onboarding') === '1');
  if (!house || !me) return <Splash />;
  const needs = !skipped && (!house.onboarded || !me.onboarded);
  if (needs)
    return (
      <Suspense fallback={<Splash />}>
        <Onboarding
          onDone={() => {
            sessionStorage.setItem('dkasa:skip-onboarding', '1');
            setSkipped(true);
          }}
        />
      </Suspense>
    );
  return <>{children}</>;
}

export default function App() {
  return (
    <HashRouter>
      <AuthGate>
        <AppHandoff />
        <OnboardingGate>
          <Suspense fallback={<Splash />}>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="dividas" element={<Debts />} />
                <Route path="ralos" element={<Leaks />} />
                <Route path="gastos" element={<Expenses />} />
                <Route path="poupanca" element={<Savings />} />
                <Route path="renda" element={<Income />} />
                <Route path="renda-extra" element={<SideHustle />} />
                <Route path="patrimonio" element={<NetWorth />} />
                <Route path="mais" element={<More />} />
                <Route path="config" element={<Settings />} />
                <Route path="cadastro" element={<Onboarding standalone />} />
                <Route path="instalar" element={<Install />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Suspense>
        </OnboardingGate>
      </AuthGate>
    </HashRouter>
  );
}
