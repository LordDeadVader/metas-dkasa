import type { Frequency, RatePeriod } from '../lib/finance/rates';
import type { InterestType } from '../lib/finance/debts';
import type { IncomeType } from '../lib/finance/income';
import type { Scores } from '../lib/finance/ideas';

/** Campos comuns a todas as tabelas sincronizadas. */
export interface BaseRow {
  id: string;
  house_id: string;
  created_at?: string;
  updated_at?: string;
  deleted?: boolean;
}

/** Linha que pertence a uma pessoa (owner_id = id do membro) ou ao casal (owner_id = null). */
export interface OwnedRow extends BaseRow {
  owner_id: string | null;
}

export type MainGoal = 'emergencia' | 'viagem' | 'investimento' | 'imovel' | 'divida' | 'outro';

export interface CoupleRule {
  id: string;
  text: string;
}

export interface HouseSettings {
  savingsRate?: number; // fração (0.1 = 10%)
  payday?: number; // dia do mês da transferência
  increaseStep?: number; // +x a cada N meses
  increaseEveryMonths?: number;
  rules?: CoupleRule[];
  reminders?: boolean;
  lastReminder?: string; // yyyy-mm
  investRate?: number; // % a.a. usado nas simulações
  emergencyMonths?: number; // 3..6
  hybridSmallCount?: number;
}

export interface House extends BaseRow {
  name: string;
  people_count: number;
  reserve: number;
  capital: number;
  main_goal: MainGoal | null;
  main_goal_note: string | null;
  extra_debt: number;
  onboarded: boolean;
  settings: HouseSettings;
}

export interface Member extends BaseRow {
  name: string;
  net_income: number;
  hours_per_week: number;
  skills: string[];
  ideas: string[];
  onboarded: boolean;
}

export interface IncomeSource extends OwnedRow {
  type: IncomeType;
  name: string;
  amount: number;
  frequency: Frequency;
}

export interface FixedExpense extends OwnedRow {
  category: string;
  name: string;
  amount: number;
  due_day: number | null;
}

export interface VariableExpense extends OwnedRow {
  date: string; // yyyy-mm-dd
  category: string;
  description: string;
  amount: number;
  source: 'manual' | 'csv' | 'ofx';
  import_hash: string | null;
}

export interface Debt extends OwnedRow {
  name: string;
  balance: number;
  start_balance: number;
  rate: number; // em %
  rate_period: RatePeriod;
  interest_type: InterestType;
  min_payment: number;
}

export interface DebtPayment extends BaseRow {
  debt_id: string;
  date: string;
  amount: number;
  note: string | null;
}

export type GoalKind = 'emergencia' | 'reserva' | 'viagem' | 'imovel' | 'carro' | 'estudos' | 'investimento' | 'outro';

export interface Goal extends OwnedRow {
  name: string;
  kind: GoalKind;
  target: number;
  current: number;
  deadline: string | null;
  account: string | null;
  priority: number;
}

export type AssetKind = 'reserva' | 'renda_fixa' | 'renda_variavel' | 'previdencia' | 'imovel' | 'veiculo' | 'outros';

export interface Asset extends OwnedRow {
  name: string;
  kind: AssetKind;
  value: number;
}

export interface NetWorthSnapshot extends BaseRow {
  month: string; // yyyy-mm
  assets: number;
  liabilities: number;
}

export interface Check extends BaseRow {
  module: string;
  key: string;
  done: boolean;
  done_by: string | null;
  done_at: string | null;
}

export interface Idea extends OwnedRow {
  name: string;
  scores: Scores;
  chosen: boolean;
  launch_start: string | null;
  notes: string | null;
}

export interface AiAnalysis extends BaseRow {
  module: string;
  view: string;
  response: string;
  model: string | null;
  created_by: string | null;
}

export interface Tables {
  houses: House;
  members: Member;
  income_sources: IncomeSource;
  fixed_expenses: FixedExpense;
  variable_expenses: VariableExpense;
  debts: Debt;
  debt_payments: DebtPayment;
  goals: Goal;
  assets: Asset;
  net_worth_snapshots: NetWorthSnapshot;
  checks: Check;
  ideas: Idea;
  ai_analyses: AiAnalysis;
}

export type TableName = keyof Tables;

export const TABLES: TableName[] = [
  'houses',
  'members',
  'income_sources',
  'fixed_expenses',
  'variable_expenses',
  'debts',
  'debt_payments',
  'goals',
  'assets',
  'net_worth_snapshots',
  'checks',
  'ideas',
  'ai_analyses',
];

/** Coluna que liga a tabela à casa (houses usa o próprio id). */
export const houseColumn = (t: TableName) => (t === 'houses' ? 'id' : 'house_id');
