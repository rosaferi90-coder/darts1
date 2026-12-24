import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export interface PlayerMatchStats {
  name: string;
  legsWon: number;
  sr?: string;
  average: number;
  scoring?: number;
  first9Avg?: number;
  checkoutPct?: string;
  checkoutRatio?: string;
  highCheckout?: number;
  dartsThrown: number;
  bestLegDarts?: number;
  count60Plus: number;
  count80Plus: number;
  count100Plus: number;
  accentColor?: string;
}

interface RowSpec {
  label: string;
  left: string;
  right: string;
  higherIsBetter?: boolean;
}

export function MatchComparisonCard({
  left,
  right,
  title = 'Összehasonlítás',
}: {
  left: PlayerMatchStats;
  right: PlayerMatchStats;
  title?: string;
}) {
  const rows: RowSpec[] = [
    { label: 'Megnyert legek', left: String(left.legsWon), right: String(right.legsWon) },
    ...(left.sr || right.sr
      ? [{ label: 'Értékelés (SR)', left: left.sr ?? '–', right: right.sr ?? '–' }]
      : []),
    { label: 'Átlag', left: left.average.toFixed(2), right: right.average.toFixed(2) },
    ...(left.scoring !== undefined || right.scoring !== undefined
      ? [
          {
            label: 'Scoring',
            left: left.scoring !== undefined ? left.scoring.toFixed(2) : '–',
            right: right.scoring !== undefined ? right.scoring.toFixed(2) : '–',
          },
        ]
      : []),
    ...(left.first9Avg !== undefined || right.first9Avg !== undefined
      ? [
          {
            label: 'Első 9 átlag',
            left: left.first9Avg !== undefined ? left.first9Avg.toFixed(2) : '–',
            right: right.first9Avg !== undefined ? right.first9Avg.toFixed(2) : '–',
          },
        ]
      : []),
    ...(left.checkoutPct || right.checkoutPct
      ? [{ label: 'Kiszálló', left: left.checkoutPct ?? '–', right: right.checkoutPct ?? '–' }]
      : []),
    ...(left.checkoutRatio || right.checkoutRatio
      ? [
          {
            label: 'Kiszállási arány',
            left: left.checkoutRatio ?? '–',
            right: right.checkoutRatio ?? '–',
          },
        ]
      : []),
    {
      label: 'Legmagasabb kiszálló',
      left: String(left.highCheckout ?? 0),
      right: String(right.highCheckout ?? 0),
    },
    { label: 'Dobások', left: String(left.dartsThrown), right: String(right.dartsThrown) },
    {
      label: 'Legjobb leg',
      left: left.bestLegDarts ? String(left.bestLegDarts) : '–',
      right: right.bestLegDarts ? String(right.bestLegDarts) : '–',
      higherIsBetter: false,
    },
    { label: '60+', left: String(left.count60Plus), right: String(right.count60Plus) },
    { label: '80+', left: String(left.count80Plus), right: String(right.count80Plus) },
    { label: '100+', left: String(left.count100Plus), right: String(right.count100Plus) },
  ];

  const parseNum = (v: string) => {
    const cleaned = v.replace('%', '').split(' ')[0];
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>

      <View style={styles.headerRow}>
        <Text style={[styles.playerName, { color: left.accentColor ?? '#38bdf8' }]} numberOfLines={1}>
          {left.name}
        </Text>
        <Text style={styles.centerHeader}>Mutató</Text>
        <Text
          style={[
            styles.playerName,
            styles.alignRight,
            { color: right.accentColor ?? '#facc15' },
          ]}
          numberOfLines={1}
        >
          {right.name}
        </Text>
      </View>

      {rows.map((r) => {
        const lNum = parseNum(r.left);
        const rNum = parseNum(r.right);
        const lowerBetter = r.higherIsBetter === false;
        const leftWins = lNum !== null && rNum !== null && (lowerBetter ? lNum < rNum : lNum > rNum);
        const rightWins = lNum !== null && rNum !== null && (lowerBetter ? rNum < lNum : rNum > lNum);

        return (
          <View key={r.label} style={styles.row}>
            <Text style={[styles.val, leftWins && styles.winText]}>{r.left}</Text>
            <Text style={styles.label}>{r.label}</Text>
            <Text style={[styles.val, styles.alignRight, rightWins && styles.winText]}>{r.right}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  title: {
    color: '#f8fafc',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#334155',
    marginBottom: 4,
  },
  playerName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
  },
  centerHeader: {
    width: 110,
    textAlign: 'center',
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1e293b',
  },
  val: {
    flex: 1,
    color: '#cbd5e1',
    fontSize: 14,
    fontWeight: '600',
  },
  winText: {
    color: '#4ade80',
    fontWeight: '800',
  },
  label: {
    width: 110,
    textAlign: 'center',
    color: '#94a3b8',
    fontSize: 12,
  },
  alignRight: {
    textAlign: 'right',
  },
});
