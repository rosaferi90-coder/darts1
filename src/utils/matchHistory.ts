export interface MatchPlayerStatRecord {
  playerIndex: number;
  playerName: string;
  dartsThrown: number;
  checkoutDarts: number;
  checkoutsHit: number;
  pressureCheckoutDarts?: number;
  pressureCheckoutsHit?: number;
  bestCheckout?: number;
  bestLegDarts?: number;
  count180?: number;
  count140Plus?: number;
  count100Plus?: number;
}

export interface MatchRecord {
  id: string;
  endedAt: string;
  gameMode: 301 | 501 | 701;
  players: string[];
  winnerIndex: number;
  humanIndex: number;
  result: 'W' | 'L';
  playerStats?: MatchPlayerStatRecord[];
}

export function summarizeMatches(records: MatchRecord[]) {
  const wins = records.filter((r) => r.result === 'W').length;
  const losses = records.filter((r) => r.result === 'L').length;
  const played = records.length;
  const winRate = played > 0 ? Math.round((wins / played) * 100) : 0;
  let streak = 0;
  for (const r of records) {
    if (streak === 0) streak = r.result === 'W' ? 1 : -1;
    else if (streak > 0 && r.result === 'W') streak += 1;
    else if (streak < 0 && r.result === 'L') streak -= 1;
    else break;
  }
  return { wins, losses, played, winRate, streak };
}
