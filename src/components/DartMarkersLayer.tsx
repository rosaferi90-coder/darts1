import React from 'react';
import { Circle, G, Text as SvgText } from 'react-native-svg';

export interface BoardMarker {
  id: string;
  label: string;
  x?: number;
  y?: number;
  isBust?: boolean;
}

const SECTOR_ORDER = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17,
  3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];

const DART_COLORS = ['#38bdf8', '#facc15', '#fb7185'];

export function dartLabelToCoords(
  label: string,
  size: number,
  index = 0
): { x: number; y: number } | null {
  const clean = label.trim().toUpperCase();
  if (!clean || clean === '0' || clean === 'MISS') return null;

  const cx = size / 2;
  const cy = size / 2;
  const rMax = size * 0.46;

  // Kis determinisztikus szórás, hogy azonos szektorban lévő 2-3 nyíl ne fedje el egymást
  const jitterAngle = (index - 1) * 0.08;
  const jitterRadius = (index - 1) * (size * 0.012);

  if (clean === 'DBULL' || clean === 'BULL' || clean === '50') {
    return { x: cx + (index - 1) * 3, y: cy };
  }
  if (clean === 'SBULL' || clean === '25') {
    const a = -Math.PI / 2 + jitterAngle;
    const r = rMax * 0.11 + jitterRadius * 0.3;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  }

  const match = clean.match(/^([SDT])(\d{1,2})$/);
  if (!match) return null;

  const ring = match[1];
  const sector = Number(match[2]);
  const sectorIdx = SECTOR_ORDER.indexOf(sector);
  if (sectorIdx === -1) return null;

  const anglePerSector = (Math.PI * 2) / 20;
  const angle = -Math.PI / 2 + sectorIdx * anglePerSector + jitterAngle;

  let radiusRatio = 0.78;
  if (ring === 'T') radiusRatio = 0.62;
  else if (ring === 'D') radiusRatio = 0.94;
  else if (ring === 'S') radiusRatio = sectorIdx % 2 === 0 ? 0.44 : 0.80;

  const r = rMax * radiusRatio + jitterRadius;
  return {
    x: cx + Math.cos(angle) * r,
    y: cy + Math.sin(angle) * r,
  };
}

export function DartMarkersLayer({
  markers,
  size,
}: {
  markers: BoardMarker[];
  size: number;
}) {
  return (
    <G>
      {markers.map((m, idx) => {
        const coords =
          typeof m.x === 'number' && typeof m.y === 'number'
            ? { x: m.x, y: m.y }
            : dartLabelToCoords(m.label, size, idx);

        if (!coords) return null;

        const fill = m.isBust ? '#ef4444' : DART_COLORS[idx % DART_COLORS.length];
        const r = Math.max(9, size * 0.026);

        return (
          <G key={m.id}>
            <Circle
              cx={coords.x}
              cy={coords.y}
              r={r}
              fill={fill}
              stroke="#0f172a"
              strokeWidth={2}
              opacity={0.95}
            />
            <SvgText
              x={coords.x}
              y={coords.y + r * 0.36}
              fill="#0f172a"
              fontSize={Math.max(10, r * 1.05)}
              fontWeight="700"
              textAnchor="middle"
            >
              {idx + 1}
            </SvgText>
          </G>
        );
      })}
    </G>
  );
}
