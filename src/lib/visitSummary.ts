export interface LastTurnSummary {
  totalLabel: string;
  totalValue: number | null;
  isBust: boolean;
  isTon180: boolean;
  darts: string[];
}

/**
 * Formats a player's most recent completed visit for high-contrast display.
 * Works identically for single-dart mode, visit mode (0-180), and busts.
 */
export function formatLastTurnSummary(
  lastVisitDisplay: readonly string[],
  lastVisitTotal: number | null
): LastTurnSummary | null {
  if (lastVisitDisplay.length === 0 && lastVisitTotal === null) {
    return null;
  }

  const isBust = lastVisitDisplay.includes('BUST');
  const darts = lastVisitDisplay.filter((token) => token !== 'BUST' && token.trim().length > 0);
  const totalValue = isBust ? 0 : lastVisitTotal;
  const isTon180 = !isBust && totalValue === 180;
  const totalLabel = isBust ? 'BUST' : totalValue !== null ? String(totalValue) : '—';

  return {
    totalLabel,
    totalValue,
    isBust,
    isTon180,
    darts,
  };
}

/**
 * Splits a checkout route string (e.g. "T20, T20, Bull") into individual dart pill tokens.
 */
export function splitCheckoutPills(suggestion: string): string[] {
  if (!suggestion || !suggestion.trim()) return [];
  return suggestion
    .split(/[,·\-]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}
