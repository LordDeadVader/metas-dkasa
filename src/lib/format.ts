const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const brl0 = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });

export const formatBRL = (v: number) => brl.format(Number.isFinite(v) ? v : 0);
export const formatBRL0 = (v: number) => brl0.format(Number.isFinite(v) ? v : 0);
export const formatPct = (v: number) => pct.format(Number.isFinite(v) ? v : 0);

/** yyyy-mm-dd → dd/mm/aaaa */
export function formatDate(iso?: string | null): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Data de hoje + n meses, formatada como "mmm/aaaa". */
export function monthsFromNow(n: number, from = new Date()): string {
  if (!Number.isFinite(n)) return 'não quita';
  const d = new Date(from.getFullYear(), from.getMonth() + n, 1);
  return d.toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace('.', '');
}

export function monthsLabel(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return 'mais de 50 anos';
  if (n === 0) return 'já atingida';
  const y = Math.floor(n / 12);
  const m = n % 12;
  const parts = [];
  if (y) parts.push(`${y} ano${y > 1 ? 's' : ''}`);
  if (m) parts.push(`${m} ${m > 1 ? 'meses' : 'mês'}`);
  return parts.join(' e ');
}

/** "1.234,56" ou "1234.56" → 1234.56 */
export function parseBRL(s: string): number {
  if (!s) return 0;
  const clean = s.replace(/[^\d,.-]/g, '');
  if (clean.includes(',')) return Number(clean.replace(/\./g, '').replace(',', '.')) || 0;
  return Number(clean) || 0;
}

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthName(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');
}
