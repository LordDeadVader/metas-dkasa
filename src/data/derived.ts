/** Números derivados usados por vários módulos (sempre respeitando a visão atual). */
import { useMemo } from 'react';
import { useRows, useHouse } from './store';
import { filterByView, useViewInfo } from './view';
import { toMonthlyAmount } from '../lib/finance/rates';
import { monthlyVariable } from '../lib/finance/leaks';
import { monthKey } from '../lib/format';
import type { Member, IncomeSource } from './types';

/** Renda mensal de um membro: soma das fontes dele (se houver) ou a renda líquida informada. */
export function memberIncome(m: Member, sources: IncomeSource[]): number {
  const own = sources.filter((s) => s.owner_id === m.id);
  if (own.length) return own.reduce((s, x) => s + toMonthlyAmount(x.amount, x.frequency), 0);
  return m.net_income || 0;
}

export function useSummary() {
  const { view, members, isHouse } = useViewInfo();
  const house = useHouse();
  const sources = useRows('income_sources');
  const fixedAll = useRows('fixed_expenses');
  const variableAll = useRows('variable_expenses');
  const debtsAll = useRows('debts');
  const goalsAll = useRows('goals');
  const assetsAll = useRows('assets');

  return useMemo(() => {
    const fixed = filterByView(fixedAll, view);
    const variable = filterByView(variableAll, view);
    const debts = filterByView(debtsAll, view);
    const goals = filterByView(goalsAll, view);
    const assets = filterByView(assetsAll, view);
    const viewSources = filterByView(sources, view);

    let income = 0;
    if (isHouse) {
      income = members.reduce((s, m) => s + memberIncome(m, sources), 0);
      income += sources.filter((s) => !s.owner_id).reduce((s, x) => s + toMonthlyAmount(x.amount, x.frequency), 0);
    } else {
      const m = members.find((x) => x.id === view);
      income = m ? memberIncome(m, sources) : 0;
    }

    const fixedTotal = fixed.reduce((s, e) => s + e.amount, 0);
    const mk = monthKey();
    const variableThisMonth = variable.filter((e) => e.date.startsWith(mk)).reduce((s, e) => s + e.amount, 0);
    const variableAvg = Object.values(monthlyVariable(variable).byCategory).reduce((s, v) => s + v, 0);
    const debtMin = debts.reduce((s, d) => s + (d.balance > 0 ? d.min_payment : 0), 0);
    const debtBalance = debts.reduce((s, d) => s + d.balance, 0);
    const debtStart = debts.reduce((s, d) => s + Math.max(d.start_balance || 0, d.balance), 0);
    const assetsTotal = assets.reduce((s, a) => s + a.value, 0);
    const reserve = isHouse ? (house?.reserve ?? 0) : 0;
    // gastos essenciais (para reserva de emergência): fixos + média variável (ou mês atual)
    const essential = fixedTotal + Math.max(variableAvg, 0);

    return {
      view,
      isHouse,
      house,
      income,
      fixed,
      variable,
      debts,
      goals,
      assets,
      sources: viewSources,
      fixedTotal,
      variableThisMonth,
      variableAvg,
      debtMin,
      debtBalance,
      debtStart,
      assetsTotal,
      reserve,
      essential,
      leftThisMonth: income - fixedTotal - variableThisMonth - debtMin,
    };
  }, [view, isHouse, members, house, sources, fixedAll, variableAll, debtsAll, goalsAll, assetsAll]);
}
