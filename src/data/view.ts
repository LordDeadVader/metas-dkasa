import { create } from 'zustand';
import { useMembers } from './store';
import type { OwnedRow, Member } from './types';

/** Filtro de visão: 'casa' (total) ou id de um membro. */
interface ViewState {
  view: string;
  theme: 'dark' | 'light';
  setView: (v: string) => void;
  setTheme: (t: 'dark' | 'light') => void;
}

export const useView = create<ViewState>((set) => ({
  view: localStorage.getItem('dkasa:view') ?? 'casa',
  theme: (localStorage.getItem('dkasa:theme') as 'dark' | 'light') ?? 'dark',
  setView: (view) => {
    localStorage.setItem('dkasa:view', view);
    set({ view });
  },
  setTheme: (theme) => {
    localStorage.setItem('dkasa:theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b1120' : '#f8fafc');
    set({ theme });
  },
}));

/** Filtra linhas pela visão atual. Visão "Casa" mostra tudo; visão pessoal mostra só o que é da pessoa. */
export function filterByView<T extends OwnedRow>(rows: T[], view: string): T[] {
  if (view === 'casa') return rows;
  return rows.filter((r) => r.owner_id === view);
}

export function useViewInfo() {
  const view = useView((s) => s.view);
  const members = useMembers();
  const member = members.find((m) => m.id === view) ?? null;
  // se a visão salva aponta para um membro que não existe mais, volta para casa
  const effective = view !== 'casa' && !member ? 'casa' : view;
  return {
    view: effective,
    member,
    members,
    label: effective === 'casa' ? 'Casa' : (member?.name || 'Pessoa'),
    isHouse: effective === 'casa',
  };
}

export function ownerName(ownerId: string | null, members: Member[]): string {
  if (!ownerId) return 'Casal';
  return members.find((m) => m.id === ownerId)?.name || 'Pessoa';
}

export function ownerOptions(members: Member[]) {
  return [{ value: '', label: 'Casal / conjunto' }, ...members.map((m) => ({ value: m.id, label: m.name || 'Pessoa' }))];
}
