// Speech-to-text via expo-speech-recognition.
// - Web (Chrome, Safari): uses the browser's Web Speech API; no special build needed.
// - iOS / Android: needs a development build (npx expo run:ios|android). Expo Go does not include
//   the native module, so `available` is false there and the screen falls back to typing.
type SpeechModule = typeof import('expo-speech-recognition').ExpoSpeechRecognitionModule;

let mod: SpeechModule | null = null;
try {
  // requireNativeModule throws in Expo Go; catch so the rest of the app keeps working.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  mod = require('expo-speech-recognition').ExpoSpeechRecognitionModule as SpeechModule;
} catch {
  mod = null;
}

export function speechAvailable(): boolean {
  try {
    return !!mod && mod.isRecognitionAvailable();
  } catch {
    return false;
  }
}

export interface SpeechHandlers {
  onText: (text: string, isFinal: boolean) => void;
  onEnd: () => void;
  onError: (message: string) => void;
}

/** Starts listening; returns a function that stops (results already spoken still arrive). */
export async function startListening(h: SpeechHandlers): Promise<() => void> {
  if (!mod) throw new Error('Speech is not available here. You can type instead.');
  const perm = await mod.requestPermissionsAsync();
  if (!perm.granted) throw new Error('Microphone permission was not given. You can type instead.');
  const subs = [
    mod.addListener('result', (e) => h.onText(e.results[0]?.transcript ?? '', e.isFinal)),
    // Listeners stay until 'end' so the last result after stop() still arrives.
    mod.addListener('end', () => {
      subs.forEach((s) => s.remove());
      h.onEnd();
    }),
    mod.addListener('error', (e) => {
      if (e.error !== 'aborted' && e.error !== 'no-speech') h.onError("We couldn't hear that clearly. Please try again or type.");
    }),
  ];
  mod.start({ lang: 'en-US', interimResults: true, continuous: true, addsPunctuation: true });
  return () => mod?.stop();
}
