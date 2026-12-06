// "Add my lab results": pick a PDF or photo and keep it on this device. Demo only: nothing is uploaded and
// nothing is read from the file; lab values come only from what she types.
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

export interface LabFile {
  name: string;
  /** Where the copy lives on the device (on the web: a temporary browser URL, gone after reload). */
  uri: string;
}

export async function pickLabFile(): Promise<LabFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  if (Platform.OS === 'web') return { name: asset.name, uri: asset.uri };
  const dir = new Directory(Paths.document, 'lab-files');
  dir.create({ idempotent: true, intermediates: true });
  const safe = asset.name.replace(/[^\w.\- ]+/g, '_');
  const dest = new File(dir, `${Date.now()}-${safe}`);
  new File(asset.uri).copy(dest);
  return { name: asset.name, uri: dest.uri };
}
