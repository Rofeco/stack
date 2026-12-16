import type { AccountType, Frequency, Snapshot } from '../domain/types';
import { accountBalances } from '../domain/finance';
import type { Option } from './kit';

export const ACCOUNT_TYPES: { value: AccountType; label: string; icon: string }[] = [
  { value: 'bank', label: 'Cuenta bancaria', icon: 'bank' },
  { value: 'savings', label: 'Cuenta de ahorro', icon: 'piggy-bank' },
  { value: 'cash', label: 'Efectivo', icon: 'cash' },
  { value: 'other', label: 'Otra', icon: 'wallet' },
];

export const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: 'once', label: 'Una sola vez' },
  { value: 'daily', label: 'Diariamente' },
  { value: 'weekly', label: 'Semanalmente' },
  { value: 'monthly', label: 'Mensualmente' },
  { value: 'yearly', label: 'Anualmente' },
];

export const ACCOUNT_ICONS = ['bank', 'credit-card-outline', 'piggy-bank', 'cash', 'wallet', 'safe', 'chart-line', 'cellphone', 'briefcase', 'diamond-stone'];
export const GOAL_ICONS = ['target', 'airplane', 'car', 'motorbike', 'home', 'laptop', 'cellphone', 'school', 'gamepad-variant', 'camera', 'gift', 'umbrella-beach'];
export const CATEGORY_ICONS = ['food-apple', 'bus', 'gamepad-variant', 'shopping', 'laptop', 'autorenew', 'school', 'heart-pulse', 'briefcase', 'cash-multiple', 'gift', 'tag', 'trending-up', 'home', 'paw', 'dumbbell', 'coffee', 'music', 'airplane', 'dots-horizontal-circle'];

export function accountOptions(s: Snapshot, fmt: (c: number) => string): Option<number>[] {
  const b = accountBalances(s);
  return s.accounts
    .filter((a) => !a.archived)
    .map((a) => ({ value: a.id, label: a.name, icon: a.icon, color: a.color, detail: fmt(b.get(a.id) ?? 0) }));
}

export function categoryOptions(s: Snapshot, kind: 'income' | 'expense', keep?: number | null): Option<number>[] {
  return s.categories
    .filter((c) => c.kind === kind && (!c.archived || c.id === keep))
    .map((c) => ({ value: c.id, label: c.name, icon: c.icon, color: c.color }));
}
