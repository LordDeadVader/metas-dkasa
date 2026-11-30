/** Validador de renda extra: matriz de notas e ranking. */

export const CRITERIA = [
  { key: 'facilidade', label: 'Facilidade para começar', inverse: false },
  { key: 'rapidez', label: 'Rapidez para o 1º dinheiro', inverse: false },
  { key: 'demanda', label: 'Demanda do mercado', inverse: false },
  { key: 'concorrencia', label: 'Concorrência', inverse: true },
  { key: 'margem', label: 'Margem', inverse: false },
  { key: 'escalabilidade', label: 'Escalabilidade', inverse: false },
  { key: 'habilidades', label: 'Tenho as habilidades', inverse: false },
  { key: 'risco', label: 'Risco', inverse: true },
] as const;

export type CriterionKey = (typeof CRITERIA)[number]['key'];
export type Scores = Record<CriterionKey, number>;

/** Pesos: para quem quer o primeiro dinheiro rápido, facilidade/rapidez/habilidades pesam mais. */
export const WEIGHTS: Record<CriterionKey, number> = {
  facilidade: 1.2,
  rapidez: 1.3,
  demanda: 1.2,
  concorrencia: 0.8,
  margem: 1,
  escalabilidade: 0.8,
  habilidades: 1.2,
  risco: 1,
};

/** Nota final de 0 a 100. Critérios "inversos" (concorrência, risco): 5 = ruim. */
export function ideaScore(scores: Partial<Scores>): number {
  let sum = 0;
  let wsum = 0;
  for (const c of CRITERIA) {
    const raw = clamp(scores[c.key] ?? 3);
    const v = c.inverse ? 6 - raw : raw;
    sum += ((v - 1) / 4) * WEIGHTS[c.key];
    wsum += WEIGHTS[c.key];
  }
  return Math.round((sum / wsum) * 100);
}

function clamp(n: number) {
  return Math.min(5, Math.max(1, Math.round(n)));
}

/** Sugestão inicial de notas a partir das habilidades e horas cadastradas (o usuário ajusta). */
export function suggestScores(ideaName: string, skills: string[], hoursPerWeek: number, budget: number): Scores {
  const name = ideaName.toLowerCase();
  const skillMatch = skills.some((s) => s.length > 2 && name.includes(s.toLowerCase()));
  const digital = /(curso|ebook|e-book|template|app|site|digital|online|conteúdo|youtube|canal)/.test(name);
  const service = /(freela|aula|consult|serviç|manuten|design|edição|foto|faxina|conserto|cozinh|bolo|doce|marmita)/.test(name);
  const product = /(revenda|loja|vender|produto|artesanato|bolo|doce|marmita)/.test(name);
  return {
    facilidade: service ? 4 : digital ? 3 : 3,
    rapidez: service ? 4 : product ? 3 : 2,
    demanda: 3,
    concorrencia: 3,
    margem: digital ? 4 : product ? 2 : 3,
    escalabilidade: digital ? 5 : service ? 2 : 3,
    habilidades: skillMatch ? 5 : 3,
    risco: budget > 2000 && product ? 3 : hoursPerWeek < 5 ? 3 : 2,
  };
}

export const LAUNCH_PLAN_30D: { day: number; title: string; detail: string }[] = [
  { day: 1, title: 'Defina a oferta em uma frase', detail: '"Eu ajudo [quem] a [resultado] com [serviço/produto]".' },
  { day: 2, title: 'Escolha o preço inicial', detail: 'Pesquise 3 concorrentes e comece um pouco abaixo da média para ganhar os primeiros clientes.' },
  { day: 3, title: 'Liste 30 pessoas que podem comprar ou indicar', detail: 'Amigos, família, ex-colegas, grupos do bairro.' },
  { day: 4, title: 'Monte uma vitrine simples', detail: 'Perfil no Instagram/WhatsApp Business ou uma página com fotos e preço.' },
  { day: 5, title: 'Prepare uma mensagem de apresentação', detail: 'Curta, pessoal, com o que você faz e como contratar.' },
  { day: 6, title: 'Envie para as 10 primeiras pessoas da lista', detail: 'Peça indicação mesmo se não precisarem.' },
  { day: 7, title: 'Revise a semana', detail: 'Quantas respostas? O que perguntaram? Ajuste a oferta.' },
  { day: 8, title: 'Envie para mais 10 pessoas', detail: '' },
  { day: 9, title: 'Crie uma oferta de lançamento', detail: 'Bônus ou desconto para os 3 primeiros clientes.' },
  { day: 10, title: 'Poste um exemplo do seu trabalho', detail: 'Antes/depois, portfólio ou demonstração.' },
  { day: 11, title: 'Entre em 2 grupos/comunidades do seu público', detail: 'Ajude primeiro, venda depois.' },
  { day: 12, title: 'Envie para as últimas 10 pessoas da lista', detail: '' },
  { day: 13, title: 'Faça follow-up com quem respondeu', detail: 'Uma mensagem gentil retomando a conversa.' },
  { day: 14, title: 'Revise: meta de 1ª venda ainda está de pé?', detail: 'Se não houve interesse, troque o público ou a oferta.' },
  { day: 15, title: 'Feche o 1º cliente / 1ª venda', detail: 'Se ainda não fechou, ofereça uma versão menor e mais barata.' },
  { day: 16, title: 'Entregue com capricho', detail: 'Supere a expectativa: o 1º cliente vira propaganda.' },
  { day: 17, title: 'Peça um depoimento', detail: 'Print, áudio ou texto curto.' },
  { day: 18, title: 'Divulgue o depoimento', detail: '' },
  { day: 19, title: 'Peça 2 indicações ao 1º cliente', detail: '' },
  { day: 20, title: 'Registre custos e lucro até agora', detail: 'Lance no app como fonte de renda extra.' },
  { day: 21, title: 'Revise a semana', detail: 'Ajuste preço se estiver com muita procura.' },
  { day: 22, title: 'Teste um novo canal de divulgação', detail: 'Marketplace, anúncio local barato, parceria.' },
  { day: 23, title: 'Padronize a entrega', detail: 'Checklist, modelo de orçamento, mensagens prontas.' },
  { day: 24, title: 'Feche o 2º cliente', detail: '' },
  { day: 25, title: 'Calcule seu valor por hora real', detail: 'Lucro ÷ horas trabalhadas. Vale a pena continuar?' },
  { day: 26, title: 'Defina a meta do próximo mês', detail: 'Número de clientes/vendas e faturamento.' },
  { day: 27, title: 'Organize agenda fixa para a renda extra', detail: 'Blocos de horário que não atrapalham a família.' },
  { day: 28, title: 'Separe uma conta/caixinha para o dinheiro extra', detail: '' },
  { day: 29, title: 'Comemore com o casal', detail: 'Algo simples — reconhecer o esforço importa.' },
  { day: 30, title: 'Decida: continuar, ajustar ou trocar de ideia', detail: 'Use os números, não só a sensação.' },
];
