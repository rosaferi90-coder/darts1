import React, { useState } from 'react';
import { View, TouchableOpacity, Text, StyleSheet } from 'react-native';
import {
  playDartsFeedback,
  speakHungarian,
  getHungarianVoices,
  SoundDebugResult,
} from '../utils/dartsSound';

export function SoundTestBar() {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string>('Még nem volt teszt');

  const runTest = async (type: 'bust' | 'checkout' | 'win' | 'tts') => {
    if (busy) return;
    setBusy(true);
    try {
      if (type === 'tts') {
        const res = await speakHungarian('Teszt: száznyolcvan, magyar hang rendben.');
        const voices = await getHungarianVoices();
        setStatus(
          `TTS ok=${res.ok} | hu hangok: ${voices.length ? voices.join(', ') : 'NINCS'}${
            res.error ? ` | hiba: ${res.error}` : ''
          }`
        );
        return;
      }

      const result: SoundDebugResult = await playDartsFeedback(type, {
        playerName: 'Teszt',
        scoreText: type === 'bust' ? 'túl sok' : undefined,
      });

      setStatus(
        `${type}: toneOk=${result.toneOk} | tts=${result.ttsStarted} | hu=${
          result.availableVoices?.length ?? 0
        }${result.toneError ? ` | toneErr: ${result.toneError}` : ''}`
      );
    } finally {
      setTimeout(() => setBusy(false), 600);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <TouchableOpacity
          style={[styles.btn, styles.bust]}
          onPress={() => runTest('bust')}
          disabled={busy}
        >
          <Text style={styles.text}>Csippanás</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.btn, styles.chime]}
          onPress={() => runTest('checkout')}
          disabled={busy}
        >
          <Text style={styles.text}>Csengés</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.btn, styles.win]}
          onPress={() => runTest('win')}
          disabled={busy}
        >
          <Text style={styles.text}>Nyert</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.btn, styles.tts]}
          onPress={() => runTest('tts')}
          disabled={busy}
        >
          <Text style={styles.text}>Csak TTS</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.status}>{status}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 8, gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  btn: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 8 },
  bust: { backgroundColor: '#991b1b' },
  chime: { backgroundColor: '#1d4ed8' },
  win: { backgroundColor: '#15803d' },
  tts: { backgroundColor: '#374151' },
  text: { color: '#fff', fontWeight: '600', fontSize: 13 },
  status: { color: '#e5e7eb', fontSize: 12 },
});

