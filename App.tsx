import * as Speech from 'expo-speech';
import * as NavigationBar from 'expo-navigation-bar';
function pickRandomStarter(playerCount: number): number {
  if (playerCount <= 1) return 0;
  return Math.floor(Math.random() * playerCount);
}

﻿import { matchesToJson, matchesToCsv } from './src/utils/matchExport';
import React, { useEffect, useMemo, useRef, useState, useCallback} from 'react';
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
import { BoardTabScreen } from './src/components/BoardTabScreen';
import { CompareTabScreen } from './src/components/CompareTabScreen';
import type { BoardMarker } from './src/components/DartMarkersLayer';
import { MatchRecord, summarizeMatches } from './src/utils/matchHistory';
import { computeOverallLogSummary, computePerPlayerMatchStats, LogTurnLike } from './src/utils/matchLogMetrics';
import { playDartsFeedback } from './src/utils/dartsSound';
import { SoundTestBar } from './src/components/SoundTestBar';
import { ErrorBoundary } from './src/components/ErrorBoundary';
import { StatsScreen } from './src/screens/StatsScreen';
import { Stats2Screen } from './src/screens/Stats2Screen';
import { Stats3Screen } from './src/screens/Stats3Screen';

const STORAGE_KEY_V2 = 'darts1:snapshot:v2';
const STORAGE_KEY_V1 = 'darts1:snapshot:v1';
const DAY_MS = 24 * 60 * 60 * 1000;

type ScreenMode = 'setup' | 'game';
type GameTab = 'score' | 'stats' | 'log' | 'milestones' | 'league' | 'board' | 'compare' | 'stats2' | 'stats3';
type RangeFilter = '14d' | '30d' | '360d' | 'all';
type GameMode = 301 | 501 | 701;
type CheckoutMode = 'Double' | 'Straight';
type Multiplier = 'S' | 'D' | 'T' | 'MISS';

interface DartThrow {
  label: string;
  points: number;
  isDouble: boolean;
}

interface TurnRecord {
  timestamp: number;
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
  playerCount: number;
  playerNames: [string, string, string, string];
  checkoutMode: CheckoutMode;
  showCheckoutTable: boolean;
  legsTarget: number;
  setsTarget: number;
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

const RANGE_OPTIONS: { key: RangeFilter; label: string; days: number | null }[] = [
  { key: '14d', label: '14 napos', days: 14 },
  { key: '30d', label: '30 napos', days: 30 },
  { key: '360d', label: '360 napos', days: 360 },
  { key: 'all', label: 'Összes', days: null },
];

const BOGEY_NUMBERS = new Set([169, 168, 166, 165, 163, 162, 159]);

function buildCheckoutTargets(mode: CheckoutMode): { label: string; value: number }[] {
  const targets: { label: string; value: number }[] = [];

  if (mode === 'Straight') {
    targets.push({ label: 'BULL', value: 50 });
    targets.push({ label: '25', value: 25 });
    for (let n = 20; n >= 1; n--) {
      targets.push({ label: `T${n}`, value: n * 3 });
      targets.push({ label: `D${n}`, value: n * 2 });
      targets.push({ label: `${n}`, value: n });
    }
    return targets;
  }

  targets.push({ label: 'BULL', value: 50 });
  for (let n = 20; n >= 1; n--) {
    targets.push({ label: `D${n}`, value: n * 2 });
  }
  return targets;
}

const DART_OPTIONS: { label: string; value: number }[] = (() => {
  const list: { label: string; value: number }[] = [
    { label: 'BULL', value: 50 },
    { label: '25', value: 25 },
  ];
  for (let n = 20; n >= 1; n--) {
    list.push({ label: `T${n}`, value: n * 3 });
    list.push({ label: `D${n}`, value: n * 2 });
    list.push({ label: `${n}`, value: n });
  }
  return list;
})();

function getCheckoutHint(score: number, mode: CheckoutMode, dartsLeft: number): string {
  if (score <= 1 || dartsLeft <= 0) return 'Nincs kiszálló';

  if (mode === 'Double' && (score > 170 || BOGEY_NUMBERS.has(score))) {
    return 'Bogey / 170 felett — nincs kiszálló';
  }

  const finishes = buildCheckoutTargets(mode).filter((t) => t.value <= score);

  for (const f of finishes) {
    if (f.value === score) return f.label;
  }
  if (dartsLeft === 1) return 'Nincs 1 nyilas kiszálló';

  for (const d1 of DART_OPTIONS) {
    for (const f of finishes) {
      if (d1.value + f.value === score) return `${d1.label} → ${f.label}`;
    }
  }
  if (dartsLeft === 2) return 'Nincs 2 nyilas kiszálló';

  for (const d1 of DART_OPTIONS) {
    if (d1.value >= score) continue;
    for (const d2 of DART_OPTIONS) {
      const rem = score - d1.value - d2.value;
      if (rem <= 0) continue;
      const f = finishes.find((item) => item.value === rem);
      if (f) return `${d1.label} → ${d2.label} → ${f.label}`;
    }
  }

  return 'Nincs kiszálló';
}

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

function filterHistoryByRange(history: TurnRecord[], range: RangeFilter): TurnRecord[] {
  const opt = RANGE_OPTIONS.find((r) => r.key === range);
  if (!opt || opt.days === null) return history;
  const cutoff = Date.now() - opt.days * DAY_MS;
  return history.filter((item) => item.timestamp >= cutoff);
}

function createSnapshotFromSetup(
  setup: Pick<
    SnapshotV2,
    | 'gameMode'
    | 'playerCount'
    | 'playerNames'
    | 'checkoutMode'
    | 'showCheckoutTable'
    | 'legsTarget'
    | 'setsTarget'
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
    showCheckoutTable: Boolean(setup.showCheckoutTable),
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
      const now = Date.now();
      const rawHistory = Array.isArray(parsed.history) ? parsed.history : [];
      const history: TurnRecord[] = rawHistory.map((item, idx) => {
        const rec = item as Partial<TurnRecord>;
        return {
          timestamp:
            typeof rec.timestamp === 'number'
              ? rec.timestamp
              : now - (rawHistory.length - idx) * 60000,
          playerIndex: clampInt(rec.playerIndex, 0, playerCount - 1, 0),
          startScore: Number(rec.startScore ?? gameMode),
          endScore: Number(rec.endScore ?? gameMode),
          points: Number(rec.points ?? 0),
          bust: Boolean(rec.bust),
          wonLeg: Boolean(rec.wonLeg),
          wonSet: Boolean(rec.wonSet),
          darts: Array.isArray(rec.darts) ? rec.darts : [],
        };
      });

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
        showCheckoutTable:
          typeof parsed.showCheckoutTable === 'boolean' ? parsed.showCheckoutTable : true,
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
        history,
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
          showCheckoutTable: true,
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

function RangeSelector({
  value,
  onChange,
}: {
  value: RangeFilter;
  onChange: (next: RangeFilter) => void;
}) {
  return (
    <>
      <StatusBar hidden translucent /><View style={styles.row}>
{RANGE_OPTIONS.map((opt) => (
        <Pressable
          key={opt.key}
          style={[styles.rangeBtn, styles.flex1, value === opt.key && styles.chipActive]}
          onPress={() => onChange(opt.key)}
        >
          <Text style={[styles.rangeText, value === opt.key && styles.chipTextActive]}>
            {opt.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const LEAGUE_TARGET_LEGS = 30;
const LEAGUE_TARGET_ROUNDS = 10;
const LEAGUE_STORAGE_KEY = '@darts1/league_v1';

interface LeagueFixture {
  id: string;
  round: number;
  homeIdx: number;
  awayIdx: number;
  homeLegs: number;
  awayLegs: number;
  finished: boolean;
}

interface LeagueState {
  name: string;
  players: string[];
  fixtures: LeagueFixture[];
}

function buildRoundRobinFixtures(players: string[]): LeagueFixture[] {
  const n = players.length;
  if (n < 2) return [];
  const list = players.map((_, i) => i);
  const hasBye = n % 2 === 1;
  if (hasBye) list.push(-1);
  const total = list.length;
  const cycleRounds = total - 1;
  const half = total / 2;
  const baseFixtures: Omit<LeagueFixture, 'id' | 'round'>[] = [];

  for (let r = 0; r < cycleRounds; r++) {
    for (let i = 0; i < half; i++) {
      const home = list[i];
      const away = list[total - 1 - i];
      if (home !== -1 && away !== -1) {
        baseFixtures.push({
          homeIdx: r % 2 === 0 ? home : away,
          awayIdx: r % 2 === 0 ? away : home,
          homeLegs: 0,
          awayLegs: 0,
          finished: false,
        });
      }
    }
    const fixed = list[0];
    const rest = list.slice(1);
    rest.unshift(rest.pop()!);
    list.splice(0, list.length, fixed, ...rest);
  }

  const fixtures: LeagueFixture[] = [];
  for (let round = 1; round <= LEAGUE_TARGET_ROUNDS; round++) {
    const template = baseFixtures[(round - 1) % baseFixtures.length];
    const swapSides = round % 2 === 0;
    fixtures.push({
      id: `r${round}-${template.homeIdx}-${template.awayIdx}`,
      round,
      homeIdx: swapSides ? template.awayIdx : template.homeIdx,
      awayIdx: swapSides ? template.homeIdx : template.awayIdx,
      homeLegs: 0,
      awayLegs: 0,
      finished: false,
    });
  }
  return fixtures;
}

function normalizeLeagueState(raw: unknown, fallbackPlayers: string[]): LeagueState {
  const safeFallback =
    fallbackPlayers.length >= 2 ? fallbackPlayers : ['Játékos 1', 'Játékos 2'];
  if (!raw || typeof raw !== 'object') {
    return {
      name: 'H?zi bajnoks?g',
      players: safeFallback,
      fixtures: buildRoundRobinFixtures(safeFallback),
    };
  }

  const obj = raw as Partial<LeagueState>;
  const players =
    Array.isArray(obj.players) && obj.players.length >= 2
      ? obj.players.map((p, i) =>
          typeof p === 'string' && p.trim() ? p.trim() : `Játékos ${i + 1}`
        )
      : safeFallback;

  const rawFixtures = Array.isArray(obj.fixtures) ? obj.fixtures : [];
  const fixtures: LeagueFixture[] = rawFixtures
    .filter((f): f is LeagueFixture => Boolean(f && typeof f === 'object'))
    .map((f, i) => ({
      id: typeof f.id === 'string' && f.id ? f.id : `r${i + 1}-${i}`,
      round: typeof f.round === 'number' && Number.isFinite(f.round) ? f.round : i + 1,
      homeIdx: clampInt(f.homeIdx, 0, players.length - 1, 0),
      awayIdx: clampInt(
        f.awayIdx,
        0,
        players.length - 1,
        Math.min(1, players.length - 1)
      ),
      homeLegs:
        typeof f.homeLegs === 'number' && Number.isFinite(f.homeLegs)
          ? Math.max(0, f.homeLegs)
          : 0,
      awayLegs:
        typeof f.awayLegs === 'number' && Number.isFinite(f.awayLegs)
          ? Math.max(0, f.awayLegs)
          : 0,
      finished: Boolean(f.finished),
    }));

  return {
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'H?zi bajnoks?g',
    players,
    fixtures: fixtures.length > 0 ? fixtures : buildRoundRobinFixtures(players),
  };
}


function pickRandomStarterIndex(playerCount: number): number {
  if (playerCount <= 1) return 0;
  const cryptoObj = globalThis.crypto;
  if (cryptoObj?.getRandomValues) {
    const maxUnbiased = Math.floor(0xffffffff / playerCount) * playerCount;
    const buf = new Uint32Array(1);
    let value = 0;
    do {
      cryptoObj.getRandomValues(buf);
      value = buf[0];
    } while (value >= maxUnbiased);
    return value % playerCount;
  }
  return Math.floor(Math.random() * playerCount);
}

export default function App() {
  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await NavigationBar.setVisibilityAsync('hidden');
        await NavigationBar.setBehaviorAsync('overlay-swipe');
      } catch {
        // ignore on unsupported platforms
      }
    })();
    return () => {
      mounted = false;
      void mounted;
    };
  }, []);

  const [state, setState] = useState<SnapshotV2>(() =>
    createSnapshotFromSetup(
      {
        gameMode: 501,
        playerCount: 2,
        playerNames: [...DEFAULT_NAMES] as [string, string, string, string],
        checkoutMode: 'Double',
        showCheckoutTable: true,
        legsTarget: 3,
        setsTarget: 1,
      },
      'setup'
    )
  );
  const [activeTab, setActiveTab] = useState<GameTab>('score');
  const [voiceCalloutEnabled, setVoiceCalloutEnabled] = useState<boolean>(true);
  const [matchRecords, setMatchRecords] = useState<MatchRecord[]>([]);
  const [pendingSaveMatch, setPendingSaveMatch] = useState<any>(null);
  const confirmSavePendingMatch = () => {
    if (!pendingSaveMatch) return;
    setMatchRecords((prev: any[]) => [pendingSaveMatch, ...prev]);
    setPendingSaveMatch(null);
  };
  const discardPendingMatch = () => setPendingSaveMatch(null);
  const matchSummary = useMemo(() => summarizeMatches(matchRecords), [matchRecords]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem('darts1_match_records_v1')
      .then((rawJson) => {
        if (!active || !rawJson) return;
        const parsed = JSON.parse(rawJson) as MatchRecord[];
        if (Array.isArray(parsed)) setMatchRecords(parsed);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const recordMatchOutcome = useCallback(
    async (params: {
      gameMode: 301 | 501 | 701;
      players: string[];
      winnerIndex: number;
      humanIndex?: number;
    }) => {
      const humanIndex = params.humanIndex ?? 0;
      const suffix = Math.random().toString(36).slice(2, 7);
      const playerStats = params.players.map((playerName, idx) => {
        const pTurns = state.history.filter((t) => (t.playerIndex ?? 0) === idx);
        const pSummary = computeOverallLogSummary(
          pTurns.length > 0 ? [{ turns: pTurns as LogTurnLike[] }] : [],
        );
        return {
          playerIndex: idx,
          playerName,
          dartsThrown: pSummary.totalDarts,
          checkoutDarts: pSummary.totalCheckoutDarts,
          checkoutsHit: pTurns.filter((t) => t.wonLeg || t.wonSet).length,
        };
      });

      const entry: MatchRecord = {
        id: String(Date.now()) + '-' + suffix,
        endedAt: new Date().toISOString(),
        gameMode: params.gameMode,
        players: params.players,
        winnerIndex: params.winnerIndex,
        humanIndex,
        result: params.winnerIndex === humanIndex ? 'W' : 'L',
        playerStats,
      };
      setMatchRecords((prev) => {
        const next = [entry, ...prev].slice(0, 200);
        AsyncStorage.setItem('darts1_match_records_v1', JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    [state.history]
  );

  const lastRecordedMatchRef = useRef<string | null>(null);
  useEffect(() => {
    const snap = state as any;
    const winner = snap?.matchWinner;
    if (winner === null || winner === undefined) {
      lastRecordedMatchRef.current = null;
      return;
    }
    const rawPlayers = Array.isArray(snap?.playerNames) ? snap.playerNames : Array.isArray(snap?.players) ? snap.players : [];
    const playersList: string[] = rawPlayers.length
      ? rawPlayers.map((pl: any, idx: number) => (typeof pl === 'string' ? pl : pl?.name ?? `Jatekos ${idx + 1}`))
      : ['Jatekos 1', 'Jatekos 2'];
    const legsKey = Array.isArray(snap?.legsWon) ? snap.legsWon.join('-') : Array.isArray(snap?.legWins) ? snap.legWins.join('-') : Array.isArray(snap?.legs) ? snap.legs.join('-') : String(snap?.legNumber ?? '');
    const matchKey = `${winner}:${snap?.gameMode ?? 501}:${legsKey}`;
    if (lastRecordedMatchRef.current === matchKey) return;
    lastRecordedMatchRef.current = matchKey;

    const modeVal = (snap?.gameMode === 301 || snap?.gameMode === 701 ? snap.gameMode : 501) as 301 | 501 | 701;
    void recordMatchOutcome({
      gameMode: modeVal,
      players: playersList,
      winnerIndex: winner,
      humanIndex: 0,
    });
    void playDartsFeedback(winner === 0 ? 'win' : 'loss', {
      playerName: playersList[winner],
      scoreText: winner === 0 ? 'Gyozelem' : 'Vereseg',
    });
  }, [state, recordMatchOutcome]);

  const [league, setLeague] = useState<LeagueState>(() => ({
    name: 'H?zi bajnoks?g',
    players: ['Játékos 1', 'Játékos 2'],
    fixtures: buildRoundRobinFixtures(['Játékos 1', 'Játékos 2']),
  }));
  const [leagueStatus, setLeagueStatus] = useState<string>('');
  const [leagueHydrated, setLeagueHydrated] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(LEAGUE_STORAGE_KEY);
        if (!active) return;
        if (raw) {
          const parsed = JSON.parse(raw) as unknown;
          setLeague((prev) => normalizeLeagueState(parsed, prev.players));
          setLeagueStatus('Bajnokság állása betöltve.');
        }
      } catch {
        // Hib?s ment?s eset?n marad az alap?rtelmezett 10 fordul?s sorsol?s
      } finally {
        if (active) setLeagueHydrated(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!leagueHydrated) return;
    AsyncStorage.setItem(LEAGUE_STORAGE_KEY, JSON.stringify(league)).catch(() => {});
  }, [league, leagueHydrated]);

  const leagueStandings = useMemo(() => {
    const rows = league.players.map((name, idx) => ({
      idx,
      name,
      played: 0,
      won: 0,
      lost: 0,
      legsFor: 0,
      legsAgainst: 0,
      points: 0,
    }));
    const isTwoPlayerLeague = league.players.length === 2;

    for (const f of league.fixtures) {
      if (!f.finished) continue;
      const home = rows[f.homeIdx];
      const away = rows[f.awayIdx];
      if (!home || !away) continue;
      home.played += 1;
      away.played += 1;
      home.legsFor += f.homeLegs;
      home.legsAgainst += f.awayLegs;
      away.legsFor += f.awayLegs;
      away.legsAgainst += f.homeLegs;

      if (f.homeLegs > f.awayLegs) {
        home.won += 1;
        home.points += 2;
        away.lost += 1;
        away.points += isTwoPlayerLeague ? 1 : 0;
      } else if (f.awayLegs > f.homeLegs) {
        away.won += 1;
        away.points += 2;
        home.lost += 1;
        home.points += isTwoPlayerLeague ? 1 : 0;
      } else {
        home.points += 1;
        away.points += 1;
      }
    }

    return rows.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const diffA = a.legsFor - a.legsAgainst;
      const diffB = b.legsFor - b.legsAgainst;
      if (diffB !== diffA) return diffB - diffA;
      return b.legsFor - a.legsFor;
    });
  }, [league]);

  const handleGenerateLeagueFromMatch = () => {
    const roster = state.playerNames
      .slice(0, state.playerCount)
      .map((n, i) => n.trim() || `Játékos ${i + 1}`);
    const uniqueRoster = roster.length >= 2 ? roster : ['Játékos 1', 'Játékos 2'];
    setLeague({
      name: `${state.gameMode} Bajnoks?g`,
      players: uniqueRoster,
      fixtures: buildRoundRobinFixtures(uniqueRoster),
    });
    setLeagueStatus(`10 fordulós sorsolás elkészült (${uniqueRoster.length} fő, 30 leg cél).`);
  };

  const handleOpenLeagueFromSetup = () => {
    const roster = state.playerNames
      .slice(0, state.playerCount)
      .map((n, i) => n.trim() || `Játékos ${i + 1}`);
    const uniqueRoster = roster.length >= 2 ? roster : ['Játékos 1', 'Játékos 2'];
    setLeague((prev) => ({
      ...prev,
      players: uniqueRoster,
      fixtures:
        prev.fixtures &&
        prev.fixtures.length > 0 &&
        prev.players.join('|') === uniqueRoster.join('|')
          ? prev.fixtures
          : buildRoundRobinFixtures(uniqueRoster),
    }));
    setActiveTab('league');
    setState((prev) => ({ ...prev, screen: 'game' }));
  };

  const handleToggleFixtureResult = (fixtureId: string) => {
    setLeague((prev) => ({
      ...prev,
      fixtures: prev.fixtures.map((f) => {
        if (f.id !== fixtureId) return f;
        if (!f.finished) {
          return {
            ...f,
            homeLegs: LEAGUE_TARGET_LEGS,
            awayLegs: Math.max(0, LEAGUE_TARGET_LEGS - 1),
            finished: true,
          };
        }
        return { ...f, homeLegs: 0, awayLegs: 0, finished: false };
      }),
    }));
  };

  const handleApplyCurrentMatchToFixture = (fixtureId: string) => {
    setLeague((prev) => {
      const target = prev.fixtures.find((f) => f.id === fixtureId);
      if (!target) return prev;
      const homeName = prev.players[target.homeIdx] ?? '';
      const awayName = prev.players[target.awayIdx] ?? '';
      const activeNames = state.playerNames.slice(0, state.playerCount);
      const hIdx = activeNames.indexOf(homeName) !== -1 ? activeNames.indexOf(homeName) : 0;
      const aIdx = activeNames.indexOf(awayName) !== -1 ? activeNames.indexOf(awayName) : 1;
      const hLegs = state.legsWon?.[hIdx] ?? 0;
      const aLegs = state.legsWon?.[aIdx] ?? 0;
      if (hLegs === 0 && aLegs === 0) {
        setLeagueStatus('Az aktu?lis meccsben m?g nincs nyert leg.');
        return prev;
      }
      setLeagueStatus(`Átvéve: ${homeName} ${hLegs} - ${aLegs} ${awayName}`);
      return {
        ...prev,
        fixtures: prev.fixtures.map((f) =>
          f.id === fixtureId ? { ...f, homeLegs: hLegs, awayLegs: aLegs, finished: true } : f
        ),
      };
    });
  };
  const [statsRange, setStatsRange] = useState<RangeFilter>('all');
  const [statsSummaryText, setStatsSummaryText] = useState<string>('');
  const [statsCopyStatus, setStatsCopyStatus] = useState<string>('');
  const [logRange, setLogRange] = useState<RangeFilter>('all');
  const [logPlayer, setLogPlayer] = useState<'all' | number>('all');
  const [milestoneRange, setMilestoneRange] = useState<RangeFilter>('all');
  const [milestonePlayer, setMilestonePlayer] = useState<'all' | number>('all');
  const [multiplier, setMultiplier] = useState<Multiplier>('S');
  const [starterNotice, setStarterNotice] = useState<string>('');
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

  const statsHistory = useMemo(
    () => filterHistoryByRange(state.history, statsRange),
    [state.history, statsRange]
  );
  const logHistory = useMemo(
    () => filterHistoryByRange(state.history, logRange),
    [state.history, logRange]
  );
  const scopedLogHistory = useMemo(
    () =>
      logPlayer === 'all'
        ? logHistory
        : logHistory.filter((t) => t.playerIndex === logPlayer),
    [logHistory, logPlayer]
  );
  const milestoneHistory = useMemo(
    () => filterHistoryByRange(state.history, milestoneRange),
    [state.history, milestoneRange]
  );

  const playerStats = useMemo(() => {
    // Leg-blokkok bontása a szűrt előzményekből (többjátékos becsléshez)
    const legWinners: number[] = [];
    const matchWinners: number[] = [];
    let legsInCurrentMatch = 0;
    let setsInCurrentMatch: Record<number, number> = {};

    for (const rec of statsHistory) {
      if (rec.wonLeg) {
        legWinners.push(rec.playerIndex);
        legsInCurrentMatch += 1;
        if (rec.wonSet) {
          setsInCurrentMatch[rec.playerIndex] = (setsInCurrentMatch[rec.playerIndex] ?? 0) + 1;
          legsInCurrentMatch = 0;
          if (setsInCurrentMatch[rec.playerIndex] >= state.setsTarget) {
            matchWinners.push(rec.playerIndex);
            setsInCurrentMatch = {};
          }
        } else if (state.setsTarget === 1 && legsInCurrentMatch >= state.legsTarget) {
          matchWinners.push(rec.playerIndex);
          legsInCurrentMatch = 0;
        }
      }
    }

    const totalLegs = legWinners.length;
    const totalMatches = matchWinners.length;

    return activePlayerIndices.map((idx) => {
      const turns = statsHistory.filter((t) => t.playerIndex === idx);
      const totalPoints = turns.reduce((acc, t) => acc + (t.bust ? 0 : t.points), 0);
      const avgTurn = turns.length > 0 ? (totalPoints / turns.length).toFixed(1) : '0.0';
      const nonBustPoints = turns.filter((t) => !t.bust).map((t) => t.points);
      const minTurn = nonBustPoints.length > 0 ? Math.min(...nonBustPoints) : '-';
      const maxTurn = nonBustPoints.length > 0 ? Math.max(...nonBustPoints) : '-';
      const wins = turns.filter((t) => t.wonLeg).length;
      const winRate = turns.length > 0 ? `${Math.round((wins / turns.length) * 100)}%` : '0%';

      const legsWon = legWinners.filter((w) => w === idx).length;
      const legsLost = state.playerCount > 1 ? Math.max(0, totalLegs - legsWon) : 0;
      const setsWon = turns.filter((t) => t.wonSet).length;
      const matchesWon = matchWinners.filter((w) => w === idx).length;
      const matchesLost = state.playerCount > 1 ? Math.max(0, totalMatches - matchesWon) : 0;
      const matchWinRate =
        matchesWon + matchesLost > 0
          ? `${Math.round((matchesWon / (matchesWon + matchesLost)) * 100)}%`
          : '-';

      return {
        idx,
        name: state.playerNames[idx],
        turns: turns.length,
        avgTurn,
        minTurn,
        maxTurn,
        wins,
        winRate,
        legsWon,
        legsLost,
        setsWon,
        matchesWon,
        matchesLost,
        matchWinRate,
      };
    });
  }, [activePlayerIndices, statsHistory, state.playerNames, state.playerCount, state.legsTarget, state.setsTarget]);

  const milestoneSummary = useMemo(() => {
    const scopedHistory =
      milestonePlayer === 'all'
        ? milestoneHistory
        : milestoneHistory.filter((t) => t.playerIndex === milestonePlayer);

    const thresholds = [21, 26, 30, 60, 90, 120, 150];
    const counts = thresholds.map((th) => ({
      label: `${th} pont`,
      count: scopedHistory.filter((t) => !t.bust && t.points === th).length,
    }));
    const over170 = scopedHistory.filter((t) => !t.bust && t.points >= 170).length;
    const nonBustPoints = scopedHistory.filter((t) => !t.bust).map((t) => t.points);
    const minScore = nonBustPoints.length > 0 ? Math.min(...nonBustPoints) : null;
    const maxScore = nonBustPoints.length > 0 ? Math.max(...nonBustPoints) : null;
    return { counts, over170, minScore, maxScore };
  }, [milestoneHistory, milestonePlayer]);

  const handleCopyStatsSummary = async () => {
    const rangeLabel = RANGE_OPTIONS.find((r) => r.key === statsRange)?.label ?? 'Összes';
    const lines = [
      `darts1 v0.13.0 ? Statisztika (${rangeLabel}) ? ${state.gameMode} ${state.checkoutMode}`,
      ...playerStats.map(
        (ps) =>
          `${ps.name}: Átlag ${ps.avgTurn}, Min ${ps.minTurn}, Max ${ps.maxTurn}, Kiszálló ${ps.winRate} (${ps.turns} kör), Meccs ${ps.matchesWon}W/${ps.matchesLost}L (${ps.matchWinRate}), Leg ${ps.legsWon}W/${ps.legsLost}L, Set ${ps.setsWon}`
      ),
    ];
    const summary = lines.join('\n');
    setStatsSummaryText(summary);

    try {
      const nav = globalThis.navigator as { clipboard?: { writeText?: (t: string) => Promise<void> } } | undefined;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(summary);
        setStatsCopyStatus('Vágólapra másolva.');
        return;
      }
    } catch {
      // Fallback lent a sz?vegdobozra
    }
    setStatsCopyStatus('Összegzés elkészítve — lent kijelölhető és másolható.');
  };

  const handleStartMatch = () => {
    setMultiplier('S');
    setActiveTab('score');
    setState((prev) => {
      const base = createSnapshotFromSetup(prev, 'game');
      const randomStarter = Math.floor(Math.random() * base.playerCount);
      setStarterNotice(`Sorsolás: ${base.playerNames[randomStarter]} kezdi a meccset.`);
      return {
        ...base,
        starterIndex: randomStarter,
        activePlayer: randomStarter,
        turnStartScore: base.scores[randomStarter],
      };
    });
  };


  const handleRandomizeStarter = () => {
    setMultiplier('S');
    setState((prev) => {
      const count = Math.max(1, prev.playerCount);
      const nextStarter = pickRandomStarter(count);
      setStarterNotice(`Sorsolás: ${prev.playerNames[nextStarter]} kezdi a játékot.`);
      return {
        ...prev,
        starterIndex: nextStarter,
        activePlayer: nextStarter,
        currentDarts: [],
        turnStartScore: prev.scores[nextStarter],
      };
    });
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
  const lastSpokenTurnRef = React.useRef<string>('');
  const speakTurnTotal = React.useCallback((points: number, opts?: { bust?: boolean; legWon?: boolean }) => {
    if (!voiceCalloutEnabled) return;
    const value = opts?.bust ? 0 : points;
    const text = opts?.bust ? 'Besokallás, nulla pont' : opts?.legWon ? `Kiszálló, ${value} pont` : `${value} pont`;
    try {
      Speech.stop();
      Speech.speak(text, { language: 'hu-HU', rate: 1.05, pitch: 1.0 });
      return;
    } catch {
      // fallback to browser speechSynthesis if available
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(String(value));
      utter.lang = 'hu-HU';
      utter.rate = 1.05;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore speech errors on unsupported browsers
    }
  }, [voiceCalloutEnabled]);


  const handleThrowZero = () => {
    console.log('[ZERO_DEBUG] click', { turnLocked });
    if (turnLocked) return;
    const dart: DartThrow = { label: '0', points: 0, isDouble: false };
    setState((prev) => {
      const locked =
        prev.matchWinner !== null ||
        prev.turnBust ||
        prev.turnWonLeg ||
        prev.currentDarts.length >= 3;
      if (locked) {
        console.log('[ZERO_DEBUG] locked in setState', { matchWinner: prev.matchWinner, turnBust: prev.turnBust, turnWonLeg: prev.turnWonLeg, darts: prev.currentDarts.length });
        return prev;
      }
      const p = prev.activePlayer;
      const nextDarts = [...prev.currentDarts, dart];
      const totalInTurn = sumDarts(nextDarts);
      const remaining = prev.turnStartScore - totalInTurn;
      const isBust = remaining < 0 || (prev.checkoutMode === 'Double' && remaining === 1);
      if (isBust) {
        const nextScores: [number, number, number, number] = [...prev.scores] as [number, number, number, number];
        nextScores[p] = prev.turnStartScore;
        return { ...prev, scores: nextScores, currentDarts: nextDarts, turnBust: true };
      }
      const nextScores: [number, number, number, number] = [...prev.scores] as [number, number, number, number];
      nextScores[p] = remaining;
      return { ...prev, scores: nextScores, currentDarts: nextDarts };
    });
  };


  const handleThrowNumber = (base: number) => {
    if (turnLocked) return;

    const factor = multiplier === 'T' ? 3 : multiplier === 'D' ? 2 : multiplier === 'MISS' ? 0 : 1;
    const points = multiplier === 'MISS' ? 0 : base * factor;
    const isDouble = multiplier === 'D';
    const label =
      multiplier === 'MISS'
        ? '0'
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

    const activeName = state.playerNames[state.activePlayer];
    const nextDartsForSound = [...state.currentDarts, dart];
    const nextRemainingForSound = state.turnStartScore - sumDarts(nextDartsForSound);
    const isBustForSound = nextRemainingForSound < 0 || (state.checkoutMode === 'Double' && nextRemainingForSound === 1) || (state.checkoutMode === 'Double' && nextRemainingForSound === 0 && !isDouble);
    if (isBustForSound) {
      void playDartsFeedback('bust', { playerName: activeName, scoreText: activeName + ', Bust' });
    } else if (nextRemainingForSound === 0) {
      void playDartsFeedback('checkout', { playerName: activeName, scoreText: label + ', kiszallo' });
    } else {
      void playDartsFeedback(points === 0 ? 'miss' : 'hit', { playerName: activeName, scoreText: label + ', ' + points + ' pont' });
    }
    setMultiplier('S');
  };

  const handleEndTurn = () => {
    /* VOICE_END_TURN */
    const total = state.turnBust ? 0 : sumDarts(state.currentDarts.slice(0, 3));
    speakTurnTotal(total, { bust: state.turnBust, legWon: state.turnWonLeg });
    setState((prev) => {
      if (prev.matchWinner !== null) return prev;
      const p = prev.activePlayer;
      const totalPoints = prev.turnBust ? 0 : sumDarts(prev.currentDarts);
      const record: TurnRecord = {
        timestamp: Date.now(),
        playerIndex: p,
        startScore: prev.turnStartScore,
        endScore: prev.scores[p],
        points: totalPoints,
        bust: prev.turnBust,
        wonLeg: prev.turnWonLeg,
        wonSet: prev.turnWonSet,
        darts: prev.currentDarts,
      };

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
              <Text style={styles.title}>darts1 • v0.13.0</Text>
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
  const dartsLeft = Math.max(0, 3 - state.currentDarts.length);
  const checkoutHint = getCheckoutHint(
    state.scores[state.activePlayer],
    state.checkoutMode,
    dartsLeft
  );

  return (
    <SafeAreaView style={styles.safeArea}>
<ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <View style={styles.flex1}>
            <Text style={styles.title} numberOfLines={1}>
              darts1 • v0.13.0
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

        <View style={styles.row}>
          <Pressable
            style={[styles.tabBtn, styles.flex1, activeTab === 'score' && styles.chipActive]}
            onPress={() => setActiveTab('score')}
          >
            <Text style={[styles.tabText, activeTab === 'score' && styles.chipTextActive]}>
              Pontozó
            </Text>
          </Pressable>
          <Pressable
            style={[styles.tabBtn, styles.flex1, activeTab !== 'score' && styles.chipActive]}
            onPress={() => setActiveTab(activeTab === 'score' ? 'stats' : 'score')}
          >
            <Text style={[styles.tabText, activeTab !== 'score' && styles.chipTextActive]}>
              Elemzés
            </Text>
          </Pressable>
        </View>

        {activeTab !== 'score' && (
          <View style={styles.row}>
            {(
              [
                ['stats', 'Statisztika'],
                ['stats2', 'Statisztika 2'],
                ['stats3', 'Statisztika 3'],
                ['log', 'Meccsnapló'],
                ['milestones', 'Mérföldkövek'],
                ['board', 'Tábla'],
              ] as [GameTab, string][]
            ).map(([tabKey, label]) => (
              <Pressable
                key={tabKey}
                style={[styles.tabBtn, styles.flex1, activeTab === tabKey && styles.chipActive]}
                onPress={() => setActiveTab(tabKey)}
              >
                <Text style={[styles.tabText, activeTab === tabKey && styles.chipTextActive]}>
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {winnerName && (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>Győztes: {winnerName}</Text>
          </View>
        )}

        <ErrorBoundary resetKey={activeTab}>
        {activeTab === 'score' && (
          <>
            <SoundTestBar />
              <Pressable
                style={[styles.chip, voiceCalloutEnabled && styles.chipActive]}
                onPress={() => setVoiceCalloutEnabled((v) => !v)}
              >
                <Text style={[styles.chipText, voiceCalloutEnabled && styles.chipTextActive]}>
                  {voiceCalloutEnabled ? 'Bemondás: BE' : 'Bemondás: KI'}
                </Text>
              </Pressable>
            <View style={styles.wrapRow}>
              {activePlayerIndices.map((idx) => {
                const isActive = state.activePlayer === idx && state.matchWinner === null;
                return (
                  <View
                    key={idx}
                    style={[
                      styles.scoreCard,
                      state.playerCount >
2 ? styles.scoreCardHalf : styles.flex1,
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

            <View style={styles.row}>
              <Pressable
                style={[
                  styles.secondaryBtnSmall,
                  styles.flex1,
                  state.showCheckoutTable && styles.chipActive,
                ]}
                onPress={() =>
                  setState((prev) => ({
                    ...prev,
                    showCheckoutTable: !prev.showCheckoutTable,
                  }))
                }
              >
                <Text style={styles.actionText}>
                  {state.showCheckoutTable ? 'Kiszálló tábla: BE' : 'Kiszálló tábla: KI'}
                </Text>
              </Pressable>
            </View>

            {state.showCheckoutTable && (
              <View style={styles.card}>
                <View style={styles.turnHeaderRow}>
                  <Text style={styles.cardLabel}>
                    Kiszálló tábla ({state.playerNames[state.activePlayer]})
                  </Text>
                  <Text style={styles.scoreMeta}>{dartsLeft} nyíl maradt</Text>
                </View>
                <Text style={styles.checkoutText}>{checkoutHint}</Text>
              </View>
            )}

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
              {(['D', 'T'] as Multiplier[]).map((m) => (
                <Pressable
                  key={m}
                  style={[
                    styles.multBtn,
                    m === 'MISS' && styles.missBtn,
                    multiplier === m && (m === 'MISS' ? styles.missBtnActive : styles.multBtnActive),
                  ]}
                  onPress={() => setMultiplier(m)}
                >
                  <Text style={styles.multText}>{m === 'MISS' ? '0' : m}</Text>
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
              <Pressable
                style={[styles.numBtn, styles.missBtn, turnLocked && styles.disabledBtn]}
                onPress={handleThrowZero}
                disabled={turnLocked}
              >
                <Text style={styles.numText}>0</Text>
              </Pressable>
            </View>
          </>
        )}

                {activeTab === 'stats3' && (
          <View style={styles.card}>
            <Stats3Screen
              records={Array.isArray((state as any).matchRecords) ? (state as any).matchRecords : []}
              defaultPlayer={state.playerNames?.[state.activePlayer]}
            />
          </View>
        )}
{activeTab === 'stats' && (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Statisztika időszűrő</Text>
            <RangeSelector value={statsRange} onChange={setStatsRange} />
            <View style={styles.row}>
              <Pressable style={[styles.secondaryBtnSmall, styles.flex1]} onPress={handleCopyStatsSummary}>
                <Text style={styles.actionText}>Összegzés másolása / megtekintése</Text>
              </Pressable>
            </View>
            {statsCopyStatus ? <Text style={styles.turnInfo}>{statsCopyStatus}</Text> : null}
            {statsSummaryText ? (
              <View style={styles.logRow}>
                <Text style={styles.scoreMeta} selectable>
                  {statsSummaryText}
                </Text>
              </View>
            ) : null}
            {playerStats.map((ps) => (
              <View key={ps.idx} style={styles.statRow}>
                <Text style={styles.scoreName}>{ps.name}</Text>
                <Text style={styles.scoreMeta}>
                  Átlag: {ps.avgTurn} • Min: {ps.minTurn} • Max: {ps.maxTurn} • Kiszálló:{' '}
                  {ps.winRate} ({ps.turns} kör)
                </Text>
              </View>
            ))}
          </View>
        )}

        {activeTab === 'stats2' && (
          <Stats2Screen history={state.history} playerNames={state.playerNames} />
        )}
        {activeTab === 'log' && (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Meccsnapló és előzmények</Text>
            <RangeSelector value={logRange} onChange={setLogRange} />
            <View style={styles.wrapRow}>
              <Pressable
                style={[styles.rangeBtn, logPlayer === 'all' && styles.chipActive]}
                onPress={() => setLogPlayer('all')}
              >
                <Text style={[styles.rangeText, logPlayer === 'all' && styles.chipTextActive]}>
                  Összes játékos
                </Text>
              </Pressable>
              {activePlayerIndices.map((idx) => (
                <Pressable
                  key={idx}
                  style={[styles.rangeBtn, logPlayer === idx && styles.chipActive]}
                  onPress={() => setLogPlayer(idx)}
                >
                  <Text style={[styles.rangeText, logPlayer === idx && styles.chipTextActive]}>
                    {state.playerNames[idx]}
                  </Text>
                </Pressable>
              ))}
            </View>
            {scopedLogHistory.length === 0 ? (
              <Text style={styles.scoreMeta}>Nincs rögzített kör a kiválasztott időszakban.</Text>
            ) : (
              [...scopedLogHistory].reverse().map((rec, i) => (
                <View key={`${rec.timestamp}-${i}`} style={styles.logRow}>
                  <Text style={styles.logMain}>
                    {state.playerNames[rec.playerIndex] ?? 'Játékos'}: {rec.startScore} →{' '}
                    {rec.endScore} ({rec.bust ? 'BUST' : `${rec.points} p`})
                  </Text>
                  <Text style={styles.scoreMeta}>
                    {rec.darts.map((d) => d.label).join(' • ') || '-'}
                    {rec.wonLeg ? ' • LEG' : ''}
                    {rec.wonSet ? ' • SET' : ''}
                  </Text>
                </View>
              ))
            )}
          {/* matchLogExtraSummary */}{(() => {
              const filteredHistory = filterHistoryByRange(state.history, logRange).filter((t) =>
                logPlayer === 'all' ? true : t.playerIndex === logPlayer,
              );
              const rangeHistory = filterHistoryByRange(state.history, logRange);
              const summary = computeOverallLogSummary(
                filteredHistory.length > 0
                  ? [
                      {
                        turns: filteredHistory as LogTurnLike[],
                        won: matchSummary.wins >= matchSummary.losses,
                      },
                    ]
                  : [],
              );
              const perPlayerRows = computePerPlayerMatchStats({
                playerNames: state.playerNames,
                playerIndices: activePlayerIndices,
                matchRecords,
                turns: rangeHistory as LogTurnLike[],
              });
              const visibleRows =
                logPlayer === 'all'
                  ? perPlayerRows
                  : perPlayerRows.filter((r) => r.playerIndex === logPlayer);

              const totalRecordedMatches = matchRecords.length;
              const totalDecided = matchSummary.wins + matchSummary.losses;
              const winPct =
                totalDecided > 0 ? ((matchSummary.wins / totalDecided) * 100).toFixed(1) : '0.0';
              const checkoutPct =
                summary.checkoutEfficiencyPct !== null
                  ? `${summary.checkoutEfficiencyPct.toFixed(1)}%`
                  : '0.0%';

              return (
                <View style={[styles.card, styles.telemetryCard]}>
                  <Text style={styles.cardLabel}>Broadcast összegző (szűrt időszak)</Text>
                  <Text style={styles.subtitle}>
                    Lejátszott meccsek: {totalRecordedMatches} • Mérleg: {matchSummary.wins} nyertes / {matchSummary.losses} vesztes ({winPct}%)
                  </Text>
                  <Text style={styles.subtitle}>
                    Eldobott nyilak: {summary.totalDarts} • Kiszállóra eldobott nyilak: {summary.totalCheckoutDarts} • Kiszállási arány: {checkoutPct}
                  </Text>
                  {/* perPlayerLogCards */}
                  <View style={{ gap: 6, marginTop: 8 }}>
                    {visibleRows.map((row) => (
                      <Pressable
                        key={row.playerIndex}
                        style={[
                          styles.logRow,
                          styles.playerTelemetryRow,
                          row.losses > row.wins && styles.playerTelemetryRowLoss,
                          logPlayer === row.playerIndex && styles.scoreCardActive,
                        ]}
                        onPress={() =>
                          setLogPlayer((prev) => (prev === row.playerIndex ? 'all' : row.playerIndex))
                        }
                      >
                        <Text style={styles.logMain}>
                          {row.playerName} — {row.played} meccs ({row.wins} GY / {row.losses} V • {row.winRatePct.toFixed(1)}%)
                        </Text>
                        <Text style={styles.scoreMeta}>
                          Nyilak: {row.dartsThrown} • Kiszállóra: {row.checkoutDarts} • Kiszállás: {row.checkoutRatePct !== null ? `${row.checkoutRatePct.toFixed(1)}%` : '0.0%'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              );
            })()}
          {/* matchRecordsList */}
          {(() => {
            const rangeKey = String(logRange);
            const rangeCutoffMs =
              rangeKey === '24h' || rangeKey === 'today' || rangeKey === '1d'
                ? Date.now() - 24 * 60 * 60 * 1000
                : rangeKey === '7d' || rangeKey === 'week'
                  ? Date.now() - 7 * 24 * 60 * 60 * 1000
                  : rangeKey === '30d' || rangeKey === 'month'
                    ? Date.now() - 30 * 24 * 60 * 60 * 1000
                    : 0;

            const filteredMatches = matchRecords.filter((rec) => {
              const endedMs = Date.parse(rec.endedAt);
              if (rangeCutoffMs > 0 && Number.isFinite(endedMs) && endedMs < rangeCutoffMs) {
                return false;
              }
              if (logPlayer === 'all') return true;
              const targetName = state.playerNames[logPlayer];
              const byStats = rec.playerStats?.some((ps) => ps.playerIndex === logPlayer);
              const byName = targetName ? rec.players.includes(targetName) : false;
              return Boolean(byStats || byName || rec.winnerIndex === logPlayer);
            });

            return (
              <View style={[styles.card, styles.telemetryCard]}>
                <Text style={styles.cardLabel}>Lezárt meccsek (mentett statisztikával)</Text>
                {filteredMatches.length === 0 ? (
                  <Text style={styles.scoreMeta}>
                    Nincs mentett meccs a kiválasztott szűrőkkel.
                  </Text>
                ) : (
                  <View style={{ gap: 6, marginTop: 6 }}>
                    {filteredMatches.slice(0, 25).map((rec) => {
                      const focusIdx = logPlayer === 'all' ? rec.winnerIndex : logPlayer;
                      const focusName = state.playerNames[focusIdx];
                      const stat = rec.playerStats?.find(
                        (ps) =>
                          ps.playerIndex === focusIdx ||
                          (focusName ? ps.playerName === focusName : false),
                      );
                      const aggregatedStats =
                        logPlayer === 'all' && Array.isArray(rec.playerStats) && rec.playerStats.length > 0
                          ? rec.playerStats.reduce(
                              (acc, ps) => ({
                                dartsThrown: acc.dartsThrown + ps.dartsThrown,
                                checkoutDarts: acc.checkoutDarts + ps.checkoutDarts,
                                checkoutsHit: acc.checkoutsHit + ps.checkoutsHit,
                              }),
                              { dartsThrown: 0, checkoutDarts: 0, checkoutsHit: 0 },
                            )
                          : stat ?? null;

                      const isWinForView =
                        logPlayer === 'all' ? rec.result === 'W' : rec.winnerIndex === logPlayer;
                      const checkoutPct =
                        aggregatedStats && aggregatedStats.checkoutDarts > 0
                          ? `${((aggregatedStats.checkoutsHit / aggregatedStats.checkoutDarts) * 100).toFixed(1)}%`
                          : 'n/a';
                      const dateLabel = Number.isFinite(Date.parse(rec.endedAt))
                        ? new Date(rec.endedAt).toLocaleString('hu-HU', {
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : rec.endedAt;

                      return (
                        <View
                          key={rec.id}
                          style={[
                            styles.logRow,
                            styles.playerTelemetryRow,
                            !isWinForView && styles.playerTelemetryRowLoss,
                          ]}
                        >
      {/* pendingSaveMatchModal */}
      {pendingSaveMatch ? (
        <View style={[styles.card, styles.telemetryCard, { margin: 12 }]}>
          <Text style={styles.cardLabel}>Meccs vége — mented a naplóba?</Text>
          <Text style={styles.logMain}>
            {String(pendingSaveMatch.result ?? '')} • {String(pendingSaveMatch.gameMode ?? '')}
          </Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <Pressable onPress={confirmSavePendingMatch} style={styles.kpiChip}>
              <Text style={styles.numText}>Mentés</Text>
            </Pressable>
            <Pressable onPress={discardPendingMatch} style={styles.kpiChip}>
              <Text style={styles.numText}>Elvetés</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

                          <Text style={[styles.logMain, styles.tabularText]}>
                            {isWinForView ? 'GY' : 'V'} • {rec.gameMode} •{' '}
                            {rec.players.join(' vs ') || 'Meccs'} (Győztes:{' '}
                            {rec.players[rec.winnerIndex] ?? `J${rec.winnerIndex + 1}`})
                          </Text>
                          <Text style={[styles.scoreMeta, styles.tabularText]}>
                            {dateLabel}
                            {aggregatedStats
                              ? ` • Nyilak: ${aggregatedStats.dartsThrown} • Kiszállóra: ${aggregatedStats.checkoutDarts} • Kiszállás: ${checkoutPct}`
                              : ' • Korábbi meccs (nincs mentett playerStats)'}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            );
          })()}
          </View>
        )}

        {activeTab === 'league' && (
          <View style={styles.card}>
            <View style={styles.turnHeaderRow}>
              <Text style={styles.cardLabel}>{league.name} ? Tabella</Text>
              <Pressable style={styles.secondaryBtnSmall} onPress={handleGenerateLeagueFromMatch}>
                <Text style={styles.actionText}>?j sorsol?s</Text>
              </Pressable>
            </View>
            {leagueStatus ? <Text style={styles.turnInfo}>{leagueStatus}</Text> : null}

            {leagueStandings.map((row, pos) => (
              <View key={row.idx} style={styles.statRow}>
                <Text style={styles.scoreName}>
                  {pos + 1}. {row.name} ? {row.points} pt
                </Text>
                <Text style={styles.scoreMeta}>
                  M: {row.played}/10 ? GY: {row.won} ? V: {row.lost} ? Leg: {row.legsFor}/{LEAGUE_TARGET_LEGS} (kapott: {row.legsAgainst})
                  {row.legsFor >= LEAGUE_TARGET_LEGS ? ' ? C?L K?SZ' : ''}
                </Text>
              </View>
            ))}

            <Text style={styles.cardLabel}>Párosítások</Text>
            {league.fixtures.map((f) => (
              <View key={f.id} style={[styles.logRow, f.finished && styles.scoreCardActive]}>
                <Pressable onPress={() => handleToggleFixtureResult(f.id)}>
                  <Text style={styles.logMain}>
                    {f.round}. ford: {league.players[f.homeIdx]} vs {league.players[f.awayIdx]}
                  </Text>
                  <Text style={styles.scoreMeta}>
                    {f.finished ? `K?sz: ${f.homeLegs} - ${f.awayLegs}` : 'Lej?tszatlan'}
                  </Text>
                </Pressable>
                <View style={styles.row}>
                  <Pressable
                    style={[styles.secondaryBtnSmall, styles.flex1]}
                    onPress={() => handleApplyCurrentMatchToFixture(f.id)}
                  >
                    <Text style={styles.actionText}>Meccs átvétele</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </View>
        )}

        {activeTab === 'milestones' && (
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Dobás-küszöbök és szélsőértékek</Text>
            <RangeSelector value={milestoneRange} onChange={setMilestoneRange} />
            <View style={styles.wrapRow}>
              <Pressable
                style={[styles.rangeBtn, milestonePlayer === 'all' && styles.chipActive]}
                onPress={() => setMilestonePlayer('all')}
              >
                <Text style={[styles.rangeText, milestonePlayer === 'all' && styles.chipTextActive]}>
                  Összes játékos
                </Text>
              </Pressable>
              {activePlayerIndices.map((idx) => (
                <Pressable
                  key={idx}
                  style={[styles.rangeBtn, milestonePlayer === idx && styles.chipActive]}
                  onPress={() => setMilestonePlayer(idx)}
                >
                  <Text style={[styles.rangeText, milestonePlayer === idx && styles.chipTextActive]}>
                    {state.playerNames[idx]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <View style={styles.row}>
              <View style={[styles.dartBox, styles.flex1]}>
                <Text style={styles.scoreMeta}>Legkisebb pont</Text>
                <Text style={styles.dartLabel}>{milestoneSummary.minScore ?? '-'}</Text>
              </View>
              <View style={[styles.dartBox, styles.flex1]}>
                <Text style={styles.scoreMeta}>Legnagyobb pont</Text>
                <Text style={styles.dartLabel}>{milestoneSummary.maxScore ?? '-'}</Text>
              </View>
            </View>

            <View style={styles.wrapRow}>
              {milestoneSummary.counts.map((item) => (
                <View key={item.label} style={styles.milestoneBox}>
                  <Text style={styles.scoreMeta}>{item.label}</Text>
                  <Text style={styles.dartLabel}>{item.count}</Text>
                </View>
              ))}
              <View style={styles.milestoneBox}>
                <Text style={styles.scoreMeta}>170+ pont</Text>
                <Text style={styles.dartLabel}>{milestoneSummary.over170}</Text>
              </View>
            </View>
          </View>
        )}
        {activeTab === 'board' && (
          <BoardTabScreen
            markers={state.currentDarts.map((d, i) => ({ id: `${i}-${d.label}`, label: d.label, isBust: state.turnBust }))}
            remainingScore={state.scores[state.activePlayer]}
            lastHit={state.currentDarts[state.currentDarts.length - 1]?.label}
            history={state.history}
            playerNames={state.playerNames}
            playerCount={state.playerCount}
          />
        )}
        {activeTab === 'compare' && (
          <CompareTabScreen
            history={state.history}
            playerNames={state.playerNames}
            playerCount={state.playerCount}
          />
        )}
        </ErrorBoundary>
      </ScrollView>
    </SafeAreaView>
  );

















}

const styles = StyleSheet.create({
  telemetryCard: {
    backgroundColor: '#0b1220',
    borderColor: 'rgba(148, 163, 184, 0.22)',
  },
  kpiStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
    marginBottom: 8,
  },
  kpiChip: {
    backgroundColor: '#0f172a',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.22)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 110,
  },
  kpiLabel: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  kpiValue: {
    color: '#f8fafc',
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  playerTelemetryRow: {
    borderLeftWidth: 4,
    borderLeftColor: '#38bdf8',
    paddingLeft: 10,
  },
  playerTelemetryRowLoss: {
    borderLeftColor: '#f43f5e',
  },
  winBarTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#1e293b',
    overflow: 'hidden',
    marginTop: 6,
  },
  winBarFill: {
    height: '100%',
    backgroundColor: '#22c55e',
    borderRadius: 999,
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },

  tabBar: { flexDirection: 'row', gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, backgroundColor: '#0b0f17' },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: '#1f2937' },
  tabBtnActive: { backgroundColor: '#2563eb' },
  tabText: { color: '#cbd5e1', fontWeight: '600', fontSize: 13 },
  tabTextActive: { color: '#ffffff' },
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
  rangeBtn: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: '#1a253d',
    alignItems: 'center',
  },
  rangeText: { color: '#cbd5e1', fontSize: 11, fontWeight: '700' },
  card: {
    backgroundColor: '#121a2b',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 8,
  },
  cardLabel: { color: '#9aa7bd', fontSize: 12, fontWeight: '600' },
  checkoutText: { color: '#fbbf24', fontSize: 16, fontWeight: '800' },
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
  milestoneBox: {
    width: '31%',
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
  statRow: {
    backgroundColor: '#0b101b',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 2,
  },
  logRow: {
    backgroundColor: '#0b101b',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#24314d',
    gap: 2,
  },
  logMain: { color: '#f3f6fc', fontSize: 13, fontWeight: '700' },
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
  starterBanner: {
    backgroundColor: '#172554',
    borderRadius: 10,
    padding: 9,
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  starterBannerText: { color: '#dbeafe', fontSize: 12, fontWeight: '700', textAlign: 'center' },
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
