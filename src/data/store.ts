/**
 * Almacén de Buck Me: toda la información vive en un único archivo JSON.
 *
 * Escritura segura. En cada guardado:
 *   1. Se escribe el nuevo contenido en `stack-data.tmp.json`.
 *   2. Se vuelve a leer y se verifica (checksum + reglas de integridad).
 *   3. El archivo actual pasa a ser `stack-data.bak.json`.
 *   4. El temporal se renombra a `stack-data.json`.
 * Se corte donde se corte, en disco queda al menos una versión completa y válida.
 * Al abrir, se elige la versión válida más reciente.
 */
import { DEFAULT_CATEGORIES } from './defaults';
import { DEFAULT_SETTINGS, validateSnapshot } from './validate';
import type { Snapshot } from '../domain/types';

/** Acceso mínimo a archivos. En la app lo implementa expo-file-system. */
export interface FileIO {
  exists(name: string): Promise<boolean>;
  read(name: string): Promise<string>;
  write(name: string, text: string): Promise<void>;
  /** Renombra. El destino no existe en el momento de llamar. */
  move(from: string, to: string): Promise<void>;
  remove(name: string): Promise<void>;
}

export const MAIN = 'stack-data.json';
export const TMP = 'stack-data.tmp.json';
export const BAK = 'stack-data.bak.json';

/** Hay archivos de datos, pero ninguno se puede leer. Nunca se arranca "en blanco" encima. */
export class CorruptDataError extends Error {}

function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

function encode(seq: number, data: Snapshot): string {
  return JSON.stringify({ format: 'stack-data', version: 1, seq, checksum: checksum(JSON.stringify(data)), data });
}

function decode(text: string): { seq: number; data: Snapshot } {
  const f = JSON.parse(text);
  if (f?.format !== 'stack-data' || f?.version !== 1 || !Number.isSafeInteger(f?.seq)) throw new Error('formato');
  if (checksum(JSON.stringify(f.data)) !== f.checksum) throw new Error('checksum');
  return { seq: f.seq, data: validateSnapshot(f.data) };
}

export function emptySnapshot(): Snapshot {
  return {
    accounts: [], transactions: [], goals: [], contributions: [], scheduled: [], budgets: [], plans: [], plan_items: [],
    categories: DEFAULT_CATEGORIES.map(([name, kind, icon, color], i) => ({ id: i + 1, name, kind, icon, color, archived: 0 })),
    settings: { ...DEFAULT_SETTINGS },
  };
}

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export class JsonStore {
  private tail: Promise<unknown> = Promise.resolve();

  private constructor(
    private io: FileIO,
    private data: Snapshot,
    private seq: number,
    private mainValid: boolean,
  ) {}

  static async open(io: FileIO): Promise<JsonStore> {
    const found: { name: string; seq: number; data: Snapshot }[] = [];
    let anyFile = false;
    for (const name of [MAIN, TMP, BAK]) {
      if (!(await io.exists(name))) continue;
      anyFile = true;
      // Un fallo de lectura se propaga: no es lo mismo que un archivo corrupto.
      const text = await io.read(name);
      try {
        found.push({ name, ...decode(text) });
      } catch {
        /* versión incompleta o dañada: se ignora */
      }
    }
    if (found.length === 0) {
      // Solo un temporal a medias = se cortó el primerísimo guardado. No había nada que perder.
      const onlyTmp = anyFile && !(await io.exists(MAIN)) && !(await io.exists(BAK));
      if (anyFile && !onlyTmp) throw new CorruptDataError('El archivo de datos está dañado y no hay una versión anterior válida.');
      return new JsonStore(io, emptySnapshot(), 0, false);
    }
    found.sort((a, b) => b.seq - a.seq);
    const best = found[0];
    let mainValid = found.some((f) => f.name === MAIN);
    if (best.name === TMP) {
      // El guardado anterior se cortó justo antes del último paso: se termina ahora.
      await rotate(io, mainValid);
      mainValid = true;
    }
    return new JsonStore(io, best.data, best.seq, mainValid);
  }

  snapshot(): Snapshot {
    return clone(this.data);
  }

  /**
   * Aplica `fn` sobre un borrador. Todo o nada: si `fn` lanza, si el resultado no es
   * coherente o si falla el guardado, el estado anterior se mantiene.
   */
  tx<T>(fn: (draft: Snapshot) => T): Promise<T> {
    const run = async () => {
      const draft = clone(this.data);
      const out = fn(draft);
      const next = validateSnapshot(draft);
      await this.persist(next);
      return out;
    };
    const p = this.tail.then(run, run);
    this.tail = p.catch(() => undefined);
    return p;
  }

  private async persist(next: Snapshot) {
    const seq = this.seq + 1;
    try {
      await this.io.write(TMP, encode(seq, next));
      decode(await this.io.read(TMP));
      await rotate(this.io, this.mainValid);
    } catch (e) {
      // Que no quede un guardado "fallido" que reaparezca en el siguiente arranque.
      try {
        if (await this.io.exists(TMP)) {
          if ((await this.io.exists(MAIN)) || (await this.io.exists(BAK))) await this.io.remove(TMP);
        }
        this.mainValid = (await this.io.exists(MAIN)) && this.mainValid;
      } catch {
        /* se resolverá al volver a abrir */
      }
      throw e;
    }
    this.data = next;
    this.seq = seq;
    this.mainValid = true;
  }
}

async function rotate(io: FileIO, mainValid: boolean) {
  if (await io.exists(MAIN)) {
    if (mainValid) {
      if (await io.exists(BAK)) await io.remove(BAK);
      await io.move(MAIN, BAK);
    } else {
      // Un principal dañado nunca sustituye a la copia anterior buena.
      await io.remove(MAIN);
    }
  }
  await io.move(TMP, MAIN);
}
