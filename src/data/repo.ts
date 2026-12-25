/**
 * Operaciones de la app. Toda validación de negocio vive aquí, dentro de la misma
 * operación atómica que guarda, para que ninguna pantalla pueda saltársela.
 */
import { isValidDate, isValidTime, today } from '../domain/dates';
import { accountBalances, nextOccurrence, reservedByAccount } from '../domain/finance';
import { MAX_CENTS } from '../domain/money';
import type {
  Account, AccountType, Category, FlowType, Frequency, Plan, PlanItem, ScheduledTransaction, Settings, Snapshot, Transaction,
} from '../domain/types';
import { emptySnapshot, type JsonStore as DB } from './store';

/** Error con un mensaje apto para enseñar al usuario. */
export class UserError extends Error {}

function check(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new UserError(msg);
}

const validAmount = (c: number) => Number.isSafeInteger(c) && c > 0 && c <= MAX_CENTS;
const newId = (rows: { id: number }[]) => rows.reduce((m, r) => Math.max(m, r.id), 0) + 1;

export async function loadSnapshot(db: DB): Promise<Snapshot> {
  const s = db.snapshot();
  s.contributions.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
  return s;
}

function getAccount(s: Snapshot, id: number): Account {
  const a = s.accounts.find((x) => x.id === id);
  check(a, 'La cuenta seleccionada no existe.');
  return a;
}

function getCategory(s: Snapshot, id: number | null, kind: FlowType): Category {
  check(id != null, 'Elige una categoría.');
  const c = s.categories.find((x) => x.id === id);
  check(c, 'La categoría seleccionada no existe.');
  check(c.kind === kind, 'La categoría no corresponde a este tipo de movimiento.');
  return c;
}

const balanceOf = (s: Snapshot, id: number) => accountBalances(s).get(id) ?? 0;
const reservedIn = (s: Snapshot, id: number) => reservedByAccount(s).get(id) ?? 0;

/* ───────── Cuentas ───────── */

export interface AccountInput {
  name: string; type: AccountType; initial_cents: number; color: string; icon: string;
}

export function saveAccount(db: DB, input: AccountInput, id?: number) {
  return db.tx((s) => {
    const name = input.name.trim();
    check(name, 'Ponle un nombre a la cuenta.');
    check(Number.isSafeInteger(input.initial_cents) && Math.abs(input.initial_cents) <= MAX_CENTS, 'El saldo inicial no es válido.');
    const fields = { name, type: input.type, initial_cents: input.initial_cents, color: input.color, icon: input.icon };
    if (id == null) {
      const position = s.accounts.reduce((m, x) => Math.max(m, x.position + 1), 0);
      const a: Account = { id: newId(s.accounts), ...fields, created_at: today(), archived: 0, position };
      s.accounts.push(a);
      return a.id;
    }
    const a = getAccount(s, id);
    check(!a.archived || a.initial_cents === input.initial_cents, 'Desarchiva la cuenta antes de cambiar su saldo inicial.');
    Object.assign(a, fields);
    return id;
  });
}

/** Guarda el orden personalizado. `ids` son las cuentas en el orden que ha elegido el usuario. */
export function reorderAccounts(db: DB, ids: number[]) {
  return db.tx((s) => {
    check(new Set(ids).size === ids.length && ids.every((id) => s.accounts.some((a) => a.id === id)), 'El orden de las cuentas no es válido.');
    // Las cuentas que no vienen en la lista (archivadas) se quedan detrás, en su orden de siempre.
    const rest = s.accounts.filter((a) => !ids.includes(a.id)).sort((a, b) => a.position - b.position || a.id - b.id).map((a) => a.id);
    [...ids, ...rest].forEach((id, i) => { getAccount(s, id).position = i; });
  });
}

export function setAccountArchived(db: DB, id: number, archived: boolean) {
  return db.tx((s) => {
    const a = getAccount(s, id);
    if (archived) {
      check(balanceOf(s, id) === 0, 'La cuenta todavía tiene saldo. Transfiérelo a otra cuenta antes de archivarla, para que tu patrimonio siga cuadrando.');
      check(reservedIn(s, id) === 0, 'Esta cuenta tiene dinero reservado para objetivos. Retíralo de los objetivos antes de archivarla.');
      check(!s.scheduled.some((x) => x.account_id === id && x.active), 'Esta cuenta tiene movimientos programados activos. Cancélalos o cámbialos de cuenta primero.');
    }
    a.archived = archived ? 1 : 0;
  });
}

/* ───────── Movimientos ───────── */

export interface TxInput {
  type: Transaction['type']; amount_cents: number; concept: string; category_id: number | null;
  account_id: number | null; to_account_id: number | null; date: string; time: string; description: string;
}

function validateTx(s: Snapshot, i: TxInput) {
  check(validAmount(i.amount_cents), 'Escribe un importe mayor que cero.');
  check(isValidDate(i.date), 'La fecha no es válida.');
  check(i.date <= today(), 'Un movimiento real no puede tener fecha futura. Créalo en Planning como movimiento programado.');
  check(isValidTime(i.time), 'La hora no es válida.');
  check(i.account_id != null, 'Elige una cuenta.');
  const from = getAccount(s, i.account_id);
  check(!from.archived, `La cuenta «${from.name}» está archivada.`);
  if (i.type === 'transfer') {
    check(i.to_account_id != null, 'Elige la cuenta de destino.');
    check(i.to_account_id !== i.account_id, 'La cuenta de origen y la de destino deben ser distintas.');
    const to = getAccount(s, i.to_account_id);
    check(!to.archived, `La cuenta «${to.name}» está archivada.`);
    return { concept: i.concept.trim() || 'Transferencia', category_id: null, account_id: from.id, to_account_id: to.id };
  }
  const concept = i.concept.trim();
  check(concept, 'Escribe un concepto.');
  const c = getCategory(s, i.category_id, i.type);
  return { concept, category_id: c.id, account_id: from.id, to_account_id: null };
}

function assertTxAccountsActive(s: Snapshot, tx: Transaction) {
  for (const accId of [tx.account_id, tx.to_account_id]) {
    if (accId == null) continue;
    const a = getAccount(s, accId);
    check(!a.archived, `Este movimiento pertenece a «${a.name}», que está archivada. Desarchívala para modificarlo.`);
  }
}

export function saveTransaction(db: DB, input: TxInput, id?: number) {
  return db.tx((s) => {
    let old: Transaction | undefined;
    if (id != null) {
      old = s.transactions.find((t) => t.id === id);
      check(old, 'Este movimiento ya no existe.');
      assertTxAccountsActive(s, old);
    }
    const v = validateTx(s, input);
    // Una transferencia no puede sacar más de lo que hay en la cuenta de origen
    // (sin contar el propio movimiento que se está editando).
    if (input.type === 'transfer') {
      const without = { ...s, transactions: s.transactions.filter((t) => t.id !== id) };
      check(balanceOf(without, v.account_id) >= input.amount_cents, 'No hay saldo suficiente en la cuenta de origen para esta transferencia.');
    }
    const fields = {
      type: input.type, amount_cents: input.amount_cents, ...v,
      date: input.date, time: input.time, description: input.description.trim(),
    };
    if (old) {
      Object.assign(old, fields);
      // Si venía de un plan de gasto, el plan sigue al movimiento.
      for (const item of s.plan_items)
        if (item.transaction_id === old.id) {
          if (old.type === 'expense') item.real_cents = old.amount_cents;
          else Object.assign(item, { transaction_id: null, tx_owned: 0 });
        }
      return old.id;
    }
    const t: Transaction = { id: newId(s.transactions), ...fields, scheduled_id: null, occurrence_date: null };
    s.transactions.push(t);
    return t.id;
  });
}

export function deleteTransaction(db: DB, id: number) {
  return db.tx((s) => {
    const old = s.transactions.find((t) => t.id === id);
    check(old, 'Este movimiento ya no existe.');
    assertTxAccountsActive(s, old);
    if (old.scheduled_id != null && old.occurrence_date) {
      // La ocurrencia se da por resuelta: borrar el movimiento no la resucita como pendiente.
      const sch = s.scheduled.find((x) => x.id === old.scheduled_id);
      if (sch?.active) {
        const next = nextOccurrence(sch, s.transactions);
        if (next) sch.next_index = next.index;
      }
    }
    removeTx(s, id);
  });
}

function removeTx(s: Snapshot, id: number) {
  s.transactions = s.transactions.filter((t) => t.id !== id);
  // Los ids se pueden reutilizar: ningún gasto previsto debe seguir apuntando a uno borrado.
  for (const item of s.plan_items)
    if (item.transaction_id === id) Object.assign(item, { transaction_id: null, tx_owned: 0 });
}

/* ───────── Objetivos ───────── */

export interface GoalInput {
  name: string; description: string; target_cents: number; deadline: string | null; color: string; icon: string;
}

export function saveGoal(db: DB, i: GoalInput, id?: number) {
  return db.tx((s) => {
    const name = i.name.trim();
    check(name, 'Ponle un nombre al objetivo.');
    check(validAmount(i.target_cents), 'La cantidad objetivo debe ser mayor que cero.');
    check(i.deadline === null || isValidDate(i.deadline), 'La fecha límite no es válida.');
    const fields = { name, description: i.description.trim(), target_cents: i.target_cents, deadline: i.deadline, color: i.color, icon: i.icon };
    if (id == null) {
      const g = { id: newId(s.goals), ...fields, created_at: today() };
      s.goals.push(g);
      return g.id;
    }
    const g = s.goals.find((x) => x.id === id);
    check(g, 'Este objetivo ya no existe.');
    Object.assign(g, fields);
    return id;
  });
}

export function deleteGoal(db: DB, id: number) {
  return db.tx((s) => {
    s.contributions = s.contributions.filter((c) => c.goal_id !== id);
    s.goals = s.goals.filter((g) => g.id !== id);
  });
}

/** amount > 0 reserva dinero; < 0 lo libera. */
export function addContribution(db: DB, goalId: number, accountId: number | null, amount: number, note: string) {
  return db.tx((s) => {
    check(validAmount(Math.abs(amount)), 'Escribe un importe mayor que cero.');
    check(accountId != null, 'Elige una cuenta.');
    check(s.goals.some((g) => g.id === goalId), 'Este objetivo ya no existe.');
    const a = getAccount(s, accountId);
    if (amount > 0) {
      check(!a.archived, `La cuenta «${a.name}» está archivada.`);
      check(balanceOf(s, accountId) - reservedIn(s, accountId) >= amount, `No hay tanto dinero disponible sin reservar en «${a.name}».`);
    } else {
      const here = s.contributions
        .filter((c) => c.goal_id === goalId && c.account_id === accountId)
        .reduce((sum, c) => sum + c.amount_cents, 0);
      check(here + amount >= 0, `Este objetivo no tiene tanto dinero reservado en «${a.name}».`);
    }
    s.contributions.push({ id: newId(s.contributions), goal_id: goalId, account_id: accountId, amount_cents: amount, date: today(), note: note.trim() });
  });
}

/* ───────── Programados ───────── */

export interface ScheduledInput {
  concept: string; amount_cents: number; type: FlowType; category_id: number | null;
  account_id: number | null; date: string; frequency: Frequency;
}

export function saveScheduled(db: DB, i: ScheduledInput, id?: number) {
  return db.tx((s) => {
    const concept = i.concept.trim();
    check(concept, 'Escribe un concepto.');
    check(validAmount(i.amount_cents), 'Escribe un importe mayor que cero.');
    check(isValidDate(i.date), 'La fecha no es válida.');
    check(i.account_id != null, 'Elige una cuenta.');
    const a = getAccount(s, i.account_id);
    check(!a.archived, `La cuenta «${a.name}» está archivada.`);
    const c = getCategory(s, i.category_id, i.type);
    const fields = { concept, amount_cents: i.amount_cents, type: i.type, category_id: c.id, account_id: a.id, frequency: i.frequency, active: 1 };
    if (id == null) {
      const sch: ScheduledTransaction = { id: newId(s.scheduled), ...fields, start_date: i.date, next_index: 0 };
      s.scheduled.push(sch);
      return sch.id;
    }
    const old = s.scheduled.find((x) => x.id === id);
    check(old, 'Esta programación ya no existe.');
    // `date` es la próxima fecha prevista. Solo se re-ancla la serie si cambia ella o la frecuencia.
    const next = nextOccurrence(old, s.transactions);
    const same = next && next.date === i.date && old.frequency === i.frequency;
    if (!same)
      check(!s.transactions.some((t) => t.scheduled_id === id && t.occurrence_date === i.date), 'Ya confirmaste un movimiento de esta programación en esa fecha. Elige otra.');
    Object.assign(old, fields, same ? {} : { start_date: i.date, next_index: 0 });
    return id;
  });
}

export function cancelScheduled(db: DB, id: number) {
  return db.tx((s) => {
    const sch = s.scheduled.find((x) => x.id === id);
    if (sch) sch.active = 0;
  });
}

export function deleteScheduled(db: DB, id: number) {
  return db.tx((s) => {
    // Los movimientos ya confirmados se conservan; solo pierden el vínculo.
    for (const t of s.transactions)
      if (t.scheduled_id === id) {
        t.scheduled_id = null;
        t.occurrence_date = null;
      }
    s.scheduled = s.scheduled.filter((x) => x.id !== id);
  });
}

function pendingOccurrence(s: Snapshot, id: number, expectedDate: string) {
  const sch = s.scheduled.find((x) => x.id === id);
  check(sch, 'Esta programación ya no existe.');
  check(sch.active, 'Esta programación está cancelada.');
  const next = nextOccurrence(sch, s.transactions);
  check(next && next.date === expectedDate, 'Este vencimiento ya se había resuelto.');
  return { sch, next };
}

/**
 * Convierte una ocurrencia pendiente en movimiento real. Idempotente: si esa ocurrencia
 * ya se confirmó (doble toque, pantalla antigua...), falla sin escribir nada.
 */
export function confirmScheduled(
  db: DB, id: number, occurrenceDate: string,
  real: { amount_cents: number; date: string; time: string; account_id: number | null },
) {
  return db.tx((s) => {
    const { sch, next } = pendingOccurrence(s, id, occurrenceDate);
    const v = validateTx(s, { ...real, type: sch.type, concept: sch.concept, category_id: sch.category_id, to_account_id: null, description: '' });
    s.transactions.push({
      id: newId(s.transactions), type: sch.type, amount_cents: real.amount_cents, ...v,
      date: real.date, time: real.time, description: '', scheduled_id: id, occurrence_date: next.date,
    });
    sch.next_index = next.index + 1;
    if (sch.frequency === 'once') sch.active = 0;
  });
}

export function skipScheduled(db: DB, id: number, occurrenceDate: string) {
  return db.tx((s) => {
    const { sch, next } = pendingOccurrence(s, id, occurrenceDate);
    sch.next_index = next.index + 1;
    if (sch.frequency === 'once') sch.active = 0;
  });
}

/* ───────── Presupuestos ───────── */

export function saveBudget(db: DB, categoryId: number | null, limit: number, id?: number) {
  return db.tx((s) => {
    check(validAmount(limit), 'El límite debe ser mayor que cero.');
    const c = getCategory(s, categoryId, 'expense');
    check(!s.budgets.some((b) => b.category_id === c.id && b.id !== id), `Ya tienes un presupuesto para «${c.name}».`);
    if (id == null) {
      s.budgets.push({ id: newId(s.budgets), category_id: c.id, limit_cents: limit });
      return;
    }
    const b = s.budgets.find((x) => x.id === id);
    check(b, 'Este presupuesto ya no existe.');
    b.category_id = c.id;
    b.limit_cents = limit;
  });
}

export function deleteBudget(db: DB, id: number) {
  return db.tx((s) => {
    s.budgets = s.budgets.filter((b) => b.id !== id);
  });
}

/* ───────── Categorías ───────── */

export function saveCategory(db: DB, i: { name: string; kind: FlowType; icon: string; color: string }, id?: number) {
  return db.tx((s) => {
    const name = i.name.trim();
    check(name, 'Ponle un nombre a la categoría.');
    check(!s.categories.some((c) => c.kind === i.kind && c.id !== id && c.name.toLocaleLowerCase() === name.toLocaleLowerCase()), 'Ya existe una categoría con ese nombre.');
    if (id == null) {
      const id = newId(s.categories);
      s.categories.push({ id, name, kind: i.kind, icon: i.icon, color: i.color, archived: 0 });
      return id;
    }
    const c = s.categories.find((x) => x.id === id);
    check(c, 'Esta categoría ya no existe.');
    Object.assign(c, { name, icon: i.icon, color: i.color });
    return id;
  });
}

/** Borra la categoría si no se ha usado nunca; si tiene historial, la archiva. */
export function removeCategory(db: DB, id: number): Promise<'deleted' | 'archived'> {
  return db.tx((s) => {
    const c = s.categories.find((x) => x.id === id);
    check(c, 'Esta categoría ya no existe.');
    check(s.categories.some((x) => x.kind === c.kind && !x.archived && x.id !== id), 'Debe quedar al menos una categoría activa de este tipo.');
    check(!s.scheduled.some((x) => x.category_id === id && x.active), 'Hay movimientos programados activos con esta categoría. Cámbialos primero.');
    s.budgets = s.budgets.filter((b) => b.category_id !== id);
    if (s.transactions.some((t) => t.category_id === id) || s.scheduled.some((x) => x.category_id === id) || s.plan_items.some((x) => x.category_id === id)) {
      c.archived = 1;
      return 'archived' as const;
    }
    s.categories = s.categories.filter((x) => x.id !== id);
    return 'deleted' as const;
  });
}

export function restoreCategory(db: DB, id: number) {
  return db.tx((s) => {
    const c = s.categories.find((x) => x.id === id);
    if (c) c.archived = 0;
  });
}

/* ───────── Ajustes ───────── */

export function saveSetting<K extends keyof Settings>(db: DB, key: K, value: Settings[K]) {
  return db.tx((s) => {
    s.settings[key] = value;
  });
}

export async function wipeAll(db: DB) {
  const reset = (s: Snapshot) => {
    Object.assign(s, emptySnapshot());
  };
  await db.tx(reset);
  // Segundo guardado: así la copia de seguridad interna tampoco conserva lo borrado.
  await db.tx(reset);
}

/* ───────── Planes de gasto ───────── */

export interface PlanInput {
  name: string; description: string; kind: Plan['kind']; start_date: string; end_date: string;
  budget_cents: number | null; notes: string;
}

function getPlan(s: Snapshot, id: number): Plan {
  const p = s.plans.find((x) => x.id === id);
  check(p, 'Este plan ya no existe.');
  return p;
}

function getItem(s: Snapshot, id: number): PlanItem {
  const i = s.plan_items.find((x) => x.id === id);
  check(i, 'Este gasto previsto ya no existe.');
  return i;
}

export function savePlan(db: DB, input: PlanInput, id?: number) {
  return db.tx((s) => {
    const name = input.name.trim();
    check(name, 'Ponle un nombre al plan.');
    check(isValidDate(input.start_date), 'Elige la fecha de inicio.');
    check(isValidDate(input.end_date), 'Elige la fecha de finalización.');
    check(input.end_date >= input.start_date, 'La fecha de finalización no puede ser anterior a la de inicio.');
    check(input.budget_cents === null || validAmount(input.budget_cents), 'El presupuesto máximo debe ser mayor que cero. Déjalo vacío si no quieres poner uno.');
    const fields = {
      name, description: input.description.trim(), kind: input.kind, start_date: input.start_date,
      end_date: input.end_date, budget_cents: input.budget_cents, notes: input.notes.trim(),
    };
    if (id == null) {
      const p: Plan = { id: newId(s.plans), ...fields, status: 'auto', created_at: today() };
      s.plans.push(p);
      return p.id;
    }
    Object.assign(getPlan(s, id), fields);
    return id;
  });
}

export function setPlanStatus(db: DB, id: number, status: Plan['status']) {
  return db.tx((s) => {
    getPlan(s, id).status = status;
  });
}

/** Borra el plan y su tabla. Los movimientos reales ya registrados se conservan. */
export function deletePlan(db: DB, id: number) {
  return db.tx((s) => {
    s.plan_items = s.plan_items.filter((i) => i.plan_id !== id);
    s.plans = s.plans.filter((p) => p.id !== id);
  });
}

export interface PlanItemInput {
  concept: string; category_id: number | null; estimated_cents: number; date: string | null; notes: string;
  /** Importe pagado. Si se indica, el gasto queda realizado en el mismo guardado. */
  real_cents?: number | null;
}

export function savePlanItem(db: DB, planId: number, input: PlanItemInput, id?: number) {
  return db.tx((s) => {
    getPlan(s, planId);
    const concept = input.concept.trim();
    check(concept, 'Escribe un concepto.');
    check(validAmount(input.estimated_cents), 'Escribe una cantidad estimada mayor que cero.');
    check(input.date === null || isValidDate(input.date), 'La fecha prevista no es válida.');
    const c = getCategory(s, input.category_id, 'expense');
    const fields = { concept, category_id: c.id, estimated_cents: input.estimated_cents, date: input.date, notes: input.notes.trim() };
    let item: PlanItem;
    if (id == null) {
      const position = s.plan_items.reduce((m, i) => (i.plan_id === planId ? Math.max(m, i.position + 1) : m), 0);
      item = { id: newId(s.plan_items), plan_id: planId, ...fields, real_cents: null, done: 0, position, transaction_id: null, tx_owned: 0 };
      s.plan_items.push(item);
    } else {
      item = Object.assign(getItem(s, id), fields);
    }
    if (input.real_cents != null) setReal(s, item, input.real_cents);
    return item.id;
  });
}

/** Fija el importe pagado. Si hay un movimiento vinculado, se corrige ese mismo movimiento. */
function setReal(s: Snapshot, item: PlanItem, realCents: number) {
  check(Number.isSafeInteger(realCents) && realCents >= 0 && realCents <= MAX_CENTS, 'El importe real no es válido.');
  const t = s.transactions.find((x) => x.id === item.transaction_id);
  if (t && t.amount_cents !== realCents) {
    check(validAmount(realCents), 'Este gasto tiene un movimiento vinculado, así que el importe debe ser mayor que cero.');
    assertTxAccountsActive(s, t);
    t.amount_cents = realCents;
  }
  Object.assign(item, { done: 1, real_cents: realCents });
}

/** Borra el concepto. Si tenía un movimiento real vinculado, el movimiento se conserva. */
export function deletePlanItem(db: DB, id: number) {
  return db.tx((s) => {
    s.plan_items = s.plan_items.filter((i) => i.id !== id);
  });
}

export function movePlanItem(db: DB, id: number, step: -1 | 1) {
  return db.tx((s) => {
    const item = getItem(s, id);
    const list = s.plan_items.filter((i) => i.plan_id === item.plan_id).sort((a, b) => a.position - b.position || a.id - b.id);
    const from = list.indexOf(item);
    const to = from + step;
    if (to < 0 || to >= list.length) return;
    [list[from], list[to]] = [list[to], list[from]];
    list.forEach((i, n) => {
      i.position = n;
    });
  });
}

export type PlanItemLink =
  | { mode: 'none' }
  | { mode: 'new'; account_id: number | null; date: string; time: string }
  | { mode: 'existing'; transaction_id: number | null };

/**
 * Marca un gasto como realizado (o corrige su importe real) y, si se pide, crea o vincula
 * el movimiento real. Todo en un único guardado. Un gasto ya vinculado nunca crea otro.
 */
export function completePlanItem(db: DB, id: number, realCents: number, link: PlanItemLink) {
  return db.tx((s) => {
    const item = getItem(s, id);
    check(Number.isSafeInteger(realCents) && realCents >= 0 && realCents <= MAX_CENTS, 'El importe real no es válido.');
    if (item.transaction_id !== null) {
      check(link.mode === 'none', 'Este gasto ya está registrado como movimiento. No se ha creado otro.');
    } else if (link.mode === 'new') {
      check(validAmount(realCents), 'Para registrarlo como movimiento, el importe debe ser mayor que cero.');
      const v = validateTx(s, {
        type: 'expense', amount_cents: realCents, concept: item.concept, category_id: item.category_id,
        account_id: link.account_id, to_account_id: null, date: link.date, time: link.time, description: '',
      });
      const t: Transaction = {
        id: newId(s.transactions), type: 'expense', amount_cents: realCents, ...v, date: link.date, time: link.time,
        description: `Plan de gasto: ${getPlan(s, item.plan_id).name}`, scheduled_id: null, occurrence_date: null,
      };
      s.transactions.push(t);
      Object.assign(item, { transaction_id: t.id, tx_owned: 1 });
    } else if (link.mode === 'existing') {
      const t = s.transactions.find((x) => x.id === link.transaction_id);
      check(t && t.type === 'expense', 'Elige el movimiento que quieres vincular.');
      check(!s.plan_items.some((x) => x.transaction_id === t.id), 'Ese movimiento ya está vinculado a otro gasto previsto.');
      Object.assign(item, { transaction_id: t.id, tx_owned: 0 });
      realCents = t.amount_cents;
    }
    setReal(s, item, realCents);
  });
}

/** Vuelve a dejarlo pendiente. Si el movimiento lo creó el plan, se elimina; si ya existía, solo se desvincula. */
export function reopenPlanItem(db: DB, id: number) {
  return db.tx((s) => {
    const item = getItem(s, id);
    const t = s.transactions.find((x) => x.id === item.transaction_id);
    if (t && item.tx_owned) {
      assertTxAccountsActive(s, t);
      removeTx(s, t.id);
    }
    Object.assign(item, { done: 0, real_cents: null, transaction_id: null, tx_owned: 0 });
  });
}
