/** Entrada/salida de archivos para copias de seguridad y CSV. */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { UserError } from '../data/repo';

export async function shareText(name: string, content: string, mimeType: string) {
  if (!(await Sharing.isAvailableAsync())) throw new UserError('Este dispositivo no permite compartir archivos.');
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(content);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
}

/** Devuelve el contenido del archivo elegido, o null si se cancela. */
export async function pickText(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
  if (res.canceled) return null;
  return new File(res.assets[0].uri).text();
}
