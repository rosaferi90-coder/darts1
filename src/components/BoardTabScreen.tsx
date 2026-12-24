import { getCheckoutSuggestion } from '../utils/checkoutGuide';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { DartMarkersLayer, type BoardMarker } from './DartMarkersLayer';
﻿import React, { useEffect, useMemo, useRef, useState } from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View, Platform} from 'react-native';

export type BoardRange = '14d' | '30d' | '360d' | 'all';

export interface BoardDart {
  label?: string;
  points?: number;
  isDouble?: boolean;
}

export interface BoardTurn {
  timestamp: number;
  playerIndex: number;
  darts?: BoardDart[];
}

interface BoardTabScreenProps {
  remainingScore?: number;
  lastHit?: string;
  history?: BoardTurn[];
  playerNames?: string[];
  playerCount?: number;
  markers?: BoardMarker[];
}

const BOARD_SECTORS = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
] as const;

const PLAYER_COLORS = ['#38bdf8', '#f59e0b', '#a855f7', '#10b981'] as const;

const RANGE_OPTIONS: { key: BoardRange; label: string; days: number | null }[] = [
  { key: '14d', label: '14 nap', days: 14 },
  { key: '30d', label: '30 nap', days: 30 },
  { key: '360d', label: '360 nap', days: 360 },
  { key: 'all', label: 'Összes', days: null },
];

function extractSector(dart: BoardDart): number | null {
  const raw = (dart.label ?? '').trim().toUpperCase();
  if (raw === 'BULL' || raw === 'DBULL' || raw === '25' || raw === '50') return 25;
  const m = raw.match(/^[SDT]?(\d{1,2})$/);
  if (m) {
    const n = Number(m[1]);
    if (n === 0) return 0;
    if (n >= 1 && n <= 20) return n;
    if (n === 25 || n === 50) return 25;
  }
  const pts = Number(dart.points ?? 0);
  if (pts === 0) return 0;
  if (pts === 25 || pts === 50) return 25;
  if (pts % 3 === 0 && pts <= 60) return pts / 3;
  if (pts % 2 === 0 && pts <= 40) return pts / 2;
  if (pts >= 1 && pts <= 20) return pts;
  return null;
}

export function BoardTabScreen({ lastHit,
  remainingScore = 501,
  history = [],
  playerNames = [],
  playerCount,
  markers = [],
}: BoardTabScreenProps) {
  const [range, setRange] = useState<BoardRange>('all');
  const [selectedPlayer, setSelectedPlayer] = useState<number | 'all'>('all');
  const [selectedSector, setSelectedSector] = useState<number | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const boardScrollRef = useRef<ScrollView | null>(null);

  const activePlayerCount = useMemo(() => {
    if (typeof playerCount === 'number' && playerCount > 0) return Math.min(playerCount, 4);
    const maxIdx = history.reduce((acc, t) => Math.max(acc, t.playerIndex ?? 0), -1);
    return Math.max(playerNames.length, maxIdx + 1, 1);
  }, [playerCount, playerNames.length, history]);

  const players = useMemo(
    () =>
      Array.from({ length: activePlayerCount }, (_, i) => ({
        index: i,
        name: playerNames[i] || `Játékos ${i + 1}`,
        color: PLAYER_COLORS[i % PLAYER_COLORS.length],
      })),
    [activePlayerCount, playerNames],
  );

  const sectorStats = useMemo(() => {
    const opt = RANGE_OPTIONS.find((r) => r.key === range);
    const cutoff = opt?.days ? Date.now() - opt.days * 86400000 : null;

    const bySector = new Map<number, { total: number; byPlayer: Record<number, number> }>();
    for (const s of [0, ...BOARD_SECTORS, 25]) {
      bySector.set(s, { total: 0, byPlayer: {} });
    }

    for (const turn of history) {
      if (cutoff !== null && turn.timestamp < cutoff) continue;
      const pIdx = turn.playerIndex ?? 0;
      if (selectedPlayer !== 'all' && pIdx !== selectedPlayer) continue;

      for (const dart of turn.darts ?? []) {
        const sec = extractSector(dart);
        if (sec === null) continue;
        const entry = bySector.get(sec);
        if (!entry) continue;
        entry.total += 1;
        entry.byPlayer[pIdx] = (entry.byPlayer[pIdx] ?? 0) + 1;
      }
    }
    return bySector;
  }, [history, range, selectedPlayer]);

  return (
    <ScrollView style={styles.wrap} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Vizuális tábla — Szektoreloszlás</Text>
      <Text style={styles.meta}>
        Hátralévő: {remainingScore} • Utolsó dobás: {lastHit ?? '-'}
      </Text>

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
        {players.map((p) => {
          const active = selectedPlayer === p.index;
          return (
            <Pressable
              key={p.index}
              style={[
                styles.pill,
                { borderColor: p.color, borderWidth: 1 },
                active && { backgroundColor: p.color },
              ]}
              onPress={() => setSelectedPlayer(p.index)}
            >
              <Text style={[styles.pillText, active && styles.pillTextDark]}>
                {p.name}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {selectedPlayer === 'all' && (
        <View style={styles.legend}>
          {players.map((p) => (
            <View key={p.index} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: p.color }]} />
              <Text style={styles.legendText}>{p.name}</Text>
            </View>
          ))}
        </View>
      )}

      <View style={svgStyles.zoomBar}>
        <Pressable
          style={svgStyles.zoomBtn}
          onPress={() => setZoomScale((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
        >
          <Text style={svgStyles.zoomText}>-</Text>
        </Pressable>
        {[1, 1.35, 1.75, 2.2].map((preset) => (
          <Pressable
            key={preset}
            style={[svgStyles.zoomBtn, Math.abs(zoomScale - preset) < 0.05 && svgStyles.zoomBtnActive]}
            onPress={() => setZoomScale(preset)}
          >
            <Text style={[svgStyles.zoomText, Math.abs(zoomScale - preset) < 0.05 && svgStyles.zoomTextActive]}>
              {Math.round(preset * 100)}%
            </Text>
          </Pressable>
        ))}
        <Pressable
          style={svgStyles.zoomBtn}
          onPress={() => setZoomScale((z) => Math.min(2.6, Number((z + 0.25).toFixed(2))))}
        >
          <Text style={svgStyles.zoomText}>+</Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        contentContainerStyle={svgStyles.scrollCenter}
        showsHorizontalScrollIndicator
      >
        <View style={{ width: 320 * zoomScale, height: 320 * zoomScale, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ transform: [{ scale: zoomScale }] }}>
            <DartboardVisual markers={markers}
              sectorStats={sectorStats}
              players={players}
              selectedPlayer={selectedPlayer}
              selectedSector={selectedSector}
              onSelectSector={setSelectedSector}
            />
          </View>
        </View>
      </ScrollView>

      <View style={styles.grid}>
        {([0, ...BOARD_SECTORS, 25] as const).map((sec) => {
          const entry = sectorStats.get(sec) ?? { total: 0, byPlayer: {} };
          const label = sec === 0 ? '0' : sec === 25 ? 'BULL' : String(sec);
          const activePlayers = players.filter((p) => (entry.byPlayer[p.index] ?? 0) > 0);
          const singleColor =
            selectedPlayer !== 'all'
              ? players.find((p) => p.index === selectedPlayer)?.color
              : activePlayers.length === 1
                ? activePlayers[0].color
                : undefined;

          return (
            <View
              key={sec}
              style={[
                styles.tile,
                singleColor ? { borderColor: singleColor, borderWidth: 2 } : null,
              ]}
            >
              <Text style={styles.tileLabel}>{label}</Text>
              <Text style={styles.tileCount}>{entry.total}</Text>
              <View style={styles.dotsRow}>
                {activePlayers.map((p) => (
                  <View
                    key={p.index}
                    style={[styles.miniDot, { backgroundColor: p.color }]}
                  />
                ))}
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}


function DartboardVisual({
  sectorStats,
  players,
  selectedPlayer,
  selectedSector,
  onSelectSector,
  markers = [],
}: {
  sectorStats: Map<number, { total: number; byPlayer: Record<number, number> }>;
  players: { index: number; name: string; color: string }[];
  selectedPlayer: number | 'all';
  selectedSector: number | null;
  onSelectSector: (sec: number | null) => void;
  markers?: BoardMarker[];
}) {
  const sectors = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const size = 320;
  const cx = size / 2;
  const cy = size / 2;

  const polar = (r: number, deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };

  const wedgePath = (rIn: number, rOut: number, startDeg: number, endDeg: number) => {
    const p1 = polar(rOut, startDeg);
    const p2 = polar(rOut, endDeg);
    const p3 = polar(rIn, endDeg);
    const p4 = polar(rIn, startDeg);
    const span = Math.abs(endDeg - startDeg);
    const largeArc = span > 180 ? 1 : 0;
    return `M ${p1.x} ${p1.y} A ${rOut} ${rOut} 0 ${largeArc} 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rIn} ${rIn} 0 ${largeArc} 0 ${p4.x} ${p4.y} Z`;
  };

  const getPlayerSegments = (sec: number) => {
    const entry = sectorStats.get(sec);
    if (!entry || entry.total === 0) return [] as { color: string; ratio: number }[];
    if (selectedPlayer !== 'all') {
      const count = entry.byPlayer[selectedPlayer] ?? 0;
      if (count <= 0) return [];
      const color = players.find((pl) => pl.index === selectedPlayer)?.color ?? '#38bdf8';
      return [{ color, ratio: 1 }];
    }
    const active = players
      .map((pl) => ({ color: pl.color, count: entry.byPlayer[pl.index] ?? 0 }))
      .filter((x) => x.count > 0);
    const sum = active.reduce((acc, x) => acc + x.count, 0);
    if (sum <= 0) return [];
    return active.map((x) => ({ color: x.color, ratio: x.count / sum }));
  };

  const bullSegments = getPlayerSegments(25);

  if (Platform.OS !== 'web') {
    return (
      <View style={svgStyles.wrap}>
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={cx} cy={cy} r={155} fill="#050811" stroke="#334155" strokeWidth={2} />
        <Circle cx={cx} cy={cy} r={128} fill="#070c17" stroke="#475569" strokeWidth={1.2} />
        {sectors.map((sec, idx) => {
          const start = idx * 18 - 9;
          const end = start + 18;
          const isEven = idx % 2 === 0;
          const singleFill = isEven ? '#0f172a' : '#f8fafc';
          const ringFill = isEven ? '#dc2626' : '#16a34a';
          const isSelected = selectedSector === sec;
          const segments = getPlayerSegments(sec);
          const primaryMarker = segments.length === 1 ? segments[0].color : segments.length > 1 ? '#facc15' : null;
          const labelPos = polar(141, idx * 18);

          let cursorDeg = start + 0.8;
          const usableSpan = 16.4;

          return (
            <G
              key={sec}
              onPress={() => onSelectSector(isSelected ? null : sec)}
              
            >
              <Path
                d={wedgePath(20, 122, start, end)}
                fill={singleFill}
                stroke="#94a3b8"
                strokeWidth={0.8}
              />
              <Path
                d={wedgePath(107, 122, start, end)}
                fill={ringFill}
                stroke="#cbd5e1"
                strokeWidth={0.9}
              />
              <Path
                d={wedgePath(64, 75, start, end)}
                fill={ringFill}
                stroke="#cbd5e1"
                strokeWidth={0.9}
              />
              {segments.map((seg, sIdx) => {
                const segSpan = Math.max(2.2, usableSpan * seg.ratio);
                const segStart = cursorDeg;
                const segEnd = Math.min(end - 0.6, segStart + segSpan);
                cursorDeg = segEnd + 0.3;
                return (
                  <Path
                    key={`${sec}-${sIdx}`}
                    d={wedgePath(123, 128, segStart, segEnd)}
                    fill={seg.color}
                  />
                );
              })}
              {isSelected && (
                <Path
                  d={wedgePath(20, 128, start, end)}
                  fill="none"
                  stroke="#facc15"
                  strokeWidth={2.5}
                />
              )}
              <SvgText
                x={labelPos.x}
                y={labelPos.y}
                fill={isSelected ? '#facc15' : primaryMarker ?? '#f8fafc'}
                stroke="#050811"
                strokeWidth={0.7}
                fontSize="12"
                fontWeight="800"
                textAnchor="middle"
              >
                {sec}
              </SvgText>
            </G>
          );
        })}
        {bullSegments.map((seg, bIdx) => {
          const span = 360 * seg.ratio;
          const startDeg = bIdx * 360 * (bullSegments[bIdx - 1]?.ratio ?? 0);
          return (
            <Path
              key={`bull-${bIdx}`}
              d={wedgePath(18.5, 22, startDeg, startDeg + Math.max(12, span))}
              fill="none"
              stroke={seg.color}
              strokeWidth={2.6}
            />
          );
        })}
        <Circle
          cx={cx}
          cy={cy}
          r={20}
          fill="#16a34a"
          stroke={bullSegments[0]?.color ?? '#cbd5e1'}
          strokeWidth={bullSegments.length > 0 ? 2.2 : 1.5}
          onPress={() => onSelectSector(selectedSector === 25 ? null : 25)}
        />
        <Circle
          cx={cx}
          cy={cy}
          r={9.5}
          fill="#dc2626"
          stroke={selectedSector === 25 ? '#facc15' : '#f8fafc'}
          strokeWidth={selectedSector === 25 ? 2.2 : 1.2}
          onPress={() => onSelectSector(selectedSector === 25 ? null : 25)}
        />
        <DartMarkersLayer markers={markers} size={size} />
        </Svg>
      </View>
    );
  }

  return (
    <View style={svgStyles.wrap}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={cx} cy={cy} r={155} fill="#050811" stroke="#334155" strokeWidth={2} />
        <circle cx={cx} cy={cy} r={128} fill="#070c17" stroke="#475569" strokeWidth={1.2} />
        {sectors.map((sec, idx) => {
          const start = idx * 18 - 9;
          const end = start + 18;
          const isEven = idx % 2 === 0;
          const singleFill = isEven ? '#0f172a' : '#f8fafc';
          const ringFill = isEven ? '#dc2626' : '#16a34a';
          const isSelected = selectedSector === sec;
          const segments = getPlayerSegments(sec);
          const primaryMarker = segments.length === 1 ? segments[0].color : segments.length > 1 ? '#facc15' : null;
          const labelPos = polar(141, idx * 18);

          let cursorDeg = start + 0.8;
          const usableSpan = 16.4;

          return (
            <g
              key={sec}
              onClick={() => onSelectSector(isSelected ? null : sec)}
              style={{ cursor: 'pointer' }}
            >
              <path
                d={wedgePath(20, 122, start, end)}
                fill={singleFill}
                stroke="#94a3b8"
                strokeWidth={0.8}
              />
              <path
                d={wedgePath(107, 122, start, end)}
                fill={ringFill}
                stroke="#cbd5e1"
                strokeWidth={0.9}
              />
              <path
                d={wedgePath(64, 75, start, end)}
                fill={ringFill}
                stroke="#cbd5e1"
                strokeWidth={0.9}
              />
              {segments.map((seg, sIdx) => {
                const segSpan = Math.max(2.2, usableSpan * seg.ratio);
                const segStart = cursorDeg;
                const segEnd = Math.min(end - 0.6, segStart + segSpan);
                cursorDeg = segEnd + 0.3;
                return (
                  <path
                    key={`${sec}-${sIdx}`}
                    d={wedgePath(123, 128, segStart, segEnd)}
                    fill={seg.color}
                  />
                );
              })}
              {isSelected && (
                <path
                  d={wedgePath(20, 128, start, end)}
                  fill="none"
                  stroke="#facc15"
                  strokeWidth={2.5}
                />
              )}
              <text
                x={labelPos.x}
                y={labelPos.y}
                fill={isSelected ? '#facc15' : primaryMarker ?? '#f8fafc'}
                stroke="#050811"
                strokeWidth={0.7}
                paintOrder="stroke"
                fontSize="12"
                fontWeight="800"
                textAnchor="middle"
                dominantBaseline="central"
              >
                {sec}
              </text>
            </g>
          );
        })}
        {bullSegments.map((seg, bIdx) => {
          const span = 360 * seg.ratio;
          const startDeg = bIdx * 360 * (bullSegments[bIdx - 1]?.ratio ?? 0);
          return (
            <path
              key={`bull-${bIdx}`}
              d={wedgePath(18.5, 22, startDeg, startDeg + Math.max(12, span))}
              fill="none"
              stroke={seg.color}
              strokeWidth={2.6}
            />
          );
        })}
        <circle
          cx={cx}
          cy={cy}
          r={20}
          fill="#16a34a"
          stroke={bullSegments[0]?.color ?? '#cbd5e1'}
          strokeWidth={bullSegments.length > 0 ? 2.2 : 1.5}
          onClick={() => onSelectSector(selectedSector === 25 ? null : 25)}
        />
        <circle
          cx={cx}
          cy={cy}
          r={9.5}
          fill="#dc2626"
          stroke={selectedSector === 25 ? '#facc15' : '#f8fafc'}
          strokeWidth={selectedSector === 25 ? 2.2 : 1.2}
          onClick={() => onSelectSector(selectedSector === 25 ? null : 25)}
        />
      </svg>
      {selectedSector !== null && (
        <Pressable onPress={() => onSelectSector(null)} style={svgStyles.clearBtn}>
          <Text style={svgStyles.clearText}>
            Kijelölés törlése ({selectedSector === 25 ? 'BULL' : selectedSector})
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const svgStyles = StyleSheet.create({
  zoomBar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4 },
  zoomBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#1e293b', borderWidth: 1, borderColor: '#334155' },
  zoomBtnActive: { backgroundColor: '#2563eb', borderColor: '#60a5fa' },
  zoomText: { color: '#cbd5e1', fontSize: 12, fontWeight: '700' },
  zoomTextActive: { color: '#ffffff' },
  scrollCenter: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 8 },
  wrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 6, gap: 6 },
  clearBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#1e293b' },
  clearText: { color: '#e2e8f0', fontSize: 12, fontWeight: '600' },
});

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  content: { padding: 12, gap: 10 },
  title: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
  meta: { color: '#94a3b8', fontSize: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#1e293b',
  },
  pillActive: { backgroundColor: '#2563eb' },
  pillText: { color: '#e2e8f0', fontSize: 12, fontWeight: '600' },
  pillTextActive: { color: '#ffffff', fontWeight: '700' },
  pillTextDark: { color: '#0b101b', fontWeight: '800' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 999 },
  legendText: { color: '#cbd5e1', fontSize: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: {
    width: 72,
    padding: 8,
    borderRadius: 10,
    backgroundColor: '#121a2b',
    borderWidth: 1,
    borderColor: '#24314d',
    alignItems: 'center',
    gap: 3,
  },
  tileLabel: { color: '#94a3b8', fontSize: 11, fontWeight: '700' },
  tileCount: { color: '#f8fafc', fontSize: 16, fontWeight: '800' },
  dotsRow: { flexDirection: 'row', gap: 3, minHeight: 8, alignItems: 'center' },
  miniDot: { width: 7, height: 7, borderRadius: 999 },
});
