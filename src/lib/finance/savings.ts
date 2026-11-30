/** Poupança no automático: prioridades, % recomendada e simulação de cenários. */

export interface SavingsGoal {
  id: string;
  name: string;
  target: number;
  current: number;
}

export interface SavingsProfile {
  income: number; // renda líquida mensal total
  fixedExpenses: number; // gastos fixos mensais
  variableExpenses: number; // média de gastos variáveis mensais
  currentReserve: number; // reserva atual
  monthlyDebtPayments: number; // parcelas de dívidas comprometidas
}

/** Metas de emergência em ordem: 1 mês, 3 meses, 6 meses de gastos essenciais. */
export function emergencyTargets(monthlyEssential: number) {
  return {
    starter: monthlyEssential, // 1º degrau: 1 mês
    min: monthlyEssential * 3,
    ideal: monthlyEssential * 6,
  };
}

/**
 * Sobra mensal estimada após gastos e dívidas.
 */
export function monthlySurplus(p: SavingsProfile): number {
  return p.income - p.fixedExpenses - p.variableExpenses - p.monthlyDebtPayments;
}

/**
 * % recomendada da renda para guardar.
 * Começa em 10% (referência comum), limitada pela sobra real; nunca recomenda mais que 80% da sobra
 * (deixa folga para imprevistos) e nunca menos que 1% (o hábito importa mais que o valor).
 * Com dívidas caras a prioridade vai para quitá-las, então reduz para no máximo 5%.
 */
export function recommendedSavingsRate(p: SavingsProfile, hasExpensiveDebt = false): number {
  if (p.income <= 0) return 0;
  const surplus = monthlySurplus(p);
  const capacity = Math.max(0, (surplus * 0.8) / p.income);
  let target = 0.1;
  if (hasExpensiveDebt) target = 0.05;
  const rate = Math.min(target, capacity);
  return Math.max(0.01, Math.round(rate * 100) / 100);
}

export interface ScenarioResult {
  label: string;
  monthly: number;
  /** meses até completar cada meta (na ordem de prioridade). null = > 50 anos */
  monthsPerGoal: Record<string, number | null>;
  series: { month: number; total: number }[];
}

/**
 * Simula aportes enchendo as metas em sequência (1ª emergência → reserva → demais).
 * O saldo excedente de uma meta passa para a próxima. Rendimento mensal opcional.
 */
export function simulateSequential(goals: SavingsGoal[], monthly: number, monthlyRate = 0, maxMonths = 600, label = ''): ScenarioResult {
  const state = goals.map((g) => ({ ...g, saved: Math.max(0, g.current) }));
  const monthsPerGoal: Record<string, number | null> = {};
  for (const g of state) if (g.saved >= g.target) monthsPerGoal[g.id] = 0;
  const series = [{ month: 0, total: state.reduce((s, g) => s + g.saved, 0) }];
  for (let m = 1; m <= maxMonths; m++) {
    // rendimento
    for (const g of state) g.saved *= 1 + monthlyRate;
    let cash = monthly;
    for (const g of state) {
      if (cash <= 0) break;
      const need = g.target - g.saved;
      if (need <= 0) continue;
      const put = Math.min(need, cash);
      g.saved += put;
      cash -= put;
    }
    // sobra depois de todas as metas fica na última
    if (cash > 0 && state.length) state[state.length - 1].saved += cash;
    for (const g of state) if (g.saved >= g.target - 0.005 && monthsPerGoal[g.id] === undefined) monthsPerGoal[g.id] = m;
    if (m <= 120 || m % 12 === 0) series.push({ month: m, total: state.reduce((s, g) => s + g.saved, 0) });
  }
  for (const g of state) if (monthsPerGoal[g.id] === undefined) monthsPerGoal[g.id] = null;
  return { label, monthly, monthsPerGoal, series };
}

/** Três cenários: pequeno (5%), médio (recomendado ou 10%), agressivo (20%) — limitados pela sobra. */
export function scenarioAmounts(income: number, surplus: number, recommendedRate: number) {
  const cap = Math.max(0, surplus);
  const small = Math.max(income * 0.05, 50);
  const medium = Math.max(income * Math.max(recommendedRate, 0.1), small);
  const aggressive = Math.max(income * 0.2, medium);
  const clamp = (v: number) => (cap > 0 ? Math.min(v, cap) : v);
  return {
    pequeno: Math.round(clamp(small)),
    medio: Math.round(clamp(medium)),
    agressivo: Math.round(clamp(aggressive)),
  };
}

/** Plano de aumento gradual: +step a cada `everyMonths` meses até `maxRate`. */
export function gradualPlan(startRate: number, step = 0.01, everyMonths = 3, maxRate = 0.3, months = 24) {
  const out: { month: number; rate: number }[] = [];
  for (let m = 0; m <= months; m += everyMonths) {
    out.push({ month: m, rate: Math.min(maxRate, startRate + step * (m / everyMonths)) });
  }
  return out;
}
