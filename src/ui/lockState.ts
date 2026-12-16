/** Estado de bloqueo compartido: lo leen también los modales, que viven en ventanas aparte. */
import { useSyncExternalStore } from 'react';

let locked = true;
const listeners = new Set<() => void>();

export function setLocked(v: boolean) {
  if (v === locked) return;
  locked = v;
  listeners.forEach((l) => l());
}

export const isLocked = () => locked;

export function useLocked() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    isLocked,
    isLocked,
  );
}
