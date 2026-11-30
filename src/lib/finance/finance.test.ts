import { describe, it, expect } from 'vitest';
import { annualToMonthly, monthlyToAnnual, toMonthlyRate, toMonthlyAmount } from './rates';
import { compoundSeries, futureValue, requiredMonthly, monthsToReach } from './compound';
import { simulate, simulateAll, attackOrder, recommend, hybridQuickWins, type DebtInput } from './debts';
import { simulateSequential, recommendedSavingsRate, scenarioAmounts, emergencyTargets, gradualPlan } from './savings';
import { concentration, dependence } from './income';
import { ideaScore } from './ideas';
import { detectLeaks } from './leaks';

describe('taxas', () => {
  it('converte a.a. ↔ a.m. com juros compostos', () => {
    expect(annualToMonthly(0.12682503013196977)).toBeCloseTo(0.01, 10);
    expect(monthlyToAnnual(0.01)).toBeCloseTo(0.126825, 6);
    expect(monthlyToAnnual(annualToMonthly(0.1375))).toBeCloseTo(0.1375, 10);
  });
  it('normaliza % informado', () => {
    expect(toMonthlyRate(2, 'am')).toBeCloseTo(0.02);
    expect(toMonthlyRate(12.682503, 'aa')).toBeCloseTo(0.01, 6);
  });
  it('converte frequências para mensal', () => {
    expect(toMonthlyAmount(1200, 'anual')).toBe(100);
    expect(toMonthlyAmount(100, 'semanal')).toBeCloseTo(433.33, 2);
    expect(toMonthlyAmount(500, 'eventual')).toBe(0);
  });
});

describe('juros compostos', () => {
  it('série bate com a fórmula fechada', () => {
    const s = compoundSeries(1000, 200, 0.01, 24);
    expect(s).toHaveLength(25);
    expect(s[24].balance).toBeCloseTo(futureValue(1000, 200, 0.01, 24), 6);
    expect(s[24].invested).toBe(1000 + 200 * 24);
  });
  it('taxa zero soma linear', () => {
    expect(futureValue(100, 50, 0, 10)).toBe(600);
  });
  it('aporte necessário leva exatamente ao alvo', () => {
    const pmt = requiredMonthly(50000, 5000, 0.008, 36);
    expect(futureValue(5000, pmt, 0.008, 36)).toBeCloseTo(50000, 4);
    expect(requiredMonthly(1000, 2000, 0.01, 12)).toBe(0);
  });
  it('meses até atingir', () => {
    expect(monthsToReach(1200, 0, 100, 0)).toBe(12);
    expect(monthsToReach(100, 200, 0, 0)).toBe(0);
    expect(monthsToReach(1000, 0, 0, 0, 100)).toBeNull();
  });
});

const debts: DebtInput[] = [
  { id: 'cartao', name: 'Cartão', balance: 3000, ratePercent: 12, ratePeriod: 'am', interestType: 'composto', minPayment: 150 },
  { id: 'loja', name: 'Loja', balance: 600, ratePercent: 3, ratePeriod: 'am', interestType: 'composto', minPayment: 60 },
  { id: 'consig', name: 'Consignado', balance: 8000, ratePercent: 24, ratePeriod: 'aa', interestType: 'composto', minPayment: 250 },
];

describe('dívidas', () => {
  it('bola de neve ordena por menor saldo', () => {
    expect(attackOrder(debts, 'snowball', 300)).toEqual(['loja', 'cartao', 'consig']);
  });
  it('avalanche ordena por maior juros (convertendo a.a.)', () => {
    expect(attackOrder(debts, 'avalanche', 300)).toEqual(['cartao', 'loja', 'consig']);
  });
  it('híbrida começa pelas pequenas e segue por juros', () => {
    expect(hybridQuickWins(debts, 300)).toEqual(['loja']);
    expect(attackOrder(debts, 'hybrid', 300)).toEqual(['loja', 'cartao', 'consig']);
  });
  it('quita tudo e conserva o dinheiro (pago = saldo + juros)', () => {
    for (const st of ['snowball', 'avalanche', 'hybrid'] as const) {
      const r = simulate(debts, 300, st);
      expect(r.feasible).toBe(true);
      const start = debts.reduce((s, d) => s + d.balance, 0);
      expect(r.totalPaid).toBeCloseTo(start + r.totalInterest, 4);
      expect(r.timeline.at(-1)!.total).toBe(0);
      expect(r.monthlyPayment).toBe(150 + 60 + 250 + 300);
      // nenhum mês paga mais que o orçamento
      for (const m of r.timeline) expect(m.paid).toBeLessThanOrEqual(r.monthlyPayment + 1e-6);
    }
  });
  it('avalanche paga menos juros que bola de neve', () => {
    const all = simulateAll(debts, 300);
    expect(all.avalanche.totalInterest).toBeLessThanOrEqual(all.snowball.totalInterest);
    expect(all.snowball.payoffMonth.loja).toBeLessThanOrEqual(all.avalanche.payoffMonth.loja);
  });
  it('caso simples: 1 dívida sem juros', () => {
    const r = simulate([{ id: 'a', name: 'A', balance: 1000, ratePercent: 0, ratePeriod: 'am', interestType: 'composto', minPayment: 100 }], 0, 'avalanche');
    expect(r.months).toBe(10);
    expect(r.totalInterest).toBe(0);
  });
  it('juros simples não capitalizam', () => {
    const base = { id: 'a', name: 'A', balance: 1000, ratePercent: 10, ratePeriod: 'am' as const, minPayment: 0 };
    // Sem pagar nada: depois de 2 meses (limitado), simples deve gerar 200 de juros, compostos 210.
    const simples = simulate([{ ...base, interestType: 'simples', minPayment: 0 }], 0, 'avalanche');
    const comp = simulate([{ ...base, interestType: 'composto', minPayment: 0 }], 0, 'avalanche');
    expect(simples.timeline[1].total).toBeCloseTo(1200, 6);
    expect(comp.timeline[1].total).toBeCloseTo(1210, 6);
    expect(simples.feasible).toBe(false);
  });
  it('marca inviável quando o pagamento não cobre os juros', () => {
    const r = simulate([{ id: 'x', name: 'X', balance: 10000, ratePercent: 10, ratePeriod: 'am', interestType: 'composto', minPayment: 500 }], 0, 'snowball');
    expect(r.feasible).toBe(false);
    expect(r.months).toBe(Infinity);
    expect(recommend(simulateAll([{ id: 'x', name: 'X', balance: 10000, ratePercent: 10, ratePeriod: 'am', interestType: 'composto', minPayment: 500 }], 0)).reason).toMatch(/não cobrem/);
  });
  it('recomenda uma estratégia com justificativa', () => {
    const rec = recommend(simulateAll(debts, 300));
    expect(['snowball', 'avalanche', 'hybrid']).toContain(rec.best);
    expect(rec.reason.length).toBeGreaterThan(20);
  });
});

describe('poupança', () => {
  it('metas de emergência 1/3/6 meses', () => {
    expect(emergencyTargets(3000)).toEqual({ starter: 3000, min: 9000, ideal: 18000 });
  });
  it('% recomendada respeita a sobra', () => {
    const p = { income: 5000, fixedExpenses: 3000, variableExpenses: 1500, currentReserve: 0, monthlyDebtPayments: 0 };
    // sobra 500 → 80% = 400 = 8%
    expect(recommendedSavingsRate(p)).toBe(0.08);
    expect(recommendedSavingsRate({ ...p, variableExpenses: 0 })).toBe(0.1);
    expect(recommendedSavingsRate({ ...p, variableExpenses: 0 }, true)).toBe(0.05);
    expect(recommendedSavingsRate({ ...p, variableExpenses: 5000 })).toBe(0.01);
  });
  it('preenche metas em sequência', () => {
    const r = simulateSequential(
      [
        { id: 'e1', name: '1 mês', target: 1000, current: 0 },
        { id: 'e2', name: 'reserva', target: 3000, current: 0 },
      ],
      500,
    );
    expect(r.monthsPerGoal.e1).toBe(2);
    // reserva independente de e1: 3000 a partir do mês 3 → mês 8
    expect(r.monthsPerGoal.e2).toBe(8);
  });
  it('meta já atingida = 0 meses; sem aporte = null', () => {
    const r = simulateSequential([{ id: 'a', name: 'a', target: 100, current: 200 }, { id: 'b', name: 'b', target: 100, current: 0 }], 0, 0, 24);
    expect(r.monthsPerGoal.a).toBe(0);
    expect(r.monthsPerGoal.b).toBeNull();
  });
  it('cenários pequeno ≤ médio ≤ agressivo', () => {
    const s = scenarioAmounts(6000, 2000, 0.1);
    expect(s.pequeno).toBeLessThanOrEqual(s.medio);
    expect(s.medio).toBeLessThanOrEqual(s.agressivo);
    expect(s.agressivo).toBeLessThanOrEqual(2000);
  });
  it('plano gradual +1% a cada 3 meses', () => {
    const g = gradualPlan(0.05, 0.01, 3, 0.3, 12);
    expect(g.map((x) => Math.round(x.rate * 100))).toEqual([5, 6, 7, 8, 9]);
  });
});

describe('renda', () => {
  it('concentração alta com uma fonte e baixa diversificada', () => {
    expect(concentration([{ type: 'salario', monthly: 5000 }]).level).toBe('alta');
    expect(
      concentration([
        { type: 'salario', monthly: 1000 },
        { type: 'renda_extra', monthly: 1000 },
        { type: 'investimentos', monthly: 1000 },
      ]).level,
    ).toBe('baixa');
    const d = dependence([{ type: 'salario', monthly: 3000 }, { type: 'renda_extra', monthly: 1000 }]);
    expect(d[0].share).toBe(0.75);
  });
});

describe('ideias', () => {
  it('nota 0..100, critérios inversos', () => {
    const best = { facilidade: 5, rapidez: 5, demanda: 5, concorrencia: 1, margem: 5, escalabilidade: 5, habilidades: 5, risco: 1 };
    const worst = { facilidade: 1, rapidez: 1, demanda: 1, concorrencia: 5, margem: 1, escalabilidade: 1, habilidades: 1, risco: 5 };
    expect(ideaScore(best)).toBe(100);
    expect(ideaScore(worst)).toBe(0);
  });
});

describe('ralos', () => {
  it('encontra assinaturas, delivery e tarifas', () => {
    const today = new Date('2026-11-30T12:00:00');
    const leaks = detectLeaks({
      income: 6000,
      people: 2,
      today,
      fixed: [
        { id: 'f1', category: 'assinaturas', description: 'Netflix', amount: 55, fixed: true },
        { id: 'f2', category: 'tarifas', description: 'Cesta de serviços', amount: 39, fixed: true },
      ],
      variable: [
        { id: 'v1', category: 'delivery', description: 'iFood', amount: 80, date: '2026-11-10' },
        { id: 'v2', category: 'delivery', description: 'iFood', amount: 70, date: '2026-11-20' },
      ],
    });
    const ids = leaks.map((l) => l.id);
    expect(ids).toContain('assinaturas');
    expect(ids).toContain('delivery');
    expect(ids).toContain('tarifas');
    const tarifa = leaks.find((l) => l.id === 'tarifas')!;
    expect(tarifa.monthlySaving).toBe(39);
  });
});
