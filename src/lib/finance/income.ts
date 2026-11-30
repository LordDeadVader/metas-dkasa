/** Mapa de fontes de renda: concentração, catálogo e sugestão de ordem. */

export type IncomeType = 'salario' | 'investimentos' | 'renda_extra' | 'dividendos' | 'alugueis' | 'produtos_digitais' | 'afiliados_servicos';

export interface IncomeTypeInfo {
  type: IncomeType;
  name: string;
  emoji: string;
  difficulty: 1 | 2 | 3 | 4 | 5; // para começar
  initialCost: 1 | 2 | 3 | 4 | 5;
  timeToIncome: string;
  timeScore: 1 | 2 | 3 | 4 | 5; // 1 = rápido
  risk: 1 | 2 | 3 | 4 | 5;
  scalability: 1 | 2 | 3 | 4 | 5;
  recommendedOrder: number;
  minCapital: number; // capital mínimo típico para começar (R$)
  hoursPerWeek: number; // horas típicas
  skillHints: string[];
  description: string;
}

export const INCOME_CATALOG: IncomeTypeInfo[] = [
  {
    type: 'salario', name: 'Salário / trabalho principal', emoji: '💼', difficulty: 2, initialCost: 1, timeToIncome: 'Imediato (já existe)', timeScore: 1, risk: 2, scalability: 2, recommendedOrder: 1, minCapital: 0, hoursPerWeek: 40,
    skillHints: [], description: 'A base. Crescer aqui (promoção, certificação, troca de emprego) costuma ser o aumento de renda mais rápido.',
  },
  {
    type: 'renda_extra', name: 'Renda extra (freelas, bicos)', emoji: '🛠️', difficulty: 2, initialCost: 1, timeToIncome: '1 a 4 semanas', timeScore: 1, risk: 2, scalability: 2, recommendedOrder: 2, minCapital: 0, hoursPerWeek: 5,
    skillHints: ['design', 'programação', 'edição', 'aulas', 'cozinha', 'manutenção', 'redação', 'fotografia'], description: 'Vende tempo e habilidade. Rápido para começar e com pouco capital.',
  },
  {
    type: 'afiliados_servicos', name: 'Afiliados e serviços', emoji: '🤝', difficulty: 3, initialCost: 2, timeToIncome: '1 a 3 meses', timeScore: 2, risk: 3, scalability: 3, recommendedOrder: 3, minCapital: 200, hoursPerWeek: 6,
    skillHints: ['vendas', 'redes sociais', 'marketing', 'atendimento', 'comunicação'], description: 'Indicar produtos (comissão) ou prestar serviços recorrentes. Depende de audiência ou rede de contatos.',
  },
  {
    type: 'investimentos', name: 'Investimentos (juros)', emoji: '📈', difficulty: 2, initialCost: 2, timeToIncome: 'Mensal, cresce com o tempo', timeScore: 3, risk: 2, scalability: 4, recommendedOrder: 4, minCapital: 100, hoursPerWeek: 1,
    skillHints: ['finanças', 'organização'], description: 'Rendimento sobre o que já foi guardado. Começa pequeno e cresce com aportes regulares.',
  },
  {
    type: 'produtos_digitais', name: 'Produtos digitais', emoji: '💻', difficulty: 4, initialCost: 2, timeToIncome: '3 a 6 meses', timeScore: 4, risk: 3, scalability: 5, recommendedOrder: 5, minCapital: 300, hoursPerWeek: 8,
    skillHints: ['design', 'programação', 'aulas', 'redação', 'edição', 'marketing'], description: 'Cursos, e-books, templates, apps. Trabalho no início, venda repetida depois.',
  },
  {
    type: 'dividendos', name: 'Dividendos', emoji: '🏦', difficulty: 3, initialCost: 4, timeToIncome: 'Anos para ser relevante', timeScore: 5, risk: 3, scalability: 4, recommendedOrder: 6, minCapital: 1000, hoursPerWeek: 1,
    skillHints: ['finanças'], description: 'Parte do lucro das empresas paga a quem tem ações/fundos. Exige capital alto para virar renda relevante.',
  },
  {
    type: 'alugueis', name: 'Aluguéis', emoji: '🏠', difficulty: 4, initialCost: 5, timeToIncome: 'Após aquisição do bem', timeScore: 5, risk: 3, scalability: 3, recommendedOrder: 7, minCapital: 50000, hoursPerWeek: 2,
    skillHints: ['negociação', 'manutenção'], description: 'Imóvel, vaga, equipamento. Capital alto, renda estável depois.',
  },
];

export const incomeTypeName = (t: IncomeType) => INCOME_CATALOG.find((c) => c.type === t)?.name ?? t;

export interface SourceLike {
  type: IncomeType;
  monthly: number;
}

/** % de dependência de cada fonte. */
export function dependence(sources: SourceLike[]): { type: IncomeType; monthly: number; share: number }[] {
  const total = sources.reduce((s, x) => s + Math.max(0, x.monthly), 0);
  return sources
    .filter((s) => s.monthly > 0)
    .map((s) => ({ ...s, share: total > 0 ? s.monthly / total : 0 }))
    .sort((a, b) => b.share - a.share);
}

/**
 * Concentração pelo índice Herfindahl-Hirschman (soma dos quadrados das participações), 0..1.
 * 1 = uma única fonte. Abaixo de 0.4 já é razoavelmente diversificado.
 */
export function concentration(sources: SourceLike[]): { hhi: number; level: 'alta' | 'media' | 'baixa'; label: string } {
  const d = dependence(sources);
  if (!d.length) return { hhi: 1, level: 'alta', label: 'Sem fontes cadastradas' };
  const hhi = d.reduce((s, x) => s + x.share * x.share, 0);
  if (hhi >= 0.7) return { hhi, level: 'alta', label: 'Concentração alta: quase tudo depende de uma fonte' };
  if (hhi >= 0.4) return { hhi, level: 'media', label: 'Concentração média: há alguma diversificação' };
  return { hhi, level: 'baixa', label: 'Concentração baixa: renda bem distribuída' };
}

export interface SuggestionInput {
  capital: number;
  hoursPerWeek: number;
  skills: string[];
  existing: IncomeType[];
}

/**
 * Pontua cada tipo de fonte para o perfil do casal. Quanto maior, mais indicado agora.
 * Considera: capital disponível, horas livres, habilidades combinando e se já existe.
 */
export function suggestOrder(input: SuggestionInput): { info: IncomeTypeInfo; score: number; reasons: string[] }[] {
  const skills = input.skills.map((s) => s.toLowerCase());
  return INCOME_CATALOG.map((info) => {
    const reasons: string[] = [];
    let score = 10 - info.recommendedOrder; // base: ordem recomendada
    if (input.existing.includes(info.type)) {
      score -= 3;
      reasons.push('Você já tem essa fonte — foque em fortalecer');
    }
    if (input.capital >= info.minCapital) {
      score += 2;
      if (info.minCapital > 0) reasons.push('Capital disponível é suficiente');
    } else {
      score -= 4;
      reasons.push(`Precisa de ~${info.minCapital.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })} para começar`);
    }
    if (info.hoursPerWeek <= input.hoursPerWeek || info.type === 'salario') {
      score += 1;
    } else {
      score -= 2;
      reasons.push(`Pede ~${info.hoursPerWeek}h/semana`);
    }
    const match = info.skillHints.filter((h) => skills.some((s) => s.includes(h) || h.includes(s)));
    if (match.length) {
      score += Math.min(3, match.length);
      reasons.push(`Combina com: ${match.join(', ')}`);
    }
    return { info, score, reasons };
  }).sort((a, b) => b.score - a.score);
}

/** Checklist para deixar a renda da casa mais resistente. */
export const RESILIENCE = [
  { key: 'r1', text: 'Ter reserva de emergência de pelo menos 3 meses de gastos' },
  { key: 'r2', text: 'Nenhuma fonte com mais de 70% da renda total' },
  { key: 'r3', text: 'Pelo menos uma fonte que não dependa do emprego principal' },
  { key: 'r4', text: 'Currículo e portfólio atualizados (pronto para trocar de emprego)' },
  { key: 'r5', text: 'Uma habilidade nova em desenvolvimento neste ano' },
  { key: 'r6', text: 'Seguro/plano de saúde adequado para a família' },
  { key: 'r7', text: 'Investimentos rendendo todo mês (mesmo que pouco)' },
  { key: 'r8', text: 'Lista de contatos/clientes que podem gerar trabalho extra' },
];
