import type { FlowType } from '../domain/types';

export const DEFAULT_CATEGORIES: [string, FlowType, string, string][] = [
  ['Alimentación', 'expense', 'food-apple', '#FF9F43'],
  ['Transporte', 'expense', 'bus', '#3DA5FF'],
  ['Ocio', 'expense', 'gamepad-variant', '#E84DFF'],
  ['Compras', 'expense', 'shopping', '#FF5C8A'],
  ['Tecnología', 'expense', 'laptop', '#22D3EE'],
  ['Suscripciones', 'expense', 'autorenew', '#8B3DFF'],
  ['Estudios', 'expense', 'school', '#FACC15'],
  ['Salud', 'expense', 'heart-pulse', '#F87171'],
  ['Otros', 'expense', 'dots-horizontal-circle', '#9CA3AF'],
  ['Trabajo', 'income', 'briefcase', '#34D399'],
  ['Paga', 'income', 'cash-multiple', '#A3E635'],
  ['Regalos', 'income', 'gift', '#F472B6'],
  ['Ventas', 'income', 'tag', '#38BDF8'],
  ['Inversiones', 'income', 'trending-up', '#C084FC'],
  ['Otros', 'income', 'dots-horizontal-circle', '#9CA3AF'],
];
