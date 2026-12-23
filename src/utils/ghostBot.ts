import type { MatchRecord } from './matchHistory';

export type GhostCalibrationMode = 'warmup' | 'parity' | 'push';

export interface GhostProfile {
  targetThreeDartAvg: number;
  estimatedCheckoutPct: number;
  sampleMatches: number;
  mode: GhostCalibrationMode;
}

const OFFSET_BY_MODE: Record<GhostCalibrationMode, number> = {
  warmup: -0.05,
  parity: 0,
  push: 0.05,
};

export function calibrateGhostBot(
  records: MatchRecord[],
  humanName: string,
  mode: GhostCalibrationMode = 'parity',
): GhostProfile {
  const recent = [...records]
    .sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt))
    .slice(0, 10);

  let totalDarts = 0;
  let totalCheckoutDarts = 0;
  let totalCheckoutsHit = 0;
  let sampleMatches = 0;

  for (const rec of recent) {
    const stat = rec.playerStats?.find((ps) => ps.playerName === humanName);
    if (!stat || stat.dartsThrown <= 0) continue;
    sampleMatches += 1;
    totalDarts += stat.dartsThrown;
    totalCheckoutDarts += stat.checkoutDarts;
    totalCheckoutsHit += stat.checkoutsHit;
  }

  const baseAvg = sampleMatches >= 3 ? 52 : 45;
  const mult = 1 + OFFSET_BY_MODE[mode];
  const targetThreeDartAvg = Number((baseAvg * mult).toFixed(1));
  const rawCheckoutPct =
    totalCheckoutDarts > 0 ? (totalCheckoutsHit / totalCheckoutDarts) * 100 : 18;
  const estimatedCheckoutPct = Number(
    Math.max(5, Math.min(65, rawCheckoutPct * mult)).toFixed(1),
  );

  return {
    targetThreeDartAvg,
    estimatedCheckoutPct,
    sampleMatches,
    mode,
  };
}
