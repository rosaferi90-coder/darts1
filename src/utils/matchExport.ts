import type { MatchRecord } from './matchHistory';

export function matchesToJson(records: MatchRecord[]): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      schemaVersion: 'v0.12.0',
      count: records.length,
      records,
    },
    null,
    2,
  );
}

function csvEscape(value: string | number | undefined): string {
  const raw = value === undefined ? '' : String(value);
  return /[",\n;]/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw;
}

export function matchesToCsv(records: MatchRecord[]): string {
  const headers = [
    'id',
    'endedAt',
    'gameMode',
    'result',
    'winner',
    'players',
    'totalDarts',
    'checkoutDarts',
    'checkoutsHit',
    'pressureCheckoutDarts',
    'pressureCheckoutsHit',
    'bestCheckout',
    'bestLegDarts',
    'count180',
  ];

  const rows = records.map((rec) => {
    const stats = rec.playerStats ?? [];
    const sum = (fn: (n: number) => number) =>
      stats.reduce((acc, s) => acc + fn(s.dartsThrown), 0);
    const totalDarts = stats.reduce((a, s) => a + s.dartsThrown, 0);
    const checkoutDarts = stats.reduce((a, s) => a + s.checkoutDarts, 0);
    const checkoutsHit = stats.reduce((a, s) => a + s.checkoutsHit, 0);
    const pressureDarts = stats.reduce((a, s) => a + (s.pressureCheckoutDarts ?? 0), 0);
    const pressureHits = stats.reduce((a, s) => a + (s.pressureCheckoutsHit ?? 0), 0);
    const bestCheckout = stats.reduce((m, s) => Math.max(m, s.bestCheckout ?? 0), 0);
    const legs = stats
      .map((s) => s.bestLegDarts)
      .filter((n): n is number => typeof n === 'number' && n > 0);
    const bestLegDarts = legs.length > 0 ? Math.min(...legs) : '';
    const count180 = stats.reduce((a, s) => a + (s.count180 ?? 0), 0);
    void sum;

    return [
      rec.id,
      rec.endedAt,
      rec.gameMode,
      rec.result,
      rec.players[rec.winnerIndex] ?? '',
      rec.players.join(' | '),
      totalDarts,
      checkoutDarts,
      checkoutsHit,
      pressureDarts,
      pressureHits,
      bestCheckout || '',
      bestLegDarts,
      count180,
    ]
      .map(csvEscape)
      .join(';');
  });

  return [headers.join(';'), ...rows].join('\n');
}
