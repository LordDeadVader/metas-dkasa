/** Juros compostos com aportes mensais. Taxas em decimal mensal. */

export interface CompoundPoint {
  month: number;
  invested: number; // total aportado (inicial + mensais)
  balance: number; // saldo com juros
  interest: number; // balance - invested
}

/**
 * Série mês a mês. Convenção: aporte no fim de cada mês, depois de render o saldo.
 * Mês 0 = só o aporte inicial.
 */
export function compoundSeries(initial: number, monthly: number, monthlyRate: number, months: number): CompoundPoint[] {
  const out: CompoundPoint[] = [{ month: 0, invested: initial, balance: initial, interest: 0 }];
  let balance = initial;
  let invested = initial;
  for (let m = 1; m <= months; m++) {
    balance = balance * (1 + monthlyRate) + monthly;
    invested += monthly;
    out.push({ month: m, invested, balance, interest: balance - invested });
  }
  return out;
}

/** Valor futuro em forma fechada (mesma convenção de compoundSeries). */
export function futureValue(initial: number, monthly: number, monthlyRate: number, months: number): number {
  if (monthlyRate === 0) return initial + monthly * months;
  const g = Math.pow(1 + monthlyRate, months);
  return initial * g + monthly * ((g - 1) / monthlyRate);
}

/** Aporte mensal necessário para chegar a `target` em `months` meses. */
export function requiredMonthly(target: number, initial: number, monthlyRate: number, months: number): number {
  if (months <= 0) return Math.max(0, target - initial);
  if (monthlyRate === 0) return Math.max(0, (target - initial) / months);
  const g = Math.pow(1 + monthlyRate, months);
  const need = target - initial * g;
  if (need <= 0) return 0;
  return need / ((g - 1) / monthlyRate);
}

/** Quantos meses até atingir `target`. Retorna null se nunca atingir (até `maxMonths`). */
export function monthsToReach(target: number, initial: number, monthly: number, monthlyRate: number, maxMonths = 1200): number | null {
  if (initial >= target) return 0;
  let balance = initial;
  for (let m = 1; m <= maxMonths; m++) {
    balance = balance * (1 + monthlyRate) + monthly;
    if (balance >= target - 0.005) return m;
  }
  return null;
}
