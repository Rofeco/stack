/** Copia de seguridad JSON (completa) y exportación CSV. */
import { formatDate, today } from '../domain/dates';
import { formatNumber } from '../domain/money';
import { sortedTransactions } from '../domain/finance';
import type { Snapshot } from '../domain/types';
import { loadSnapshot, UserError } from './repo';
import type { JsonStore as DB } from './store';
import { IntegrityError, validateSnapshot } from './validate';

const FORMAT = 'stack-backup';

export async function buildBackup(db: DB): Promise<string> {
  const s = await loadSnapshot(db);
  return JSON.stringify({ format: FORMAT, version: 1, exported_at: today(), data: s }, null, 2);
}

/**
 * Valida y restaura una copia. Se valida entera antes de tocar nada y se guarda en
 * una sola operación: si el archivo es incorrecto, los datos actuales quedan intactos.
 */
export async function restoreBackup(db: DB, json: string): Promise<void> {
  let parsed: any;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new UserError("El archivo no es un JSON válido.");
  }
  if (parsed?.format !== FORMAT || parsed?.version !== 1 || typeof parsed?.data !== "object" || !parsed.data)
    throw new UserError("El archivo no es una copia de seguridad de Buck Me.");
  let data: Snapshot;
  try {
    data = validateSnapshot(parsed.data);
  } catch (e) {
    if (e instanceof IntegrityError) throw new UserError(`La copia no es válida y no se ha cambiado nada. ${e.message}`);
    throw e;
  }
  await db.tx((s) => {
    // Bloqueo, widget y avisos son ajustes de este móvil: una copia no puede cambiarlos.
    const device = Object.fromEntries(
      Object.entries(s.settings).filter(([k]) => k === 'biometric_lock' || k === 'widget_show_amounts' || k.startsWith('notif_')),
    );
    Object.assign(s, data);
    Object.assign(s.settings, device);
  });
}

function csvCell(v: string): string {
  // Neutraliza fórmulas al abrir el CSV en Excel/Sheets.
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?[\d.]+,\d{2}$/.test(v) ? `'${v}` : v;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV con separador ";" y coma decimal, como lo espera Excel en español. */
export function buildCsv(s: Snapshot): string {
  const acc = new Map(s.accounts.map((a) => [a.id, a.name]));
  const cat = new Map(s.categories.map((c) => [c.id, c.name]));
  const label = { income: 'Ingreso', expense: 'Gasto', transfer: 'Transferencia' };
  const rows = [['Fecha', 'Hora', 'Tipo', 'Concepto', 'Categoría', 'Cuenta', 'Cuenta destino', 'Importe', 'Moneda', 'Descripción']];
  for (const t of sortedTransactions(s.transactions))
    rows.push([
      formatDate(t.date), t.time, label[t.type], t.concept, t.category_id ? cat.get(t.category_id) ?? '' : '',
      acc.get(t.account_id) ?? '', t.to_account_id ? acc.get(t.to_account_id) ?? '' : '',
      formatNumber(t.type === 'expense' ? -t.amount_cents : t.amount_cents), s.settings.currency, t.description,
    ]);
  return '﻿' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n');
}
