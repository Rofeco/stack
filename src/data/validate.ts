/**
 * Reglas de integridad del archivo de datos: tipos, referencias entre entidades y
 * unicidad. Se comprueban al leer, antes de cada guardado y al importar una copia.
 */
import { isValidDate, isValidTime } from '../domain/dates';
import { CURRENCIES, MAX_CENTS } from '../domain/money';
import type { Settings, Snapshot } from '../domain/types';

export const DEFAULT_SETTINGS: Settings = {
  currency: 'EUR', hide_balances: false, accent: '#8B3DFF', glow: true,
  biometric_lock: true, accounts_sort: 'custom', sound_enabled: true, sound_volume: 60,
  notif_enabled: false, notif_payment: true, notif_recurring: true, notif_income: true, notif_pending: true,
  notif_budget_warn: true, notif_budget_over: true, notif_goals: true, notif_lead_days: 1, notif_hour: 10,
};

export const LEAD_DAYS = [0, 1, 2, 3, 7];
export const NOTIF_HOURS = [8, 9, 10, 12, 14, 18, 20];

type Check = (v: unknown) => boolean;
const int: Check = (v) => Number.isSafeInteger(v);
const pos: Check = (v) => Number.isSafeInteger(v) && (v as number) > 0;
const amount: Check = (v) => pos(v) && (v as number) <= MAX_CENTS;
const str: Check = (v) => typeof v === 'string';
const name: Check = (v) => typeof v === 'string' && v.trim().length > 0;
const bit: Check = (v) => v === 0 || v === 1;
const oneOf = (...xs: string[]): Check => (v) => xs.includes(v as string);
const orNull = (c: Check): Check => (v) => v === null || c(v);

type TableKey = Exclude<keyof Snapshot, 'settings'>;

const TABLES: Record<TableKey, Record<string, Check>> = {
  accounts: { id: pos, name, type: oneOf('bank', 'savings', 'cash', 'other'), initial_cents: (v) => int(v) && Math.abs(v as number) <= MAX_CENTS, color: str, icon: str, created_at: isValidDate, archived: bit, position: (v) => int(v) && (v as number) >= 0 },
  categories: { id: pos, name, kind: oneOf('income', 'expense'), icon: str, color: str, archived: bit },
  scheduled: { id: pos, concept: name, amount_cents: amount, type: oneOf('income', 'expense'), category_id: pos, account_id: pos, start_date: isValidDate, frequency: oneOf('once', 'daily', 'weekly', 'monthly', 'yearly'), next_index: (v) => int(v) && (v as number) >= 0, active: bit },
  transactions: { id: pos, type: oneOf('income', 'expense', 'transfer'), amount_cents: amount, concept: name, category_id: orNull(pos), account_id: pos, to_account_id: orNull(pos), date: isValidDate, time: isValidTime, description: str, scheduled_id: orNull(pos), occurrence_date: orNull(isValidDate) },
  goals: { id: pos, name, description: str, target_cents: amount, deadline: orNull(isValidDate), color: str, icon: str, created_at: isValidDate },
  contributions: { id: pos, goal_id: pos, account_id: pos, amount_cents: (v) => int(v) && v !== 0 && Math.abs(v as number) <= MAX_CENTS, date: isValidDate, note: str },
  budgets: { id: pos, category_id: pos, limit_cents: amount },
  plans: { id: pos, name, description: str, kind: oneOf('trip', 'vacation', 'event', 'purchase', 'christmas', 'celebration', 'other'), start_date: isValidDate, end_date: isValidDate, budget_cents: orNull(amount), notes: str, status: oneOf('auto', 'upcoming', 'active', 'done', 'archived'), created_at: isValidDate },
  plan_items: { id: pos, plan_id: pos, concept: name, category_id: pos, estimated_cents: amount, real_cents: orNull((v) => int(v) && (v as number) >= 0 && (v as number) <= MAX_CENTS), date: orNull(isValidDate), notes: str, done: bit, position: (v) => int(v) && (v as number) >= 0, transaction_id: orNull(pos), tx_owned: bit },
};

/** Tablas añadidas después de la 1.0: los archivos y copias anteriores no las traen. */
const ADDED_LATER = new Set(['plans', 'plan_items']);

export class IntegrityError extends Error {}

function fail(msg: string): never {
  throw new IntegrityError(msg);
}

/**
 * Devuelve una copia limpia (solo los campos conocidos) de `raw`,
 * o lanza IntegrityError explicando qué está mal.
 */
export function validateSnapshot(raw: unknown): Snapshot {
  if (typeof raw !== 'object' || raw === null) fail('No contiene datos.');
  const src = raw as Record<string, any>;
  const out: Record<string, any> = {};

  for (const [key, cols] of Object.entries(TABLES)) {
    let rows = src[key] === undefined && ADDED_LATER.has(key) ? [] : src[key];
    if (!Array.isArray(rows)) fail(`Falta «${key}».`);
    // Antes de la 1.4 las cuentas no tenían orden propio: conservan el que ya se veía.
    if (key === 'accounts') rows = rows.map((r: any, i: number) => (r && typeof r === 'object' && r.position === undefined ? { ...r, position: i } : r));
    const ids = new Set<number>();
    out[key] = rows.map((row: any, i: number) => {
      const clean: Record<string, unknown> = {};
      for (const [col, ok] of Object.entries(cols)) {
        if (!row || !ok(row[col])) fail(`Dato inválido en ${key}, fila ${i + 1}, campo «${col}».`);
        clean[col] = row[col];
      }
      if (ids.has(row.id)) fail(`Identificador repetido en ${key}: ${row.id}.`);
      ids.add(row.id);
      return clean;
    });
  }

  const s = out as unknown as Snapshot;
  const accounts = new Set(s.accounts.map((a) => a.id));
  const kinds = new Map(s.categories.map((c) => [c.id, c.kind]));
  const goals = new Set(s.goals.map((g) => g.id));
  const schedules = new Set(s.scheduled.map((x) => x.id));
  const occurrences = new Set<string>();

  for (const t of s.transactions) {
    if (!accounts.has(t.account_id)) fail(`El movimiento ${t.id} apunta a una cuenta inexistente.`);
    if (t.type === 'transfer') {
      if (t.category_id !== null || t.to_account_id === null || t.to_account_id === t.account_id || !accounts.has(t.to_account_id))
        fail(`La transferencia ${t.id} no es válida.`);
    } else if (t.to_account_id !== null || kinds.get(t.category_id!) !== t.type) {
      fail(`El movimiento ${t.id} tiene una categoría que no le corresponde.`);
    }
    if (t.scheduled_id !== null) {
      if (!schedules.has(t.scheduled_id)) fail(`El movimiento ${t.id} apunta a una programación inexistente.`);
      const k = `${t.scheduled_id}|${t.occurrence_date}`;
      if (occurrences.has(k)) fail(`Hay un vencimiento confirmado dos veces (movimiento ${t.id}).`);
      occurrences.add(k);
    }
  }
  for (const x of s.scheduled) {
    if (!accounts.has(x.account_id)) fail(`La programación ${x.id} apunta a una cuenta inexistente.`);
    if (kinds.get(x.category_id) !== x.type) fail(`La programación ${x.id} tiene una categoría que no le corresponde.`);
  }
  for (const c of s.contributions)
    if (!goals.has(c.goal_id) || !accounts.has(c.account_id)) fail(`La aportación ${c.id} tiene referencias rotas.`);
  const budgeted = new Set<number>();
  for (const b of s.budgets) {
    if (kinds.get(b.category_id) !== 'expense') fail(`El presupuesto ${b.id} no apunta a una categoría de gasto.`);
    if (budgeted.has(b.category_id)) fail('Hay dos presupuestos para la misma categoría.');
    budgeted.add(b.category_id);
  }

  const plans = new Set(s.plans.map((p) => p.id));
  for (const p of s.plans) if (p.end_date < p.start_date) fail(`El plan ${p.id} termina antes de empezar.`);
  const txTypes = new Map(s.transactions.map((t) => [t.id, t.type]));
  const linked = new Set<number>();
  for (const i of s.plan_items) {
    if (!plans.has(i.plan_id) || kinds.get(i.category_id) !== 'expense') fail(`El gasto previsto ${i.id} tiene referencias rotas.`);
    if (i.done ? i.real_cents === null : i.real_cents !== null || i.transaction_id !== null) fail(`El gasto previsto ${i.id} tiene un estado incoherente.`);
    if (i.transaction_id !== null) {
      if (txTypes.get(i.transaction_id) !== 'expense') fail(`El gasto previsto ${i.id} apunta a un movimiento inexistente.`);
      if (linked.has(i.transaction_id)) fail(`Hay dos gastos previstos vinculados al mismo movimiento (${i.transaction_id}).`);
      linked.add(i.transaction_id);
    }
  }

  const st = src.settings ?? {};
  s.settings = { ...DEFAULT_SETTINGS };
  if (typeof st.currency === 'string' && Object.prototype.hasOwnProperty.call(CURRENCIES, st.currency)) s.settings.currency = st.currency;
  if (typeof st.hide_balances === 'boolean') s.settings.hide_balances = st.hide_balances;
  if (typeof st.glow === 'boolean') s.settings.glow = st.glow;
  for (const k of ['biometric_lock', 'sound_enabled', 'notif_enabled', 'notif_payment', 'notif_recurring', 'notif_income', 'notif_pending', 'notif_budget_warn', 'notif_budget_over', 'notif_goals'] as const)
    if (typeof st[k] === 'boolean') s.settings[k] = st[k];
  if (st.accounts_sort === 'balance_desc' || st.accounts_sort === 'balance_asc' || st.accounts_sort === 'custom') s.settings.accounts_sort = st.accounts_sort;
  if (Number.isInteger(st.sound_volume) && st.sound_volume >= 0 && st.sound_volume <= 100) s.settings.sound_volume = st.sound_volume;
  if (LEAD_DAYS.includes(st.notif_lead_days)) s.settings.notif_lead_days = st.notif_lead_days;
  if (NOTIF_HOURS.includes(st.notif_hour)) s.settings.notif_hour = st.notif_hour;
  if (typeof st.accent === 'string' && /^#[0-9a-fA-F]{6}$/.test(st.accent)) s.settings.accent = st.accent;
  return s;
}
