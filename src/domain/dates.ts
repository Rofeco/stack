/**
 * Fechas de calendario como texto "YYYY-MM-DD". La aritmética se hace en UTC para
 * que ni la zona del dispositivo ni los cambios de hora puedan mover un día.
 */
import type { Frequency } from './types';

const DAY = 86_400_000;

const pad = (n: number) => String(n).padStart(2, '0');

function lastSundayUtc(year: number, month0: number): number {
  const last = new Date(Date.UTC(year, month0 + 1, 0));
  return Date.UTC(year, month0, last.getUTCDate() - last.getUTCDay(), 1);
}

/** Fecha y hora actuales en Europe/Madrid (regla de horario de verano de la UE). */
export function madridNow(now: Date = new Date()): { date: string; time: string } {
  const t = now.getTime();
  const y = now.getUTCFullYear();
  const summer = t >= lastSundayUtc(y, 2) && t < lastSundayUtc(y, 9);
  const d = new Date(t + (summer ? 2 : 1) * 3_600_000);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
  };
}

export const today = () => madridNow().date;

function toUtc(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(t: number): string {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function isValidDate(iso: unknown): iso is string {
  return (
    typeof iso === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(iso) &&
    iso >= '1970-01-01' &&
    fromUtc(toUtc(iso)) === iso
  );
}

export function isValidTime(t: unknown): t is string {
  return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
}

export const addDays = (iso: string, n: number) => fromUtc(toUtc(iso) + n * DAY);

export const diffDays = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / DAY);

/** Suma meses conservando el día, recortado al último día del mes (31 ene + 1 = 28 feb). */
export function addMonths(iso: string, n: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return fromUtc(Date.UTC(y, m - 1 + n, Math.min(d, last)));
}

export const monthOf = (iso: string) => iso.slice(0, 7);
export const startOfMonth = (iso: string) => `${iso.slice(0, 7)}-01`;
export const endOfMonth = (iso: string) => addDays(addMonths(startOfMonth(iso), 1), -1);

/**
 * Ocurrencia n-ésima de una serie. Siempre se calcula desde la fecha ancla para que
 * un pago del día 31 no se quede en el 28 después de pasar por febrero.
 */
export function occurrenceAt(start: string, freq: Frequency, n: number): string | null {
  switch (freq) {
    case 'once':
      return n === 0 ? start : null;
    case 'daily':
      return addDays(start, n);
    case 'weekly':
      return addDays(start, 7 * n);
    case 'monthly':
      return addMonths(start, n);
    case 'yearly':
      return addMonths(start, 12 * n);
  }
}

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

/** 15/12/2026 */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** 15 dic */
export function formatShort(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${SHORT[m - 1]}`;
}

/** diciembre 2026 (acepta YYYY-MM o YYYY-MM-DD) */
export function formatMonth(iso: string): string {
  const [y, m] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export const shortMonth = (iso: string) => SHORT[Number(iso.slice(5, 7)) - 1];

export function formatDay(iso: string, ref: string = today()): string {
  if (iso === ref) return 'Hoy';
  if (iso === addDays(ref, -1)) return 'Ayer';
  if (iso === addDays(ref, 1)) return 'Mañana';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} de ${MONTHS[m - 1]}${y === Number(ref.slice(0, 4)) ? '' : ` de ${y}`}`;
}
