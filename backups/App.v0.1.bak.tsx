import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'darts1:snapshot:v1';

type GameMode = 501 | 301;
type CheckoutMode = 'Double' | 'Straight';
type Multiplier = 'S' | 'D' | 'T' | 'MISS';

interface TurnRecord {
  playerIndex: 0 | 1;
  startScore: number;
  endScore: number;
  points: number;
  bust: boolean;
  wonLeg: boolean;
}

interface SnapshotV1 {
  version: 1;
  player1: string;
  player2: string;
  gameMode: GameMode;
  checkoutMode: CheckoutMode;
  legsTarget: number; // 0 = korlátlan, 1..10 = fix cél-legszám
  starterIndex: 0 | 1;
  activePlayer: 0 | 1;
  scores: [number, number];
  legsWon: [number, number];
  currentTurnPoints: number;
  currentTurnDarts: number;
  history: TurnRecord[];
  matchWinner: 0 | 1 | null;
}

function clampLegs0To10(value: unknown): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return 3;
  return Math.max(0, Math.min(10, Math.round(num)));
}

function createInitialSnapshot(
  overrides: Partial<Pick<SnapshotV1, 'player1' | 'player2' | 'gameMode' | 'checkoutMode' | 'legsTarget' | 'starterIndex'>> = {}
): SnapshotV1 {
  const gameMode: GameMode = overrides.gameMode === 301 ? 301 : 501;
  const checkoutMode: CheckoutMode = overrides.checkoutMode === 'Straight' ? 'Straight' : 'Double';
  const legsTarget = clampLegs0To10(overrides.legsTarget ?? 3);
  const starterIndex: 0 | 1 = overrides.starterIndex === 1 ? 1 : 0;

  return {
    version: 1,
    player1: (overrides.player1 ?? 'Játékos 1').trim() || 'Játékos 1',
    player2: (overrides.player2 ?? 'Játékos 2').trim() || 'Játékos 2',
    gameMode,
    checkoutMode,
    legsTarget,
    starterIndex,
    activePlayer: starterIndex,
    scores: [gameMode, gameMode],
    legsWon: [0, 0],
    currentTurnPoints: 0,
    currentTurnDarts: 0,
    history: [],
    matchWinner: null,
  };
}

const LEG_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const NUMBER_GRID = Array.from({ length: 20 }, (_, i) => i + 1);

export default function App() {
  const [state, setState] = useState<SnapshotV1>(() => createInitialSnapshot());
  const [multiplier, setMultiplier] = useState<Multiplier>('S');
  const [hydrated, setHydrated] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (!raw || !active) return;
        const parsed = JSON.parse(raw) as Partial<SnapshotV1>;
        if (parsed.version === 1) {
          const mode: GameMode = parsed.gameMode === 301 ? 301 : 501;
          const legsTarget = clampLegs0To10(parsed.legsTarget);
          const starterIndex: 0 | 1 = parsed.starterIndex === 1 ? 1 : 0;
          const activePlayer: 0 | 1 = parsed.activePlayer === 1 ? 1 : 0;
          setState({
            version: 1,
            player1: typeof parsed.player1 === 'string' && parsed.player1.trim() ? parsed.player1 : 'Játékos 1',
            player2: typeof parsed.player2 === 'string' && parsed.player2.trim() ? parsed.player2 : 'Játékos 2',
            gameMode: mode,
            checkoutMode: parsed.checkoutMode === 'Straight' ? 'Straight' : 'Double',
            legsTarget,
            starterIndex,
            activePlayer,
            scores: [
              typeof parsed.scores?.[0] === 'number' ? parsed.scores[0] : mode,
              typeof parsed.scores?.[1] === 'number' ? parsed.scores[1] : mode,
            ],
            legsWon: [
              typeof parsed.legsWon?.[0] === 'number' ? parsed.legsWon[0] : 0,
              typeof parsed.legsWon?.[1] === 'number' ? parsed.legsWon[1] : 0,
            ],
            currentTurnPoints: typeof parsed.currentTurnPoints === 'number' ? parsed.currentTurnPoints : 0,
            currentTurnDarts: typeof parsed.currentTurnDarts === 'number' ? parsed.currentTurnDarts : 0,
            history: Array.isArray(parsed.history) ? parsed.history : [],
            matchWinner: parsed.matchWinner === 0 || parsed.matchWinner === 1 ? parsed.matchWinner : null,
          });
        }
      } catch {
        // Hibás mentés esetén az alap snapshot marad.
      } finally {
        if (active) setHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state)).catch(() => {});
    }, 150);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [state, hydrated]);

  const targetLabel = useMemo(
    () => (state.legsTarget === 0 ? 'Korlátlan' : `${state.legsTarget} leg`),
    [state.legsTarget]
  );

  const handleNewMatch = () => {
    setMultiplier('S');
    setState((prev) =>
      createInitialSnapshot({
        player1: prev.player1,
        player2: prev.player2,
        gameMode: prev.gameMode,
        checkoutMode: prev.checkoutMode,
        legsTarget: prev.legsTarget,
        starterIndex: prev.starterIndex === 0 ? 1 : 0,
      })
    );
  };

  const handleSelectLegs = (legs: number) => {
    const normalized = clampLegs0To10(legs);
    setState((prev) => ({
      ...prev,
      legsTarget: normalized,
      matchWinner:
        normalized > 0 && (prev.legsWon[0] >= normalized || prev.legsWon[1] >= normalized)
          ? prev.legsWon[0] >= normalized
            ? 0
            : 1
          : null,
    }));
  };

  const handleThrowNumber = (base: number) => {
    if (state.matchWinner !== null) return;
    const multFactor = multiplier === 'T' ? 3 : multiplier === 'D' ? 2 : multiplier === 'MISS' ? 0 : 1;
    const points = multiplier === 'MISS' ? 0 : base * multFactor;
    const p = state.activePlayer;
    const startScore = state.scores[p];
    const remaining = startScore - points;

    setState((prev) => {
      if (prev.matchWinner !== null) return prev;
      const nextDarts = prev.currentTurnDarts + 1;

      const isBust =
        remaining < 0 ||
        (prev.checkoutMode === 'Double' && remaining === 1) ||
        (prev.checkoutMode === 'Double' && remaining === 0 && multiplier !== 'D');

      if (isBust) {
        const nextPlayer: 0 | 1 = p === 0 ? 1 : 0;
        const record: TurnRecord = {
          playerIndex: p,
          startScore,
          endScore: startScore,
          points: 0,
          bust: true,
          wonLeg: false,
        };
        return {
          ...prev,
          activePlayer: nextPlayer,
          currentTurnPoints: 0,
          currentTurnDarts: 0,
          history: [...prev.history, record],
        };
      }

      if (remaining === 0) {
        const nextLegs: [number, number] = [
          prev.legsWon[0] + (p === 0 ? 1 : 0),
          prev.legsWon[1] + (p === 1 ? 1 : 0),
        ];
        const wonMatch = prev.legsTarget > 0 && nextLegs[p] >= prev.legsTarget;
        const nextStarter: 0 | 1 = prev.starterIndex === 0 ? 1 : 0;
        const record: TurnRecord = {
          playerIndex: p,
          startScore,
          endScore: 0,
          points: prev.currentTurnPoints + points,
          bust: false,
          wonLeg: true,
        };
        return {
          ...prev,
          legsWon: nextLegs,
          matchWinner: wonMatch ? p : null,
          starterIndex: nextStarter,
          activePlayer: nextStarter,
          scores: [prev.gameMode, prev.gameMode],
          currentTurnPoints: 0,
          currentTurnDarts: 0,
          history: [...prev.history, record],
        };
      }

      const nextScores: [number, number] = [prev.scores[0], prev.scores[1]];
      nextScores[p] = remaining;

      if (nextDarts >= 3) {
        const nextPlayer: 0 | 1 = p === 0 ? 1 : 0;
        const record: TurnRecord = {
          playerIndex: p,
          startScore,
          endScore: remaining,
          points: prev.currentTurnPoints + points,
          bust: false,
          wonLeg: false,
        };
        return {
          ...prev,
          scores: nextScores,
          activePlayer: nextPlayer,
          currentTurnPoints: 0,
          currentTurnDarts: 0,
          history: [...prev.history, record],
        };
      }

      return {
        ...prev,
        scores: nextScores,
        currentTurnPoints: prev.currentTurnPoints + points,
        currentTurnDarts: nextDarts,
      };
    });

    setMultiplier('S');
  };

  const handleEndTurn = () => {
    if (state.matchWinner !== null) return;
    setState((prev) => {
      const p = prev.activePlayer;
      const startScore = prev.scores[p] + prev.currentTurnPoints;
      const record: TurnRecord = {
        playerIndex: p,
        startScore,
        endScore: prev.scores[p],
        points: prev.currentTurnPoints,
        bust: false,
        wonLeg: false,
      };
      return {
        ...prev,
        activePlayer: p === 0 ? 1 : 0,
        currentTurnPoints: 0,
        currentTurnDarts: 0,
        history: [...prev.history, record],
      };
    });
    setMultiplier('S');
  };

  const handleUndoTurn = () => {
    setState((prev) => {
      if (prev.history.length === 0) return prev;
      const last = prev.history[prev.history.length - 1];
      const remainingHistory = prev.history.slice(0, -1);
      const nextScores: [number, number] = [prev.scores[0], prev.scores[1]];
      const nextLegs: [number, number] = [prev.legsWon[0], prev.legsWon[1]];
      let nextStarter = prev.starterIndex;

      if (last.wonLeg) {
        nextLegs[last.playerIndex] = Math.max(0, nextLegs[last.playerIndex] - 1);
        nextStarter = prev.starterIndex === 0 ? 1 : 0;
        nextScores[0] = prev.gameMode;
        nextScores[1] = prev.gameMode;
        nextScores[last.playerIndex] = last.startScore;
      } else {
        nextScores[last.playerIndex] = last.startScore;
      }

      return {
        ...prev,
        scores: nextScores,
        legsWon: nextLegs,
        starterIndex: nextStarter,
        activePlayer: last.playerIndex,
        currentTurnPoints: 0,
        currentTurnDarts: 0,
        history: remainingHistory,
        matchWinner: null,
      };
    });
  };

  const names: [string, string] = [state.player1, state.player2];
  const winnerName = state.matchWinner !== null ? names[state.matchWinner] : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text style={styles.title} numberOfLines={1}>
              darts1
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {state.gameMode} • {state.checkoutMode === 'Double' ? 'Dupla ki' : 'Sima ki'} • Cél: {targetLabel}
            </Text>
          </View>
          <Pressable style={styles.newMatchBtn} onPress={handleNewMatch}>
            <Text style={styles.newMatchText}>Új meccs</Text>
          </Pressable>
        </View>

        {winnerName && (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>Meccs győztese: {winnerName}</Text>
          </View>
        )}

        <View style={styles.row}>
          <TextInput
            style={styles.input}
            value={state.player1}
            onChangeText={(t) => setState((p) => ({ ...p, player1: t }))}
            placeholder="Játékos 1"
            placeholderTextColor="#7c879c"
          />
          <TextInput
            style={styles.input}
            value={state.player2}
            onChangeText={(t) => setState((p) => ({ ...p, player2: t }))}
            placeholder="Játékos 2"
            placeholderTextColor="#7c879c"
          />
        </View>

        <View style={styles.row}>
          <Pressable
            style={[styles.card, styles.half]}
            onPress={() =>
              setState((prev) => {
                const nextMode: GameMode = prev.gameMode === 501 ? 301 : 501;
                return {
                  ...prev,
                  gameMode: nextMode,
                  scores: [nextMode, nextMode],
                  currentTurnPoints: 0,
                  currentTurnDarts: 0,
                  history: [],
                  matchWinner: null,
                };
              })
            }
          >
            <Text style={styles.cardLabel}>Mód</Text>
            <Text style={styles.cardValue}>{state.gameMode}</Text>
          </Pressable>

          <Pressable
            style={[styles.card, styles.half]}
            onPress={() =>
              setState((prev) => ({
                ...prev,
                checkoutMode: prev.checkoutMode === 'Double' ? 'Straight' : 'Double',
              }))
            }
          >
            <Text style={styles.cardLabel}>Kiszálló</Text>
            <Text style={styles.cardValue}>
              {state.checkoutMode === 'Double' ? 'Dupla' : 'Sima'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>Legszám (0 = korlátlan, 1–10)</Text>
          <View style={styles.legsRow}>
            {LEG_OPTIONS.map((n) => {
              const selected = state.legsTarget === n;
              return (
                <Pressable
                  key={n}
                  style={[styles.legChip, selected && styles.legChipActive]}
                  onPress={() => handleSelectLegs(n)}
                >
                  <Text style={[styles.legChipText, selected && styles.legChipTextActive]}>
                    {n}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.row}>
          {([0, 1] as const).map((idx) => {
            const active = state.activePlayer === idx && state.matchWinner === null;
            const targetText = state.legsTarget === 0 ? '∞' : String(state.legsTarget);
            return (
              <View key={idx} style={[styles.scoreCard, active && styles.scoreCardActive]}>
                <Text style={styles.scoreName} numberOfLines={1}>
                  {names[idx]} ({state.legsWon[idx]}/{targetText})
                </Text>
                <Text style={styles.scoreValue}>{state.scores[idx]}</Text>
                <Text style={styles.scoreMeta}>
                  {active ? `Kör: ${state.currentTurnPoints} (${state.currentTurnDarts}/3)` : 'Vár'}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.row}>
          <Pressable style={[styles.actionBtn, styles.secondaryBtn]} onPress={handleUndoTurn}>
            <Text style={styles.actionText}>Vissza</Text>
          </Pressable>
          <Pressable style={[styles.actionBtn, styles.primaryBtn]} onPress={handleEndTurn}>
            <Text style={styles.actionText}>Kör vége</Text>
          </Pressable>
        </View>

        <View style={styles.multRow}>
          {(['S', 'D', 'T', 'MISS'] as Multiplier[]).map((m) => {
            const active = multiplier === m;
            return (
              <Pressable
                key={m}
                style={[
                  styles.multBtn,
                  m === 'MISS' && styles.missBtn,
                  active && (m === 'MISS' ? styles.missBtnActive : styles.multBtnActive),
                ]}
                onPress={() => setMultiplier(m)}
              >
                <Text style={styles.multText}>{m}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.grid}>
          {NUMBER_GRID.map((n) => (
            <Pressable key={n} style={styles.numBtn} onPress={() => handleThrowNumber(n)}>
              <Text style={styles.numText}>{n}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#0b101b' },
  container: { padding: 14, gap: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 4,
  },
  headerTextWrap: { flex: 1, minWidth: 0 },
  title: { color: '#f3f6fc', fontSize: 22, fontWeight: '800' },
  subtitle: { color: '#9aa7bd', fontSize: 12, marginTop: 2 },
  newMatchBtn: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    flexShrink: 0,
  },
  newMatchText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  banner: {
    backgroundColor: '#14532d',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#22c55e',
  },
  bannerText: { color: '#dcfce7', fontWeight: '700', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
  half: { flex: 1 },
  input: {
    flex: 1,
    backgroundColor: '#121a2b',
    color: '#f3f6fc',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#24314d',
  },
  card: {
    backgroundColor: '#121a2b',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 8,
  },
  cardLabel: { color: '#9aa7bd', fontSize: 12 },
  cardValue: { color: '#f3f6fc', fontSize: 18, fontWeight: '700' },
  legsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  legChip: {
    minWidth: 34,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1a253d',
    alignItems: 'center',
  },
  legChipActive: { backgroundColor: '#2563eb' },
  legChipText: { color: '#cbd5e1', fontWeight: '700', fontSize: 13 },
  legChipTextActive: { color: '#fff' },
  scoreCard: {
    flex: 1,
    backgroundColor: '#121a2b',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 4,
  },
  scoreCardActive: { borderColor: '#3b82f6', borderWidth: 2 },
  scoreName: { color: '#cbd5e1', fontSize: 13, fontWeight: '600' },
  scoreValue: { color: '#ffffff', fontSize: 34, fontWeight: '800' },
  scoreMeta: { color: '#34d399', fontSize: 12, fontWeight: '600' },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  secondaryBtn: { backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  primaryBtn: { backgroundColor: '#2563eb' },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  multRow: { flexDirection: 'row', gap: 8 },
  multBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#1e293b',
    alignItems: 'center',
  },
  multBtnActive: { backgroundColor: '#2563eb' },
  missBtn: { backgroundColor: '#451a1a' },
  missBtnActive: { backgroundColor: '#b91c1c' },
  multText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  numBtn: {
    width: '23%',
    paddingVertical: 14,
    borderRadius: 10,
    backgroundColor: '#121a2b',
    borderWidth: 1,
    borderColor: '#24314d',
    alignItems: 'center',
  },
  numText: { color: '#f3f6fc', fontSize: 16, fontWeight: '700' },
});
