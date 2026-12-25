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
  /** Posición en el orden personalizado (0 = la primera). */
  position: number;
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

export type PlanKind = 'trip' | 'vacation' | 'event' | 'purchase' | 'christmas' | 'celebration' | 'other';
export type PlanStatus = 'upcoming' | 'active' | 'done' | 'archived';

/** Plan de gasto: preparar el dinero de una ocasión. Por sí solo no mueve dinero. */
export interface Plan {
  id: number;
  name: string;
  description: string;
  kind: PlanKind;
  start_date: string;
  end_date: string;
  budget_cents: number | null;
  notes: string;
  status: PlanStatus | 'auto'; // 'auto' = según las fechas
  created_at: string;
}

export interface PlanItem {
  id: number;
  plan_id: number;
  concept: string;
  category_id: number;
  estimated_cents: number;
  real_cents: number | null; // solo si está realizado
  date: string | null;
  notes: string;
  done: number; // 0 | 1
  position: number;
  transaction_id: number | null; // movimiento real vinculado, si lo hay
  tx_owned: number; // 1 si ese movimiento lo creó el propio plan
}

export type AccountsSort = 'balance_desc' | 'balance_asc' | 'custom';

export interface Settings {
  currency: string;
  hide_balances: boolean;
  accent: string;
  glow: boolean;
  biometric_lock: boolean;
  /** Cómo se ordenan las cuentas en Accounts. */
  accounts_sort: AccountsSort;
  sound_enabled: boolean;
  /** Volumen de los efectos, de 0 a 100. */
  sound_volume: number;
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
  plans: Plan[];
  plan_items: PlanItem[];
  settings: Settings;
}
