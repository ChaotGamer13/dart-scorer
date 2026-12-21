import { describe, it, expect } from 'vitest';
import { formatLastTurnSummary, splitCheckoutPills } from '../visitSummary';

describe('visitSummary helpers', () => {
  it('returns null when no completed visit exists yet', () => {
    expect(formatLastTurnSummary([], null)).toBeNull();
  });

  it('formats a regular 3-dart visit with total and individual darts', () => {
    const summary = formatLastTurnSummary(['T20', 'S20', 'S5'], 85);
    expect(summary).toEqual({
      totalLabel: '85',
      totalValue: 85,
      isBust: false,
      isTon180: false,
      darts: ['T20', 'S20', 'S5'],
    });
  });

  it('flags a 180 visit accurately', () => {
    const summary = formatLastTurnSummary(['T20', 'T20', 'T20'], 180);
    expect(summary).toEqual({
      totalLabel: '180',
      totalValue: 180,
      isBust: false,
      isTon180: true,
      darts: ['T20', 'T20', 'T20'],
    });
  });

  it('formats a bust visit with BUST label and strips duplicate BUST dart chip', () => {
    const summary = formatLastTurnSummary(['T20', 'BUST'], 0);
    expect(summary).toEqual({
      totalLabel: 'BUST',
      totalValue: 0,
      isBust: true,
      isTon180: false,
      darts: ['T20'],
    });
  });

  it('splits checkout suggestions into crisp dart pill tokens', () => {
    expect(splitCheckoutPills('T20, T20, Bull')).toEqual(['T20', 'T20', 'Bull']);
    expect(splitCheckoutPills('T20, T19, D12')).toEqual(['T20', 'T19', 'D12']);
    expect(splitCheckoutPills('D20')).toEqual(['D20']);
    expect(splitCheckoutPills('')).toEqual([]);
  });
});
