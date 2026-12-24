import React, { useMemo, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { MatchComparisonCard, type PlayerMatchStats } from './MatchComparisonCard';

export interface HistoryTurnLike {
  player?: number;
  playerIndex?: number;
  leg?: number;
  legIndex?: number;
  score?: number;
  points?: number;
  darts?: number | readonly unknown[];
  dartsCount?: number;
  isCheckout?: boolean;
  checkoutScore?: number;
  checkoutAttempts?: number;
  checkoutHits?: number;
}

export interface CompareTabScreenProps {
  history?: HistoryTurnLike[];
  playerNames?: string[];
  playerCount?: number;
}

const ACCENTS = ['#38bdf8', '#facc15', '#a855f7', '#10b981'];

function buildStatsForPlayer(
  playerIdx: number,
  name: string,
  history: HistoryTurnLike[],
  accentColor: string
): PlayerMatchStats {
  const turns = history.filter((h) => (h.player ?? h.playerIndex ?? 0) === playerIdx);

  let totalPoints = 0;
  let totalDarts = 0;
  let count60Plus = 0;
  let count80Plus = 0;
  let count100Plus = 0;
  let highCheckout = 0;
  let checkoutHits = 0;
  let checkoutAttempts = 0;

  const legTurns = new Map<number, { points: number; darts: number; won: boolean }>();
  const first9Turns: number[] = [];
  const scoringTurns: number[] = [];

  for (const t of turns) {
    const pts = Number(t.score ?? t.points ?? 0);
    const darts = Array.isArray(t.darts) ? t.darts.length : Number(t.darts ?? t.dartsCount ?? 3);
    const legNum = Number(t.leg ?? t.legIndex ?? 1);

    totalPoints += pts;
    totalDarts += darts;

    if (pts >= 60) count60Plus += 1;
    if (pts >= 80) count80Plus += 1;
    if (pts >= 100) count100Plus += 1;

    const legEntry = legTurns.get(legNum) ?? { points: 0, darts: 0, won: false };
    legEntry.points += pts;
    legEntry.darts += darts;

    if (legEntry.darts <= 9) {
      first9Turns.push(pts);
    }

    const isCheckout = Boolean(t.isCheckout || (t.checkoutScore && t.checkoutScore > 0));
    if (isCheckout) {
      const co = Number(t.checkoutScore ?? pts);
      if (co > highCheckout) highCheckout = co;
      checkoutHits += 1;
      checkoutAttempts += Math.max(1, Number(t.checkoutAttempts ?? 1));
      legEntry.won = true;
    } else {
      scoringTurns.push(pts);
      if (typeof t.checkoutAttempts === 'number' && t.checkoutAttempts > 0) {
        checkoutAttempts += t.checkoutAttempts;
      }
      if (typeof t.checkoutHits === 'number' && t.checkoutHits > 0) {
        checkoutHits += t.checkoutHits;
      }
    }

    legTurns.set(legNum, legEntry);
  }

  let legsWon = 0;
  let bestLegDarts: number | undefined;
  for (const leg of legTurns.values()) {
    if (leg.won) {
      legsWon += 1;
      if (leg.darts > 0 && (bestLegDarts === undefined || leg.darts < bestLegDarts)) {
        bestLegDarts = leg.darts;
      }
    }
  }

  const turnCount = turns.length;
  const average = turnCount > 0 ? (totalPoints / turnCount) : 0;
  const scoring = scoringTurns.length > 0
    ? scoringTurns.reduce((a, b) => a + b, 0) / scoringTurns.length
    : undefined;
  const first9Avg = first9Turns.length > 0
    ? first9Turns.reduce((a, b) => a + b, 0) / first9Turns.length
    : undefined;

  const checkoutPct =
    checkoutAttempts > 0
      ? `${((checkoutHits / checkoutAttempts) * 100).toFixed(1)}%`
      : undefined;
  const checkoutRatio =
    checkoutAttempts > 0 ? `${checkoutHits} / ${checkoutAttempts}` : undefined;

  return {
    name,
    legsWon,
    average,
    scoring,
    first9Avg,
    checkoutPct,
    checkoutRatio,
    highCheckout,
    dartsThrown: totalDarts,
    bestLegDarts,
    count60Plus,
    count80Plus,
    count100Plus,
    accentColor,
  };
}

export function CompareTabScreen({
  history = [],
  playerNames = [],
  playerCount = 2,
}: CompareTabScreenProps) {
  const totalPlayers = useMemo(() => {
    const fromHistory = history.reduce((max, h) => {
      const idx = h.player ?? h.playerIndex ?? 0;
      return Math.max(max, idx + 1);
    }, 0);
    return Math.max(2, Math.min(4, playerCount || 2, playerNames.length || 0, fromHistory || 2));
  }, [history, playerCount, playerNames.length]);

  const players = useMemo(
    () =>
      Array.from({ length: totalPlayers }, (_, i) => ({
        index: i,
        name: playerNames[i]?.trim() || `Játékos ${i + 1}`,
        color: ACCENTS[i % ACCENTS.length],
      })),
    [totalPlayers, playerNames]
  );

  const [leftIdx, setLeftIdx] = useState(0);
  const [rightIdx, setRightIdx] = useState(1);

  const safeLeft = leftIdx < players.length ? leftIdx : 0;
  const safeRight =
    rightIdx < players.length && rightIdx !== safeLeft
      ? rightIdx
      : (safeLeft + 1) % players.length;

  const leftStats = useMemo(
    () => buildStatsForPlayer(safeLeft, players[safeLeft].name, history, players[safeLeft].color),
    [safeLeft, players, history]
  );

  const rightStats = useMemo(
    () => buildStatsForPlayer(safeRight, players[safeRight].name, history, players[safeRight].color),
    [safeRight, players, history]
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {players.length > 2 && (
        <View style={styles.selectorWrap}>
          <View style={styles.selectorCol}>
            <Text style={styles.selectorLabel}>Bal oldal</Text>
            <View style={styles.chipRow}>
              {players.map((p) => (
                <TouchableOpacity
                  key={`l-${p.index}`}
                  style={[styles.chip, safeLeft === p.index && styles.chipActive]}
                  onPress={() => setLeftIdx(p.index)}
                >
                  <Text style={styles.chipText}>{p.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={styles.selectorCol}>
            <Text style={styles.selectorLabel}>Jobb oldal</Text>
            <View style={styles.chipRow}>
              {players.map((p) => (
                <TouchableOpacity
                  key={`r-${p.index}`}
                  style={[styles.chip, safeRight === p.index && styles.chipActive]}
                  onPress={() => setRightIdx(p.index)}
                >
                  <Text style={styles.chipText}>{p.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      )}

      <MatchComparisonCard left={leftStats} right={rightStats} title="Összehasonlítás" />

      {history.length === 0 && (
        <Text style={styles.hint}>
          Még nincs rögzített kör a meccsben — dobás után automatikusan frissülnek a mutatók.
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#020617',
  },
  content: {
    padding: 12,
    gap: 12,
  },
  selectorWrap: {
    gap: 10,
    backgroundColor: '#0f172a',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  selectorCol: {
    gap: 6,
  },
  selectorLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1e293b',
  },
  chipActive: {
    backgroundColor: '#0284c7',
  },
  chipText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '600',
  },
  hint: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center',
  },
});
