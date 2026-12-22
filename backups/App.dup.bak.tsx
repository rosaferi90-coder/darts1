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

const STORAGE_KEY_V2 = 'darts1:snapshot:v2';
const STORAGE_KEY_V1 = 'darts1:snapshot:v1';

type ScreenMode = 'setup' | 'game';
type GameMode = 301 | 501 | 701;
type CheckoutMode = 'Double' | 'Straight';
type Multiplier = 'S' | 'D' | 'T' | 'MISS';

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

const STORAGE_KEY_V2 = 'darts1:snapshot:v2';
const STORAGE_KEY_V1 = 'darts1:snapshot:v1';

type ScreenMode = 'setup' | 'game';
type GameMode = 301 | 501 | 701;
type CheckoutMode = 'Double' | 'Straight';
type Multiplier = 'S' | 'D' | 'T' | 'MISS';

interface DartThrow {
  label: string;
  points: number;
  isDouble: boolean;
}

interface TurnRecord {
  playerIndex: number;
  startScore: number;
  endScore: number;
  points: number;
  bust: boolean;
  wonLeg: boolean;
  wonSet: boolean;
  darts: DartThrow[];
}

interface SnapshotV2 {
  version: 2;
  screen: ScreenMode;
  gameMode: GameMode;
  playerCount: number; // 1..4
  playerNames: [string, string, string, string];
  checkoutMode: CheckoutMode;
  legsTarget: number; // 1..10
  setsTarget: number; // 1..5
  starterIndex: number;
  activePlayer: number;
  scores: [number, number, number, number];
  legsWon: [number, number, number, number];
  setsWon: [number, number, number, number];
  turnStartScore: number;
  currentDarts: DartThrow[];
  turnBust: boolean;
  turnWonLeg: boolean;
  turnWonSet: boolean;
  history: TurnRecord[];
  matchWinner: number | null;
}

const GAME_MODES: GameMode[] = [301, 501, 701];
const PLAYER_COUNTS = [1, 2, 3, 4];
const LEG_TARGETS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SET_TARGETS = [1, 2, 3, 4, 5];
const NUMBER_GRID = Array.from({ length: 20 }, (_, i) => i + 1);
const DEFAULT_NAMES: [string, string, string, string] = [
  'Játékos 1',
  'Játékos 2',
  'Játékos 3',
  'Játékos 4',
];

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function normalizeGameMode(value: unknown): GameMode {
  if (value === 301 || value === 501 || value === 701) return value;
  return 501;
}

function sumDarts(darts: DartThrow[]): number {
  return darts.reduce((acc, d) => acc + d.points, 0);
}

function createSnapshotFromSetup(
  setup: Pick<
    SnapshotV2,
    'gameMode' | 'playerCount' | 'playerNames' | 'checkoutMode' | 'legsTarget' | 'setsTarget'
  >,
  screen: ScreenMode
): SnapshotV2 {
  const gameMode = normalizeGameMode(setup.gameMode);
  const playerCount = clampInt(setup.playerCount, 1, 4, 2);
  const legsTarget = clampInt(setup.legsTarget, 1, 10, 3);
  const setsTarget = clampInt(setup.setsTarget, 1, 5, 1);
  const checkoutMode: CheckoutMode = setup.checkoutMode === 'Straight' ? 'Straight' : 'Double';

  const playerNames: [string, string, string, string] = [
    (setup.playerNames[0] || DEFAULT_NAMES[0]).trim() || DEFAULT_NAMES[0],
    (setup.playerNames[1] || DEFAULT_NAMES[1]).trim() || DEFAULT_NAMES[1],
    (setup.playerNames[2] || DEFAULT_NAMES[2]).trim() || DEFAULT_NAMES[2],
    (setup.playerNames[3] || DEFAULT_NAMES[3]).trim() || DEFAULT_NAMES[3],
  ];

  return {
    version: 2,
    screen,
    gameMode,
    playerCount,
    playerNames,
    checkoutMode,
    legsTarget,
    setsTarget,
    starterIndex: 0,
    activePlayer: 0,
    scores: [gameMode, gameMode, gameMode, gameMode],
    legsWon: [0, 0, 0, 0],
    setsWon: [0, 0, 0, 0],
    turnStartScore: gameMode,
    currentDarts: [],
    turnBust: false,
    turnWonLeg: false,
    turnWonSet: false,
    history: [],
    matchWinner: null,
  };
}

function migrateOrParseSnapshot(raw: string): SnapshotV2 | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.version === 2) {
      const gameMode = normalizeGameMode(parsed.gameMode);
      const rawNames = Array.isArray(parsed.playerNames) ? parsed.playerNames : [];
      const rawScores = Array.isArray(parsed.scores) ? parsed.scores : [];
      const rawLegs = Array.isArray(parsed.legsWon) ? parsed.legsWon : [];
      const rawSets = Array.isArray(parsed.setsWon) ? parsed.setsWon : [];
      const playerCount = clampInt(parsed.playerCount, 1, 4, 2);
      const activePlayer = clampInt(parsed.activePlayer, 0, playerCount - 1, 0);
      const scores: [number, number, number, number] = [
        Number(rawScores[0] ?? gameMode),
        Number(rawScores[1] ?? gameMode),
        Number(rawScores[2] ?? gameMode),
        Number(rawScores[3] ?? gameMode),
      ];
      const currentDarts = Array.isArray(parsed.currentDarts)
        ? (parsed.currentDarts as DartThrow[]).slice(0, 3)
        : [];

      return {
        version: 2,
        screen: parsed.screen === 'game' ? 'game' : 'setup',
        gameMode,
        playerCount,
        playerNames: [
          String(rawNames[0] ?? DEFAULT_NAMES[0]),
          String(rawNames[1] ?? DEFAULT_NAMES[1]),
          String(rawNames[2] ?? DEFAULT_NAMES[2]),
          String(rawNames[3] ?? DEFAULT_NAMES[3]),
        ],
        checkoutMode: parsed.checkoutMode === 'Straight' ? 'Straight' : 'Double',
        legsTarget: clampInt(parsed.legsTarget, 1, 10, 3),
        setsTarget: clampInt(parsed.setsTarget, 1, 5, 1),
        starterIndex: clampInt(parsed.starterIndex, 0, playerCount - 1, 0),
        activePlayer,
        scores,
        legsWon: [
          Number(rawLegs[0] ?? 0),
          Number(rawLegs[1] ?? 0),
          Number(rawLegs[2] ?? 0),
          Number(rawLegs[3] ?? 0),
        ],
        setsWon: [
          Number(rawSets[0] ?? 0),
          Number(rawSets[1] ?? 0),
          Number(rawSets[2] ?? 0),
          Number(rawSets[3] ?? 0),
        ],
        turnStartScore:
          typeof parsed.turnStartScore === 'number'
            ? parsed.turnStartScore
            : scores[activePlayer] + sumDarts(currentDarts),
        currentDarts,
        turnBust: Boolean(parsed.turnBust),
        turnWonLeg: Boolean(parsed.turnWonLeg),
        turnWonSet: Boolean(parsed.turnWonSet),
        history: Array.isArray(parsed.history) ? (parsed.history as TurnRecord[]) : [],
        matchWinner:
          typeof parsed.matchWinner === 'number' &&
          parsed.matchWinner >= 0 &&
          parsed.matchWinner < playerCount
            ? parsed.matchWinner
            : null,
      };
    }

    if (parsed.version === 1) {
      const gameMode = normalizeGameMode(parsed.gameMode);
      return createSnapshotFromSetup(
        {
          gameMode,
          playerCount: 2,
          playerNames: [
            String(parsed.player1 ?? DEFAULT_NAMES[0]),
            String(parsed.player2 ?? DEFAULT_NAMES[1]),
            DEFAULT_NAMES[2],
            DEFAULT_NAMES[3],
          ],
          checkoutMode: parsed.checkoutMode === 'Straight' ? 'Straight' : 'Double',
          legsTarget: clampInt(parsed.legsTarget, 1, 10, 3),
          setsTarget: 1,
        },
        'setup'
      );
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [state, setState] = useState<SnapshotV2>(() =>
    createSnapshotFromSetup(
      {
        gameMode: 501,
        playerCount: 2,
        playerNames: [...DEFAULT_NAMES] as [string, string, string, string],
        checkoutMode: 'Double',
        legsTarget: 3,
        setsTarget: 1,
      },
      'setup'
    )
  );
  const [multiplier, setMultiplier] = useState<Multiplier>('S');
  const [hydrated, setHydrated] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rawV2 = await AsyncStorage.getItem(STORAGE_KEY_V2);
        const raw = rawV2 ?? (await AsyncStorage.getItem(STORAGE_KEY_V1));
        if (!raw || !active) return;
        const loaded = migrateOrParseSnapshot(raw);
        if (loaded && active) {
          setState(loaded);
        }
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
      AsyncStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state)).catch(() => {});
    }, 150);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [state, hydrated]);

  const activePlayerIndices = useMemo(
    () => Array.from({ length: state.playerCount }, (_, i) => i),
    [state.playerCount]
  );

  const turnLocked =
    state.matchWinner !== null ||
    state.turnBust ||
    state.turnWonLeg ||
    state.currentDarts.length >= 3;

  const handleStartMatch = () => {
    setMultiplier('S');
    setState((prev) => createSnapshotFromSetup(prev, 'game'));
  };

  const handleBackToSetup = () => {
    setMultiplier('S');
    setState((prev) => ({
      ...prev,
      screen: 'setup',
    }));
  };

  const handleNameChange = (index: number, value: string) => {
    setState((prev) => {
      const nextNames: [string, string, string, string] = [...prev.playerNames] as [
        string,
        string,
        string,
        string,
      ];
      nextNames[index] = value;
      return { ...prev, playerNames: nextNames };
    });
  };

  const handleThrowNumber = (base: number) => {
    if (turnLocked) return;

    const factor = multiplier === 'T' ? 3 : multiplier === 'D' ? 2 : multiplier === 'MISS' ? 0 : 1;
    const points = multiplier === 'MISS' ? 0 : base * factor;
    const isDouble =
      multiplier === 'D' || (multiplier === 'S' && base === 25 ? false : false);
    const label =
      multiplier === 'MISS'
        ? 'MISS'
        : base === 25 && multiplier === 'D'
          ? 'BULL'
          : `${multiplier}${base}`;

    const dart: DartThrow = { label, points, isDouble };

    setState((prev) => {
      const locked =
        prev.matchWinner !== null ||
        prev.turnBust ||
        prev.turnWonLeg ||
        prev.currentDarts.length >= 3;
      if (locked) return prev;

      const p = prev.activePlayer;
      const nextDarts = [...prev.currentDarts, dart];
      const totalInTurn = sumDarts(nextDarts);
      const remaining = prev.turnStartScore - totalInTurn;

      const isBust =
        remaining < 0 ||
        (prev.checkoutMode === 'Double' && remaining === 1) ||
        (prev.checkoutMode === 'Double' && remaining === 0 && !isDouble);

      if (isBust) {
        const nextScores: [number, number, number, number] = [...prev.scores] as [
          number,
          number,
          number,
          number,
        ];
        nextScores[p] = prev.turnStartScore;
        return {
          ...prev,
          scores: nextScores,
          currentDarts: nextDarts,
          turnBust: true,
        };
      }

      const nextScores: [number, number, number, number] = [...prev.scores] as [
        number,
        number,
        number,
        number,
      ];
      nextScores[p] = remaining;

      if (remaining === 0) {
        const nextLegs: [number, number, number, number] = [...prev.legsWon] as [
          number,
          number,
          number,
          number,
        ];
        const nextSets: [number, number, number, number] = [...prev.setsWon] as [
          number,
          number,
          number,
          number,
        ];
        nextLegs[p] += 1;

        let wonSet = false;
        let wonMatch = false;
        if (nextLegs[p] >= prev.legsTarget) {
          wonSet = true;
          nextSets[p] += 1;
          nextLegs[0] = 0;
          nextLegs[1] = 0;
          nextLegs[2] = 0;
          nextLegs[3] = 0;
          if (nextSets[p] >= prev.setsTarget) {
            wonMatch = true;
          }
        }

        return {
          ...prev,
          scores: nextScores,
          legsWon: nextLegs,
          setsWon: nextSets,
          currentDarts: nextDarts,
          turnWonLeg: true,
          turnWonSet: wonSet,
          matchWinner: wonMatch ? p : null,
        };
      }

      return {
        ...prev,
        scores: nextScores,
        currentDarts: nextDarts,
      };
    });

    setMultiplier('S');
  };

  const handleEndTurn = () => {
    setState((prev) => {
      const p = prev.activePlayer;
      const totalPoints = prev.turnBust ? 0 : sumDarts(prev.currentDarts);
      const record: TurnRecord = {
        playerIndex: p,
        startScore: prev.turnStartScore,
        endScore: prev.scores[p],
        points: totalPoints,
        bust: prev.turnBust,
        wonLeg: prev.turnWonLeg,
        wonSet: prev.turnWonSet,
        darts: prev.currentDarts,
      };

      if (prev.matchWinner !== null) {
        return prev;
      }

      let nextStarter = prev.starterIndex;
      let nextScores: [number, number, number, number] = [...prev.scores] as [
        number,
        number,
        number,
        number,
      ];
      let nextPlayer = (p + 1) % prev.playerCount;

      if (prev.turnWonLeg) {
        nextStarter = (prev.starterIndex + 1) % prev.playerCount;
        nextPlayer = nextStarter;
        nextScores = [prev.gameMode, prev.gameMode, prev.gameMode, prev.gameMode];
      }

      return {
        ...prev,
        starterIndex: nextStarter,
        activePlayer: nextPlayer,
        scores: nextScores,
        turnStartScore: nextScores[nextPlayer],
        currentDarts: [],
        turnBust: false,
        turnWonLeg: false,
        turnWonSet: false,
        history: [...prev.history, record],
      };
    });
    setMultiplier('S');
  };

  const handleUndo = () => {
    setState((prev) => {
      // 1) Ha van dobás az aktuális körben, egyesével vonja vissza
      if (prev.currentDarts.length > 0) {
        const remainingDarts = prev.currentDarts.slice(0, -1);
        const p = prev.activePlayer;
        const nextScores: [number, number, number, number] = [...prev.scores] as [
          number,
          number,
          number,
          number,
        ];
        const nextLegs: [number, number, number, number] = [...prev.legsWon] as [
          number,
          number,
          number,
          number,
        ];
        const nextSets: [number, number, number, number] = [...prev.setsWon] as [
          number,
          number,
          number,
          number,
        ];

        if (prev.turnWonLeg) {
          if (prev.turnWonSet) {
            nextSets[p] = Math.max(0, nextSets[p] - 1);
            nextLegs[0] = prev.legsTarget - 1;
            nextLegs[1] = prev.legsTarget - 1;
            nextLegs[2] = prev.legsTarget - 1;
            nextLegs[3] = prev.legsTarget - 1;
          } else {
            nextLegs[p] = Math.max(0, nextLegs[p] - 1);
          }
        }

        nextScores[p] = prev.turnStartScore - sumDarts(remainingDarts);

        return {
          ...prev,
          scores: nextScores,
          legsWon: nextLegs,
          setsWon: nextSets,
          currentDarts: remainingDarts,
          turnBust: false,
          turnWonLeg: false,
          turnWonSet: false,
          matchWinner: null,
        };
      }

      // 2) Ha az aktuális kör üres, az előző lezárt kört nyitja vissza
      if (prev.history.length === 0) return prev;
      const last = prev.history[prev.history.length - 1];
      const nextHistory = prev.history.slice(0, -1);
      const nextScores: [number, number, number, number] = [...prev.scores] as [
        number,
        number,
        number,
        number,
      ];
      const nextLegs: [number, number, number, number] = [...prev.legsWon] as [
        number,
        number,
        number,
        number,
      ];
      const nextSets: [number, number, number, number] = [...prev.setsWon] as [
        number,
        number,
        number,
        number,
      ];
      let nextStarter = prev.starterIndex;

      if (last.wonLeg) {
        nextStarter = (prev.starterIndex - 1 + prev.playerCount) % prev.playerCount;
        if (last.wonSet) {
          nextSets[last.playerIndex] = Math.max(0, nextSets[last.playerIndex] - 1);
          nextLegs[0] = prev.legsTarget - 1;
          nextLegs[1] = prev.legsTarget - 1;
          nextLegs[2] = prev.legsTarget - 1;
          nextLegs[3] = prev.legsTarget - 1;
        } else {
          nextLegs[last.playerIndex] = Math.max(0, nextLegs[last.playerIndex] - 1);
        }
        nextScores[0] = prev.gameMode;
        nextScores[1] = prev.gameMode;
        nextScores[2] = prev.gameMode;
        nextScores[3] = prev.gameMode;
      }

      const restoredDarts = Array.isArray(last.darts) ? last.darts : [];
      const lastDartRemoved = restoredDarts.slice(0, -1);
      nextScores[last.playerIndex] = last.startScore - sumDarts(lastDartRemoved);

      return {
        ...prev,
        starterIndex: nextStarter,
        activePlayer: last.playerIndex,
        scores: nextScores,
        legsWon: nextLegs,
        setsWon: nextSets,
        turnStartScore: last.startScore,
        currentDarts: lastDartRemoved,
        turnBust: false,
        turnWonLeg: false,
        turnWonSet: false,
        history: nextHistory,
        matchWinner: null,
      };
    });
    setMultiplier('S');
  };

  if (state.screen === 'setup') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>darts1 • v0.3</Text>
              <Text style={styles.subtitle}>Meccsbeállítások</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Játék típusa</Text>
            <View style={styles.row}>
              {GAME_MODES.map((m) => (
                <Pressable
                  key={m}
                  style={[styles.chip, styles.flex1, state.gameMode === m && styles.chipActive]}
                  onPress={() => setState((p) => ({ ...p, gameMode: m }))}
                >
                  <Text style={[styles.chipText, state.gameMode === m && styles.chipTextActive]}>
                    {m}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Játékosok száma (1–4)</Text>
            <View style={styles.row}>
              {PLAYER_COUNTS.map((c) => (
                <Pressable
                  key={c}
                  style={[styles.chip, styles.flex1, state.playerCount === c && styles.chipActive]}
                  onPress={() => setState((p) => ({ ...p, playerCount: c }))}
                >
                  <Text style={[styles.chipText, state.playerCount === c && styles.chipTextActive]}>
                    {c}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.namesWrap}>
              {activePlayerIndices.map((idx) => (
                <TextInput
                  key={idx}
                  style={styles.input}
                  value={state.playerNames[idx]}
                  onChangeText={(t) => handleNameChange(idx, t)}
                  placeholder={`Játékos ${idx + 1} neve`}
                  placeholderTextColor="#7c879c"
                />
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Kiszálló mód</Text>
            <View style={styles.row}>
              <Pressable
                style={[
                  styles.chip,
                  styles.flex1,
                  state.checkoutMode === 'Double' && styles.chipActive,
                ]}
                onPress={() => setState((p) => ({ ...p, checkoutMode: 'Double' }))}
              >
                <Text
                  style={[
                    styles.chipText,
                    state.checkoutMode === 'Double' && styles.chipTextActive,
                  ]}
                >
                  Dupla
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.chip,
                  styles.flex1,
                  state.checkoutMode === 'Straight' && styles.chipActive,
                ]}
                onPress={() => setState((p) => ({ ...p, checkoutMode: 'Straight' }))}
              >
                <Text
                  style={[
                    styles.chipText,
                    state.checkoutMode === 'Straight' && styles.chipTextActive,
                  ]}
                >
                  Egyszerű
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Legszám (1–10)</Text>
            <View style={styles.wrapRow}>
              {LEG_TARGETS.map((n) => (
                <Pressable
                  key={n}
                  style={[styles.chip, styles.smallChip, state.legsTarget === n && styles.chipActive]}
                  onPress={() => setState((p) => ({ ...p, legsTarget: n }))}
                >
                  <Text
                    style={[styles.chipText, state.legsTarget === n && styles.chipTextActive]}
                  >
                    {n}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Set szám (1–5)</Text>
            <View style={styles.row}>
              {SET_TARGETS.map((s) => (
                <Pressable
                  key={s}
                  style={[styles.chip, styles.flex1, state.setsTarget === s && styles.chipActive]}
                  onPress={() => setState((p) => ({ ...p, setsTarget: s }))}
                >
                  <Text style={[styles.chipText, state.setsTarget === s && styles.chipTextActive]}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Pressable style={styles.startBtn} onPress={handleStartMatch}>
            <Text style={styles.startBtnText}>Meccs indítása</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const winnerName = state.matchWinner !== null ? state.playerNames[state.matchWinner] : null;
  const turnSum = state.turnBust ? 0 : sumDarts(state.currentDarts);

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.flex1}>
            <Text style={styles.title} numberOfLines={1}>
              darts1 • v0.3
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {state.gameMode} • {state.checkoutMode === 'Double' ? 'Dupla' : 'Egyszerű'} • Leg:{' '}
              {state.legsTarget} • Set: {state.setsTarget}
            </Text>
          </View>
          <Pressable style={styles.secondaryBtnSmall} onPress={handleBackToSetup}>
            <Text style={styles.actionText}>Beállítások</Text>
          </Pressable>
        </View>

        {winnerName && (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>Győztes: {winnerName}</Text>
          </View>
        )}

        <View style={styles.wrapRow}>
          {activePlayerIndices.map((idx) => {
            const isActive = state.activePlayer === idx && state.matchWinner === null;
            return (
              <View
                key={idx}
                style={[
                  styles.scoreCard,
                  state.playerCount > 2 ? styles.scoreCardHalf : styles.flex1,
                  isActive && styles.scoreCardActive,
                ]}
              >
                <Text style={styles.scoreName} numberOfLines={1}>
                  {state.playerNames[idx]}
                </Text>
                <Text style={styles.scoreMeta}>
                  Set {state.setsWon[idx]}/{state.setsTarget} • Leg {state.legsWon[idx]}/
                  {state.legsTarget}
                </Text>
                <Text style={styles.scoreValue}>{state.scores[idx]}</Text>
                <Text style={styles.turnInfo}>
                  {isActive ? `Kör: ${turnSum} (${state.currentDarts.length}/3)` : 'Vár'}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.card}>
          <View style={styles.turnHeaderRow}>
            <Text style={styles.cardLabel}>
              Aktuális kör ({state.playerNames[state.activePlayer]})
            </Text>
            <Text style={[styles.turnStatus, state.turnBust && styles.bustText]}>
              {state.turnBust
                ? 'BUST — Kör vége kell'
                : state.turnWonLeg
                  ? 'KISZÁLLÓ — Kör vége kell'
                  : state.currentDarts.length >= 3
                    ? '3/3 nyíl — Kör vége kell'
                    : `Összeg: ${turnSum}`}
            </Text>
          </View>
          <View style={styles.row}>
            {[0, 1, 2].map((i) => {
              const d = state.currentDarts[i];
              return (
                <View key={i} style={[styles.dartBox, styles.flex1]}>
                  <Text style={styles.dartLabel}>{d ? d.label : '-'}</Text>
                  <Text style={styles.dartPts}>{d ? `${d.points} p` : ''}</Text>
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.row}>
          <Pressable style={[styles.actionBtn, styles.secondaryBtn]} onPress={handleUndo}>
            <Text style={styles.actionText}>Vissza</Text>
          </Pressable>
          <Pressable
            style={[
              styles.actionBtn,
              styles.primaryBtn,
              state.matchWinner !== null && styles.disabledBtn,
            ]}
            onPress={handleEndTurn}
            disabled={state.matchWinner !== null}
          >
            <Text style={styles.actionText}>Kör vége</Text>
          </Pressable>
        </View>

        <View style={styles.row}>
          {(['S', 'D', 'T', 'MISS'] as Multiplier[]).map((m) => (
            <Pressable
              key={m}
              style={[
                styles.multBtn,
                m === 'MISS' && styles.missBtn,
                multiplier === m && (m === 'MISS' ? styles.missBtnActive : styles.multBtnActive),
              ]}
              onPress={() => setMultiplier(m)}
            >
              <Text style={styles.multText}>{m}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.grid}>
          {NUMBER_GRID.map((n) => (
            <Pressable
              key={n}
              style={[styles.numBtn, turnLocked && styles.disabledBtn]}
              onPress={() => handleThrowNumber(n)}
              disabled={turnLocked}
            >
              <Text style={styles.numText}>{n}</Text>
            </Pressable>
          ))}
          <Pressable
            style={[styles.numBtn, styles.bullBtn, turnLocked && styles.disabledBtn]}
            onPress={() => handleThrowNumber(25)}
            disabled={turnLocked}
          >
            <Text style={styles.numText}>25 / BULL</Text>
          </Pressable>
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
  flex1: { flex: 1 },
  title: { color: '#f3f6fc', fontSize: 22, fontWeight: '800' },
  subtitle: { color: '#9aa7bd', fontSize: 12, marginTop: 2 },
  card: {
    backgroundColor: '#121a2b',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 8,
  },
  cardLabel: { color: '#9aa7bd', fontSize: 12, fontWeight: '600' },
  turnHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  turnStatus: { color: '#34d399', fontSize: 12, fontWeight: '700' },
  bustText: { color: '#f87171' },
  dartBox: {
    backgroundColor: '#0b101b',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#24314d',
    alignItems: 'center',
    gap: 2,
  },
  dartLabel: { color: '#f3f6fc', fontSize: 15, fontWeight: '800' },
  dartPts: { color: '#9aa7bd', fontSize: 11 },
  row: { flexDirection: 'row', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#1a253d',
    alignItems: 'center',
  },
  smallChip: { minWidth: 54 },
  chipActive: { backgroundColor: '#2563eb' },
  chipText: { color: '#cbd5e1', fontWeight: '700', fontSize: 14 },
  chipTextActive: { color: '#fff' },
  namesWrap: { gap: 8, marginTop: 4 },
  input: {
    backgroundColor: '#0b101b',
    color: '#f3f6fc',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#24314d',
  },
  startBtn: {
    backgroundColor: '#16a34a',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  startBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  banner: {
    backgroundColor: '#14532d',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#22c55e',
  },
  bannerText: { color: '#dcfce7', fontWeight: '700', textAlign: 'center' },
  scoreCard: {
    backgroundColor: '#121a2b',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 2,
  },
  scoreCardHalf: { width: '48%' },
  scoreCardActive: { borderColor: '#3b82f6', borderWidth: 2 },
  scoreName: { color: '#e2e8f0', fontSize: 13, fontWeight: '700' },
  scoreMeta: { color: '#9aa7bd', fontSize: 11 },
  scoreValue: { color: '#fff', fontSize: 30, fontWeight: '800' },
  turnInfo: { color: '#34d399', fontSize: 11, fontWeight: '600' },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  secondaryBtn: { backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  secondaryBtnSmall: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  primaryBtn: { backgroundColor: '#2563eb' },
  disabledBtn: { opacity: 0.45 },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 13 },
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
  bullBtn: { width: '48%' },
  numText: { color: '#f3f6fc', fontSize: 15, fontWeight: '700' },
});


interface TurnRecord {
  playerIndex: number;
  startScore: number;
  endScore: number;
  points: number;
  bust: boolean;
  wonLeg: boolean;
  wonSet: boolean;
}

interface SnapshotV2 {
  version: 2;
  screen: ScreenMode;
  gameMode: GameMode;
  playerCount: number; // 1..4
  playerNames: [string, string, string, string];
  checkoutMode: CheckoutMode;
  legsTarget: number; // 1..10
  setsTarget: number; // 1..5
  starterIndex: number;
  activePlayer: number;
  scores: [number, number, number, number];
  legsWon: [number, number, number, number];
  setsWon: [number, number, number, number];
  currentTurnPoints: number;
  currentTurnDarts: number;
  history: TurnRecord[];
  matchWinner: number | null;
}

const GAME_MODES: GameMode[] = [301, 501, 701];
const PLAYER_COUNTS = [1, 2, 3, 4];
const LEG_TARGETS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SET_TARGETS = [1, 2, 3, 4, 5];
const NUMBER_GRID = Array.from({ length: 20 }, (_, i) => i + 1);
const DEFAULT_NAMES: [string, string, string, string] = [
  'Játékos 1',
  'Játékos 2',
  'Játékos 3',
  'Játékos 4',
];

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function normalizeGameMode(value: unknown): GameMode {
  if (value === 301 || value === 501 || value === 701) return value;
  return 501;
}

function createSnapshotFromSetup(
  setup: Pick<
    SnapshotV2,
    'gameMode' | 'playerCount' | 'playerNames' | 'checkoutMode' | 'legsTarget' | 'setsTarget'
  >,
  screen: ScreenMode
): SnapshotV2 {
  const gameMode = normalizeGameMode(setup.gameMode);
  const playerCount = clampInt(setup.playerCount, 1, 4, 2);
  const legsTarget = clampInt(setup.legsTarget, 1, 10, 3);
  const setsTarget = clampInt(setup.setsTarget, 1, 5, 1);
  const checkoutMode: CheckoutMode = setup.checkoutMode === 'Straight' ? 'Straight' : 'Double';

  const playerNames: [string, string, string, string] = [
    (setup.playerNames[0] || DEFAULT_NAMES[0]).trim() || DEFAULT_NAMES[0],
    (setup.playerNames[1] || DEFAULT_NAMES[1]).trim() || DEFAULT_NAMES[1],
    (setup.playerNames[2] || DEFAULT_NAMES[2]).trim() || DEFAULT_NAMES[2],
    (setup.playerNames[3] || DEFAULT_NAMES[3]).trim() || DEFAULT_NAMES[3],
  ];

  return {
    version: 2,
    screen,
    gameMode,
    playerCount,
    playerNames,
    checkoutMode,
    legsTarget,
    setsTarget,
    starterIndex: 0,
    activePlayer: 0,
    scores: [gameMode, gameMode, gameMode, gameMode],
    legsWon: [0, 0, 0, 0],
    setsWon: [0, 0, 0, 0],
    currentTurnPoints: 0,
    currentTurnDarts: 0,
    history: [],
    matchWinner: null,
  };
}

function migrateOrParseSnapshot(raw: string): SnapshotV2 | null {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (parsed.version === 2) {
      const gameMode = normalizeGameMode(parsed.gameMode);
      const rawNames = Array.isArray(parsed.playerNames) ? parsed.playerNames : [];
      const rawScores = Array.isArray(parsed.scores) ? parsed.scores : [];
      const rawLegs = Array.isArray(parsed.legsWon) ? parsed.legsWon : [];
      const rawSets = Array.isArray(parsed.setsWon) ? parsed.setsWon : [];
      const playerCount = clampInt(parsed.playerCount, 1, 4, 2);

      return {
        version: 2,
        screen: parsed.screen === 'game' ? 'game' : 'setup',
        gameMode,
        playerCount,
        playerNames: [
          String(rawNames[0] ?? DEFAULT_NAMES[0]),
          String(rawNames[1] ?? DEFAULT_NAMES[1]),
          String(rawNames[2] ?? DEFAULT_NAMES[2]),
          String(rawNames[3] ?? DEFAULT_NAMES[3]),
        ],
        checkoutMode: parsed.checkoutMode === 'Straight' ? 'Straight' : 'Double',
        legsTarget: clampInt(parsed.legsTarget, 1, 10, 3),
        setsTarget: clampInt(parsed.setsTarget, 1, 5, 1),
        starterIndex: clampInt(parsed.starterIndex, 0, playerCount - 1, 0),
        activePlayer: clampInt(parsed.activePlayer, 0, playerCount - 1, 0),
        scores: [
          Number(rawScores[0] ?? gameMode),
          Number(rawScores[1] ?? gameMode),
          Number(rawScores[2] ?? gameMode),
          Number(rawScores[3] ?? gameMode),
        ],
        legsWon: [
          Number(rawLegs[0] ?? 0),
          Number(rawLegs[1] ?? 0),
          Number(rawLegs[2] ?? 0),
          Number(rawLegs[3] ?? 0),
        ],
        setsWon: [
          Number(rawSets[0] ?? 0),
          Number(rawSets[1] ?? 0),
          Number(rawSets[2] ?? 0),
          Number(rawSets[3] ?? 0),
        ],
        currentTurnPoints: Number(parsed.currentTurnPoints ?? 0),
        currentTurnDarts: Number(parsed.currentTurnDarts ?? 0),
        history: Array.isArray(parsed.history) ? (parsed.history as TurnRecord[]) : [],
        matchWinner:
          typeof parsed.matchWinner === 'number' &&
          parsed.matchWinner >= 0 &&
          parsed.matchWinner < playerCount
            ? parsed.matchWinner
            : null,
      };
    }

    if (parsed.version === 1) {
      const gameMode = normalizeGameMode(parsed.gameMode);
      const v1Scores = Array.isArray(parsed.scores) ? parsed.scores : [];
      const v1Legs = Array.isArray(parsed.legsWon) ? parsed.legsWon : [];
      return createSnapshotFromSetup(
        {
          gameMode,
          playerCount: 2,
          playerNames: [
            String(parsed.player1 ?? DEFAULT_NAMES[0]),
            String(parsed.player2 ?? DEFAULT_NAMES[1]),
            DEFAULT_NAMES[2],
            DEFAULT_NAMES[3],
          ],
          checkoutMode: parsed.checkoutMode === 'Straight' ? 'Straight' : 'Double',
          legsTarget: clampInt(parsed.legsTarget, 1, 10, 3),
          setsTarget: 1,
        },
        'setup'
      );
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [state, setState] = useState<SnapshotV2>(() =>
    createSnapshotFromSetup(
      {
        gameMode: 501,
        playerCount: 2,
        playerNames: [...DEFAULT_NAMES] as [string, string, string, string],
        checkoutMode: 'Double',
        legsTarget: 3,
        setsTarget: 1,
      },
      'setup'
    )
  );
  const [multiplier, setMultiplier] = useState<Multiplier>('S');
  const [hydrated, setHydrated] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const rawV2 = await AsyncStorage.getItem(STORAGE_KEY_V2);
        const raw = rawV2 ?? (await AsyncStorage.getItem(STORAGE_KEY_V1));
        if (!raw || !active) return;
        const loaded = migrateOrParseSnapshot(raw);
        if (loaded && active) {
          setState(loaded);
        }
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
      AsyncStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state)).catch(() => {});
    }, 150);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [state, hydrated]);

  const activePlayerIndices = useMemo(
    () => Array.from({ length: state.playerCount }, (_, i) => i),
    [state.playerCount]
  );

  const handleStartMatch = () => {
    setMultiplier('S');
    setState((prev) => createSnapshotFromSetup(prev, 'game'));
  };

  const handleBackToSetup = () => {
    setMultiplier('S');
    setState((prev) => ({
      ...prev,
      screen: 'setup',
    }));
  };

  const handleNameChange = (index: number, value: string) => {
    setState((prev) => {
      const nextNames: [string, string, string, string] = [...prev.playerNames] as [
        string,
        string,
        string,
        string,
      ];
      nextNames[index] = value;
      return { ...prev, playerNames: nextNames };
    });
  };

  const handleThrowNumber = (base: number) => {
    if (state.matchWinner !== null) return;
    const mult = multiplier === 'T' ? 3 : multiplier === 'D' ? 2 : multiplier === 'MISS' ? 0 : 1;
    const points = multiplier === 'MISS' ? 0 : base * mult;
    const p = state.activePlayer;
    const startScore = state.scores[p];
    const remaining = startScore - points;
    const count = state.playerCount;

    setState((prev) => {
      if (prev.matchWinner !== null) return prev;
      const nextDarts = prev.currentTurnDarts + 1;

      const isBust =
        remaining < 0 ||
        (prev.checkoutMode === 'Double' && remaining === 1) ||
        (prev.checkoutMode === 'Double' && remaining === 0 && multiplier !== 'D');

      if (isBust) {
        const nextPlayer = (p + 1) % count;
        return {
          ...prev,
          activePlayer: nextPlayer,
          currentTurnPoints: 0,
          currentTurnDarts: 0,
          history: [
            ...prev.history,
            {
              playerIndex: p,
              startScore,
              endScore: startScore,
              points: 0,
              bust: true,
              wonLeg: false,
              wonSet: false,
            },
          ],
        };
      }

      if (remaining === 0) {
        const nextLegs: [number, number, number, number] = [...prev.legsWon] as [
          number,
          number,
          number,
          number,
        ];
        const nextSets: [number, number, number, number] = [...prev.setsWon] as [
          number,
          number,
          number,
          number,
        ];
        nextLegs[p] += 1;

        let wonSet = false;
        let wonMatch = false;
        if (nextLegs[p] >= prev.legsTarget) {
          wonSet = true;
          nextSets[p] += 1;
          nextLegs[0] = 0;
          nextLegs[1] = 0;
          nextLegs[2] = 0;
          nextLegs[3] = 0;
          if (nextSets[p] >= prev.setsTarget) {
            wonMatch = true;
          }
        }

        const nextStarter = (prev.starterIndex + 1) % count;
        return {
          ...prev,
          legsWon: nextLegs,
          setsWon: nextSets,
          matchWinner: wonMatch ? p : null,
          starterIndex: nextStarter,
          activePlayer: nextStarter,
          scores: [prev.gameMode, prev.gameMode, prev.gameMode, prev.gameMode],
          currentTurnPoints: 0,
          currentTurnDarts: 0,
          history: [
            ...prev.history,
            {
              playerIndex: p,
              startScore,
              endScore: 0,
              points: prev.currentTurnPoints + points,
              bust: false,
              wonLeg: true,
              wonSet,
            },
          ],
        };
      }

      const nextScores: [number, number, number, number] = [...prev.scores] as [
        number,
        number,
        number,
        number,
      ];
      nextScores[p] = remaining;

      if (nextDarts >= 3) {
        const nextPlayer = (p + 1) % count;
        return {
          ...prev,
          scores: nextScores,
          activePlayer: nextPlayer,
          currentTurnPoints: 0,
          currentTurnDarts: 0,
          history: [
            ...prev.history,
            {
              playerIndex: p,
              startScore,
              endScore: remaining,
              points: prev.currentTurnPoints + points,
              bust: false,
              wonLeg: false,
              wonSet: false,
            },
          ],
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
      return {
        ...prev,
        activePlayer: (p + 1) % prev.playerCount,
        currentTurnPoints: 0,
        currentTurnDarts: 0,
        history: [
          ...prev.history,
          {
            playerIndex: p,
            startScore,
            endScore: prev.scores[p],
            points: prev.currentTurnPoints,
            bust: false,
            wonLeg: false,
            wonSet: false,
          },
        ],
      };
    });
    setMultiplier('S');
  };

  const handleUndo = () => {
    setState((prev) => {
      if (prev.history.length === 0) return prev;
      const last = prev.history[prev.history.length - 1];
      const nextHistory = prev.history.slice(0, -1);
      const nextScores: [number, number, number, number] = [...prev.scores] as [
        number,
        number,
        number,
        number,
      ];
      const nextLegs: [number, number, number, number] = [...prev.legsWon] as [
        number,
        number,
        number,
        number,
      ];
      const nextSets: [number, number, number, number] = [...prev.setsWon] as [
        number,
        number,
        number,
        number,
      ];
      let nextStarter = prev.starterIndex;

      if (last.wonLeg) {
        nextStarter = (prev.starterIndex - 1 + prev.playerCount) % prev.playerCount;
        if (last.wonSet) {
          nextSets[last.playerIndex] = Math.max(0, nextSets[last.playerIndex] - 1);
          nextLegs[0] = prev.legsTarget - 1;
          nextLegs[1] = prev.legsTarget - 1;
          nextLegs[2] = prev.legsTarget - 1;
          nextLegs[3] = prev.legsTarget - 1;
          nextLegs[last.playerIndex] = Math.max(0, prev.legsTarget - 1);
        } else {
          nextLegs[last.playerIndex] = Math.max(0, nextLegs[last.playerIndex] - 1);
        }
        nextScores[0] = prev.gameMode;
        nextScores[1] = prev.gameMode;
        nextScores[2] = prev.gameMode;
        nextScores[3] = prev.gameMode;
        nextScores[last.playerIndex] = last.startScore;
      } else {
        nextScores[last.playerIndex] = last.startScore;
      }

      return {
        ...prev,
        scores: nextScores,
        legsWon: nextLegs,
        setsWon: nextSets,
        starterIndex: nextStarter,
        activePlayer: last.playerIndex,
        currentTurnPoints: 0,
        currentTurnDarts: 0,
        history: nextHistory,
        matchWinner: null,
      };
    });
  };

  if (state.screen === 'setup') {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>darts1 • v0.2</Text>
              <Text style={styles.subtitle}>Meccsbeállítások</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Játék típusa</Text>
            <View style={styles.row}>
              {GAME_MODES.map((m) => (
                <Pressable
                  key={m}
                  style={[styles.chip, styles.flex1, state.gameMode === m && styles.chipActive]}
                  onPress={() => setState((p) => ({ ...p, gameMode: m }))}
                >
                  <Text style={[styles.chipText, state.gameMode === m && styles.chipTextActive]}>
                    {m}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Játékosok száma (1–4)</Text>
            <View style={styles.row}>
              {PLAYER_COUNTS.map((c) => (
                <Pressable
                  key={c}
                  style={[styles.chip, styles.flex1, state.playerCount === c && styles.chipActive]}
                  onPress={() => setState((p) => ({ ...p, playerCount: c }))}
                >
                  <Text style={[styles.chipText, state.playerCount === c && styles.chipTextActive]}>
                    {c}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.namesWrap}>
              {activePlayerIndices.map((idx) => (
                <TextInput
                  key={idx}
                  style={styles.input}
                  value={state.playerNames[idx]}
                  onChangeText={(t) => handleNameChange(idx, t)}
                  placeholder={`Játékos ${idx + 1} neve`}
                  placeholderTextColor="#7c879c"
                />
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Kiszálló mód</Text>
            <View style={styles.row}>
              <Pressable
                style={[
                  styles.chip,
                  styles.flex1,
                  state.checkoutMode === 'Double' && styles.chipActive,
                ]}
                onPress={() => setState((p) => ({ ...p, checkoutMode: 'Double' }))}
              >
                <Text
                  style={[
                    styles.chipText,
                    state.checkoutMode === 'Double' && styles.chipTextActive,
                  ]}
                >
                  Dupla
                </Text>
              </Pressable>
              <Pressable
                style={[
                  styles.chip,
                  styles.flex1,
                  state.checkoutMode === 'Straight' && styles.chipActive,
                ]}
                onPress={() => setState((p) => ({ ...p, checkoutMode: 'Straight' }))}
              >
                <Text
                  style={[
                    styles.chipText,
                    state.checkoutMode === 'Straight' && styles.chipTextActive,
                  ]}
                >
                  Egyszerű
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Legszám (1–10)</Text>
            <View style={styles.wrapRow}>
              {LEG_TARGETS.map((n) => (
                <Pressable
                  key={n}
                  style={[styles.chip, styles.smallChip, state.legsTarget === n && styles.chipActive]}
                  onPress={() => setState((p) => ({ ...p, legsTarget: n }))}
                >
                  <Text
                    style={[styles.chipText, state.legsTarget === n && styles.chipTextActive]}
                  >
                    {n}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>Set szám (1–5)</Text>
            <View style={styles.row}>
              {SET_TARGETS.map((s) => (
                <Pressable
                  key={s}
                  style={[styles.chip, styles.flex1, state.setsTarget === s && styles.chipActive]}
                  onPress={() => setState((p) => ({ ...p, setsTarget: s }))}
                >
                  <Text style={[styles.chipText, state.setsTarget === s && styles.chipTextActive]}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          <Pressable style={styles.startBtn} onPress={handleStartMatch}>
            <Text style={styles.startBtnText}>Meccs indítása</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const winnerName = state.matchWinner !== null ? state.playerNames[state.matchWinner] : null;

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.flex1}>
            <Text style={styles.title} numberOfLines={1}>
              darts1
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {state.gameMode} • {state.checkoutMode === 'Double' ? 'Dupla' : 'Egyszerű'} • Leg:{' '}
              {state.legsTarget} • Set: {state.setsTarget}
            </Text>
          </View>
          <Pressable style={styles.secondaryBtnSmall} onPress={handleBackToSetup}>
            <Text style={styles.actionText}>Beállítások</Text>
          </Pressable>
        </View>

        {winnerName && (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>Győztes: {winnerName}</Text>
          </View>
        )}

        <View style={styles.wrapRow}>
          {activePlayerIndices.map((idx) => {
            const isActive = state.activePlayer === idx && state.matchWinner === null;
            return (
              <View
                key={idx}
                style={[
                  styles.scoreCard,
                  state.playerCount > 2 ? styles.scoreCardHalf : styles.flex1,
                  isActive && styles.scoreCardActive,
                ]}
              >
                <Text style={styles.scoreName} numberOfLines={1}>
                  {state.playerNames[idx]}
                </Text>
                <Text style={styles.scoreMeta}>
                  Set {state.setsWon[idx]}/{state.setsTarget} • Leg {state.legsWon[idx]}/
                  {state.legsTarget}
                </Text>
                <Text style={styles.scoreValue}>{state.scores[idx]}</Text>
                <Text style={styles.turnInfo}>
                  {isActive ? `Kör: ${state.currentTurnPoints} (${state.currentTurnDarts}/3)` : 'Vár'}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.row}>
          <Pressable style={[styles.actionBtn, styles.secondaryBtn]} onPress={handleUndo}>
            <Text style={styles.actionText}>Vissza</Text>
          </Pressable>
          <Pressable style={[styles.actionBtn, styles.primaryBtn]} onPress={handleEndTurn}>
            <Text style={styles.actionText}>Kör vége</Text>
          </Pressable>
        </View>

        <View style={styles.row}>
          {(['S', 'D', 'T', 'MISS'] as Multiplier[]).map((m) => (
            <Pressable
              key={m}
              style={[
                styles.multBtn,
                m === 'MISS' && styles.missBtn,
                multiplier === m && (m === 'MISS' ? styles.missBtnActive : styles.multBtnActive),
              ]}
              onPress={() => setMultiplier(m)}
            >
              <Text style={styles.multText}>{m}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.grid}>
          {NUMBER_GRID.map((n) => (
            <Pressable key={n} style={styles.numBtn} onPress={() => handleThrowNumber(n)}>
              <Text style={styles.numText}>{n}</Text>
            </Pressable>
          ))}
          <Pressable style={[styles.numBtn, styles.bullBtn]} onPress={() => handleThrowNumber(25)}>
            <Text style={styles.numText}>25 / BULL</Text>
          </Pressable>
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
  flex1: { flex: 1 },
  title: { color: '#f3f6fc', fontSize: 22, fontWeight: '800' },
  subtitle: { color: '#9aa7bd', fontSize: 12, marginTop: 2 },
  card: {
    backgroundColor: '#121a2b',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 8,
  },
  cardLabel: { color: '#9aa7bd', fontSize: 12, fontWeight: '600' },
  row: { flexDirection: 'row', gap: 8 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#1a253d',
    alignItems: 'center',
  },
  smallChip: { minWidth: 54 },
  chipActive: { backgroundColor: '#2563eb' },
  chipText: { color: '#cbd5e1', fontWeight: '700', fontSize: 14 },
  chipTextActive: { color: '#fff' },
  namesWrap: { gap: 8, marginTop: 4 },
  input: {
    backgroundColor: '#0b101b',
    color: '#f3f6fc',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#24314d',
  },
  startBtn: {
    backgroundColor: '#16a34a',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  startBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  banner: {
    backgroundColor: '#14532d',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#22c55e',
  },
  bannerText: { color: '#dcfce7', fontWeight: '700', textAlign: 'center' },
  scoreCard: {
    backgroundColor: '#121a2b',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 2,
  },
  scoreCardHalf: { width: '48%' },
  scoreCardActive: { borderColor: '#3b82f6', borderWidth: 2 },
  scoreName: { color: '#e2e8f0', fontSize: 13, fontWeight: '700' },
  scoreMeta: { color: '#9aa7bd', fontSize: 11 },
  scoreValue: { color: '#fff', fontSize: 30, fontWeight: '800' },
  turnInfo: { color: '#34d399', fontSize: 11, fontWeight: '600' },
  actionBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  secondaryBtn: { backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  secondaryBtnSmall: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  primaryBtn: { backgroundColor: '#2563eb' },
  actionText: { color: '#fff', fontWeight: '700', fontSize: 13 },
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
  bullBtn: { width: '48%' },
  numText: { color: '#f3f6fc', fontSize: 15, fontWeight: '700' },
});
