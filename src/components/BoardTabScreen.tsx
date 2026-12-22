import React from 'react';
import { ScrollView, View, Text, StyleSheet } from 'react-native';
import { DartboardVisual } from './DartboardVisual';

interface BoardTabScreenProps {
  lastHit?: string;
  remainingScore?: number;
}

export function BoardTabScreen({ lastHit, remainingScore = 501 }: BoardTabScreenProps) {
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.heading}>Tábla nézet</Text>
      <Text style={styles.sub}>Külön fül a vizuális szektor- és kiszálló-követéshez.</Text>
      <DartboardVisual lastHit={lastHit} remainingScore={remainingScore} />
      <View style={styles.noteBox}>
        <Text style={styles.noteTitle}>Gyors infó</Text>
        <Text style={styles.noteText}>
          A fő fülön marad a pontszámolás és a hangjelzés; itt csak a tábla jelenik meg.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: 14, gap: 12 },
  heading: { color: '#f9fafb', fontSize: 18, fontWeight: '700' },
  sub: { color: '#9ca3af', fontSize: 13 },
  noteBox: {
    backgroundColor: '#111827',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1f2937',
    gap: 4,
  },
  noteTitle: { color: '#e5e7eb', fontWeight: '700', fontSize: 13 },
  noteText: { color: '#9ca3af', fontSize: 12 },
});
