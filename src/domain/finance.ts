/**
 * ÚNICO lugar donde se calculan saldos, presupuestos, objetivos y estadísticas.
 * Las pantallas solo pintan lo que devuelven estas funciones.
 */
import { addDays, addMonths, diffDays, endOfMonth, monthOf, occurrenceAt, startOfMonth } from './dates';
import type { Category, ScheduledTransaction, Snapshot, Transaction } from './types';

type TxLike = Pick<Transaction, 'type' | 'amount_cents' | 'account_id' | 'to_account_id'>;

export function txDeltaFor(t: TxLike, accountId: number): number {
  if (t.type === 'income') return t.account_id === accountId ? t.amount_cents : 0;
  if (t.type === 'expense') return t.account_id === accountId ? -t.amount_cents : 0;
  if (t.account_id === accountId) return -t.amount_cents;
  if (t.to_account_id === accountId) return t.amount_cents;
  return 0;
}

export function accountBalances(s: Snapshot): Map<number, number> {
  const out = new Map(s.accounts.map((a) => [a.id, a.initial_cents]));
  const add = (id: number, v: number) => out.set(id, (out.get(id) ?? 0) + v);
  for (const t of s.transactions) {
    if (t.type === 'income') add(t.account_id, t.amount_cents);
    else if (t.type === 'expense') add(t.account_id, -t.amount_cents);
    else {
      add(t.account_id, -t.amount_cents);
      add(t.to_account_id!, t.amount_cents);
    }
  }
  return out;
}

/** Cuentas en el orden elegido. El orden por saldo se recalcula cada vez; el personalizado no. */
export function sortAccounts<A extends { id: number; position: number }>(accounts: A[], balances: Map<number, number>, mode: 'balance_desc' | 'balance_asc' | 'custom'): A[] {
  const custom = (a: A, b: A) => a.position - b.position || a.id - b.id;
  const bal = (a: A) => balances.get(a.id) ?? 0;
  return [...accounts].sort(
    mode === 'custom' ? custom
      : mode === 'balance_desc' ? (a, b) => bal(b) - bal(a) || custom(a, b)
        : (a, b) => bal(a) - bal(b) || custom(a, b),
  );
}

/** Mueve el elemento `from` a la posición `to` (las demás se desplazan). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const out = [...list];
  out.splice(to, 0, out.splice(from, 1)[0]);
  return out;
}

export function reservedByAccount(s: Snapshot): Map<number, number> {
  const out = new Map<number, number>();
  for (const c of s.contributions) out.set(c.account_id, (out.get(c.account_id) ?? 0) + c.amount_cents);
  return out;
}

export function totals(s: Snapshot) {
  let total = 0;
  for (const v of accountBalances(s).values()) total += v;
  let reserved = 0;
  for (const c of s.contributions) reserved += c.amount_cents;
  // Lo reservado es una parte del total, nunca se suma a él.
  return { total, reserved, available: total - reserved };
}

/** Ingresos y gastos de un rango (ambos extremos incluidos). Las transferencias no cuentan. */
export function flows(txs: Transaction[], from: string, to: string) {
  let income = 0;
  let expense = 0;
  for (const t of txs) {
    if (t.date < from || t.date > to) continue;
    if (t.type === 'income') income += t.amount_cents;
    else if (t.type === 'expense') expense += t.amount_cents;
  }
  return { income, expense, balance: income - expense };
}

export function sortedTransactions(txs: Transaction[]): Transaction[] {
  return [...txs].sort(
    (a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time) || b.id - a.id,
  );
}

export function goalProgress(s: Snapshot, goalId: number) {
  const goal = s.goals.find((g) => g.id === goalId);
  let saved = 0;
  const byAccount = new Map<number, number>();
  for (const c of s.contributions) {
    if (c.goal_id !== goalId) continue;
    saved += c.amount_cents;
    byAccount.set(c.account_id, (byAccount.get(c.account_id) ?? 0) + c.amount_cents);
  }
  const target = goal?.target_cents ?? 0;
  return { saved, target, percent: target > 0 ? Math.floor((saved * 100) / target) : 0, byAccount };
}

export type BudgetState = 'ok' | 'warn' | 'over';

export function budgetStatus(s: Snapshot, month: string) {
  const spent = new Map<number, number>();
  for (const t of s.transactions) {
    if (t.type === 'expense' && t.category_id != null && monthOf(t.date) === month) {
      spent.set(t.category_id, (spent.get(t.category_id) ?? 0) + t.amount_cents);
    }
  }
  return s.budgets.map((b) => {
    const used = spent.get(b.category_id) ?? 0;
    const state: BudgetState = used > b.limit_cents ? 'over' : used * 100 >= b.limit_cents * 80 ? 'warn' : 'ok';
    return {
      ...b,
      spent: used,
      remaining: b.limit_cents - used,
      percent: Math.floor((used * 100) / b.limit_cents),
      state,
    };
  });
}

export interface Upcoming {
  schedule: ScheduledTransaction;
  date: string;
  index: number;
  overdue: boolean;
}

/** Primera ocurrencia pendiente (no confirmada ni omitida) de una programación. */
export function nextOccurrence(
  sch: ScheduledTransaction,
  txs: Pick<Transaction, 'scheduled_id' | 'occurrence_date'>[],
): { date: string; index: number } | null {
  if (!sch.active) return null;
  const done = new Set<string>();
  for (const t of txs) if (t.scheduled_id === sch.id && t.occurrence_date) done.add(t.occurrence_date);
  for (let n = sch.next_index; ; n++) {
    const date = occurrenceAt(sch.start_date, sch.frequency, n);
    if (date === null) return null;
    if (!done.has(date)) return { date, index: n };
  }
}

export function upcoming(s: Snapshot, ref: string): Upcoming[] {
  const out: Upcoming[] = [];
  for (const schedule of s.scheduled) {
    const next = nextOccurrence(schedule, s.transactions);
    if (next) out.push({ schedule, ...next, overdue: next.date < ref });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.schedule.id - b.schedule.id);
}

export type Period = 'week' | 'month' | '3m' | '6m' | 'year' | 'custom';

export function periodRange(p: Exclude<Period, 'custom'>, ref: string): { from: string; to: string } {
  switch (p) {
    case 'week':
      return { from: addDays(ref, -6), to: ref };
    case 'month':
      return { from: startOfMonth(ref), to: ref };
    case '3m':
      return { from: startOfMonth(addMonths(startOfMonth(ref), -2)), to: ref };
    case '6m':
      return { from: startOfMonth(addMonths(startOfMonth(ref), -5)), to: ref };
    case 'year':
      return { from: startOfMonth(addMonths(startOfMonth(ref), -11)), to: ref };
  }
}

/** Fechas de muestreo para una gráfica: como máximo `max` puntos, incluyendo ambos extremos. */
export function sampleDates(from: string, to: string, max = 60): string[] {
  const span = diffDays(from, to);
  if (span <= 0) return [to];
  const n = Math.min(span + 1, max);
  return Array.from({ length: n }, (_, i) => addDays(from, Math.round((i * span) / (n - 1))));
}

/**
 * Serie al cierre de cada fecha.
 *  - net: patrimonio total (todas las cuentas).
 *  - available: saldo disponible (patrimonio menos lo reservado en objetivos a esa fecha).
 */
export function balanceSeries(s: Snapshot, dates: string[]) {
  const txs = s.transactions
    .filter((t) => t.type !== 'transfer')
    .sort((a, b) => a.date.localeCompare(b.date));
  const cs = [...s.contributions].sort((a, b) => a.date.localeCompare(b.date));
  let net = s.accounts.reduce((acc, a) => acc + a.initial_cents, 0);
  let reserved = 0;
  let i = 0;
  let j = 0;
  return dates.map((date) => {
    for (; i < txs.length && txs[i].date <= date; i++)
      net += txs[i].type === 'income' ? txs[i].amount_cents : -txs[i].amount_cents;
    for (; j < cs.length && cs[j].date <= date; j++) reserved += cs[j].amount_cents;
    return { date, net, available: net - reserved };
  });
}

export function expensesByCategory(s: Snapshot, from: string, to: string) {
  const sums = new Map<number, number>();
  let total = 0;
  for (const t of s.transactions) {
    if (t.type !== 'expense' || t.category_id == null || t.date < from || t.date > to) continue;
    sums.set(t.category_id, (sums.get(t.category_id) ?? 0) + t.amount_cents);
    total += t.amount_cents;
  }
  const cats = new Map<number, Category>(s.categories.map((c) => [c.id, c]));
  return [...sums]
    .map(([id, cents]) => ({ category: cats.get(id)!, cents, percent: Math.round((cents * 100) / total) }))
    .sort((a, b) => b.cents - a.cents);
}

export function monthlyComparison(txs: Transaction[], endRef: string, months = 6) {
  return Array.from({ length: months }, (_, k) => {
    const from = addMonths(startOfMonth(endRef), k - months + 1);
    const to = endOfMonth(from);
    return { month: monthOf(from), ...flows(txs, from, to < endRef ? to : endRef) };
  });
}

export function periodStats(s: Snapshot, from: string, to: string, ref: string) {
  const f = flows(s.transactions, from, to);
  const last = to < ref ? to : ref;
  const days = Math.max(1, diffDays(from, last) + 1);
  return {
    ...f,
    days,
    dailyExpense: Math.round(f.expense / days),
    savingsRate: f.income > 0 ? Math.round((f.balance * 100) / f.income) : null,
  };
}
