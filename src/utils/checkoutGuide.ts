export interface CheckoutStep {
  label: string;
  sector: number | null;
  ring: 'S' | 'D' | 'T' | 'BULL';
}

export interface CheckoutSuggestion {
  route: CheckoutStep[];
  summary: string;
}

const BOGEY_NUMBERS = new Set([169, 168, 166, 165, 163, 162, 159]);

const STATIC_ROUTES: Record<number, CheckoutStep[]> = {
  170: [
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'BULL', sector: 25, ring: 'BULL' },
  ],
  167: [
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'T19', sector: 19, ring: 'T' },
    { label: 'BULL', sector: 25, ring: 'BULL' },
  ],
  164: [
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'T18', sector: 18, ring: 'T' },
    { label: 'BULL', sector: 25, ring: 'BULL' },
  ],
  161: [
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'T17', sector: 17, ring: 'T' },
    { label: 'D20', sector: 20, ring: 'D' },
  ],
  160: [
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'D20', sector: 20, ring: 'D' },
  ],
  120: [
    { label: 'S20', sector: 20, ring: 'S' },
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'D20', sector: 20, ring: 'D' },
  ],
  100: [
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'D20', sector: 20, ring: 'D' },
  ],
  80: [
    { label: 'T20', sector: 20, ring: 'T' },
    { label: 'D10', sector: 10, ring: 'D' },
  ],
  50: [{ label: 'BULL', sector: 25, ring: 'BULL' }],
  40: [{ label: 'D20', sector: 20, ring: 'D' }],
  32: [{ label: 'D16', sector: 16, ring: 'D' }],
};

export function getCheckoutSuggestion(
  remaining: number,
  dartsLeft: number,
): CheckoutSuggestion | null {
  if (remaining < 2 || remaining > 170 || BOGEY_NUMBERS.has(remaining) || dartsLeft <= 0) {
    return null;
  }

  if (STATIC_ROUTES[remaining]) {
    const route = STATIC_ROUTES[remaining];
    if (route.length > dartsLeft) return null;
    return { route, summary: route.map((r) => r.label).join(' → ') };
  }

  if (remaining <= 40 && remaining % 2 === 0 && dartsLeft >= 1) {
    const d = remaining / 2;
    const route: CheckoutStep[] = [{ label: `D${d}`, sector: d, ring: 'D' }];
    return { route, summary: route[0].label };
  }

  if (remaining <= 60 && dartsLeft >= 2) {
    const targetDouble = remaining % 2 === 0 ? 20 : 16;
    const rem = remaining - targetDouble * 2;
    if (rem > 0 && rem <= 20) {
      const route: CheckoutStep[] = [
        { label: `S${rem}`, sector: rem, ring: 'S' },
        { label: `D${targetDouble}`, sector: targetDouble, ring: 'D' },
      ];
      return { route, summary: route.map((r) => r.label).join(' → ') };
    }
  }

  if (dartsLeft >= 3) {
    const fallback: CheckoutStep[] = [
      { label: 'T20', sector: 20, ring: 'T' },
      { label: 'S20', sector: 20, ring: 'S' },
      { label: 'D20', sector: 20, ring: 'D' },
    ];
    return { route: fallback, summary: fallback.map((r) => r.label).join(' → ') };
  }

  return null;
}
