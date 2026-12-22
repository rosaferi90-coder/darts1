import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet , Platform} from 'react-native';
import Svg, { G, Path, Circle, Text as SvgText } from 'react-native-svg';

export type RingType = 'S_INNER' | 'T' | 'S_OUTER' | 'D' | 'BULL_25' | 'BULL_50';

export interface BoardHit {
  sector: number;
  ring: RingType;
  label: string;
  points: number;
}

interface Props {
  onSelectHit?: (hit: BoardHit) => void;
  highlightedLabel?: string | null;
  checkoutTargets?: string[];
  lastHit?: string;
  remainingScore?: number;
}

const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function wedge(cx: number, cy: number, rIn: number, rOut: number, startDeg: number, endDeg: number) {
  const p1 = polar(cx, cy, rOut, startDeg);
  const p2 = polar(cx, cy, rOut, endDeg);
  const p3 = polar(cx, cy, rIn, endDeg);
  const p4 = polar(cx, cy, rIn, startDeg);
  const large = endDeg - startDeg > 180 ? 1 : 0;
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${rOut} ${rOut} 0 ${large} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${rIn} ${rIn} 0 ${large} 0 ${p4.x} ${p4.y}`,
    'Z',
  ].join(' ');
}

export function DartboardVisual({ onSelectHit, highlightedLabel, checkoutTargets = [], lastHit, remainingScore }: Props) {
  const [zoom, setZoom] = useState<number>(1);
  const [focus, setFocus] = useState<'center' | 't20' | 'doubles'>('center');

  const cx = 190;
  const cy = 190;
  const rings = { innerS: [34, 86], treble: [86, 102], outerS: [102, 146], double: [146, 162], b25: 18, b50: 8 };

  const activeHighlight = highlightedLabel ?? lastHit ?? null;

  const segments = useMemo(() => {
    return SECTORS.flatMap((sector, i) => {
      const even = i % 2 === 0;
      const start = i * 18 - 9;
      const end = start + 18;
      const sFill = even ? '#111827' : '#f3f4f6';
      const rFill = even ? '#dc2626' : '#16a34a';
      const defs = [
        { ring: 'S_INNER' as RingType, rIn: rings.innerS[0], rOut: rings.innerS[1], fill: sFill, mult: 1, prefix: '' },
        { ring: 'T' as RingType, rIn: rings.treble[0], rOut: rings.treble[1], fill: rFill, mult: 3, prefix: 'T' },
        { ring: 'S_OUTER' as RingType, rIn: rings.outerS[0], rOut: rings.outerS[1], fill: sFill, mult: 1, prefix: '' },
        { ring: 'D' as RingType, rIn: rings.double[0], rOut: rings.double[1], fill: rFill, mult: 2, prefix: 'D' },
      ];
      return defs.map((d) => {
        const label = `${d.prefix}${sector}`;
        const hi = activeHighlight === label || checkoutTargets.includes(label);
        return {
          key: `${sector}-${d.ring}`,
          sector,
          ring: d.ring,
          label,
          points: sector * d.mult,
          path: wedge(cx, cy, d.rIn, d.rOut, start, end),
          fill: hi ? '#f59e0b' : d.fill,
          lbl: polar(cx, cy, 174, i * 18),
          showLbl: d.ring === 'D',
        };
      });
    });
  }, [activeHighlight, checkoutTargets]);

  const viewBox = useMemo(() => {
    const base = 380;
    const w = base / zoom;
    const h = base / zoom;
    let x = (base - w) / 2;
    let y = (base - h) / 2;
    if (focus === 't20' && zoom > 1) { x = base * 0.5 - w * 0.5; y = base * 0.16; }
    return `${x} ${y} ${w} ${h}`;
  }, [zoom, focus]);

  return (
    <View style={styles.wrap}>
      <View style={styles.bar}>
        {[1, 1.6, 2.3].map((z) => (
          <Pressable key={z} style={[styles.btn, zoom === z && styles.active]} onPress={() => { setZoom(z); setFocus('center'); }}>
            <Text style={styles.txt}>{z}x</Text>
          </Pressable>
        ))}
        <Pressable style={[styles.btn, focus === 't20' && styles.active]} onPress={() => { setZoom(2.2); setFocus('t20'); }}>
          <Text style={styles.txt}>T20</Text>
        </Pressable>
        <Pressable style={styles.btn} onPress={() => { setZoom(1); setFocus('center'); }}>
          <Text style={styles.txt}>Reset</Text>
        </Pressable>
      </View>
      {typeof remainingScore === 'number' && (
        <Text style={styles.meta}>Hátralévő: {remainingScore}{lastHit ? ` • Utolsó: ${lastHit}` : ''}</Text>
      )}
      <Svg width={350} height={350} viewBox={viewBox}>
        <Circle cx={cx} cy={cy} r={186} fill="#090d16" />
        <G>
          {segments.filter((s) => typeof s.path === 'string' && s.path.length > 0 && !s.path.includes('NaN')).map((s) => (
            <Path
              key={s.key}
              d={s.path}
              fill={s.fill}
              stroke="#374151"
              strokeWidth={0.7}
              {...(Platform.OS !== 'web' ? { onPress: () => onSelectHit?.({ sector: s.sector, ring: s.ring, label: s.label, points: s.points }) } : {})}
            />
          ))}
          {segments.filter((s) => s.showLbl).map((s) => (
            <SvgText key={`lbl-${s.sector}`} x={s.lbl.x} y={s.lbl.y + 4} fill="#e5e7eb" fontSize="12" fontWeight="700" textAnchor="middle">
              {s.sector}
            </SvgText>
          ))}
          <Circle cx={cx} cy={cy} r={rings.b25} fill={activeHighlight === '25' ? '#f59e0b' : '#16a34a'} onPress={() => onSelectHit?.({ sector: 25, ring: 'BULL_25', label: '25', points: 25 })} />
          <Circle cx={cx} cy={cy} r={rings.b50} fill={activeHighlight === 'BULL' ? '#f59e0b' : '#dc2626'} onPress={() => onSelectHit?.({ sector: 25, ring: 'BULL_50', label: 'BULL', points: 50 })} />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, alignItems: 'center' },
  bar: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' },
  btn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#1f2937' },
  active: { backgroundColor: '#2563eb' },
  txt: { color: '#f9fafb', fontWeight: '700', fontSize: 12 },
  meta: { color: '#cbd5e1', fontSize: 12, fontWeight: '600' },
});


