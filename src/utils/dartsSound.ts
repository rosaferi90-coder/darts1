import * as Speech from 'expo-speech';
import { getBustBeepWavUri, getCheckoutChimeWavUri } from './toneGenerator';

export type DartsSoundEvent = 'bust' | 'checkout' | 'win';

export type TonePlayer = (uri: string, event: DartsSoundEvent) => Promise<void> | void;

let customTonePlayer: TonePlayer | null = null;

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

async function playDefaultWebTone(uri: string) {
  const AudioCtor = (globalThis as unknown as { Audio?: new (src?: string) => { play: () => Promise<void> | void } }).Audio;
  if (!AudioCtor) return;
  try {
    const audio = new AudioCtor(uri);
    await audio.play();
  } catch {
    // Natív környezetben a customTonePlayer végzi a lejátszást
  }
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
  } else {
    await playDefaultWebTone(uri);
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
