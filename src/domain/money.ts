/** Todo el dinero de Buck Me se maneja en céntimos enteros. */

export const MAX_CENTS = 99_999_999_999; // 999.999.999,99

export const CURRENCIES: Record<string, { symbol: string; label: string }> = {
  EUR: { symbol: '€', label: 'Euro' },
  USD: { symbol: '$', label: 'Dólar estadounidense' },
  GBP: { symbol: '£', label: 'Libra esterlina' },
  CHF: { symbol: 'CHF', label: 'Franco suizo' },
  MXN: { symbol: 'MX$', label: 'Peso mexicano' },
  ARS: { symbol: 'AR$', label: 'Peso argentino' },
  COP: { symbol: 'COL$', label: 'Peso colombiano' },
};

/**
 * Convierte texto escrito por el usuario a céntimos, sin pasar por coma flotante.
 * Acepta "12", "12,5", "12,50", "1.234,56", "1.234" (miles) y "12.50".
 * Devuelve null si no es una cantidad válida.
 */
export function parseCents(input: string, allowNegative = false): number | null {
  let s = input.trim().replace(/\s/g, '');
  let sign = 1;
  if (s.startsWith('-')) {
    if (!allowNegative) return null;
    sign = -1;
    s = s.slice(1);
  }
  if (!s) return null;

  let whole: string;
  let frac = '';
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/))) {
    whole = m[1].replace(/\./g, '');
    frac = m[2] ?? '';
  } else if ((m = s.match(/^(\d+)\.(\d{1,2})$/))) {
    whole = m[1];
    frac = m[2];
  } else {
    return null;
  }
  const cents = Number(whole) * 100 + Number(frac.padEnd(2, '0') || '0');
  if (!Number.isSafeInteger(cents) || cents > MAX_CENTS) return null;
  return cents === 0 ? 0 : sign * cents;
}

function group(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/** 123456 -> "1.234,56" */
export function formatNumber(cents: number): string {
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${cents < 0 ? '-' : ''}${group(whole)},${frac}`;
}

export function formatMoney(cents: number, currency: string, signed = false): string {
  const sym = CURRENCIES[currency]?.symbol ?? currency;
  const plus = signed && cents > 0 ? '+' : '';
  return `${plus}${formatNumber(cents)} ${sym}`;
}

/** Valor editable para precargar un formulario. */
export function centsToInput(cents: number): string {
  const abs = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}
