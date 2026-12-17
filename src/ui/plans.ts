/** Textos, iconos y colores de los planes de gasto. */
import type { PlanKind, PlanStatus } from '../domain/types';
import { C } from './theme';

export const PLAN_KINDS: { value: PlanKind; label: string; icon: string; color: string }[] = [
  { value: 'trip', label: 'Viaje', icon: 'airplane', color: '#3DA5FF' },
  { value: 'vacation', label: 'Vacaciones', icon: 'umbrella-beach', color: '#22D3EE' },
  { value: 'event', label: 'Evento', icon: 'ticket', color: '#E84DFF' },
  { value: 'purchase', label: 'Compra importante', icon: 'shopping', color: '#FF9F43' },
  { value: 'christmas', label: 'Navidad', icon: 'pine-tree', color: '#2EE59D' },
  { value: 'celebration', label: 'Celebración', icon: 'party-popper', color: '#FF5C8A' },
  { value: 'other', label: 'Otro', icon: 'star-outline', color: '#8B3DFF' },
];

export const kindOf = (k: PlanKind) => PLAN_KINDS.find((x) => x.value === k)!;

export const STATUS: Record<PlanStatus, { label: string; color: string }> = {
  upcoming: { label: 'Próximo', color: '#3DA5FF' },
  active: { label: 'En curso', color: C.green },
  done: { label: 'Finalizado', color: C.dim },
  archived: { label: 'Archivado', color: C.faint },
};
