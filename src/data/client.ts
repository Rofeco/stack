/** Conexión del almacén JSON con el almacenamiento privado de la app en Android. */
import { File, Paths } from 'expo-file-system';
import { BAK, JsonStore, MAIN, TMP, type FileIO } from './store';

const file = (name: string) => new File(Paths.document, name);

export const io: FileIO = {
  exists: async (name) => file(name).exists,
  read: (name) => file(name).text(),
  write: async (name, text) => {
    const f = file(name);
    if (f.exists) f.delete();
    f.create();
    f.write(text);
  },
  move: async (from, to) => {
    await file(from).move(file(to));
  },
  remove: async (name) => {
    file(name).delete();
  },
};

let instance: Promise<JsonStore> | null = null;

export function getDb(): Promise<JsonStore> {
  instance ??= JsonStore.open(io).catch((e) => {
    instance = null;
    throw e;
  });
  return instance;
}

/**
 * Salida de emergencia cuando ningún archivo se puede leer: aparta los dañados
 * (no los borra) y deja la app lista para empezar o importar una copia.
 */
export async function resetCorruptData() {
  const stamp = Date.now();
  for (const name of [MAIN, TMP, BAK])
    if (await io.exists(name)) await io.move(name, `${name}.danado-${stamp}`);
  instance = null;
}
