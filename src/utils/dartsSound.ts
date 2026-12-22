import * as Speech from 'expo-speech';

export type DartsSoundEvent = 'bust' | 'checkout' | 'win';

export function speakHungarian(text: string) {
  Speech.stop();
  Speech.speak(text, {
    language: 'hu-HU',
    rate: 1.0,
    pitch: 1.0,
  });
}

// Ha helyi hangfájlokat használsz, itt kösd be őket a lejátszóddal:
// - 'bust'     -> rövid csippanás (pl. 600–800 Hz, 120 ms)
// - 'checkout' / 'win' -> csengés (pl. két-három felmenő hang)
export async function playDartsFeedback(
  event: DartsSoundEvent,
  options?: { playerName?: string; scoreText?: string }
) {
  const namePrefix = options?.playerName ? `${options.playerName}, ` : '';

  if (event === 'bust') {
    // 1) Itt indítsd a csippanás hangot
    speakHungarian(`${namePrefix}besokallt${options?.scoreText ? `, ${options.scoreText}` : ''}`);
    return;
  }

  if (event === 'checkout') {
    // 2) Itt indítsd a csengést
    speakHungarian(`${namePrefix}kiszállt`);
    return;
  }

  // win
  // 3) Itt indítsd a győzelmi csengést
  speakHungarian(`${namePrefix}nyert`);
}
