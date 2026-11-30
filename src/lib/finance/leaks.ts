/** Detector de ralos no orçamento. */
import { CATEGORIES, categoryName } from './categories';

export interface ExpenseLike {
  id: string;
  category: string;
  description: string;
  amount: number; // valor positivo
  date?: string; // yyyy-mm-dd (variáveis)
  fixed?: boolean;
}

export type Level = 1 | 2 | 3;

export interface Leak {
  id: string;
  kind: 'assinaturas' | 'delivery' | 'impulso' | 'conta_alta' | 'tarifas' | 'seguros' | 'energia' | 'transporte' | 'lazer' | 'pequenos' | 'categoria';
  title: string;
  detail: string;
  monthlyCost: number;
  monthlySaving: number;
  difficulty: Level; // 1 fácil, 3 difícil
  lifeImpact: Level; // 1 baixo, 3 alto
  priority: 'alta' | 'media' | 'baixa';
  tip: string;
  items?: string[];
}

export interface LeakInput {
  income: number; // renda líquida mensal da visão
  people: number;
  fixed: ExpenseLike[]; // gastos fixos mensais
  variable: ExpenseLike[]; // gastos variáveis (com data)
  today?: Date;
}

const SUBS_RE = /netflix|spotify|prime|disney|hbo|\bmax\b|globoplay|youtube|deezer|icloud|google one|apple|paramount|crunchyroll|academia|gympass|wellhub|smartfit|assinatura|clube|kindle|xbox game pass|ps plus|chatgpt|canva/i;
const DELIVERY_RE = /ifood|rappi|uber ?eats|delivery|99 ?food|aiqfome|z[eé] delivery/i;
const RIDE_RE = /uber(?! ?eats)|99 ?pop|99app|cabify|indriver/i;

/** Média mensal dos gastos variáveis dos últimos 90 dias. */
export function monthlyVariable(variable: ExpenseLike[], today = new Date()): { byCategory: Record<string, number>; months: number; recent: ExpenseLike[] } {
  const cutoff = new Date(today);
  cutoff.setDate(cutoff.getDate() - 90);
  const recent = variable.filter((e) => !e.date || new Date(e.date + 'T12:00:00') >= cutoff);
  const monthKeys = new Set(recent.filter((e) => e.date).map((e) => e.date!.slice(0, 7)));
  const months = Math.max(1, Math.min(3, monthKeys.size));
  const byCategory: Record<string, number> = {};
  for (const e of recent) byCategory[e.category] = (byCategory[e.category] ?? 0) + e.amount / months;
  return { byCategory, months, recent };
}

function norm(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[0-9*#/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 3)
    .join(' ');
}

function priorityOf(saving: number, difficulty: Level, impact: Level, income: number): Leak['priority'] {
  const rel = income > 0 ? saving / income : saving / 1000;
  const score = (rel * 100) / (difficulty * 0.7 + impact * 0.5);
  if (score >= 1.2) return 'alta';
  if (score >= 0.4) return 'media';
  return 'baixa';
}

export function detectLeaks(input: LeakInput): Leak[] {
  const { income, people, fixed, variable } = input;
  const today = input.today ?? new Date();
  const { byCategory: varByCat, months, recent } = monthlyVariable(variable, today);
  const fixedByCat: Record<string, number> = {};
  for (const e of fixed) fixedByCat[e.category] = (fixedByCat[e.category] ?? 0) + e.amount;
  const monthlyBy = (cat: string) => (fixedByCat[cat] ?? 0) + (varByCat[cat] ?? 0);
  const all: ExpenseLike[] = [...fixed, ...recent];
  const leaks: Leak[] = [];
  const add = (l: Omit<Leak, 'priority'>) => {
    if (l.monthlySaving < 1) return;
    leaks.push({ ...l, priority: priorityOf(l.monthlySaving, l.difficulty, l.lifeImpact, income) });
  };
  const handled = new Set<string>();

  // 1) Assinaturas
  const subs = all.filter((e) => e.category === 'assinaturas' || SUBS_RE.test(e.description));
  if (subs.length) {
    const subsMonthly = subs.reduce((s, e) => s + (e.fixed ? e.amount : e.amount / months), 0);
    const names = [...new Set(subs.map((e) => e.description || categoryName(e.category)))];
    add({
      id: 'assinaturas', kind: 'assinaturas', title: 'Assinaturas (algumas podem estar esquecidas)',
      detail: `${names.length} assinatura(s) somando por mês. Costuma dar para cortar ou alternar ao menos 1/3.`,
      monthlyCost: subsMonthly, monthlySaving: subsMonthly / 3, difficulty: 1, lifeImpact: 1,
      tip: 'Faça um rodízio: mantenha 1 streaming por vez e troque a cada mês. Cancele o que ninguém usou nos últimos 30 dias.',
      items: names.slice(0, 12),
    });
    handled.add('assinaturas');
  }

  // 2) Delivery
  const delivery = recent.filter((e) => e.category === 'delivery' || DELIVERY_RE.test(e.description));
  const deliveryMonthly = delivery.reduce((s, e) => s + e.amount, 0) / months + (fixedByCat['delivery'] ?? 0);
  if (deliveryMonthly > 0) {
    add({
      id: 'delivery', kind: 'delivery', title: 'Delivery e comer fora',
      detail: `${delivery.length} pedido(s) nos últimos ${months} mês(es). Trocar parte por comida de casa costuma economizar ~40%.`,
      monthlyCost: deliveryMonthly, monthlySaving: deliveryMonthly * 0.4, difficulty: 2, lifeImpact: 2,
      tip: 'Combinem 1 ou 2 noites fixas de delivery por semana e deixem algo congelado para os dias de cansaço.',
    });
    handled.add('delivery');
  }

  // 3) Tarifas bancárias
  const fees = monthlyBy('tarifas');
  if (fees > 0) {
    add({
      id: 'tarifas', kind: 'tarifas', title: 'Tarifas bancárias e juros',
      detail: 'Hoje existem contas digitais sem tarifa. Juros de cheque especial/rotativo são os mais caros do mercado.',
      monthlyCost: fees, monthlySaving: fees, difficulty: 1, lifeImpact: 1,
      tip: 'Peça a migração para o pacote de serviços essenciais (gratuito por regra do Banco Central) ou use conta digital.',
    });
    handled.add('tarifas');
  }

  // 4) Seguros
  const ins = monthlyBy('seguros');
  if (ins > 0) {
    add({
      id: 'seguros', kind: 'seguros', title: 'Seguros',
      detail: 'Recotar seguros todo ano costuma reduzir 10% a 20%. Verifique também seguros embutidos em cartão e empréstimo.',
      monthlyCost: ins, monthlySaving: ins * 0.15, difficulty: 2, lifeImpact: 1,
      tip: 'Peça 3 cotações na renovação e confira se não há seguro duplicado (cartão, conta, celular).',
    });
    handled.add('seguros');
  }

  // 5) Energia
  const energy = monthlyBy('energia');
  const energyRef = 80 * Math.max(1, people);
  if (energy > energyRef) {
    add({
      id: 'energia', kind: 'energia', title: 'Energia acima da referência',
      detail: `Referência de ~R$ 80 por pessoa (${people} na casa).`,
      monthlyCost: energy, monthlySaving: Math.max(energy - energyRef, energy * 0.15) * 0.6, difficulty: 2, lifeImpact: 1,
      tip: 'Chuveiro no modo verão, LED, tirar aparelhos da tomada e checar a geladeira/ar-condicionado fazem diferença.',
    });
    handled.add('energia');
  }

  // 6) Transporte por app
  const rides = recent.filter((e) => RIDE_RE.test(e.description));
  const ridesMonthly = rides.reduce((s, e) => s + e.amount, 0) / months;
  const transport = monthlyBy('transporte');
  if (ridesMonthly > 0 || (income > 0 && transport > income * 0.12)) {
    const base = Math.max(ridesMonthly, income > 0 ? transport - income * 0.12 : 0);
    add({
      id: 'transporte', kind: 'transporte', title: ridesMonthly > 0 ? 'Corridas por aplicativo' : 'Transporte acima da referência',
      detail: ridesMonthly > 0 ? `${rides.length} corrida(s) recentes.` : 'Acima de ~12% da renda.',
      monthlyCost: ridesMonthly > 0 ? ridesMonthly : transport, monthlySaving: base * 0.25, difficulty: 2, lifeImpact: 2,
      tip: 'Planeje trajetos, use transporte público em parte dos dias ou combine caronas.',
    });
    handled.add('transporte');
  }

  // 7) Contas pagas a mais (internet/telefone)
  const tel = monthlyBy('internet_telefone');
  const telRef = 100 + 40 * Math.max(0, people - 1);
  if (tel > telRef) {
    add({
      id: 'conta_alta', kind: 'conta_alta', title: 'Internet e telefone acima do necessário',
      detail: `Planos parecidos costumam sair por ~R$ ${telRef} para ${people} pessoa(s).`,
      monthlyCost: tel, monthlySaving: tel - telRef, difficulty: 1, lifeImpact: 1,
      tip: 'Ligue pedindo cancelamento: a retenção quase sempre oferece desconto. Compare com operadoras regionais.',
    });
    handled.add('internet_telefone');
  }

  // 8) Compras por impulso
  const impulse = recent.filter((e) => e.category === 'compras');
  const impulseMonthly = impulse.reduce((s, e) => s + e.amount, 0) / months;
  if (impulseMonthly > 0 && (income <= 0 || impulseMonthly > income * 0.03)) {
    add({
      id: 'impulso', kind: 'impulso', title: 'Compras por impulso',
      detail: `${impulse.length} compra(s) recentes. A regra das 48h corta boa parte sem sofrimento.`,
      monthlyCost: impulseMonthly, monthlySaving: impulseMonthly * 0.3, difficulty: 2, lifeImpact: 1,
      tip: 'Deixe no carrinho por 48h. Se ainda fizer sentido, compre — sem culpa.',
    });
    handled.add('compras');
  }

  // 9) Lazer
  const fun = monthlyBy('lazer');
  if (income > 0 && fun > income * 0.07) {
    add({
      id: 'lazer', kind: 'lazer', title: 'Lazer acima da referência',
      detail: 'Lazer é importante! A ideia é só trocar parte por opções mais baratas.',
      monthlyCost: fun, monthlySaving: (fun - income * 0.07) * 0.5, difficulty: 2, lifeImpact: 2,
      tip: 'Alternem programas pagos com gratuitos (parques, eventos públicos, noite de jogos em casa).',
    });
    handled.add('lazer');
  }

  // 10) Pequenos gastos repetidos (cafezinho, lanche...)
  const groups = new Map<string, ExpenseLike[]>();
  for (const e of recent) {
    if (e.amount > 60) continue;
    const k = norm(e.description || e.category);
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }
  const repeated = [...groups.entries()].filter(([, l]) => l.length >= 4);
  if (repeated.length) {
    const sum = repeated.reduce((s, [, l]) => s + l.reduce((a, e) => a + e.amount, 0), 0) / months;
    add({
      id: 'pequenos', kind: 'pequenos', title: 'Pequenos gastos repetidos',
      detail: 'Valores pequenos que, somados, pesam no mês.',
      monthlyCost: sum, monthlySaving: sum * 0.35, difficulty: 1, lifeImpact: 1,
      tip: 'Defina um valor semanal fixo para "mimos" e acompanhe só esse número.',
      items: repeated.map(([k, l]) => `${k} (${l.length}x)`).slice(0, 10),
    });
  }

  // 11) Categorias acima da referência (as que não foram tratadas acima)
  if (income > 0) {
    for (const c of CATEGORIES) {
      if (handled.has(c.key) || c.refShare == null || c.refShare === 0) continue;
      const v = monthlyBy(c.key);
      const ref = income * c.refShare;
      if (v > ref * 1.1) {
        add({
          id: `cat-${c.key}`, kind: 'categoria', title: `${c.name} acima da referência`,
          detail: `Referência de ~${Math.round(c.refShare * 100)}% da renda.`,
          monthlyCost: v, monthlySaving: (v - ref) * (c.essential ? 0.3 : 0.5), difficulty: c.essential ? 3 : 2, lifeImpact: c.essential ? 3 : 2,
          tip: c.essential ? 'Por ser essencial, mudanças levam tempo (renegociar, trocar de plano/fornecedor).' : 'Defina um teto mensal para a categoria.',
        });
      }
    }
  }

  const rank = { alta: 0, media: 1, baixa: 2 };
  return leaks.sort((a, b) => rank[a.priority] - rank[b.priority] || b.monthlySaving - a.monthlySaving);
}

export interface PlanTask {
  key: string;
  day: number;
  title: string;
  weekly?: boolean;
}

/** Plano de 30 dias leve: tarefas base + tarefas tiradas dos maiores ralos. */
export function thirtyDayPlan(leaks: Leak[]): PlanTask[] {
  const tasks: PlanTask[] = [
    { key: 'd1', day: 1, title: 'Conversa leve do casal: o que queremos fazer com o dinheiro economizado?' },
    { key: 'd2', day: 2, title: 'Listar todas as assinaturas e débitos automáticos dos extratos' },
    { key: 'w1', day: 7, title: 'Revisão semanal (10 min): quanto foi gasto e o que deu certo', weekly: true },
    { key: 'd10', day: 10, title: 'Criar um valor semanal livre para cada um (sem precisar justificar)' },
    { key: 'w2', day: 14, title: 'Revisão semanal + comemorar uma pequena vitória', weekly: true },
    { key: 'd15', day: 15, title: 'Ligar para 1 fornecedor (internet, telefone, seguro) e pedir desconto' },
    { key: 'w3', day: 21, title: 'Revisão semanal: algum corte está pesado demais? Ajustem', weekly: true },
    { key: 'd25', day: 25, title: 'Mover o valor economizado para a caixinha da meta' },
    { key: 'w4', day: 28, title: 'Revisão do mês: comparar com o mês anterior', weekly: true },
    { key: 'd30', day: 30, title: 'Escolher os ralos do próximo mês' },
  ];
  const leakDays = [3, 4, 5, 8, 9, 11, 12, 16];
  leaks.slice(0, leakDays.length).forEach((l, i) => {
    tasks.push({ key: `leak-${l.id}`, day: leakDays[i], title: `${l.title}: ${l.tip}` });
  });
  return tasks.sort((a, b) => a.day - b.day);
}
