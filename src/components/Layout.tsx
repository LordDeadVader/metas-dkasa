import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
import { useDB } from '../data/store';
import { useView, useViewInfo } from '../data/view';
import { brand } from '../config/brand';
import { cx, Segmented } from './ui';
import { Icon, type IconName } from './icons';
import { useReminders } from '../modules/savings/reminders';

const NAV: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Início', icon: 'home' },
  { to: '/dividas', label: 'Dívidas', icon: 'debt' },
  { to: '/ralos', label: 'Ralos', icon: 'drain' },
  { to: '/poupanca', label: 'Poupança', icon: 'piggy' },
  { to: '/mais', label: 'Mais', icon: 'grid' },
];

const SIDE: { to: string; label: string; icon: IconName }[] = [
  ...NAV.slice(0, 4),
  { to: '/gastos', label: 'Gastos', icon: 'receipt' },
  { to: '/renda', label: 'Fontes de renda', icon: 'income' },
  { to: '/renda-extra', label: 'Renda extra', icon: 'rocket' },
  { to: '/patrimonio', label: 'Patrimônio', icon: 'chart' },
  { to: '/config', label: 'Configurações', icon: 'gear' },
];

function SyncDot() {
  const status = useDB((s) => s.status);
  const queue = useDB((s) => s.queue.length);
  const map = {
    local: ['bg-muted', 'Modo local (sem nuvem)'],
    online: ['bg-success', 'Sincronizado'],
    syncing: ['bg-warning animate-pulse', 'Sincronizando…'],
    offline: ['bg-warning', `Offline${queue ? ` · ${queue} alteração(ões) pendente(s)` : ''}`],
    error: ['bg-danger', 'Erro de sincronização'],
  } as const;
  const [cls, label] = map[status];
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted" title={label} role="status" aria-live="polite">
      <span className={cx('size-2 rounded-full', cls)} aria-hidden />
      <span className="sr-only sm:not-sr-only">{label}</span>
    </span>
  );
}

export function ViewSwitcher() {
  const { view, members } = useViewInfo();
  const setView = useView((s) => s.setView);
  const options = [...members.map((m) => ({ value: m.id, label: m.name || 'Pessoa' })), { value: 'casa', label: 'Casa' }];
  return <Segmented label="Visão" value={view} onChange={setView} options={options} />;
}

export function ThemeToggle() {
  const { theme, setTheme } = useView();
  return (
    <button
      type="button"
      onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
      aria-label={theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro'}
      className="inline-flex size-11 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-ink"
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
}

export default function Layout() {
  const { pathname } = useLocation();
  useReminders();
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl">
      {/* Navegação lateral (tablet/desktop) */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-r border-line p-4 md:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <img src={brand.logo} alt="" className="size-9 rounded-xl" />
          <span className="text-lg font-bold">{brand.appName}</span>
        </div>
        {SIDE.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition', isActive ? 'bg-primary/15 text-primary' : 'text-muted hover:bg-surface-2 hover:text-ink')}>
            <Icon name={n.icon} />
            {n.label}
          </NavLink>
        ))}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top sticky top-0 z-30 border-b border-line bg-bg/85 backdrop-blur-md">
          <div className="flex items-center justify-between gap-2 px-4 py-2">
            <div className="flex items-center gap-2 md:hidden">
              <img src={brand.logo} alt="" className="size-8 rounded-lg" />
              <span className="font-bold">{brand.shortName}</span>
            </div>
            <div className="hidden md:block" />
            <div className="flex items-center gap-1">
              <SyncDot />
              <ThemeToggle />
            </div>
          </div>
          <div className="px-4 pb-2">
            <ViewSwitcher />
          </div>
        </header>

        <main className="flex-1 px-4 pb-28 pt-4 md:pb-10">
          <Outlet />
        </main>

        {/* Barra inferior (mobile) */}
        <nav aria-label="Navegação principal" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-md md:hidden">
          <div className="mx-auto flex max-w-lg">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className={({ isActive }) => cx('flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition', isActive ? 'text-primary' : 'text-muted')}>
                {({ isActive }) => (
                  <>
                    <span className={cx('rounded-full px-4 py-1 transition', isActive && 'bg-primary/15')}>
                      <Icon name={n.icon} />
                    </span>
                    {n.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}
