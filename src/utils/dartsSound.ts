const SOUND_MUTE_KEY = 'darts_sound_muted_v1';
let __dartsMuted = false;
try { if (typeof window !== 'undefined' && window.localStorage) __dartsMuted = window.localStorage.getItem(SOUND_MUTE_KEY) === '1'; } catch {}
export function isDartsMuted(): boolean { return __dartsMuted; }
export function setDartsMuted(muted: boolean): boolean { __dartsMuted = Boolean(muted); try { if (typeof window !== 'undefined' && window.localStorage) window.localStorage.setItem(SOUND_MUTE_KEY, __dartsMuted ? '1' : '0'); } catch {} if (__dartsMuted && typeof window !== 'undefined' && 'speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch {} } return __dartsMuted; }
export function toggleDartsMuted(): boolean { return setDartsMuted(!__dartsMuted); }
import { Platform } from 'react-native';
import * as Speech from 'expo-speech';

export type SoundEvent = 'hit' | 'miss' | 'bust' | 'checkout' | 'win' | 'loss' | 'test';

export interface SoundDebugResult {
  ok: boolean;
  status: string;
  error?: string;
  toneOk?: boolean;
  toneError?: string;
  ttsStarted?: boolean;
  detail?: string;
  availableVoices?: string[];
}

async function playWebTone(event: SoundEvent): Promise<{ ok: boolean; error?: string; ctxState?: string }> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return { ok: true };
  }
  try {
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) {
      return { ok: false, error: 'AudioContext unavailable' };
    }
    const ctx: AudioContext = (window as any).__dartsAudioCtx ?? new AudioCtx();
    (window as any).__dartsAudioCtx = ctx;
    if (ctx.state === 'suspended') { await ctx.resume(); }

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const freqMap: Record<SoundEvent, number> = {
      hit: 740,
      checkout: 980,
      win: 1046,
      miss: 260,
      bust: 180,
      loss: 220,
      test: 660,
    };

    osc.type = event === 'bust' || event === 'loss' ? 'sawtooth' : 'sine';
    osc.frequency.setValueAtTime(freqMap[event] ?? 660, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.19);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

const ttsQueue: string[] = [];
let ttsDraining = false;
function drainTtsQueue() {
  if (ttsDraining || typeof window === 'undefined' || !window.speechSynthesis) return;
  const next = ttsQueue.shift();
  if (!next) return;
  ttsDraining = true;
  const synth = window.speechSynthesis;
  const utter = new SpeechSynthesisUtterance(next);
  utter.lang = 'hu-HU';
  utter.rate = 1.0;
  utter.onend = () => { ttsDraining = false; drainTtsQueue(); };
  utter.onerror = () => { ttsDraining = false; drainTtsQueue(); };
  synth.speak(utter);
}
function speakWebFallback(text: string): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.speechSynthesis) return false;
  ttsQueue.push(text.trim());
  drainTtsQueue();
  return true;
}

class DartsSoundEngine {
  private muted = false;
  private lastPlayAt = 0;
  private lastStatus = 'idle';

  setMuted(m: boolean) { setDartsMuted(m);
    this.muted = m;
  }

  getStatus() {
    return this.lastStatus;
  }

  async play(event: SoundEvent): Promise<SoundDebugResult> {
    if (this.muted || isDartsMuted()) {
      return { ok: true, status: 'muted', toneOk: true, ttsStarted: false };
    }
    const now = Date.now();
    if (event !== 'test' && now - this.lastPlayAt < 120) {
      return { ok: true, status: 'throttled', toneOk: true, ttsStarted: false };
    }
    this.lastPlayAt = now;

    const tone = await playWebTone(event);
    try {
      this.lastStatus = `ok:${event}`;
      return {
        ok: tone.ok,
        status: this.lastStatus,
        toneOk: tone.ok,
        toneError: tone.error,
        ttsStarted: false,
        detail: tone.error,
      };
    } catch (e) {
      const msg = String(e);
      this.lastStatus = `err:${event}`;
      return { ok: false, status: this.lastStatus, error: msg, toneOk: false, toneError: msg };
    }
  }
}

export const soundEngine = new DartsSoundEngine();

export async function listVoicesSafe(): Promise<string[]> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const v = window.speechSynthesis.getVoices?.() ?? [];
      if (v.length) return v.map((x) => `${x.name} (${x.lang})`);
    }
    const voices = await Speech.getAvailableVoicesAsync();
    return voices.map((v) => `${v.name} (${(v as any).language ?? (v as any).lang ?? ''})`);
  } catch {
    return [];
  }
}

export async function speakHungarian(text: string): Promise<SoundDebugResult> {
  try {
    if (Platform.OS === 'web') {
      const ok = speakWebFallback(text);
      return {
        ok,
        status: ok ? 'spoken-web' : 'speech-unavailable-web',
        toneOk: true,
        ttsStarted: ok,
        detail: ok ? undefined : 'speechSynthesis not available',
      };
    }
    Speech.stop();
    Speech.speak(text, { language: 'hu-HU', rate: 1.0 });
    return { ok: true, status: 'spoken', toneOk: true, ttsStarted: true };
  } catch (e) {
    const msg = String(e);
    return { ok: false, status: 'speech-error', error: msg, detail: msg };
  }
}

export async function playDartsFeedback(
  event: SoundEvent,
  meta?: { playerName?: string; scoreText?: string }
): Promise<SoundDebugResult> {
  const base = await soundEngine.play(event);
  let error = base.error ?? base.toneError;
  let ttsStarted = false;

  const phrase =
    meta?.scoreText ??
    (meta?.playerName ? `${meta.playerName}, ${event}` : event);

  try {
    if (Platform.OS === 'web') {
      ttsStarted = speakWebFallback(phrase);
    } else {
      Speech.stop();
      Speech.speak(phrase, { language: 'hu-HU', rate: 1.0 });
      ttsStarted = true;
    }
  } catch (e) {
    error = String(e);
  }

  return {
    ok: base.ok && !error,
    status: base.status,
    toneOk: base.toneOk,
    toneError: base.toneError,
    ttsStarted,
    error,
    detail: error ?? base.detail,
  };
}

export async function getHungarianVoices(): Promise<string[]> {
  const all = await listVoicesSafe();
  return all.filter((v) => /hu(-|_|$)|hungarian|magyar/i.test(v));
}



