import * as Speech from 'expo-speech';
import * as FileSystem from 'expo-file-system/legacy';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { getBustBeepWavUri, getCheckoutChimeWavUri } from './toneGenerator';

export type DartsSoundEvent = 'bust' | 'checkout' | 'win';
export type TonePlayer = (uri: string, event: DartsSoundEvent) => Promise<void> | void;

export interface SoundDebugResult {
  toneOk: boolean;
  toneError?: string;
  wavPath?: string;
  ttsStarted: boolean;
  ttsError?: string;
  availableVoices?: string[];
}

let customTonePlayer: TonePlayer | null = null;
let audioModeReady = false;

export function setDartsTonePlayer(player: TonePlayer | null) {
  customTonePlayer = player;
}

export async function getHungarianVoices(): Promise<string[]> {
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    return voices
      .filter((v) => v.language?.toLowerCase().startsWith('hu'))
      .map((v) => `${v.name} (${v.language})`);
  } catch {
    return [];
  }
}

export function speakHungarian(text: string): { ok: boolean; error?: string } {
  try {
    Speech.stop();
    Speech.speak(text, {
      language: 'hu-HU',
      rate: 1.0,
      pitch: 1.0,
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function ensureNativeAudioMode() {
  if (audioModeReady) return;
  await setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: false,
  });
  audioModeReady = true;
}

async function writeWavToCache(dataUri: string, fileName: string): Promise<string> {
  const base64 = dataUri.includes(',') ? dataUri.split(',')[1] : dataUri;
  const dir = FileSystem.cacheDirectory;
  if (!dir) {
    throw new Error('cacheDirectory nem elérhető');
  }
  const fileUri = `${dir}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return fileUri;
}

async function playNativeToneFromUri(uri: string, fileName: string): Promise<string> {
  await ensureNativeAudioMode();
  const fileUri = await writeWavToCache(uri, fileName);
  const player = createAudioPlayer({ uri: fileUri });

  try {
    player.play();
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        try {
          player.remove();
        } catch {}
        resolve();
      }, 1200);

      const sub = player.addListener('playbackStatusUpdate', (status) => {
        if (status.didJustFinish) {
          clearTimeout(timer);
          sub.remove();
          try {
            player.remove();
          } catch {}
          resolve();
        }
      });
    });
    return fileUri;
  } catch (err) {
    try {
      player.remove();
    } catch {}
    throw err;
  }
}

async function playDefaultWebTone(uri: string): Promise<void> {
  const AudioCtor = (
    globalThis as unknown as {
      Audio?: new (src?: string) => { play: () => Promise<void> | void };
    }
  ).Audio;
  if (!AudioCtor) {
    throw new Error('Web Audio API nem elérhető');
  }
  const audio = new AudioCtor(uri);
  await audio.play();
}

export async function playDartsFeedback(
  event: DartsSoundEvent,
  options?: { playerName?: string; scoreText?: string }
): Promise<SoundDebugResult> {
  const namePrefix = options?.playerName ? `${options.playerName}, ` : '';
  const isBust = event === 'bust';
  const uri = isBust ? getBustBeepWavUri() : getCheckoutChimeWavUri();
  const fileName = isBust ? 'darts-bust.wav' : 'darts-chime.wav';

  let toneOk = false;
  let toneError: string | undefined;
  let wavPath: string | undefined;

  try {
    if (customTonePlayer) {
      await customTonePlayer(uri, event);
    } else if (typeof document !== 'undefined') {
      await playDefaultWebTone(uri);
    } else {
      wavPath = await playNativeToneFromUri(uri, fileName);
    }
    toneOk = true;
  } catch (err) {
    toneError = err instanceof Error ? err.message : String(err);
  }

  const phrase = isBust
    ? `${namePrefix}besokallt${options?.scoreText ? `, ${options.scoreText}` : ''}`
    : event === 'checkout'
      ? `${namePrefix}kiszállt`
      : `${namePrefix}nyert`;

  const tts = speakHungarian(phrase);
  const availableVoices = await getHungarianVoices();

  return {
    toneOk,
    toneError,
    wavPath,
    ttsStarted: tts.ok,
    ttsError: tts.error,
    availableVoices,
  };
}
