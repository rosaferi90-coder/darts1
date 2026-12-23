import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

export type Stats2Range = '14d' | '30d' | '360d' | 'all';

export interface Stats2Dart {
  points?: number;
  label?: string;
  sector?: number; // 0, 1..20, 25
  multiplier?: 0 | 1 | 2 | 3; // 0 = miss/0, 1 = S, 2 = D, 3 = T
}

export interface Stats2Turn {
  timestamp: number;
  playerIndex?: number;
  darts?: Stats2Dart[];
}

interface SectorCounts {
  single: number;
  double: number;
  triple: number;
}

interface Props {
  history: Stats2Turn[];
  playerNames: string[];
}

const RANGE_OPTIONS: { key: Stats2Range; label: string; days: number | null }[] = [
  { key: '14d', label: '14 nap', days: 14 },
  { key: '30d', label: '30 nap', days: 30 },
  { key: '360d', label: '360 nap', days: 360 },
  { key: 'all', label: 'Összes', days: null },
];

const SECTORS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25] as const;

function parseDart(d: Stats2Dart): { sector: number; mult: 0 | 1 | 2 | 3; isDbull: boolean } {
  if (typeof d.sector === 'number' && typeof d.multiplier === 'number') {
    const isDbull = d.sector === 25 && d.multiplier === 2;
    return { sector: d.sector, mult: d.multiplier as 0 | 1 | 2 | 3, isDbull };
  }
  const raw = (d.label ?? '').trim().toUpperCase();
  if (raw === 'DBULL' || raw === 'BULL50' || d.points === 50) {
    return { sector: 25, mult: 2, isDbull: true };
  }
  if (raw === 'BULL' || raw === '25' || d.points === 25) {
    return { sector: 25, mult: 1, isDbull: false };
  }
  const m = raw.match(/^([SDT])(\d{1,2})$/);
  if (m) {
    const mult = m[1] === 'T' ? 3 : m[1] === 'D' ? 2 : 1;
    const sector = Number(m[2]);
    return { sector, mult, isDbull: false };
  }
  const pts = Number(d.points ?? 0);
  if (pts === 0) return { sector: 0, mult: 0, isDbull: false };
  if (pts % 3 === 0 && pts <= 60) return { sector: pts / 3, mult: 3, isDbull: false };
  if (pts % 2 === 0 && pts <= 40) return { sector: pts / 2, mult: 2, isDbull: false };
  return { sector: pts, mult: 1, isDbull: false };
}

export const Stats2Screen: React.FC<Props> = ({ history, playerNames }) => {
  const [range, setRange] = useState<Stats2Range>('all');
  const [selectedPlayer, setSelectedPlayer] = useState<number | 'all'>('all');

  const filteredTurns = useMemo(() => {
    const opt = RANGE_OPTIONS.find((r) => r.key === range);
    const cutoff = opt?.days ? Date.now() - opt.days * 86400000 : null;
    return history.filter((t) => {
      if (cutoff !== null && t.timestamp < cutoff) return false;
      if (selectedPlayer !== 'all' && t.playerIndex !== selectedPlayer) return false;
      return true;
    });
  }, [history, range, selectedPlayer]);

  const { matrix, bullSingle, bullDouble, totalDarts } = useMemo(() => {
    const map = new Map<number, SectorCounts>();
    for (const s of SECTORS) {
      map.set(s, { single: 0, double: 0, triple: 0 });
    }
    let bSingle = 0;
    let bDouble = 0;
    let total = 0;

    for (const turn of filteredTurns) {
      for (const dart of turn.darts ?? []) {
        const { sector, mult, isDbull } = parseDart(dart);
        total += 1;
        if (sector === 25) {
          if (isDbull || mult === 2) bDouble += 1;
          else bSingle += 1;
          const entry = map.get(25)!;
          if (isDbull || mult === 2) entry.double += 1;
          else entry.single += 1;
          continue;
        }
        const entry = map.get(sector) ?? { single: 0, double: 0, triple: 0 };
        if (mult === 3) entry.triple += 1;
        else if (mult === 2) entry.double += 1;
        else if (mult === 1) entry.single += 1;
        else entry.single += 1; // 0-ás szektor számlálója
        map.set(sector, entry);
      }
    }
    return { matrix: map, bullSingle: bSingle, bullDouble: bDouble, totalDarts: total };
  }, [filteredTurns]);

  return (
    <ScrollView style={styles.wrap}>
      <Text style={styles.title}>Statisztika 2 — Szektor- és gyűrűbontás</Text>

      <View style={styles.row}>
        {RANGE_OPTIONS.map((opt) => (
          <Pressable
            key={opt.key}
            style={[styles.pill, range === opt.key && styles.pillActive]}
            onPress={() => setRange(opt.key)}
          >
            <Text style={[styles.pillText, range === opt.key && styles.pillTextActive]}>
              {opt.label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.row}>
        <Pressable
          style={[styles.pill, selectedPlayer === 'all' && styles.pillActive]}
          onPress={() => setSelectedPlayer('all')}
        >
          <Text style={[styles.pillText, selectedPlayer === 'all' && styles.pillTextActive]}>
            Mindenki
          </Text>
        </Pressable>
        {playerNames.map((name, idx) => (
          <Pressable
            key={`${name}-${idx}`}
            style={[styles.pill, selectedPlayer === idx && styles.pillActive]}
            onPress={() => setSelectedPlayer(idx)}
          >
            <Text style={[styles.pillText, selectedPlayer === idx && styles.pillTextActive]}>
              {name || `Játékos ${idx + 1}`}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.meta}>
        Összes dobás: {totalDarts} • Bull (25): {bullSingle} • Dupla Bull (50): {bullDouble}
      </Text>

      <View style={styles.headerRow}>
        <Text style={[styles.cell, styles.sectorCol, styles.head]}>Szektor</Text>
        <Text style={[styles.cell, styles.head]}>S</Text>
        <Text style={[styles.cell, styles.head]}>D</Text>
        <Text style={[styles.cell, styles.head]}>T</Text>
        <Text style={[styles.cell, styles.head]}>Össz</Text>
      </View>

      {SECTORS.map((sector) => {
        const c = matrix.get(sector) ?? { single: 0, double: 0, triple: 0 };
        const label = sector === 0 ? '0' : sector === 25 ? 'BULL' : String(sector);
        const total = c.single + c.double + c.triple;
        return (
          <View key={sector} style={styles.rowItem}>
            <Text style={[styles.cell, styles.sectorCol, styles.bold]}>{label}</Text>
            <Text style={styles.cell}>{sector === 0 ? total : c.single}</Text>
            <Text style={styles.cell}>{sector === 0 ? '-' : c.double}</Text>
            <Text style={styles.cell}>{sector === 0 ? '-' : c.triple}</Text>
            <Text style={[styles.cell, styles.bold]}>{total}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  wrap: { padding: 12 },
  title: { color: '#f8fafc', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#1e293b' },
  pillActive: { backgroundColor: '#2563eb' },
  pillText: { color: '#cbd5e1', fontSize: 12 },
  pillTextActive: { color: '#ffffff', fontWeight: '700' },
  meta: { color: '#94a3b8', fontSize: 12, marginBottom: 8 },
  headerRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#334155', paddingVertical: 6 },
  rowItem: { flexDirection: 'row', borderBottomWidth: 1, borderColor: '#1e293b', paddingVertical: 5 },
  cell: { flex: 1, color: '#e2e8f0', fontSize: 12, textAlign: 'center' },
  sectorCol: { flex: 1.2, textAlign: 'left' },
  head: { color: '#94a3b8', fontWeight: '700' },
  bold: { fontWeight: '700', color: '#f8fafc' },
});
