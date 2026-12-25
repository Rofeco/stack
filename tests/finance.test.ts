/**
 * Tests de la lógica financiera y del almacenamiento JSON, sobre archivos reales. Ejecutar: npm test
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BAK, CorruptDataError, JsonStore, MAIN, TMP, type FileIO } from '../src/data/store';
import * as R from '../src/data/repo';
import { buildBackup, buildCsv, restoreBackup } from '../src/data/backup';
import * as F from '../src/domain/finance';
import { formatMoney, parseCents } from '../src/domain/money';
import { addDays, madridNow, occurrenceAt, today } from '../src/domain/dates';

const newDir = () => fs.mkdtempSync(join(tmpdir(), 'stack-'));

function diskIO(dir: string): FileIO {
  return {
    exists: async (n) => fs.existsSync(join(dir, n)),
    read: async (n) => fs.readFileSync(join(dir, n), 'utf8'),
    write: async (n, t) => fs.writeFileSync(join(dir, n), t),
    move: async (a, b) => {
      assert.ok(!fs.existsSync(join(dir, b)), 'move sobre un destino existente');
      fs.renameSync(join(dir, a), join(dir, b));
    },
    remove: async (n) => fs.rmSync(join(dir, n)),
  };
}

async function setup() {
  const db = await JsonStore.open(diskIO(newDir()));
  const bank = await R.saveAccount(db, { name: 'Banco', type: 'bank', initial_cents: 100_000, color: '#fff', icon: 'bank' });
  const cash = await R.saveAccount(db, { name: 'Efectivo', type: 'cash', initial_cents: 5_000, color: '#fff', icon: 'cash' });
  const s = await R.loadSnapshot(db);
  const food = s.categories.find((c) => c.name === 'Alimentación')!.id;
  const job = s.categories.find((c) => c.name === 'Trabajo')!.id;
  const snap = () => R.loadSnapshot(db);
  const bal = async (id: number) => F.accountBalances(await snap()).get(id);
  return { db, bank, cash, food, job, snap, bal };
}

const tx = (o: Partial<R.TxInput>): R.TxInput => ({
  type: 'expense', amount_cents: 1000, concept: 'x', category_id: null, account_id: null, to_account_id: null,
  date: today(), time: '12:00', description: '', ...o,
});

test('parseo y formato de dinero', () => {
  assert.equal(parseCents('12,5'), 1250);
  assert.equal(parseCents('1.234,56'), 123456);
  assert.equal(parseCents('1.234'), 123400);
  assert.equal(parseCents('12.50'), 1250);
  assert.equal(parseCents('0,29'), 29);
  for (const bad of ['', 'abc', '1,234', '-5', '1e3', '12,', 'NaN']) assert.equal(parseCents(bad), null, bad);
  assert.equal(parseCents('-5,10', true), -510);
  assert.equal(formatMoney(123456789, 'EUR'), '1.234.567,89 €');
  assert.equal(formatMoney(-5, 'EUR'), '-0,05 €');
});

test('hora de Madrid, incluido el cambio de hora', () => {
  assert.deepEqual(madridNow(new Date('2026-12-31T23:30:00Z')), { date: '2027-01-01', time: '00:30' });
  assert.deepEqual(madridNow(new Date('2026-07-15T22:30:00Z')), { date: '2026-07-16', time: '00:30' });
  assert.equal(madridNow(new Date('2026-03-29T00:59:00Z')).time, '01:59');
  assert.equal(madridNow(new Date('2026-03-29T01:00:00Z')).time, '03:00');
});

test('recurrencias de fin de mes y bisiestos', () => {
  assert.equal(occurrenceAt('2026-01-31', 'monthly', 1), '2026-02-28');
  assert.equal(occurrenceAt('2026-01-31', 'monthly', 2), '2026-03-31');
  assert.equal(occurrenceAt('2028-02-29', 'yearly', 1), '2029-02-28');
  assert.equal(occurrenceAt('2028-02-29', 'yearly', 4), '2032-02-29');
  assert.equal(occurrenceAt('2026-01-01', 'once', 1), null);
});

test('2. ingresos y gastos modifican los saldos', async () => {
  const c = await setup();
  await R.saveTransaction(c.db, tx({ type: 'income', amount_cents: 50_000, category_id: c.job, account_id: c.bank }));
  await R.saveTransaction(c.db, tx({ amount_cents: 1999, category_id: c.food, account_id: c.cash }));
  assert.equal(await c.bal(c.bank), 150_000);
  assert.equal(await c.bal(c.cash), 3001);
  assert.equal(F.totals(await c.snap()).total, 153_001);
});

test('sin errores de coma flotante: 1.000 gastos de 0,10', async () => {
  const c = await setup();
  for (let i = 0; i < 1000; i++) await R.saveTransaction(c.db, tx({ amount_cents: 10, category_id: c.food, account_id: c.bank }));
  assert.equal(await c.bal(c.bank), 90_000);
});

test('3. transferencias: mueven saldo y no cuentan como ingreso ni gasto', async () => {
  const c = await setup();
  const before = F.totals(await c.snap()).total;
  await R.saveTransaction(c.db, tx({ type: 'transfer', amount_cents: 30_000, account_id: c.bank, to_account_id: c.cash }));
  assert.equal(await c.bal(c.bank), 70_000);
  assert.equal(await c.bal(c.cash), 35_000);
  const s = await c.snap();
  assert.equal(F.totals(s).total, before);
  assert.deepEqual(F.flows(s.transactions, '2000-01-01', today()), { income: 0, expense: 0, balance: 0 });
  assert.equal(F.expensesByCategory(s, '2000-01-01', today()).length, 0);
});

test('transferencias imposibles', async () => {
  const c = await setup();
  const t = (o: Partial<R.TxInput>) => R.saveTransaction(c.db, tx({ type: 'transfer', account_id: c.cash, to_account_id: c.bank, ...o }));
  await assert.rejects(t({ amount_cents: 5001 }), /saldo suficiente/);
  await assert.rejects(t({ to_account_id: c.cash }), /distintas/);
  await assert.rejects(t({ to_account_id: 999 }), /no existe/);
  await assert.rejects(t({ to_account_id: null }), /destino/);
  assert.equal((await c.snap()).transactions.length, 0);
});

test('validaciones de movimientos', async () => {
  const c = await setup();
  const t = (o: Partial<R.TxInput>) => R.saveTransaction(c.db, tx({ category_id: c.food, account_id: c.bank, ...o }));
  for (const amount_cents of [0, -1, 1.5, NaN]) await assert.rejects(t({ amount_cents }), /importe/);
  await assert.rejects(t({ account_id: 999 }), /no existe/);
  await assert.rejects(t({ category_id: c.job }), /no corresponde/);
  await assert.rejects(t({ concept: '   ' }), /concepto/);
  await assert.rejects(t({ date: '2026-02-30' }), /fecha/);
  await assert.rejects(t({ date: addDays(today(), 1) }), /futura/);
});

test('4. los programados no tocan el saldo hasta confirmarse', async () => {
  const c = await setup();
  const id = await R.saveScheduled(c.db, { concept: 'Netflix', amount_cents: 1399, type: 'expense', category_id: c.food, account_id: c.bank, date: addDays(today(), -3), frequency: 'weekly' });
  assert.equal(await c.bal(c.bank), 100_000);
  let up = F.upcoming(await c.snap(), today());
  assert.equal(up[0].overdue, true);
  await R.confirmScheduled(c.db, id, up[0].date, { amount_cents: 1399, date: today(), time: '10:00', account_id: c.bank });
  assert.equal(await c.bal(c.bank), 98_601);
  up = F.upcoming(await c.snap(), today());
  assert.equal(up[0].date, addDays(today(), 4));
});

test('una ocurrencia no se puede confirmar dos veces', async () => {
  const c = await setup();
  const d = addDays(today(), -10);
  const id = await R.saveScheduled(c.db, { concept: 'Gym', amount_cents: 2500, type: 'expense', category_id: c.food, account_id: c.bank, date: d, frequency: 'monthly' });
  const real = { amount_cents: 2500, date: today(), time: '10:00', account_id: c.bank };
  await R.confirmScheduled(c.db, id, d, real);
  await assert.rejects(R.confirmScheduled(c.db, id, d, real), /ya se había resuelto/);
  assert.equal((await c.snap()).transactions.length, 1);
  assert.equal(await c.bal(c.bank), 97_500);
});

test('pago único: se desactiva al confirmar; omitir avanza sin crear movimiento', async () => {
  const c = await setup();
  const base = { concept: 'Seguro', amount_cents: 100, type: 'expense' as const, category_id: c.food, account_id: c.bank, date: today() };
  const once = await R.saveScheduled(c.db, { ...base, frequency: 'once' });
  await R.confirmScheduled(c.db, once, today(), { amount_cents: 100, date: today(), time: '10:00', account_id: c.bank });
  assert.equal(F.upcoming(await c.snap(), today()).length, 0);
  const daily = await R.saveScheduled(c.db, { ...base, frequency: 'daily' });
  await R.skipScheduled(c.db, daily, today());
  const s = await c.snap();
  assert.equal(s.transactions.length, 1);
  assert.equal(F.upcoming(s, today())[0].date, addDays(today(), 1));
});

test('editar una programación y borrar un movimiento confirmado no generan duplicados', async () => {
  const c = await setup();
  const d = addDays(today(), -14);
  const input = { concept: 'Paga', amount_cents: 2000, type: 'income' as const, category_id: c.job, account_id: c.bank, date: d, frequency: 'weekly' as const };
  const id = await R.saveScheduled(c.db, input);
  await R.confirmScheduled(c.db, id, d, { amount_cents: 2000, date: d, time: '10:00', account_id: c.bank });
  await assert.rejects(R.saveScheduled(c.db, input, id), /Ya confirmaste/);
  await R.saveScheduled(c.db, { ...input, date: addDays(d, 7), amount_cents: 2500 }, id);
  assert.equal(F.upcoming(await c.snap(), today())[0].date, addDays(d, 7));
  const txId = (await c.snap()).transactions[0].id;
  await R.deleteTransaction(c.db, txId);
  assert.equal(F.upcoming(await c.snap(), today())[0].date, addDays(d, 7));
  assert.equal(await c.bal(c.bank), 100_000);
});

test('5. editar y eliminar recalcula todo', async () => {
  const c = await setup();
  const id = await R.saveTransaction(c.db, tx({ amount_cents: 10_000, category_id: c.food, account_id: c.bank }));
  await R.saveTransaction(c.db, tx({ amount_cents: 2_000, category_id: c.food, account_id: c.cash }), id);
  assert.equal(await c.bal(c.bank), 100_000);
  assert.equal(await c.bal(c.cash), 3_000);
  await R.saveTransaction(c.db, tx({ type: 'income', amount_cents: 7_000, category_id: c.job, account_id: c.bank }), id);
  assert.equal(await c.bal(c.bank), 107_000);
  assert.equal(F.flows((await c.snap()).transactions, today(), today()).expense, 0);
  await R.deleteTransaction(c.db, id);
  assert.equal(F.totals(await c.snap()).total, 105_000);
});

test('editar una transferencia tiene en cuenta su propio importe anterior', async () => {
  const c = await setup();
  const o = { type: 'transfer' as const, account_id: c.cash, to_account_id: c.bank };
  const id = await R.saveTransaction(c.db, tx({ ...o, amount_cents: 5_000 }));
  await R.saveTransaction(c.db, tx({ ...o, amount_cents: 4_500 }), id);
  assert.equal(await c.bal(c.cash), 500);
  await assert.rejects(R.saveTransaction(c.db, tx({ ...o, amount_cents: 5_001 }), id), /saldo suficiente/);
  assert.equal(await c.bal(c.cash), 500);
});

test('objetivos: reservar no cambia el patrimonio y no permite contar dos veces', async () => {
  const c = await setup();
  const g1 = await R.saveGoal(c.db, { name: 'Moto', description: '', target_cents: 200_000, deadline: null, color: '#fff', icon: 'target' });
  const g2 = await R.saveGoal(c.db, { name: 'Viaje', description: '', target_cents: 80_000, deadline: null, color: '#fff', icon: 'target' });
  await R.addContribution(c.db, g1, c.bank, 70_000, '');
  assert.deepEqual(F.totals(await c.snap()), { total: 105_000, reserved: 70_000, available: 35_000 });
  await assert.rejects(R.addContribution(c.db, g2, c.bank, 30_001, ''), /sin reservar/);
  await assert.rejects(R.addContribution(c.db, g1, c.bank, -70_001, ''), /no tiene tanto/);
  await assert.rejects(R.addContribution(c.db, g1, c.cash, -1, ''), /no tiene tanto/);
  assert.equal(F.goalProgress(await c.snap(), g1).percent, 35);
  await R.deleteGoal(c.db, g1);
  assert.deepEqual(F.totals(await c.snap()), { total: 105_000, reserved: 0, available: 105_000 });
});

test('archivar: exige saldo 0, conserva el historial y protege sus movimientos', async () => {
  const c = await setup();
  await assert.rejects(R.setAccountArchived(c.db, c.cash, true), /todavía tiene saldo/);
  const id = await R.saveTransaction(c.db, tx({ type: 'transfer', amount_cents: 5_000, account_id: c.cash, to_account_id: c.bank }));
  await R.setAccountArchived(c.db, c.cash, true);
  assert.equal((await c.snap()).transactions.length, 1);
  await assert.rejects(R.deleteTransaction(c.db, id), /archivada/);
  await assert.rejects(R.saveTransaction(c.db, tx({ category_id: c.food, account_id: c.cash })), /archivada/);
});

test('presupuestos: dentro, cerca y superado', async () => {
  const c = await setup();
  await R.saveBudget(c.db, c.food, 15_000);
  await assert.rejects(R.saveBudget(c.db, c.food, 1), /Ya tienes/);
  const month = today().slice(0, 7);
  const at = async () => F.budgetStatus(await c.snap(), month)[0];
  assert.equal((await at()).state, 'ok');
  await R.saveTransaction(c.db, tx({ amount_cents: 12_000, category_id: c.food, account_id: c.bank }));
  assert.equal((await at()).state, 'warn');
  await R.saveTransaction(c.db, tx({ amount_cents: 3_001, category_id: c.food, account_id: c.bank }));
  assert.deepEqual([(await at()).state, (await at()).remaining], ['over', -1]);
});

test('estadísticas y series', async () => {
  const c = await setup();
  await R.saveTransaction(c.db, tx({ type: 'income', amount_cents: 100_000, category_id: c.job, account_id: c.bank, date: '2026-03-10' }));
  await R.saveTransaction(c.db, tx({ amount_cents: 25_000, category_id: c.food, account_id: c.bank, date: '2026-03-20' }));
  const s = await c.snap();
  const st = F.periodStats(s, '2026-03-01', '2026-03-31', today());
  assert.equal(st.savingsRate, 75);
  assert.equal(st.dailyExpense, Math.round(25_000 / 31));
  assert.deepEqual(F.balanceSeries(s, ['2026-03-01', '2026-03-10', '2026-03-20']).map((p) => p.net), [105_000, 205_000, 180_000]);
  assert.equal(F.monthlyComparison(s.transactions, '2026-03-31', 2)[1].balance, 75_000);
  assert.deepEqual(F.periodRange('3m', '2026-12-15'), { from: '2026-10-01', to: '2026-12-15' });
});

test('categorías: con historial se archivan, sin usar se borran', async () => {
  const c = await setup();
  await R.saveTransaction(c.db, tx({ category_id: c.food, account_id: c.bank }));
  assert.equal(await R.removeCategory(c.db, c.food), 'archived');
  await R.saveCategory(c.db, { name: 'Mascota', kind: 'expense', icon: 'paw', color: '#fff' });
  const id = (await c.snap()).categories.find((x) => x.name === 'Mascota')!.id;
  assert.equal(await R.removeCategory(c.db, id), 'deleted');
});

test('6. los datos sobreviven a cerrar y volver a abrir', async () => {
  const dir = newDir();
  let db = await JsonStore.open(diskIO(dir));
  const acc = await R.saveAccount(db, { name: 'Banco', type: 'bank', initial_cents: 12_345, color: '#fff', icon: 'bank' });
  await R.saveSetting(db, 'currency', 'USD');
  db = await JsonStore.open(diskIO(dir));
  const s = await R.loadSnapshot(db);
  assert.equal(F.accountBalances(s).get(acc), 12_345);
  assert.equal(s.settings.currency, 'USD');
  assert.equal(s.categories.length, 15);
});

/** Simula que el proceso muere en la operación de disco número `at`. */
function crashingIO(dir: string, at: number, partial: boolean): FileIO {
  const real = diskIO(dir);
  let n = 0;
  let dead = false;
  const step = <A extends unknown[], T>(fn: (...a: A) => Promise<T>, isWrite = false) => async (...a: A): Promise<T> => {
    if (dead) throw new Error('proceso muerto');
    if (++n === at) {
      dead = true;
      if (isWrite && partial) {
        const [name, text] = a as unknown as [string, string];
        await real.write(name, text.slice(0, Math.floor(text.length / 2)));
      }
      throw new Error('corte');
    }
    return fn(...a);
  };
  return { exists: step(real.exists), read: step(real.read), write: step(real.write, true), move: step(real.move), remove: step(real.remove) };
}

test('escritura segura: un corte en cualquier paso deja el estado anterior o el nuevo, nunca otro', async () => {
  let cuts = 0;
  for (const partial of [false, true]) {
    for (let at = 1; ; at++) {
      const dir = newDir();
      const setupDb = await JsonStore.open(diskIO(dir));
      await R.saveAccount(setupDb, { name: 'A', type: 'bank', initial_cents: 100, color: '#fff', icon: 'bank' });
      await R.saveAccount(setupDb, { name: 'B', type: 'bank', initial_cents: 200, color: '#fff', icon: 'bank' });
      const before = setupDb.snapshot();

      // Abrir con normalidad y cortar durante el guardado.
      let armed = false;
      const crash = crashingIO(dir, at, partial);
      const real = diskIO(dir);
      const io = new Proxy(real, { get: (_t, k: keyof FileIO) => (armed ? crash[k] : real[k]) });
      const db = await JsonStore.open(io);
      armed = true;
      let completed = true;
      try {
        await R.saveAccount(db, { name: 'C', type: 'cash', initial_cents: 300, color: '#fff', icon: 'cash' });
      } catch {
        completed = false;
      }
      const after = (await JsonStore.open(diskIO(dir))).snapshot();
      if (completed) {
        assert.equal(after.accounts.length, 3);
        break;
      }
      cuts++;
      if (after.accounts.length === 2) assert.deepEqual(after, before);
      else assert.deepEqual(after.accounts.map((x) => x.name), ['A', 'B', 'C']);

      // Y la app tiene que poder seguir guardando después del corte.
      const again = await JsonStore.open(diskIO(dir));
      await R.saveAccount(again, { name: 'D', type: 'cash', initial_cents: 1, color: '#fff', icon: 'cash' });
      assert.equal((await JsonStore.open(diskIO(dir))).snapshot().accounts.at(-1)!.name, 'D');
    }
  }
  assert.ok(cuts >= 10, `solo se probaron ${cuts} cortes`);
});

test('si el archivo principal se daña, se recupera la versión anterior', async () => {
  const dir = newDir();
  const db = await JsonStore.open(diskIO(dir));
  await R.saveAccount(db, { name: 'A', type: 'bank', initial_cents: 100, color: '#fff', icon: 'bank' });
  await R.saveAccount(db, { name: 'B', type: 'bank', initial_cents: 200, color: '#fff', icon: 'bank' });
  fs.writeFileSync(join(dir, MAIN), '{ basura');
  const re = await JsonStore.open(diskIO(dir));
  assert.deepEqual(re.snapshot().accounts.map((x) => x.name), ['A']);
  await R.saveAccount(re, { name: 'C', type: 'bank', initial_cents: 1, color: '#fff', icon: 'bank' });
  assert.deepEqual((await JsonStore.open(diskIO(dir))).snapshot().accounts.map((x) => x.name), ['A', 'C']);
});

test('si todo está dañado no arranca en blanco ni toca los archivos', async () => {
  const dir = newDir();
  for (const n of [MAIN, TMP, BAK]) fs.writeFileSync(join(dir, n), 'roto');
  await assert.rejects(JsonStore.open(diskIO(dir)), CorruptDataError);
  for (const n of [MAIN, TMP, BAK]) assert.equal(fs.readFileSync(join(dir, n), 'utf8'), 'roto');
});

test('un JSON bien formado pero alterado no pasa el checksum', async () => {
  const dir = newDir();
  const db = await JsonStore.open(diskIO(dir));
  await R.saveAccount(db, { name: 'A', type: 'bank', initial_cents: 100, color: '#fff', icon: 'bank' });
  fs.writeFileSync(join(dir, MAIN), fs.readFileSync(join(dir, MAIN), 'utf8').replace('"initial_cents":100', '"initial_cents":999'));
  await assert.rejects(JsonStore.open(diskIO(dir)), CorruptDataError);
});

test('eliminar todos los datos no deja rastro en la copia interna', async () => {
  const dir = newDir();
  const db = await JsonStore.open(diskIO(dir));
  await R.saveAccount(db, { name: 'SecretoBanco', type: 'bank', initial_cents: 100, color: '#fff', icon: 'bank' });
  await R.wipeAll(db);
  for (const n of fs.readdirSync(dir)) assert.ok(!fs.readFileSync(join(dir, n), 'utf8').includes('SecretoBanco'), n);
});

test('guardados simultáneos: se encolan y no se pisa ninguno', async () => {
  const dir = newDir();
  const db = await JsonStore.open(diskIO(dir));
  await Promise.all(Array.from({ length: 40 }, (_, i) => R.saveAccount(db, { name: 'C' + i, type: 'bank', initial_cents: i, color: '#fff', icon: 'bank' })));
  assert.equal((await JsonStore.open(diskIO(dir))).snapshot().accounts.length, 40);
});

test('backup: ida y vuelta exacta; una copia corrupta no cambia nada', async () => {
  const c = await setup();
  const g = await R.saveGoal(c.db, { name: 'Moto', description: 'd', target_cents: 5000, deadline: '2027-06-01', color: '#fff', icon: 'target' });
  await R.addContribution(c.db, g, c.bank, 1000, 'n');
  const sch = await R.saveScheduled(c.db, { concept: 'A', amount_cents: 100, type: 'expense', category_id: c.food, account_id: c.bank, date: today(), frequency: 'daily' });
  await R.confirmScheduled(c.db, sch, today(), { amount_cents: 100, date: today(), time: '10:00', account_id: c.bank });
  await R.saveBudget(c.db, c.food, 999);
  await R.saveSetting(c.db, 'glow', false);
  const before = await c.snap();
  const json = await buildBackup(c.db);
  await R.wipeAll(c.db);
  assert.equal((await c.snap()).accounts.length, 0);
  await restoreBackup(c.db, json);
  assert.deepEqual(await c.snap(), before);

  const broken = JSON.parse(json);
  broken.data.transactions[0].account_id = 9999;
  await assert.rejects(restoreBackup(c.db, JSON.stringify(broken)), /cuenta inexistente/);
  broken.data.transactions[0].amount_cents = 1.5;
  await assert.rejects(restoreBackup(c.db, JSON.stringify(broken)), /inválido/);
  await assert.rejects(restoreBackup(c.db, '{}'), /no es una copia/);
  assert.deepEqual(await c.snap(), before);
});

test('CSV', async () => {
  const c = await setup();
  await R.saveTransaction(c.db, tx({ amount_cents: 1250, concept: 'Pan; "leche"', category_id: c.food, account_id: c.bank, date: '2026-03-02' }));
  assert.match(buildCsv(await c.snap()), /02\/03\/2026;12:00;Gasto;"Pan; ""leche""";Alimentación;Banco;;-12,50;EUR;/);
});

test('ajustes nuevos: valores por defecto seguros y valores inválidos descartados', async () => {
  const { validateSnapshot } = await import('../src/data/validate');
  const { emptySnapshot } = await import('../src/data/store');
  const raw: any = emptySnapshot();
  raw.settings = { currency: 'EUR' };
  let s = validateSnapshot(raw).settings;
  assert.equal(s.biometric_lock, true);
  assert.equal(s.sound_enabled, true);
  assert.equal(s.sound_volume, 60);
  assert.equal(s.accounts_sort, 'custom');
  assert.equal(s.notif_enabled, false);
  raw.settings = { biometric_lock: 'no', notif_lead_days: 999, notif_hour: -1 };
  s = validateSnapshot(raw).settings;
  assert.equal(s.biometric_lock, true);
  assert.equal(s.notif_lead_days, 1);
  assert.equal(s.notif_hour, 10);
});

test('importar una copia no cambia bloqueo, sonidos ni avisos de este móvil', async () => {
  const { JsonStore, emptySnapshot } = await import('../src/data/store');
  const { restoreBackup } = await import('../src/data/backup');
  const files = new Map<string, string>();
  const db = await JsonStore.open({
    exists: async (n) => files.has(n),
    read: async (n) => files.get(n)!,
    write: async (n, t) => void files.set(n, t),
    move: async (a, b) => { files.set(b, files.get(a)!); files.delete(a); },
    remove: async (n) => void files.delete(n),
  });
  const data = emptySnapshot();
  data.settings.biometric_lock = false;
  data.settings.sound_enabled = false;
  data.settings.sound_volume = 5;
  data.settings.notif_enabled = true;
  data.settings.currency = 'USD';
  await restoreBackup(db, JSON.stringify({ format: 'stack-backup', version: 1, data }));
  const s = db.snapshot().settings;
  assert.equal(s.currency, 'USD');
  assert.equal(s.biometric_lock, true);
  assert.equal(s.sound_enabled, true);
  assert.equal(s.sound_volume, 60);
  assert.equal(s.notif_enabled, false);
});

/* ───────── Planes de gasto ───────── */

async function planSetup() {
  const { JsonStore } = await import('../src/data/store');
  const R = await import('../src/data/repo');
  const P = await import('../src/domain/plans');
  const F = await import('../src/domain/finance');
  const files = new Map<string, string>();
  const io = {
    exists: async (n: string) => files.has(n),
    read: async (n: string) => files.get(n)!,
    write: async (n: string, t: string) => void files.set(n, t),
    move: async (a: string, b: string) => { files.set(b, files.get(a)!); files.delete(a); },
    remove: async (n: string) => void files.delete(n),
  };
  const db = await JsonStore.open(io);
  const acc = await R.saveAccount(db, { name: 'Banco', type: 'bank', initial_cents: 100000, color: '#fff', icon: 'bank' });
  const plan = await R.savePlan(db, { name: 'Valencia', description: '', kind: 'trip', start_date: '2026-12-24', end_date: '2026-12-26', budget_cents: 20000, notes: '' });
  const ids: number[] = [];
  for (const [concept, cents] of [['Transporte', 4000], ['Hotel', 7000], ['Comida', 4500], ['Actividades', 2500], ['Compras', 2000]] as const)
    ids.push(await R.savePlanItem(db, plan, { concept, category_id: 2, estimated_cents: cents, date: null, notes: '' }));
  const sum = () => { const s = db.snapshot(); return P.planSummary(s.plans[0], s.plan_items); };
  const balance = () => F.totals(db.snapshot()).total;
  return { db, io, R, P, F, JsonStore, acc, plan, ids, sum, balance, link: { mode: 'new' as const, account_id: acc, date: '2026-01-10', time: '10:00' } };
}

test('planes: estimar no toca saldo, movimientos ni estadísticas', async () => {
  const { db, F, sum, balance } = await planSetup();
  assert.equal(sum().estimated, 20000);
  assert.equal(sum().spent, 0);
  assert.equal(balance(), 100000);
  assert.equal(db.snapshot().transactions.length, 0);
  assert.equal(F.flows(db.snapshot().transactions, '0000-00-00', '9999-99-99').expense, 0);
});

test('planes: realizado sin registrar actualiza el plan y no el saldo', async () => {
  const { db, R, ids, sum, balance } = await planSetup();
  await R.completePlanItem(db, ids[0], 3500, { mode: 'none' });
  assert.deepEqual([sum().spent, sum().remaining, sum().savedVsEstimate, sum().done, sum().pending, sum().percent], [3500, 16500, 500, 1, 4, 18]);
  assert.equal(balance(), 100000);
});

test('planes: registrar crea un solo movimiento, también con doble pulsación', async () => {
  const { db, R, ids, balance, link } = await planSetup();
  const r = await Promise.allSettled([R.completePlanItem(db, ids[0], 3500, link), R.completePlanItem(db, ids[0], 3500, link)]);
  assert.deepEqual(r.map((x) => x.status), ['fulfilled', 'rejected']);
  assert.equal(db.snapshot().transactions.length, 1);
  assert.equal(balance(), 96500);
  await R.completePlanItem(db, ids[0], 3800, { mode: 'none' });
  assert.equal(db.snapshot().transactions.length, 1);
  assert.equal(balance(), 96200);
});

test('planes: vincular un movimiento existente no duplica y no se puede vincular dos veces', async () => {
  const { db, R, acc, ids, balance, sum } = await planSetup();
  const tx = await R.saveTransaction(db, { type: 'expense', amount_cents: 6800, concept: 'Hotel', category_id: 2, account_id: acc, to_account_id: null, date: '2026-01-10', time: '10:00', description: '' });
  await R.completePlanItem(db, ids[1], 7000, { mode: 'existing', transaction_id: tx });
  assert.equal(sum().spent, 6800);
  assert.equal(db.snapshot().transactions.length, 1);
  await assert.rejects(R.completePlanItem(db, ids[2], 6800, { mode: 'existing', transaction_id: tx }));
  await R.reopenPlanItem(db, ids[1]);
  assert.equal(db.snapshot().transactions.length, 1, 'un movimiento que ya existía no se borra');
  assert.equal(balance(), 93200);
});

test('planes: editar o borrar el movimiento mantiene el plan coherente', async () => {
  const { db, R, acc, ids, sum, link } = await planSetup();
  await R.completePlanItem(db, ids[0], 3500, link);
  const id = db.snapshot().transactions[0].id;
  await R.saveTransaction(db, { type: 'expense', amount_cents: 3900, concept: 'Tren', category_id: 2, account_id: acc, to_account_id: null, date: '2026-01-10', time: '10:00', description: '' }, id);
  assert.equal(sum().spent, 3900);
  await R.deleteTransaction(db, id);
  assert.equal(sum().items[0].transaction_id, null);
  assert.equal(sum().spent, 3900);
});

test('planes: volver a pendiente elimina el movimiento que creó el plan', async () => {
  const { db, R, ids, balance, sum, link } = await planSetup();
  await R.completePlanItem(db, ids[0], 3500, link);
  await R.reopenPlanItem(db, ids[0]);
  assert.equal(balance(), 100000);
  assert.equal(sum().spent, 0);
  assert.equal(db.snapshot().transactions.length, 0);
});

test('planes: editar, borrar y reordenar conceptos recalcula', async () => {
  const { db, R, plan, ids, sum } = await planSetup();
  await R.savePlanItem(db, plan, { concept: 'Hotel', category_id: 2, estimated_cents: 9000, date: null, notes: '' }, ids[1]);
  assert.equal(sum().estimated, 22000);
  assert.equal(sum().estimateOverBudget, 2000);
  await R.deletePlanItem(db, ids[4]);
  assert.equal(sum().estimated, 20000);
  assert.equal(sum().estimateOverBudget, 0);
  await R.movePlanItem(db, ids[2], -1);
  assert.deepEqual(sum().items.map((i) => i.concept), ['Transporte', 'Comida', 'Hotel', 'Actividades']);
});

test('planes: estado automático por fechas y estado manual', async () => {
  const { db, R, P, plan } = await planSetup();
  const st = (d: string) => P.planStatus(db.snapshot().plans[0], d);
  assert.deepEqual(['2026-12-23', '2026-12-24', '2026-12-26', '2026-12-27'].map(st), ['upcoming', 'active', 'active', 'done']);
  await R.setPlanStatus(db, plan, 'archived');
  assert.equal(st('2026-12-25'), 'archived');
});

test('planes: persisten, van en la copia de seguridad y se restauran', async () => {
  const { db, io, R, JsonStore, ids, link } = await planSetup();
  const { buildBackup, restoreBackup } = await import('../src/data/backup');
  await R.completePlanItem(db, ids[0], 3500, link);
  assert.deepEqual((await JsonStore.open(io)).snapshot(), db.snapshot());
  const before = db.snapshot();
  const json = await buildBackup(db);
  await R.wipeAll(db);
  assert.equal(db.snapshot().plans.length, 0);
  await restoreBackup(db, json);
  assert.deepEqual(db.snapshot(), before);
});

test('planes: los datos y copias de la 1.1 (sin planes) se abren igual', async () => {
  const { validateSnapshot } = await import('../src/data/validate');
  const { emptySnapshot } = await import('../src/data/store');
  const raw: any = emptySnapshot();
  delete raw.plans;
  delete raw.plan_items;
  const s = validateSnapshot(raw);
  assert.deepEqual([s.plans, s.plan_items], [[], []]);
});

test('planes: una categoría usada en un plan se archiva en vez de borrarse', async () => {
  const { db, R } = await planSetup();
  assert.equal(await R.removeCategory(db, 2), 'archived');
});

test('planes: el ejemplo del viaje suma 145 € y se desglosa por categorías', async () => {
  const { db, R, P } = await planSetup();
  const plan = await R.savePlan(db, { name: 'Viaje', description: '', kind: 'trip', start_date: '2026-12-24', end_date: '2026-12-26', budget_cents: null, notes: '' });
  const hotel = await R.saveCategory(db, { name: 'Alojamiento', kind: 'expense', icon: 'bed', color: '#fff' });
  const rows = [['Ida', 2, 1000], ['Vuelta', 2, 1000], ['Comida', 1, 4000], ['Entrada', 3, 2000], ['Compras', 4, 1500], ['Hotel', hotel, 5000]] as const;
  for (const [concept, category_id, c] of rows)
    await R.savePlanItem(db, plan, { concept, category_id, estimated_cents: c, date: null, notes: '' });
  const s = db.snapshot();
  const p = s.plans.find((x) => x.id === plan)!;
  const sum = P.planSummary(p, s.plan_items);
  assert.equal(sum.estimated, 14500);
  assert.equal(sum.items.length, 6);
  assert.deepEqual(P.byCategory(sum.items).find((g) => g.category_id === 2), { category_id: 2, estimated: 2000, spent: 0, count: 2 });
  assert.equal(P.byCategory(sum.items).reduce((a, g) => a + g.estimated, 0), 14500);
});

test('planes: se puede guardar un gasto ya pagado y corregirlo sin duplicar el movimiento', async () => {
  const { db, R, plan, ids, sum, balance, link } = await planSetup();
  const input = { concept: 'Comida', category_id: 2, estimated_cents: 4500, date: null, notes: '' };
  await R.savePlanItem(db, plan, { ...input, real_cents: 4000 }, ids[2]);
  assert.deepEqual([sum().spent, sum().done, balance()], [4000, 1, 100000]);
  await R.completePlanItem(db, ids[0], 3500, link);
  await R.savePlanItem(db, plan, { ...input, concept: 'Tren', estimated_cents: 4000, real_cents: 3000 }, ids[0]);
  assert.equal(db.snapshot().transactions.length, 1);
  assert.equal(balance(), 97000);
});

test('planes: no hay límite de gastos por plan', async () => {
  const { db, R, plan, sum } = await planSetup();
  for (let i = 0; i < 300; i++)
    await R.savePlanItem(db, plan, { concept: 'x' + i, category_id: 2, estimated_cents: 100, date: null, notes: '' });
  assert.equal(sum().items.length, 305);
  assert.equal(sum().estimated, 50000);
});

/* ───────── Orden de cuentas ───────── */

test('cuentas: el orden por saldo se recalcula y el personalizado no cambia solo', async () => {
  const c = await setup();
  const F = await import('../src/domain/finance');
  const cash = await R.saveAccount(c.db, { name: 'Efectivo', type: 'cash', initial_cents: 1000, color: '#fff', icon: 'cash' });
  const sav = await R.saveAccount(c.db, { name: 'Ahorros', type: 'savings', initial_cents: 500000, color: '#fff', icon: 'bank' });
  let s = await c.snap();
  const names = (mode: any) => F.sortAccounts(s.accounts, F.accountBalances(s), mode).map((a) => a.name);
  const custom = names('custom');
  assert.deepEqual(names('balance_desc')[0], 'Ahorros');
  assert.deepEqual(names('balance_asc').at(-1), 'Ahorros');
  // Un gasto grande en Ahorros cambia el orden por saldo, no el personalizado.
  await R.saveTransaction(c.db, tx({ amount_cents: 499500, concept: 'Coche', category_id: c.food, account_id: sav, date: '2026-03-02' }));
  s = await c.snap();
  assert.equal(names('balance_desc').indexOf('Ahorros'), names('balance_desc').length - 1 - names('balance_desc').slice().reverse().indexOf('Ahorros'));
  assert.notEqual(names('balance_desc')[0], 'Ahorros');
  assert.deepEqual(names('custom'), custom);
  await R.reorderAccounts(c.db, [cash, sav, ...s.accounts.filter((a) => a.id !== cash && a.id !== sav).map((a) => a.id)]);
  s = await c.snap();
  assert.deepEqual(names('custom').slice(0, 2), ['Efectivo', 'Ahorros']);
  assert.deepEqual(s.accounts.map((a) => a.position).sort((a, b) => a - b), s.accounts.map((_, i) => i));
  await assert.rejects(() => R.reorderAccounts(c.db, [cash, cash]));
  await assert.rejects(() => R.reorderAccounts(c.db, [9999]));
});

test('cuentas: un archivo anterior sin posiciones conserva el orden que tenía', async () => {
  const { validateSnapshot } = await import('../src/data/validate');
  const { emptySnapshot } = await import('../src/data/store');
  const raw: any = emptySnapshot();
  raw.accounts = [3, 1, 2].map((id) => ({ id, name: 'C' + id, type: 'cash', initial_cents: 0, color: '#fff', icon: 'cash', created_at: '2026-01-01', archived: 0 }));
  const s = validateSnapshot(raw);
  assert.deepEqual(s.accounts.map((a) => [a.id, a.position]), [[3, 0], [1, 1], [2, 2]]);
});

test('cuentas: moveItem mueve una posición y respeta los límites', async () => {
  const { moveItem } = await import('../src/domain/finance');
  assert.deepEqual(moveItem([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]);
  assert.deepEqual(moveItem([1, 2, 3, 4], 3, 0), [4, 1, 2, 3]);
  assert.deepEqual(moveItem([1, 2, 3], 1, 9), [1, 2, 3]);
});
