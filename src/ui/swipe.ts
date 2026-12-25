/**
 * El deslizamiento entre pestañas se pausa mientras el dedo está sobre un control
 * que usa el gesto horizontal (gráficos arrastrables, filas con scroll lateral).
 */
import { useSyncExternalStore } from 'react';

let enabled = true;
const listeners = new Set<() => void>();

function set(v: boolean) {
  if (v === enabled) return;
  enabled = v;
  listeners.forEach((l) => l());
}

export function useSwipeEnabled() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => enabled,
    () => enabled,
  );
}

/** Bloqueo explícito (arrastrar una cuenta): ni cambia de pantalla ni hace scroll. */
let dragging = false;
const dragListeners = new Set<() => void>();
export function setDragging(v: boolean) {
  if (v === dragging) return;
  dragging = v;
  dragListeners.forEach((l) => l());
  set(!v);
}
export function useDragging() {
  return useSyncExternalStore(
    (l) => {
      dragListeners.add(l);
      return () => dragListeners.delete(l);
    },
    () => dragging,
    () => dragging,
  );
}

/** Props para la vista que necesita quedarse con el gesto horizontal. */
export const ownsHorizontalDrag = {
  onTouchStart: () => set(false),
  onTouchEnd: () => set(true),
  onTouchCancel: () => set(true),
};
