/** Puente con el módulo Android propio (widgets, avisos locales, privacidad). */
import { requireOptionalNativeModule } from 'expo';

interface BuckMeNative {
  sync(): Promise<void>;
  notificationsAllowed(): Promise<boolean>;
  openSettings(kind: 'notifications' | 'security'): Promise<void>;
  setLockEnabled(enabled: boolean): Promise<void>;
  uncover(): Promise<void>;
}

export const native = requireOptionalNativeModule<BuckMeNative>('BuckMeNative');

/** Los widgets y los avisos leen el JSON ya guardado; esto solo les dice que lo relean. */
export function syncNative() {
  native?.sync().catch((e) => console.warn('sync', e));
}
