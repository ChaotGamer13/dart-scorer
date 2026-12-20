import { describe, it, expect } from 'vitest';
import {
  buildMatchCardFileName,
  buildMatchCardFromCricket,
  buildMatchCardFromParty,
  buildMatchCardFromRecord,
  buildMatchCardFromX01,
  sanitizeAccentColor,
  truncatePlayerName,
} from '../matchCard';
import {
  CricketMatchPlayerSummary,
  MatchRecord,
  X01MatchPlayerSummary,
} from '../../types';

describe('matchCard helpers', () => {
  describe('truncatePlayerName', () => {
    it('keeps short names intact and collapses whitespace', () => {
      expect(truncatePlayerName('  Alice   Smith  ', 18)).toBe('Alice Smith');
      expect(truncatePlayerName('Bob', 18)).toBe('Bob');
    });

    it('truncates overly long names with an ellipsis without exceeding maxLength', () => {
      const longName = 'Maximilian Alexander von Dartboarder';
      const result = truncatePlayerName(longName, 18);
      expect(result.endsWith('…')).toBe(true);
      expect(result.length).toBeLessThanOrEqual(18);
    });

    it('returns fallback dash for empty or whitespace-only names', () => {
      expect(truncatePlayerName('', 18)).toBe('—');
      expect(truncatePlayerName('   ', 18)).toBe('—');
    });
  });

  describe('sanitizeAccentColor', () => {
    it('accepts valid 6-digit hex colors and falls back for invalid inputs', () => {
      expect(sanitizeAccentColor('#1f8a4c')).toBe('#1f8a4c');
      expect(sanitizeAccentColor('#C83232')).toBe('#C83232');
      expect(sanitizeAccentColor('javascript:alert(1)')).toBe('#1f8a4c');
      expect(sanitizeAccentColor('#fff')).toBe('#1f8a4c');
      expect(sanitizeAccentColor(undefined)).toBe('#1f8a4c');
    });
  });

  describe('buildMatchCardFileName', () => {
    it('generates safe dart-match-YYYY-MM-DD.png filename from ISO timestamp', () => {
      expect(buildMatchCardFileName('2026-12-20T18:30:00.000Z')).toBe('dart-match-2026-12-20.png');
    });

    it('sanitizes optional mode slug and rejects path traversal characters', () => {
      expect(buildMatchCardFileName('2026-12-20T10:00:00Z', '501 DO / ../evil\\test')).toBe(
        'dart-match-501-do-evil-test-2026-12-20.png'
      );
      expect(buildMatchCardFileName('not-a-date', 'X01')).toMatch(
        /^dart-match-x01-\d{4}-\d{2}-\d{2}\.png$/
      );
    });
  });

  describe('buildMatchCardFromX01', () => {
    const sampleSummary: X01MatchPlayerSummary[] = [
      {
        id: 1,
        name: 'Alice',
        legsWon: 3,
        setsWon: 2,
        matchPointsScored: 1503,
        matchDartsThrown: 60,
        matchAverage: 75.15,
        first9Darts: 27,
        first9Points: 765,
        first9Average: 85.0,
        bestLegDarts: 15,
        count180: 2,
        count140Plus: 3,
        count100Plus: 5,
        checkoutAttempts: 6,
        checkoutHits: 3,
        highestVisit: 180,
        highestCheckout: 112,
      },
      {
        id: 2,
        name: 'Bob',
        legsWon: 1,
        setsWon: 1,
        matchPointsScored: 1200,
        matchDartsThrown: 60,
        matchAverage: 60.0,
        first9Darts: 27,
        first9Points: 630,
        first9Average: 70.0,
        bestLegDarts: 18,
        count180: 0,
        count140Plus: 1,
        count100Plus: 4,
        checkoutAttempts: 4,
        checkoutHits: 1,
        highestVisit: 140,
        highestCheckout: 40,
      },
    ];

    it('builds sorted X01 card data with sets scoreline and comparison stats', () => {
      const card = buildMatchCardFromX01({
        summary: sampleSummary,
        winnerId: 1,
        modeLabel: '501 DO',
        playedAtIso: '2026-12-20T18:30:00.000Z',
        accentColor: '#1f8a4c',
        language: 'en',
      });

      expect(card.kind).toBe('x01');
      expect(card.winnerName).toBe('Alice');
      expect(card.scoreline).toBe('2 : 1');
      expect(card.participants).toHaveLength(2);
      expect(card.participants[0].isWinner).toBe(true);
      expect(card.participants[0].stats.find((s) => s.key === 'avg')?.value).toBe('75.15');
      expect(card.participants[0].stats.find((s) => s.key === 'first9')?.value).toBe('85.00');
      expect(card.participants[0].stats.find((s) => s.key === 'co')?.value).toBe('50.0%');
      expect(card.participants[0].stats.find((s) => s.key === '180')?.value).toBe('2');
      expect(card.participants[0].stats.find((s) => s.key === 'bestCo')?.value).toBe('112');
    });

    it('handles legs-only matches and 0 checkout attempts without NaN', () => {
      const legsOnly = sampleSummary.map((p) => ({
        ...p,
        setsWon: 0,
        checkoutAttempts: 0,
        checkoutHits: 0,
      }));
      const card = buildMatchCardFromX01({
        summary: legsOnly,
        winnerId: 1,
        modeLabel: '501 SO',
        playedAtIso: '2026-12-20T18:30:00.000Z',
        accentColor: '#2563eb',
        language: 'de',
      });

      expect(card.scoreline).toBe('3 : 1');
      expect(card.participants[0].stats.find((s) => s.key === 'co')?.value).toBe('0.0%');
    });
  });

  describe('buildMatchCardFromCricket', () => {
    const cricketSummary: CricketMatchPlayerSummary[] = [
      { id: 1, name: 'Chris', score: 185, totalMarks: 34, dartsThrown: 36, mpr: 2.83 },
      { id: 2, name: 'Dana', score: 120, totalMarks: 28, dartsThrown: 36, mpr: 2.33 },
    ];

    it('builds Cricket card data sorted with winner first and MPR stat', () => {
      const card = buildMatchCardFromCricket({
        summary: cricketSummary,
        winnerId: 1,
        variantLabel: 'Standard',
        playedAtIso: '2026-12-20T18:30:00.000Z',
        accentColor: '#1f8a4c',
        language: 'en',
      });

      expect(card.kind).toBe('cricket');
      expect(card.modeLabel).toBe('Cricket · Standard');
      expect(card.scoreline).toBe('185 : 120');
      expect(card.participants[0].isWinner).toBe(true);
      expect(card.participants[0].stats.find((s) => s.key === 'mpr')?.value).toBe('2.83');
      expect(card.participants[0].stats.find((s) => s.key === 'marks')?.value).toBe('34');
      expect(card.participants[0].stats.find((s) => s.key === 'score')?.value).toBe('185');
    });
  });

  describe('buildMatchCardFromParty', () => {
    it('builds party mode card data cleanly with truncated names', () => {
      const card = buildMatchCardFromParty({
        modeLabel: 'Shanghai · Classic',
        winnerName: 'Very Long Party Player Name Here',
        scoreline: '214',
        playedAtIso: '2026-12-20T18:30:00.000Z',
        accentColor: '#c98a1a',
        language: 'en',
        participants: [
          {
            id: 1,
            name: 'Very Long Party Player Name Here',
            isWinner: true,
            primaryScore: '214',
            stats: [{ key: 'score', value: '214' }],
          },
          {
            id: 2,
            name: 'Eva',
            isWinner: false,
            primaryScore: '160',
            stats: [{ key: 'score', value: '160' }],
          },
        ],
      });

      expect(card.kind).toBe('party');
      expect(card.winnerName.length).toBeLessThanOrEqual(20);
      expect(card.participants).toHaveLength(2);
      expect(card.participants[0].isWinner).toBe(true);
    });
  });

  describe('buildMatchCardFromRecord', () => {
    it('converts a stored X01 MatchRecord into MatchCardData', () => {
      const record: MatchRecord = {
        id: 42,
        mode: 'x01',
        playedAt: '2026-12-20T15:00:00.000Z',
        winnerId: 2,
        summary: {
          variant: '501 DO (Bo3)',
          winnerName: 'Bob',
          participants: [
            {
              id: 1,
              name: 'Alice',
              legsWon: 1,
              average: 62.4,
              first9Average: 70.1,
              checkoutPercent: 25.0,
              count180: 0,
              highestCheckout: 60,
            },
            {
              id: 2,
              name: 'Bob',
              legsWon: 2,
              average: 68.9,
              first9Average: 74.5,
              checkoutPercent: 40.0,
              count180: 1,
              highestCheckout: 96,
            },
          ],
        },
      };

      const card = buildMatchCardFromRecord(record, '#1f8a4c', 'de');
      expect(card.kind).toBe('x01');
      expect(card.winnerName).toBe('Bob');
      expect(card.participants[0].id).toBe(2);
      expect(card.scoreline).toBe('2 : 1');
      expect(card.participants[0].stats.find((s) => s.key === '180')?.value).toBe('1');
    });

    it('converts a stored Cricket MatchRecord into MatchCardData', () => {
      const record: MatchRecord = {
        id: 43,
        mode: 'cricket',
        playedAt: '2026-12-20T16:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: 'Cut-Throat',
          winnerName: 'Alice',
          participants: [
            { id: 1, name: 'Alice', score: 0, mpr: 3.1, totalMarks: 40 },
            { id: 2, name: 'Bob', score: 75, mpr: 2.2, totalMarks: 28 },
          ],
        },
      };

      const card = buildMatchCardFromRecord(record, '#1f8a4c', 'en');
      expect(card.kind).toBe('cricket');
      expect(card.modeLabel).toBe('Cricket · Cut-Throat');
      expect(card.participants[0].stats.find((s) => s.key === 'mpr')?.value).toBe('3.10');
    });
  });
});
