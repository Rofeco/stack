/**
 * Efectos de sonido. Cinco archivos cortos incluidos en la app, sin Internet.
 *  - Los botones suenan al pulsarlos («tap»).
 *  - Guardar, crear y eliminar suenan cuando la operación SE HA GUARDADO, no al pulsar:
 *    `press` anota la intención y `done` (que llama el almacén tras guardar) la reproduce.
 *  - Nada suena al refrescar datos solo: únicamente reaccionan a acciones del usuario.
 *  - Hay un mínimo entre sonidos y uno nuevo corta al anterior, así que nunca se amontonan.
 */
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

export type Sfx = 'tap' | 'nav' | 'confirm' | 'save' | 'delete';

const SOURCES: Record<Sfx, number> = {
  tap: require('../../assets/sounds/tap.wav'),
  nav: require('../../assets/sounds/nav.wav'),
  confirm: require('../../assets/sounds/confirm.wav'),
  save: require('../../assets/sounds/save.wav'),
  delete: require('../../assets/sounds/delete.wav'),
};

const MIN_GAP_MS = 70;
const INTENT_MS = 4000;

let enabled = true;
let volume = 0.6;
let last = 0;
let current: AudioPlayer | null = null;
let intent: { kind: Sfx; at: number } | null = null;
const players: Partial<Record<Sfx, AudioPlayer>> = {};
let ready = false;

/** Ajustes del usuario. Se llama cada vez que cambian. */
export function configureSfx(on: boolean, volumePercent: number) {
  enabled = on;
  volume = Math.max(0, Math.min(100, volumePercent)) / 100;
  if (on && !ready) preload();
}

function preload() {
  ready = true;
  try {
    // Mezclarse con la música del móvil y no pedir nada más: sin segundo plano ni micrófono.
    setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers', shouldPlayInBackground: false, shouldRouteThroughEarpiece: false }).catch(() => {});
    for (const k of Object.keys(SOURCES) as Sfx[]) players[k] = createAudioPlayer(SOURCES[k]);
  } catch (e) {
    console.warn('sfx', e);
  }
}

export function play(kind: Sfx, force = false) {
  if (!force && (!enabled || volume <= 0)) return;
  const now = Date.now();
  if (now - last < MIN_GAP_MS) return;
  last = now;
  try {
    if (!ready) preload();
    const p = players[kind];
    if (!p) return;
    if (current && current !== p) current.pause();
    p.volume = volume;
    p.seekTo(0);
    p.play();
    current = p;
    console.info('[sfx]', kind);
  } catch (e) {
    console.warn('sfx', e);
  }
}

/** Qué sonido corresponde a un botón, según lo que dice. */
export function kindFor(label: string): Sfx {
  if (/^(Eliminar|Borrar|Quitar|Vaciar|Archivar)/i.test(label)) return 'delete';
  if (/^(Crear|Confirmar|Reservar|Retirar|Programar|Marcar (cobrado|pagado|como realizado)|Guardar (movimiento|gasto|y añadir))/i.test(label)) return 'confirm';
  if (/^(Guardar|Aplicar|Importar|Desarchivar)/i.test(label)) return 'save';
  return 'tap';
}

/** Un botón se ha pulsado. Los que guardan esperan a que se guarde de verdad. */
export function press(kind: Sfx) {
  if (kind === 'tap' || kind === 'nav') {
    intent = null;
    play(kind);
  } else intent = { kind, at: Date.now() };
}

/** El almacén ha guardado un cambio hecho por el usuario. */
export function done() {
  const i = intent;
  intent = null;
  play(i && Date.now() - i.at < INTENT_MS ? i.kind : 'tap');
}
