import * as Speech from 'expo-speech';
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { getBustBeepWavUri, getCheckoutChimeWavUri } from './toneGenerator';

export type DartsSoundEvent = 'bust' | 'checkout' | 'win';

export type TonePlayer = (uri: string, event: DartsSoundEvent) => Promise<void> | void;

let customTonePlayer: TonePlayer | null = null;
let audioModeReady = false;

export function setDartsTonePlayer(player: TonePlayer | null) {
  customTonePlayer = player;
}

export function speakHungarian(text: string) {
  Speech.stop();
  Speech.speak(text, {
    language: 'hu-HU',
    rate: 1.0,
    pitch: 1.0,
  });
}

async function ensureNativeAudioMode() {
  if (audioModeReady) return;
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
    });
    audioModeReady = true;
  } catch {
    // Ha nem támogatott az adott környezetben, továbbmegyünk
  }
}

async function playNativeTone(uri: string) {
  await ensureNativeAudioMode();
  const player = createAudioPlayer({ uri });
  try {
    player.play();
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        try {
          player.remove();
        } catch {}
        resolve();
      }, 900);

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
  } catch {
    try {
      player.remove();
    } catch {}
  }
}

async function playDefaultWebTone(uri: string) {
  const AudioCtor = (
    globalThis as unknown as {
      Audio?: new (src?: string) => { play: () => Promise<void> | void };
    }
  ).Audio;
  if (!AudioCtor) return;
  try {
    const audio = new AudioCtor(uri);
    await audio.play();
  } catch {}
}

export async function playDartsFeedback(
  event: DartsSoundEvent,
  options?: { playerName?: string; scoreText?: string }
) {
  const namePrefix = options?.playerName ? `${options.playerName}, ` : '';
  const isBust = event === 'bust';
  const uri = isBust ? getBustBeepWavUri() : getCheckoutChimeWavUri();

  if (customTonePlayer) {
    await customTonePlayer(uri, event);
  } else if (typeof document !== 'undefined') {
    await playDefaultWebTone(uri);
  } else {
    await playNativeTone(uri);
  }

  if (isBust) {
    speakHungarian(`${namePrefix}besokallt${options?.scoreText ? `, ${options.scoreText}` : ''}`);
    return;
  }

  if (event === 'checkout') {
    speakHungarian(`${namePrefix}kiszállt`);
    return;
  }

  speakHungarian(`${namePrefix}nyert`);
}
