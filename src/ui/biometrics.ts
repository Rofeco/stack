/** Autenticación con la biometría de Android. La app nunca ve huellas ni rostros. */
import * as LA from 'expo-local-authentication';

export type AuthResult = 'ok' | 'unavailable' | 'not-enrolled' | 'lockout' | 'failed';

let running = false;
export const authRunning = () => running;

export async function authenticate(promptMessage: string): Promise<AuthResult> {
  if (running) return 'failed';
  running = true;
  try {
    if (!(await LA.hasHardwareAsync())) return 'unavailable';
    if (!(await LA.isEnrolledAsync())) return 'not-enrolled';
    const r = await LA.authenticateAsync({
      promptMessage, cancelLabel: 'Cancelar', disableDeviceFallback: true,
      biometricsSecurityLevel: 'weak', requireConfirmation: false,
    });
    if (r.success) return 'ok';
    if (r.error === 'lockout') return 'lockout';
    if (r.error === 'not_enrolled') return 'not-enrolled';
    if (r.error === 'not_available') return 'unavailable';
    return 'failed';
  } catch {
    return 'failed';
  } finally {
    running = false;
  }
}

export const AUTH_MESSAGES: Record<Exclude<AuthResult, 'ok'>, string> = {
  unavailable: 'Este dispositivo no ofrece desbloqueo biométrico compatible. Comprueba en los ajustes de Android (Seguridad) que puedes configurar huella o reconocimiento facial.',
  'not-enrolled': 'No tienes ninguna huella ni rostro configurados. Configúralos en los ajustes de Android (Seguridad) y vuelve a Buck Me.',
  lockout: 'Android ha bloqueado la biometría por demasiados intentos. Bloquea y desbloquea el móvil con tu PIN o patrón, o espera un poco, y vuelve a intentarlo.',
  failed: 'No se ha completado la autenticación.',
};
