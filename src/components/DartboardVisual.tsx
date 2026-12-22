import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

const SECTORS = [
  '20', '1', '18', '4', '13', '6', '10', '15', '2', '17',
  '3', '19', '7', '16', '8', '11', '14', '9', '12', '5',
];

interface DartboardVisualProps {
  lastHit?: string;
  remainingScore?: number;
}

export function DartboardVisual({ lastHit, remainingScore }: DartboardVisualProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Darts tábla (v0.6)</Text>
        <Text style={styles.meta}>
          {typeof remainingScore === 'number' ? `Hátra: ${remainingScore}` : 'Készenlét'}
          {lastHit ? ` • Utolsó: ${lastHit}` : ''}
        </Text>
      </View>

      <View style={styles.board}>
        <View style={styles.ringOuter}>
          <View style={styles.ringDouble}>
            <View style={styles.ringSingle}>
              <View style={styles.ringTreble}>
                <View style={styles.bullOuter}>
                  <View style={styles.bullInner}>
                    <Text style={styles.bullText}>50</Text>
                  </View>
                </View>
              </View>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.sectorsRow}>
        {SECTORS.map((s) => (
          <View key={s} style={styles.sectorChip}>
            <Text style={styles.sectorText}>{s}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#111827',
    borderRadius: 12,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: '#1f2937',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { color: '#f9fafb', fontWeight: '700', fontSize: 14 },
  meta: { color: '#9ca3af', fontSize: 12 },
  board: { alignItems: 'center', justifyContent: 'center', paddingVertical: 6 },
  ringOuter: {
    width: 176,
    height: 176,
    borderRadius: 88,
    backgroundColor: '#0b0f17',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#374151',
  },
  ringDouble: {
    width: 152,
    height: 152,
    borderRadius: 76,
    backgroundColor: '#991b1b',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringSingle: {
    width: 126,
    height: 126,
    borderRadius: 63,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringTreble: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#15803d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bullOuter: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#166534',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bullInner: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#dc2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bullText: { color: '#fff', fontWeight: '700', fontSize: 11 },
  sectorsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, justifyContent: 'center' },
  sectorChip: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    backgroundColor: '#1f2937',
  },
  sectorText: { color: '#e5e7eb', fontSize: 11, fontWeight: '600' },
});
