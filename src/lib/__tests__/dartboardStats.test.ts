import { describe, it, expect } from 'vitest';
import {
  ALL_DOUBLE_KEYS,
  aggregateDoubleStatsFromMatches,
  aggregateSegmentHitsFromMatches,
  computeDoubleBreakdown,
  getDoubleKey,
  getFilteredSegmentCounts,
  getHeatColor,
  getSegmentKey,
  normalizeHeatIntensity,
  sanitizeDoubleStats,
  sanitizeSegmentHits,
} from '../dartboardStats';
import { applyDartThrow, buildMatchSummary, createInitialX01State, undoLastX01Action } from '../x01Engine';
import { createEmptyStats } from '../storage';
import { MatchRecord, SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('dartboardStats keys & sanitization', () => {
  it('maps valid single-dart throws to compact segment and double keys', () => {
    expect(getSegmentKey(20, 'T')).toBe('T20');
    expect(getSegmentKey(16, 'D')).toBe('D16');
    expect(getSegmentKey(1, 'S')).toBe('S1');
    expect(getSegmentKey(25, 'S')).toBe('S25');
    expect(getSegmentKey(25, 'D')).toBe('D25');
    expect(getSegmentKey(0, 'S')).toBeNull();
    expect(getSegmentKey(21, 'S')).toBeNull();
    expect(getSegmentKey(25, 'T')).toBeNull();

    expect(getDoubleKey(1)).toBe('D1');
    expect(getDoubleKey(20)).toBe('D20');
    expect(getDoubleKey(25)).toBe('DBull');
    expect(getDoubleKey(0)).toBeNull();
    expect(getDoubleKey(21)).toBeNull();
    expect(ALL_DOUBLE_KEYS).toHaveLength(21);
  });

  it('sanitizes segmentHits and doubleStats safely and rejects invalid payloads', () => {
    expect(sanitizeSegmentHits(null)).toBeUndefined();
    expect(sanitizeSegmentHits([])).toBeUndefined();
    expect(
      sanitizeSegmentHits({
        T20: 5,
        D16: 2.4,
        S25: -3,
        D25: 1,
        INVALID: 99,
        T25: 4,
        T21: 2,
      })
    ).toEqual({
      T20: 5,
      D16: 2,
      D25: 1,
    });

    expect(sanitizeDoubleStats(undefined)).toBeUndefined();
    expect(
      sanitizeDoubleStats({
        D16: { attempts: 4, hits: 6 }, // hits clamped to attempts
        DBull: { attempts: 2, hits: 1 },
        D99: { attempts: 1, hits: 1 },
        D1: { attempts: 0, hits: 0 }, // dropped
      })
    ).toEqual({
      D16: { attempts: 4, hits: 4 },
      DBull: { attempts: 2, hits: 1 },
    });
  });
});

describe('dartboardStats aggregation & backwards compatibility', () => {
  it('safely aggregates matches with missing segmentHits / doubleStats (old summary_json)', () => {
    const matches: MatchRecord[] = [
      {
        id: 1,
        mode: 'x01',
        playedAt: '2026-12-01T12:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: '501 · Double Out',
          winnerName: 'Alice',
          participants: [
            { id: 1, name: 'Alice', average: 55 }, // legacy entry without heatmap fields
          ],
        },
      },
      {
        id: 2,
        mode: 'x01',
        playedAt: '2026-12-10T12:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: '501 · Double Out',
          winnerName: 'Alice',
          participants: [
            {
              id: 1,
              name: 'Alice',
              segmentHits: { T20: 3, D16: 1, S20: 4 },
              doubleStats: { D16: { attempts: 4, hits: 1 }, D20: { attempts: 3, hits: 2 } },
            },
            {
              id: 2,
              name: 'Bob',
              isBot: true,
              segmentHits: { T20: 99 },
              doubleStats: { D20: { attempts: 10, hits: 10 } },
            },
          ],
        },
      },
      {
        id: 3,
        mode: 'x01',
        playedAt: '2026-12-15T12:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: '501 · Double Out',
          winnerName: 'Alice',
          participants: [
            {
              id: 1,
              name: 'Alice',
              segmentHits: { T20: 2, D25: 1 },
              doubleStats: { D16: { attempts: 2, hits: 0 }, DBull: { attempts: 1, hits: 1 } },
            },
          ],
        },
      },
    ];

    expect(aggregateSegmentHitsFromMatches(matches, 1)).toEqual({
      T20: 5,
      D16: 1,
      S20: 4,
      D25: 1,
    });
    expect(aggregateDoubleStatsFromMatches(matches, 1)).toEqual({
      D16: { attempts: 6, hits: 1 },
      D20: { attempts: 3, hits: 2 },
      DBull: { attempts: 1, hits: 1 },
    });
    expect(aggregateSegmentHitsFromMatches(matches, 999)).toEqual({});
    expect(aggregateDoubleStatsFromMatches(matches, 999)).toEqual({});
  });

  it('computes double breakdown without division by 0 and picks favorite & practice doubles', () => {
    const empty = computeDoubleBreakdown(undefined);
    expect(empty.rows).toHaveLength(21);
    expect(empty.totalAttempts).toBe(0);
    expect(empty.totalHits).toBe(0);
    expect(empty.overallRate).toBeNull();
    expect(empty.favoriteDouble).toBeNull();
    expect(empty.practiceDouble).toBeNull();
    expect(empty.rows.every((r) => r.rate === null && r.attempts === 0)).toBe(true);

    const breakdown = computeDoubleBreakdown({
      D20: { attempts: 4, hits: 3 }, // 75% (qualifies >=3 -> favorite!)
      D16: { attempts: 6, hits: 1 }, // 5 misses (most misses -> practice!)
      DBull: { attempts: 2, hits: 2 }, // 100% but only 2 attempts (should NOT be favorite)
    });

    expect(breakdown.totalAttempts).toBe(12);
    expect(breakdown.totalHits).toBe(6);
    expect(breakdown.overallRate).toBeCloseTo(50, 4);
    expect(breakdown.favoriteDouble?.key).toBe('D20');
    expect(breakdown.favoriteDouble?.rate).toBeCloseTo(75, 4);
    expect(breakdown.practiceDouble?.key).toBe('D16');
    expect(breakdown.practiceDouble?.misses).toBe(5);
  });

  it('filters segments and normalizes heatmap colors for dark and light modes', () => {
    const hits = { S20: 10, T20: 5, D16: 3, D25: 1, S25: 2 };

    const all = getFilteredSegmentCounts(hits, 'all');
    expect(all.totalHits).toBe(21);
    expect(all.maxHits).toBe(10);

    const triples = getFilteredSegmentCounts(hits, 'triples');
    expect(triples.counts).toEqual({ T20: 5 });
    expect(triples.totalHits).toBe(5);
    expect(triples.maxHits).toBe(5);

    const doubles = getFilteredSegmentCounts(hits, 'doubles');
    expect(doubles.counts).toEqual({ D16: 3, D25: 1 });
    expect(doubles.totalHits).toBe(4);
    expect(doubles.maxHits).toBe(3);

    expect(normalizeHeatIntensity(0, 10)).toBe(0);
    expect(normalizeHeatIntensity(5, 0)).toBe(0);
    expect(normalizeHeatIntensity(5, 10)).toBeCloseTo(0.5, 4);
    expect(normalizeHeatIntensity(20, 10)).toBe(1);

    expect(getHeatColor(0, 'dark')).toBe('transparent');
    expect(getHeatColor(0, 'light')).toBe('transparent');
    expect(getHeatColor(0.5, 'dark')).not.toBe('transparent');
    expect(getHeatColor(1, 'light')).not.toBe('transparent');
  });
});

describe('x01Engine single-dart segment & double tracking', () => {
  it('tracks segmentHits and doubleStats on finish attempts and restores them on undo', () => {
    const alice = makePlayer(1, 'Alice');
    let state = createInitialX01State([alice], {
      mode: 101,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    });

    // Reduce 101 -> 32 via T20 (60) + S9 (9) -> 32 remaining
    state = applyDartThrow(state, 20, 'T', true);
    state = applyDartThrow(state, 9, 'S', true);
    // Miss D16 (single 0 miss) -> attempt on D16, hit 0, turn advances to next visit
    state = applyDartThrow(state, 0, 'S', true);
    // Hit D16 -> checkout! attempt on D16 (now 2), hit 1, segmentHits.D16 = 1
    const beforeWin = state;
    state = applyDartThrow(state, 16, 'D', true);

    const summary = buildMatchSummary(state)[0];
    expect(summary.segmentHits).toEqual({ T20: 1, S9: 1, D16: 1 });
    expect(summary.doubleStats).toEqual({ D16: { attempts: 2, hits: 1 } });

    // Undo restores exact previous state
    const undone = undoLastX01Action(state);
    expect(undone.players[0].segmentHits).toEqual(beforeWin.players[0].segmentHits);
    expect(undone.players[0].doubleStats).toEqual({ D16: { attempts: 1, hits: 0 } });
  });
});
