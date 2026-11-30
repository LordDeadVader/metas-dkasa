import { toMonthlyRate, type RatePeriod } from './rates';

export type InterestType = 'composto' | 'simples';
export type Strategy = 'snowball' | 'avalanche' | 'hybrid';

export interface DebtInput {
  id: string;
  name: string;
  balance: number;
  ratePercent: number;
  ratePeriod: RatePeriod;
  interestType: InterestType;
  minPayment: number;
}

export interface MonthRow {
  month: number; // 1..n
  balances: Record<string, number>; // saldo ao fim do mês (principal + juros não pagos)
  total: number;
  paid: number; // total pago no mês
  interest: number; // juros gerados no mês
  payments: Record<string, number>; // quanto foi pago em cada dívida no mês
}

export interface SimulationResult {
  strategy: Strategy;
  order: string[]; // ids na ordem de ataque
  monthlyPayment: number; // parcela mensal total recomendada (mínimos + extra)
  months: number; // meses até quitar tudo
  totalInterest: number;
  totalPaid: number;
  payoffMonth: Record<string, number>; // mês em que cada dívida é quitada
  timeline: MonthRow[];
  feasible: boolean; // false se o pagamento não cobre os juros (não quita em MAX_MONTHS)
  firstPayoffMonth: number | null;
}

export const MAX_MONTHS = 600;

/** Ordem de ataque por estratégia. */
export function attackOrder(debts: DebtInput[], strategy: Strategy, extra: number): string[] {
  const active = debts.filter((d) => d.balance > 0);
  const byBalance = [...active].sort((a, b) => a.balance - b.balance || rate(b) - rate(a));
  const byRate = [...active].sort((a, b) => rate(b) - rate(a) || a.balance - b.balance);
  if (strategy === 'snowball') return byBalance.map((d) => d.id);
  if (strategy === 'avalanche') return byRate.map((d) => d.id);
  // Híbrida: 1–2 vitórias rápidas (dívidas pequenas) e depois por juros.
  const quick = hybridQuickWins(debts, extra);
  const rest = byRate.filter((d) => !quick.includes(d.id)).map((d) => d.id);
  return [...quick, ...rest];
}

/**
 * Dívidas "pequenas" para começar a híbrida: até 2 dívidas cujo saldo cabe em
 * ~3 meses de valor extra ou representa até 15% do total. Se nenhuma se encaixa,
 * pega só a menor.
 */
export function hybridQuickWins(debts: DebtInput[], extra: number): string[] {
  const active = debts.filter((d) => d.balance > 0);
  if (active.length <= 1) return active.map((d) => d.id);
  const total = active.reduce((s, d) => s + d.balance, 0);
  const limit = Math.max(3 * extra, 0.15 * total);
  const sorted = [...active].sort((a, b) => a.balance - b.balance);
  const picked = sorted.filter((d) => d.balance <= limit).slice(0, 2);
  return (picked.length ? picked : sorted.slice(0, 1)).map((d) => d.id);
}

function rate(d: DebtInput): number {
  return toMonthlyRate(d.ratePercent, d.ratePeriod);
}

interface State {
  principal: number;
  accrued: number; // juros acumulados não capitalizados (só juros simples)
}

/**
 * Simula mês a mês.
 * - Juros compostos: juros do mês incidem sobre o saldo todo e são capitalizados.
 * - Juros simples: juros incidem só sobre o principal; ficam num saldo de juros separado
 *   (não rendem juros) e são pagos antes do principal.
 * - Pagamento mensal = soma dos mínimos + extra. Mínimos de dívidas quitadas "rolam" para a próxima da fila.
 */
export function simulate(debts: DebtInput[], extra: number, strategy: Strategy): SimulationResult {
  const order = attackOrder(debts, strategy, extra);
  const active = debts.filter((d) => d.balance > 0);
  const budget = active.reduce((s, d) => s + d.minPayment, 0) + Math.max(0, extra);
  const st: Record<string, State> = {};
  for (const d of active) st[d.id] = { principal: d.balance, accrued: 0 };
  const owed = (id: string) => st[id].principal + st[id].accrued;

  const timeline: MonthRow[] = [];
  const payoffMonth: Record<string, number> = {};
  let totalInterest = 0;
  let totalPaid = 0;
  let month = 0;

  const remaining = () => active.some((d) => owed(d.id) > 0.005);

  while (remaining() && month < MAX_MONTHS) {
    month++;
    let interestMonth = 0;
    // 1) Juros do mês
    for (const d of active) {
      const s = st[d.id];
      if (owed(d.id) <= 0.005) continue;
      const r = rate(d);
      if (d.interestType === 'simples') {
        const i = s.principal * r;
        s.accrued += i;
        interestMonth += i;
      } else {
        const i = (s.principal + s.accrued) * r;
        s.principal += s.accrued + i;
        s.accrued = 0;
        interestMonth += i;
      }
    }
    // 2) Pagamentos
    let cash = budget;
    let paidMonth = 0;
    const payments: Record<string, number> = {};
    const pay = (id: string, amount: number) => {
      const s = st[id];
      const toInterest = Math.min(s.accrued, amount);
      s.accrued -= toInterest;
      const toPrincipal = Math.min(s.principal, amount - toInterest);
      s.principal -= toPrincipal;
      const used = toInterest + toPrincipal;
      payments[id] = (payments[id] ?? 0) + used;
      cash -= used;
      paidMonth += used;
    };
    for (const d of active) {
      if (owed(d.id) <= 0.005) continue;
      pay(d.id, Math.min(d.minPayment, owed(d.id), cash));
    }
    for (const id of order) {
      if (cash <= 0.005) break;
      if (owed(id) <= 0.005) continue;
      pay(id, Math.min(cash, owed(id)));
    }
    totalInterest += interestMonth;
    totalPaid += paidMonth;
    const balances: Record<string, number> = {};
    let total = 0;
    for (const d of active) {
      const o = Math.max(0, owed(d.id));
      balances[d.id] = o < 0.005 ? 0 : o;
      total += balances[d.id];
      if (balances[d.id] === 0 && payoffMonth[d.id] === undefined) payoffMonth[d.id] = month;
    }
    timeline.push({ month, balances, total, paid: paidMonth, interest: interestMonth, payments });
  }

  const feasible = !remaining();
  const payoffs = Object.values(payoffMonth);
  return {
    strategy,
    order,
    monthlyPayment: budget,
    months: feasible ? month : Infinity,
    totalInterest,
    totalPaid,
    payoffMonth,
    timeline,
    feasible,
    firstPayoffMonth: payoffs.length ? Math.min(...payoffs) : null,
  };
}

export interface Recommendation {
  best: Strategy;
  reason: string;
}

/**
 * Recomenda a estratégia:
 * - Se a avalanche economiza pouco (menos de 5% dos juros ou menos de R$ 200) em relação à
 *   bola de neve, a motivação vale mais → bola de neve (ou híbrida se for quase tão barata).
 * - Se a híbrida custa no máximo 3% a mais de juros que a avalanche e dá a 1ª vitória antes → híbrida.
 * - Caso contrário → avalanche.
 */
export function recommend(results: Record<Strategy, SimulationResult>): Recommendation {
  const s = results.snowball;
  const a = results.avalanche;
  const h = results.hybrid;
  if (!a.feasible) {
    return {
      best: 'avalanche',
      reason:
        'Com o valor atual, os pagamentos não cobrem os juros e as dívidas não terminam. Antes de escolher estratégia, é preciso aumentar o valor mensal ou renegociar as taxas. Se der para pagar mais, comece pela dívida de juros mais altos.',
    };
  }
  const saving = s.totalInterest - a.totalInterest;
  const savingPct = s.totalInterest > 0 ? saving / s.totalInterest : 0;
  const hybridExtra = a.totalInterest > 0 ? (h.totalInterest - a.totalInterest) / a.totalInterest : 0;
  const fmt = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

  if (saving < 200 || savingPct < 0.05) {
    return {
      best: 'snowball',
      reason: `A diferença de juros entre bola de neve e avalanche é pequena (${fmt(Math.max(0, saving))}). Vale priorizar a motivação: quitar as menores primeiro dá vitórias rápidas (a 1ª sai no mês ${s.firstPayoffMonth ?? '-'}).`,
    };
  }
  if (hybridExtra <= 0.03 && (h.firstPayoffMonth ?? Infinity) < (a.firstPayoffMonth ?? Infinity)) {
    return {
      best: 'hybrid',
      reason: `A híbrida custa só ${fmt(h.totalInterest - a.totalInterest)} a mais de juros que a avalanche, mas a primeira dívida some já no mês ${h.firstPayoffMonth}. Bom equilíbrio entre economia e motivação.`,
    };
  }
  return {
    best: 'avalanche',
    reason: `A avalanche economiza ${fmt(saving)} em juros frente à bola de neve. Como a diferença é relevante, atacar primeiro os juros mais altos compensa.`,
  };
}

export function simulateAll(debts: DebtInput[], extra: number): Record<Strategy, SimulationResult> {
  return {
    snowball: simulate(debts, extra, 'snowball'),
    avalanche: simulate(debts, extra, 'avalanche'),
    hybrid: simulate(debts, extra, 'hybrid'),
  };
}

export const strategyInfo: Record<Strategy, { name: string; short: string; pros: string[]; cons: string[] }> = {
  snowball: {
    name: 'Bola de neve',
    short: 'Menor saldo primeiro',
    pros: ['Vitórias rápidas que dão motivação', 'Menos boletos para lembrar em pouco tempo', 'Fácil de seguir'],
    cons: ['Pode pagar mais juros no total', 'Dívidas caras ficam rendendo por mais tempo'],
  },
  avalanche: {
    name: 'Avalanche',
    short: 'Maior juros primeiro',
    pros: ['Menor custo total de juros', 'Geralmente termina antes', 'Matematicamente a melhor'],
    cons: ['A primeira quitação pode demorar', 'Exige disciplina sem recompensas rápidas'],
  },
  hybrid: {
    name: 'Híbrida',
    short: '1–2 pequenas, depois juros',
    pros: ['Começa com vitória rápida', 'Depois economiza juros como a avalanche', 'Equilíbrio entre motivação e custo'],
    cons: ['Custa um pouco mais que a avalanche pura', 'Precisa escolher bem as dívidas iniciais'],
  },
};
