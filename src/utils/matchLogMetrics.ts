export interface LogDartLike {
  points?: number;
  label?: string;
  isDouble?: boolean;
}

export interface LogTurnLike {
  timestamp?: number;
  playerIndex?: number;
  startScore?: number;
  endScore?: number;
  bust?: boolean;
  wonLeg?: boolean;
  wonSet?: boolean;
  darts?: LogDartLike[];
}

export interface LogMatchLike {
  id?: string;
  timestamp?: number;
  won?: boolean;
  isWin?: boolean;
  result?: 'win' | 'loss' | 'W' | 'L';
  dartsThrown?: number;
  checkoutDarts?: number;
  checkoutAttempts?: number;
  checkoutsHit?: number;
  turns?: LogTurnLike[];
}

export interface MatchLogExtraMetrics {
  dartsThrown: number;
  isWin: boolean | null;
  checkoutDarts: number;
  checkoutRatePct: number | null;
  winRatePct: number | null;
}

export function computeMatchExtraMetrics(
  match: LogMatchLike,
  fallbackPlayerIndex = 0,
): MatchLogExtraMetrics {
  const turns = Array.isArray(match.turns) ? match.turns : [];

  let dartsFromTurns = 0;
  let checkoutDartsFromTurns = 0;
  let checkoutsHit = 0;

  for (const t of turns) {
    if (t.playerIndex !== undefined && t.playerIndex !== fallbackPlayerIndex) {
      continue;
    }
    const darts = Array.isArray(t.darts) ? t.darts : [];
    dartsFromTurns += darts.length;

    const startScore = typeof t.startScore === 'number' ? t.startScore : undefined;
    const isCheckoutAttempt =
      Boolean(t.wonLeg) ||
      (startScore !== undefined && startScore <= 170 && startScore >= 2 && !t.bust);

    if (isCheckoutAttempt) {
      checkoutDartsFromTurns += darts.length;
    }
    if (t.wonLeg || t.wonSet) {
      checkoutsHit += 1;
    }
  }

  const dartsThrown =
    typeof match.dartsThrown === 'number' ? match.dartsThrown : dartsFromTurns;

  const checkoutDarts =
    typeof match.checkoutDarts === 'number'
      ? match.checkoutDarts
      : checkoutDartsFromTurns;

  let isWin: boolean | null = null;
  if (typeof match.won === 'boolean') isWin = match.won;
  else if (typeof match.isWin === 'boolean') isWin = match.isWin;
  else if (match.result === 'win' || match.result === 'W') isWin = true;
  else if (match.result === 'loss' || match.result === 'L') isWin = false;

  const hits = typeof match.checkoutsHit === 'number' ? match.checkoutsHit : checkoutsHit;
  const attempts =
    typeof match.checkoutAttempts === 'number'
      ? match.checkoutAttempts
      : checkoutDarts > 0
        ? checkoutDarts
        : 0;

  const checkoutRatePct =
    attempts > 0 ? Number(((hits / attempts) * 100).toFixed(1)) : null;

  return {
    dartsThrown,
    isWin,
    checkoutDarts,
    checkoutRatePct,
    winRatePct: isWin === null ? null : isWin ? 100 : 0,
  };
}

export function computeOverallLogSummary(matches: LogMatchLike[]) {
  let totalMatches = 0;
  let wins = 0;
  let losses = 0;
  let totalDarts = 0;
  let totalCheckoutDarts = 0;
  let totalCheckoutsHit = 0;

  for (const m of matches) {
    const metrics = computeMatchExtraMetrics(m);
    totalDarts += metrics.dartsThrown;
    totalCheckoutDarts += metrics.checkoutDarts;

    if (metrics.isWin === true) {
      wins += 1;
      totalMatches += 1;
    } else if (metrics.isWin === false) {
      losses += 1;
      totalMatches += 1;
    }

    const turns = Array.isArray(m.turns) ? m.turns : [];
    const hitsInMatch =
      typeof m.checkoutsHit === 'number'
        ? m.checkoutsHit
        : turns.filter((t) => t.wonLeg || t.wonSet).length;
    totalCheckoutsHit += hitsInMatch;
  }

  const winRatePct =
    totalMatches > 0 ? Number(((wins / totalMatches) * 100).toFixed(1)) : null;
  const checkoutEfficiencyPct =
    totalCheckoutDarts > 0
      ? Number(((totalCheckoutsHit / totalCheckoutDarts) * 100).toFixed(1))
      : null;

  return {
    wins,
    losses,
    winRatePct,
    totalDarts,
    totalCheckoutDarts,
    checkoutEfficiencyPct,
  };
}


export interface PlayerMatchSummaryRow {
  playerIndex: number;
  playerName: string;
  played: number;
  wins: number;
  losses: number;
  winRatePct: number;
  dartsThrown: number;
  checkoutDarts: number;
  checkoutsHit: number;
  checkoutRatePct: number | null;
}

export function computePerPlayerMatchStats(params: {
  playerNames: string[];
  playerIndices: number[];
  matchRecords: {
    players?: string[];
    winnerIndex?: number;
    humanIndex?: number;
    result?: 'W' | 'L';
    playerStats?: {
      playerIndex: number;
      playerName: string;
      dartsThrown: number;
      checkoutDarts: number;
      checkoutsHit: number;
    }[];
  }[];
  turns: LogTurnLike[];
}): PlayerMatchSummaryRow[] {
  const { playerNames, playerIndices, matchRecords, turns } = params;
  const indices =
    playerIndices.length > 0
      ? playerIndices
      : Array.from({ length: Math.max(playerNames.length, 1) }, (_, i) => i);

  return indices.map((idx) => {
    const name = playerNames[idx] ?? `Játékos ${idx + 1}`;
    let played = 0;
    let wins = 0;
    let losses = 0;

    for (const rec of matchRecords) {
      const players = Array.isArray(rec.players) ? rec.players : [];
      const inMatch =
        players.includes(name) ||
        rec.winnerIndex === idx ||
        (players.length === 0 && idx === 0);
      if (!inMatch) continue;

      played += 1;
      if (typeof rec.winnerIndex === 'number') {
        if (rec.winnerIndex === idx) wins += 1;
        else losses += 1;
      } else if (idx === (rec.humanIndex ?? 0)) {
        if (rec.result === 'W') wins += 1;
        else if (rec.result === 'L') losses += 1;
      }
    }

    const playerTurns = turns.filter((t) => (t.playerIndex ?? 0) === idx);
    const turnSummary = computeOverallLogSummary(
      playerTurns.length > 0 ? [{ turns: playerTurns }] : [],
    );

    let savedDarts = 0;
    let savedCheckoutDarts = 0;
    let savedCheckoutsHit = 0;
    for (const rec of matchRecords) {
      const st = rec.playerStats?.find((item) => item.playerIndex === idx || item.playerName === name);
      if (st) {
        savedDarts += st.dartsThrown;
        savedCheckoutDarts += st.checkoutDarts;
        savedCheckoutsHit += st.checkoutsHit;
      }
    }

    const useSavedStats = playerTurns.length === 0 && savedDarts > 0;
    const finalDarts = useSavedStats ? savedDarts : turnSummary.totalDarts;
    const finalCheckoutDarts = useSavedStats ? savedCheckoutDarts : turnSummary.totalCheckoutDarts;
    const finalCheckoutsHit = useSavedStats
      ? savedCheckoutsHit
      : playerTurns.filter((t) => t.wonLeg || t.wonSet).length;
    const finalCheckoutRate =
      finalCheckoutDarts > 0
        ? Number(((finalCheckoutsHit / finalCheckoutDarts) * 100).toFixed(1))
        : turnSummary.checkoutEfficiencyPct;

    const winRatePct = played > 0 ? Number(((wins / played) * 100).toFixed(1)) : 0;

    return {
      playerIndex: idx,
      playerName: name,
      played,
      wins,
      losses,
      winRatePct,
      dartsThrown: finalDarts,
      checkoutDarts: finalCheckoutDarts,
      checkoutsHit: finalCheckoutsHit,
      checkoutRatePct: finalCheckoutRate,
    };
  });
}
