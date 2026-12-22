// Rövid, külső fájl nélküli PCM WAV generátor (16-bit mono, 22050 Hz)
// Visszaad egy data:audio/wav;base64,... URI-t.

function encodeWavBase64(samples: Int16Array, sampleRate = 22050): string {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, samples[i], true);
  }

  const bytes = new Uint8Array(buffer);
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += chars[(triple >> 18) & 63];
    out += chars[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[triple & 63] : '=';
  }
  return `data:audio/wav;base64,${out}`;
}

function renderTone(notes: Array<{ freq: number; durationMs: number; gain?: number }>, sampleRate = 22050): string {
  const totalSamples = notes.reduce((acc, n) => acc + Math.floor((n.durationMs / 1000) * sampleRate), 0);
  const samples = new Int16Array(totalSamples);

  let cursor = 0;
  for (const n of notes) {
    const count = Math.floor((n.durationMs / 1000) * sampleRate);
    const gain = n.gain ?? 0.35;
    for (let i = 0; i < count; i++) {
      const t = i / sampleRate;
      const env = Math.min(1, i / (sampleRate * 0.01)) * Math.min(1, (count - i) / (sampleRate * 0.02));
      const val = Math.sin(2 * Math.PI * n.freq * t) * gain * env;
      samples[cursor + i] = Math.max(-32768, Math.min(32767, Math.floor(val * 32767)));
    }
    cursor += count;
  }
  return encodeWavBase64(samples, sampleRate);
}

// Besokallás: rövid, lefelé hajló csippanás
export function getBustBeepWavUri(): string {
  return renderTone([
    { freq: 720, durationMs: 90, gain: 0.35 },
    { freq: 480, durationMs: 120, gain: 0.3 },
  ]);
}

// Kiszállás / győzelem: fényes, felmenő csengés
export function getCheckoutChimeWavUri(): string {
  return renderTone([
    { freq: 880, durationMs: 110, gain: 0.3 },
    { freq: 1174.66, durationMs: 130, gain: 0.32 },
    { freq: 1567.98, durationMs: 260, gain: 0.35 },
  ]);
}
