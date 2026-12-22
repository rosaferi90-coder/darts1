import * as Speech from 'expo-speech';

export type SoundEvent = 'dart' | 'triple' | 'bust' | 'checkout' | 'win' | 'loss' | string;

export interface SoundFeedbackMeta {
  playerName?: string;
  scoreText?: string;
}

export interface SoundDebugResult {
  ok: boolean;
  status: string;
  error?: string;
  detail?: string;
  toneOk: boolean;
  toneError?: string;
  ttsStarted: boolean;
  availableVoices: string[];
}

class DartsSoundEngine {
  private muted = false;
  private lastAt: Record<string, number> = {};
  private lastStatus = 'idle';

  setMuted(muted: boolean) { this.muted = muted; }
  getStatus() { return this.lastStatus; }

  async play(event: SoundEvent): Promise<SoundDebugResult> {
    if (this.muted) {
      return { ok: true, status: 'muted', toneOk: true, ttsStarted: false, availableVoices: [] };
    }
    const now = Date.now();
    if (now - (this.lastAt[event] ?? 0) < 70) {
      return { ok: true, status: 'throttled', toneOk: true, ttsStarted: false, availableVoices: [] };
    }
    this.lastAt[event] = now;
    try {
      this.lastStatus = `ok:${event}`;
      return { ok: true, status: this.lastStatus, toneOk: true, ttsStarted: false, availableVoices: [] };
    } catch (e) {
      const msg = String(e);
      this.lastStatus = `err:${event}`;
      return { ok: false, status: this.lastStatus, error: msg, detail: msg, toneOk: false, toneError: msg, ttsStarted: false, availableVoices: [] };
    }
  }
}

export const dartsSound = new DartsSoundEngine();

export async function getHungarianVoices(): Promise<string[]> {
  try {
    const voices = await Speech.getAvailableVoicesAsync();
    return voices.filter((v) => v.language?.toLowerCase().startsWith('hu')).map((v) => v.name || v.identifier);
  } catch {
    return [];
  }
}

export async function speakHungarian(text: string): Promise<SoundDebugResult> {
  const voices = await getHungarianVoices();
  try {
    Speech.stop();
    Speech.speak(text, { language: 'hu-HU', rate: 1.0 });
    return { ok: true, status: 'spoken', toneOk: true, ttsStarted: true, availableVoices: voices };
  } catch (e) {
    const msg = String(e);
    return { ok: false, status: 'speech-error', error: msg, detail: msg, toneOk: false, ttsStarted: false, availableVoices: voices };
  }
}

export async function playDartsFeedback(event: SoundEvent, meta?: SoundFeedbackMeta): Promise<SoundDebugResult> {
  const voices = await getHungarianVoices();
  const base = await dartsSound.play(event);
  let ttsStarted = false;
  let error = base.error;

  const phrase =
    meta?.scoreText
      ? `${meta.playerName ? `${meta.playerName}: ` : ''}${meta.scoreText}`
      : event === 'bust'
        ? 'Besokalltál'
        : event === 'checkout'
          ? 'Kiszálló'
          : event === 'win'
            ? 'Győzelem'
            : event === 'loss'
              ? 'Vereség'
              : '';

  if (phrase && !dartsSound['muted']) {
    try {
      Speech.stop();
      Speech.speak(phrase, { language: 'hu-HU', rate: 1.0 });
      ttsStarted = true;
    } catch (e) {
      error = String(e);
    }
  }

  return {
    ...base,
    ok: base.ok && !error,
    error,
    detail: error ?? base.detail,
    ttsStarted,
    availableVoices: voices,
  };
}
