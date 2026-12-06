// Her profile photo: kept on this device only (a copy in the app's documents, or a data: URI on the web).
import AsyncStorage from '@react-native-async-storage/async-storage';

import { deleteKeptFile, keepImage } from '@/lib/labs';

const key = (clientId: string) => `hersignal.photo.${clientId}`;

export async function getProfilePhoto(clientId: string): Promise<string | null> {
  return AsyncStorage.getItem(key(clientId));
}

/** Saves a picked image as her photo, replacing (and deleting) any earlier one. */
export async function setProfilePhoto(clientId: string, pickedUri: string): Promise<string> {
  const old = await getProfilePhoto(clientId);
  const uri = await keepImage(pickedUri, `photo-${Date.now().toString(36)}`, 'profile-photo');
  await AsyncStorage.setItem(key(clientId), uri);
  if (old) deleteKeptFile(old);
  return uri;
}

export async function forgetProfilePhoto(clientId: string): Promise<void> {
  const old = await getProfilePhoto(clientId);
  if (old) deleteKeptFile(old);
  await AsyncStorage.removeItem(key(clientId));
}
