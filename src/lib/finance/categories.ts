/** Categorias de gasto e referências (% da renda) usadas pelo detector de ralos. */

export interface CategoryInfo {
  key: string;
  name: string;
  emoji: string;
  /** referência de teto como fração da renda líquida (null = sem referência fixa) */
  refShare: number | null;
  /** referência por pessoa por mês (R$), quando faz mais sentido que % da renda */
  refPerPerson?: number;
  essential: boolean;
}

export const CATEGORIES: CategoryInfo[] = [
  { key: 'moradia', name: 'Moradia (aluguel/condomínio)', emoji: '🏠', refShare: 0.3, essential: true },
  { key: 'mercado', name: 'Mercado', emoji: '🛒', refShare: 0.15, essential: true },
  { key: 'delivery', name: 'Delivery e restaurantes', emoji: '🍔', refShare: 0.05, essential: false },
  { key: 'transporte', name: 'Transporte', emoji: '🚗', refShare: 0.12, essential: true },
  { key: 'energia', name: 'Energia', emoji: '💡', refShare: null, refPerPerson: 80, essential: true },
  { key: 'agua', name: 'Água e gás', emoji: '🚿', refShare: null, refPerPerson: 50, essential: true },
  { key: 'internet_telefone', name: 'Internet e telefone', emoji: '📶', refShare: 0.03, essential: true },
  { key: 'assinaturas', name: 'Assinaturas e streaming', emoji: '📺', refShare: 0.02, essential: false },
  { key: 'saude', name: 'Saúde e farmácia', emoji: '💊', refShare: 0.08, essential: true },
  { key: 'seguros', name: 'Seguros', emoji: '🛡️', refShare: 0.05, essential: true },
  { key: 'educacao', name: 'Educação', emoji: '📚', refShare: 0.1, essential: true },
  { key: 'lazer', name: 'Lazer', emoji: '🎉', refShare: 0.07, essential: false },
  { key: 'compras', name: 'Compras (roupas, casa, eletrônicos)', emoji: '🛍️', refShare: 0.05, essential: false },
  { key: 'cuidados', name: 'Cuidados pessoais', emoji: '💇', refShare: 0.03, essential: false },
  { key: 'pets', name: 'Pets', emoji: '🐾', refShare: 0.04, essential: false },
  { key: 'tarifas', name: 'Tarifas bancárias e juros', emoji: '🏦', refShare: 0, essential: false },
  { key: 'parcelas', name: 'Parcelas e empréstimos', emoji: '💳', refShare: null, essential: true },
  { key: 'outros', name: 'Outros', emoji: '📦', refShare: null, essential: false },
];

export const categoryName = (k: string) => CATEGORIES.find((c) => c.key === k)?.name ?? k;
export const categoryEmoji = (k: string) => CATEGORIES.find((c) => c.key === k)?.emoji ?? '📦';

/** Tenta adivinhar a categoria pela descrição (usado na importação CSV/OFX). */
export function guessCategory(description: string): string {
  const d = description.toLowerCase();
  const rules: [RegExp, string][] = [
    [/ifood|rappi|uber ?eats|delivery|99 ?food|restaur|lanchon|pizz|burger|mcdonald|bk |padaria/, 'delivery'],
    [/netflix|spotify|prime video|amazon prime|disney|hbo|max\b|globoplay|youtube|deezer|icloud|google one|apple\.com|paramount|crunchyroll|assinatura/, 'assinaturas'],
    [/uber|99 ?pop|99app|cabify|posto|combust|shell|ipiranga|estaciona|ped[aá]gio|sem parar|metr[oô]|[oô]nibus/, 'transporte'],
    [/mercado|supermerc|atacad|assa[ií]|carrefour|p[aã]o de a[cç]|hortifruti|a[cç]ougue/, 'mercado'],
    [/farm[aá]cia|drogaria|droga|raia|pacheco|m[eé]dic|cl[ií]nica|laborat|unimed|odonto/, 'saude'],
    [/enel|cemig|light|copel|celesc|energia|eletropaulo|neoenergia|equatorial|cpfl/, 'energia'],
    [/sabesp|cedae|copasa|sanepar|[aá]gua|comg[aá]s|ultragaz|g[aá]s/, 'agua'],
    [/vivo|claro|tim\b|oi\b|net\b|internet|telefon/, 'internet_telefone'],
    [/tarifa|anuidade|iof|juros|mensalidade conta|cesta de servi/, 'tarifas'],
    [/seguro|porto seguro|sulam[eé]rica|mapfre|bradesco seg/, 'seguros'],
    [/aluguel|condom[ií]nio|iptu|imobili/, 'moradia'],
    [/escola|faculdade|curso|udemy|alura|livraria/, 'educacao'],
    [/cinema|ingresso|show|bar\b|cervej|steam|playstation|xbox|nintendo/, 'lazer'],
    [/shopee|shein|mercado ?livre|magalu|magazine|americanas|amazon|aliexpress|renner|riachuelo|c&a|zara/, 'compras'],
    [/petz|cobasi|pet ?shop|veterin/, 'pets'],
    [/sal[aã]o|barbear|cabeleir|est[eé]tica|manicure/, 'cuidados'],
  ];
  for (const [re, cat] of rules) if (re.test(d)) return cat;
  return 'outros';
}
