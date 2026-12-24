import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';

export type StatsRangeKey = '14d' | '30d' | '360d' | 'all';

export interface MatchRecordLike {
  id?: string;
  date?: string | number;
  createdAt?: string | number;
  timestamp?: number;
  player1Name?: string;
  player2Name?: string;
  players?: Array<{
    name: string;
    legsWon?: number;
    avg?: number;
    scoring?: number;
    first9Avg?: number;
    checkoutPct?: number;
    checkoutHits?: number;
    checkoutAttempts?: number;
    highestCheckout?: number;
    dartsThrown?: number;
    bestLegDarts?: number;
    ton60Plus?: number;
    ton80Plus?: number;
    ton100Plus?: number;
    sr?: number;
    srDelta?: number;
    tierLabel?: string;
  }>;
  p1Legs?: number;
  p2Legs?: number;
  p1Avg?: number;
  p2Avg?: number;
}

interface Props {
  records?: MatchRecordLike[];
  defaultPlayer?: string;
}

const RANGES: Array<{ key: StatsRangeKey; label: string; days?: number }> = [
  { key: '14d', label: '14 nap', days: 14 },
  { key: '30d', label: '30 nap', days: 30 },
  { key: '360d', label: '360 nap', days: 360 },
  { key: 'all', label: 'Összes' },
];

function toMs(rec: MatchRecordLike): number | null {
  const raw = rec.timestamp ?? rec.date ?? rec.createdAt;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return null;
}

function fmtDelta(d?: number): string {
  if (typeof d !== 'number' || Number.isNaN(d)) return '';
  return d >= 0 ? ` (+${d})` : ` (${d})`;
}

export const Stats3Screen: React.FC<Props> = ({ records = [], defaultPlayer }) => {
  const [range, setRange] = useState<StatsRangeKey>('30d');
  const [selectedPlayer, setSelectedPlayer] = useState<string>(defaultPlayer ?? 'ALL');
  const [opponentPlayer, setOpponentPlayer] = useState<string>('AUTO');

  const filteredRecords = useMemo(() => {
    const cfg = RANGES.find((r) => r.key === range);
    if (!cfg?.days) return records;
    const cutoff = Date.now() - cfg.days * 24 * 60 * 60 * 1000;
    return records.filter((rec) => {
      const ms = toMs(rec);
      return ms === null ? true : ms >= cutoff;
    });
  }, [records, range]);

  const playerNames = useMemo(() => {
    const names = new Set<string>();
    for (const rec of filteredRecords) {
      if (rec.player1Name) names.add(rec.player1Name);
      if (rec.player2Name) names.add(rec.player2Name);
      rec.players?.forEach((p) => {
        if (p?.name) names.add(p.name);
      });
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'hu'));
  }, [filteredRecords]);

  const activeLeftName =
    selectedPlayer !== 'ALL'
      ? selectedPlayer
      : playerNames[0] ?? 'Játékos 1';

  const activeRightName = useMemo(() => {
    if (opponentPlayer !== 'AUTO') return opponentPlayer;
    const other = playerNames.find((n) => n !== activeLeftName);
    return other ?? 'Játékos 2';
  }, [opponentPlayer, playerNames, activeLeftName]);

  const summarize = (name: string) => {
    let matches = 0;
    let legsWon = 0;
    let avgSum = 0;
    let avgCount = 0;
    let scoringSum = 0;
    let scoringCount = 0;
    let f9Sum = 0;
    let f9Count = 0;
    let coHits = 0;
    let coAtt = 0;
    let highestCo = 0;
    let darts = 0;
    let bestLeg: number | null = null;
    let t60 = 0;
    let t80 = 0;
    let t100 = 0;
    let sr: number | undefined;
    let srDelta: number | undefined;
    let tierLabel: string | undefined;

    for (const rec of filteredRecords) {
      const fromArr = rec.players?.find((p) => p.name === name);
      const isP1 = rec.player1Name === name;
      const isP2 = rec.player2Name === name;
      if (!fromArr && !isP1 && !isP2) continue;

      matches += 1;
      const legVal = fromArr?.legsWon ?? (isP1 ? rec.p1Legs : isP2 ? rec.p2Legs : 0) ?? 0;
      legsWon += legVal;

      const avgVal = fromArr?.avg ?? (isP1 ? rec.p1Avg : isP2 ? rec.p2Avg : undefined);
      if (typeof avgVal === 'number') {
        avgSum += avgVal;
        avgCount += 1;
      }
      if (typeof fromArr?.scoring === 'number') {
        scoringSum += fromArr.scoring;
        scoringCount += 1;
      }
      if (typeof fromArr?.first9Avg === 'number') {
        f9Sum += fromArr.first9Avg;
        f9Count += 1;
      }
      if (typeof fromArr?.checkoutHits === 'number') coHits += fromArr.checkoutHits;
      if (typeof fromArr?.checkoutAttempts === 'number') coAtt += fromArr.checkoutAttempts;
      if (typeof fromArr?.highestCheckout === 'number') {
        highestCo = Math.max(highestCo, fromArr.highestCheckout);
      }
      if (typeof fromArr?.dartsThrown === 'number') darts += fromArr.dartsThrown;
      if (typeof fromArr?.bestLegDarts === 'number') {
        bestLeg = bestLeg === null ? fromArr.bestLegDarts : Math.min(bestLeg, fromArr.bestLegDarts);
      }
      t60 += fromArr?.ton60Plus ?? 0;
      t80 += fromArr?.ton80Plus ?? 0;
      t100 += fromArr?.ton100Plus ?? 0;

      if (typeof fromArr?.sr === 'number') sr = fromArr.sr;
      if (typeof fromArr?.srDelta === 'number') srDelta = fromArr.srDelta;
      if (fromArr?.tierLabel) tierLabel = fromArr.tierLabel;
    }

    const avg = avgCount ? avgSum / avgCount : 0;
    const scoring = scoringCount ? scoringSum / scoringCount : avg;
    const first9 = f9Count ? f9Sum / f9Count : avg;
    const coPct = coAtt > 0 ? (coHits / coAtt) * 100 : null;

    return {
      name,
      matches,
      legsWon,
      avg,
      scoring,
      first9,
      coPct,
      coText: coAtt > 0 ? `${coHits} / ${coAtt}` : '-',
      highestCo: highestCo > 0 ? String(highestCo) : '-',
      darts: darts > 0 ? String(darts) : '-',
      bestLeg: bestLeg !== null ? String(bestLeg) : '-',
      t60,
      t80,
      t100,
      sr,
      srDelta,
      tierLabel,
    };
  };

  const left = useMemo(() => summarize(activeLeftName), [filteredRecords, activeLeftName]);
  const right = useMemo(() => summarize(activeRightName), [filteredRecords, activeRightName]);

  const rows: Array<{ label: string; l: string; r: string; highlight?: boolean }> = [
    { label: 'Meccsek', l: String(left.matches), r: String(right.matches) },
    { label: 'Megnyert legek', l: String(left.legsWon), r: String(right.legsWon) },
    {
      label: 'Értékelés',
      l: left.sr != null ? `${left.sr} SR${fmtDelta(left.srDelta)}` : '-',
      r: right.sr != null ? `${right.sr} SR${fmtDelta(right.srDelta)}` : '-',
    },
    { label: 'Átlag', l: left.avg.toFixed(2), r: right.avg.toFixed(2), highlight: true },
    { label: 'Scoring', l: left.scoring.toFixed(2), r: right.scoring.toFixed(2) },
    { label: 'Első 9 átlag', l: left.first9.toFixed(2), r: right.first9.toFixed(2) },
    {
      label: 'Kiszálló',
      l: left.coPct != null ? `${left.coPct.toFixed(1)}%` : '-',
      r: right.coPct != null ? `${right.coPct.toFixed(1)}%` : '-',
    },
    { label: 'Kiszállózási arány', l: left.coText, r: right.coText },
    { label: 'Legmagasabb kiszálló', l: left.highestCo, r: right.highestCo },
    { label: 'Dobások', l: left.darts, r: right.darts },
    { label: 'Legjobb leg', l: left.bestLeg, r: right.bestLeg },
    { label: '60+', l: String(left.t60), r: String(right.t60) },
    { label: '80+', l: String(left.t80), r: String(right.t80) },
    { label: '100+', l: String(left.t100), r: String(right.t100) },
  ];

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <View style={styles.filterBlock}>
        <Text style={styles.filterTitle}>Időszak</Text>
        <View style={styles.chipsRow}>
          {RANGES.map((r) => {
            const active = range === r.key;
            return (
              <Pressable
                key={r.key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setRange(r.key)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{r.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.filterTitle}>Játékos szűrés (bal oldal)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <Pressable
            style={[styles.chip, selectedPlayer === 'ALL' && styles.chipActive]}
            onPress={() => setSelectedPlayer('ALL')}
          >
            <Text style={[styles.chipText, selectedPlayer === 'ALL' && styles.chipTextActive]}>
              Minden játékos
            </Text>
          </Pressable>
          {playerNames.map((name) => {
            const active = selectedPlayer === name;
            return (
              <Pressable
                key={name}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setSelectedPlayer(name)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Text style={styles.filterTitle}>Összehasonlítás (jobb oldal)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          <Pressable
            style={[styles.chip, opponentPlayer === 'AUTO' && styles.chipActive]}
            onPress={() => setOpponentPlayer('AUTO')}
          >
            <Text style={[styles.chipText, opponentPlayer === 'AUTO' && styles.chipTextActive]}>
              Automata
            </Text>
          </Pressable>
          {playerNames.map((name) => {
            const active = opponentPlayer === name;
            return (
              <Pressable
                key={name}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setOpponentPlayer(name)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.headerRow}>
        <View style={styles.sideCol}>
          {left.tierLabel ? <Text style={styles.tier}>{left.tierLabel}</Text> : null}
          <Text style={styles.playerLeft}>{left.name}</Text>
        </View>
        <View style={styles.midCol}>
          <Text style={styles.vsLabel}>Összehasonlítás</Text>
        </View>
        <View style={styles.sideCol}>
          {right.tierLabel ? <Text style={styles.tier}>{right.tierLabel}</Text> : null}
          <Text style={styles.playerRight}>{right.name}</Text>
        </View>
      </View>

      {rows.map((row) => (
        <View key={row.label} style={[styles.row, row.highlight && styles.rowHighlight]}>
          <Text style={[styles.valLeft, row.highlight && styles.valStrong]}>{row.l}</Text>
          <Text style={styles.metric}>{row.label}</Text>
          <Text style={[styles.valRight, row.highlight && styles.valStrong]}>{row.r}</Text>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  content: { paddingVertical: 8, gap: 4 },
  filterBlock: {
    backgroundColor: '#111827',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
    gap: 6,
  },
  filterTitle: { fontSize: 12, fontWeight: '700', color: '#9ca3af' },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#1f2937',
  },
  chipActive: { backgroundColor: '#2563eb' },
  chipText: { fontSize: 12, fontWeight: '600', color: '#d1d5db' },
  chipTextActive: { color: '#ffffff' },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    backgroundColor: '#111827',
    borderRadius: 10,
    marginBottom: 6,
  },
  sideCol: { flex: 1, alignItems: 'center' },
  midCol: { width: 120, alignItems: 'center' },
  tier: { fontSize: 11, color: '#9ca3af', marginBottom: 2 },
  playerLeft: { fontSize: 16, fontWeight: '700', color: '#f59e0b' },
  playerRight: { fontSize: 16, fontWeight: '700', color: '#e5e7eb' },
  vsLabel: { fontSize: 12, color: '#9ca3af', fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    backgroundColor: '#0f172a',
    borderRadius: 8,
  },
  rowHighlight: { backgroundColor: '#172554' },
  valLeft: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: '#fbbf24' },
  metric: { width: 132, textAlign: 'center', fontSize: 13, fontWeight: '600', color: '#cbd5e1' },
  valRight: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700', color: '#f8fafc' },
  valStrong: { fontSize: 18 },
});
