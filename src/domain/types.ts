export type AccountType = 'bank' | 'savings' | 'cash' | 'other';
export type TxType = 'income' | 'expense' | 'transfer';
export type FlowType = 'income' | 'expense';
export type Frequency = 'once' | 'daily' | 'weekly' | 'monthly' | 'yearly';

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  initial_cents: number;
  color: string;
  icon: string;
  created_at: string; // YYYY-MM-DD
  archived: number; // 0 | 1
}

export interface Category {
  id: number;
  name: string;
  kind: FlowType;
  icon: string;
  color: string;
  archived: number;
}

export interface Transaction {
  id: number;
  type: TxType;
  amount_cents: number;
  concept: string;
  category_id: number | null;
  account_id: number;
  to_account_id: number | null;
  date: string; // YYYY-MM-DD (Europe/Madrid)
  time: string; // HH:mm
  description: string;
  scheduled_id: number | null;
  occurrence_date: string | null;
}

export interface SavingsGoal {
  id: number;
  name: string;
  description: string;
  target_cents: number;
  deadline: string | null;
  color: string;
  icon: string;
  created_at: string;
}

export interface SavingsContribution {
  id: number;
  goal_id: number;
  account_id: number;
  amount_cents: number; // + reserva, - retirada
  date: string;
  note: string;
}

export interface ScheduledTransaction {
  id: number;
  concept: string;
  amount_cents: number;
  type: FlowType;
  category_id: number;
  account_id: number;
  start_date: string;
  frequency: Frequency;
  next_index: number; // primera ocurrencia sin resolver
  active: number;
}

export interface Budget {
  id: number;
  category_id: number;
  limit_cents: number;
}

export interface Settings {
  currency: string;
  hide_balances: boolean;
  accent: string;
  glow: boolean;
  biometric_lock: boolean;
  widget_show_amounts: boolean;
  notif_enabled: boolean;
  notif_payment: boolean;
  notif_recurring: boolean;
  notif_income: boolean;
  notif_pending: boolean;
  notif_budget_warn: boolean;
  notif_budget_over: boolean;
  notif_goals: boolean;
  notif_lead_days: number;
  notif_hour: number;
}

export interface Snapshot {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  goals: SavingsGoal[];
  contributions: SavingsContribution[];
  scheduled: ScheduledTransaction[];
  budgets: Budget[];
  settings: Settings;
}
