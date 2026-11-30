/** Conversões de taxa. Todas as taxas são decimais (0.02 = 2%). */

/** Taxa anual efetiva → taxa mensal equivalente (juros compostos). */
export function annualToMonthly(annual: number): number {
  if (annual <= -1) throw new Error('Taxa anual inválida');
  return Math.pow(1 + annual, 1 / 12) - 1;
}

/** Taxa mensal → taxa anual efetiva equivalente. */
export function monthlyToAnnual(monthly: number): number {
  if (monthly <= -1) throw new Error('Taxa mensal inválida');
  return Math.pow(1 + monthly, 12) - 1;
}

export type RatePeriod = 'am' | 'aa';

/** Normaliza uma taxa informada em % (ex.: 2.5) e período para decimal mensal. */
export function toMonthlyRate(percent: number, period: RatePeriod): number {
  const r = (percent || 0) / 100;
  return period === 'aa' ? annualToMonthly(r) : r;
}

export type Frequency = 'mensal' | 'semanal' | 'quinzenal' | 'bimestral' | 'trimestral' | 'semestral' | 'anual' | 'eventual';

/** Converte um valor recorrente para o equivalente mensal. "eventual" conta como 0. */
export function toMonthlyAmount(amount: number, frequency: Frequency): number {
  switch (frequency) {
    case 'mensal':
      return amount;
    case 'semanal':
      return (amount * 52) / 12;
    case 'quinzenal':
      return (amount * 26) / 12;
    case 'bimestral':
      return amount / 2;
    case 'trimestral':
      return amount / 3;
    case 'semestral':
      return amount / 6;
    case 'anual':
      return amount / 12;
    case 'eventual':
      return 0;
  }
}

/** Arredonda para centavos evitando erros de ponto flutuante. */
export function roundCents(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}
