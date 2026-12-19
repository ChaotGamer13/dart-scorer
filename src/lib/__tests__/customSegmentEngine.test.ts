import { describe, expect, it } from 'vitest';
import {
  CUSTOM_SEGMENT_MAX_DARTS,
  CUSTOM_SEGMENT_MIN_DARTS,
  applyCustomSegmentDart,
  createInitialCustomSegmentState,
  formatCustomSegmentLabel,
  getCustomSegmentBestKey,
  getCustomSegmentSummary,
  isValidCustomSegmentDartLimit,
  isValidCustomSegmentTarget,
  sanitizeCustomSegmentBests,
  undoCustomSegmentAction,
} from '../customSegmentEngine';

describe('customSegmentEngine', () => {
  it('validates target segments and dart limits', () => {
    expect(isValidCustomSegmentTarget({ number: 20, multiplier: 'T' })).toBe(true);
    expect(isValidCustomSegmentTarget({ number: 25, multiplier: 'S' })).toBe(true);
    expect(isValidCustomSegmentTarget({ number: 25, multiplier: 'D' })).toBe(true);
    expect(isValidCustomSegmentTarget({ number: 25, multiplier: 'T' })).toBe(false);
    expect(isValidCustomSegmentTarget({ number: 0, multiplier: 'S' })).toBe(false);
    expect(isValidCustomSegmentTarget({ number: 21, multiplier: 'S' })).toBe(false);

    expect(isValidCustomSegmentDartLimit(CUSTOM_SEGMENT_MIN_DARTS)).toBe(true);
    expect(isValidCustomSegmentDartLimit(30)).toBe(true);
    expect(isValidCustomSegmentDartLimit(50)).toBe(true);
    expect(isValidCustomSegmentDartLimit(100)).toBe(true);
    expect(isValidCustomSegmentDartLimit(CUSTOM_SEGMENT_MAX_DARTS)).toBe(true);
    expect(isValidCustomSegmentDartLimit(8)).toBe(false);
    expect(isValidCustomSegmentDartLimit(301)).toBe(false);
    expect(isValidCustomSegmentDartLimit(29.5)).toBe(false);
    expect(isValidCustomSegmentDartLimit(NaN)).toBe(false);
  });

  it('formats labels and best record keys consistently', () => {
    expect(formatCustomSegmentLabel({ number: 20, multiplier: 'S' })).toBe('S20');
    expect(formatCustomSegmentLabel({ number: 16, multiplier: 'D' })).toBe('D16');
    expect(formatCustomSegmentLabel({ number: 20, multiplier: 'T' })).toBe('T20');
    expect(formatCustomSegmentLabel({ number: 25, multiplier: 'S' })).toBe('25');
    expect(formatCustomSegmentLabel({ number: 25, multiplier: 'D' })).toBe('DBull');

    expect(getCustomSegmentBestKey({ number: 20, multiplier: 'T' }, 50)).toBe('T20_50');
    expect(getCustomSegmentBestKey({ number: 25, multiplier: 'D' }, 30)).toBe('DBull_30');
    expect(getCustomSegmentBestKey({ number: 25, multiplier: 'S' }, 100)).toBe('25_100');
  });

  it('counts direct hits, neighbor singles when enabled, and misses', () => {
    let state = createInitialCustomSegmentState({
      target: { number: 20, multiplier: 'T' },
      dartLimit: 9,
      countNeighborSingles: true,
    });

    state = applyCustomSegmentDart(state, 20, 'T'); // hit (+60)
    state = applyCustomSegmentDart(state, 20, 'S'); // neighbor single
    state = applyCustomSegmentDart(state, 19, 'S'); // miss

    expect(state.hits).toBe(1);
    expect(state.neighbors).toBe(1);
    expect(state.misses).toBe(1);
    expect(state.totalScore).toBe(60);
    expect(state.dartsThrown).toBe(3);
    expect(state.lastOutcome).toBe('miss');
    expect(state.currentThrows).toHaveLength(0); // cleared after 3 darts

    const summary = getCustomSegmentSummary(state);
    expect(summary.hitRate).toBeCloseTo(33.33, 1);
    expect(summary.dartsRemaining).toBe(6);
  });

  it('treats neighbor singles as misses when option is disabled', () => {
    let state = createInitialCustomSegmentState({
      target: { number: 20, multiplier: 'T' },
      dartLimit: 9,
      countNeighborSingles: false,
    });

    state = applyCustomSegmentDart(state, 20, 'S');
    expect(state.hits).toBe(0);
    expect(state.neighbors).toBe(0);
    expect(state.misses).toBe(1);
    expect(state.lastOutcome).toBe('miss');
  });

  it('tracks Single Bull (25) as neighbor for Double Bull (DBull) when enabled', () => {
    let state = createInitialCustomSegmentState({
      target: { number: 25, multiplier: 'D' },
      dartLimit: 9,
      countNeighborSingles: true,
    });

    state = applyCustomSegmentDart(state, 25, 'D'); // hit (+50)
    state = applyCustomSegmentDart(state, 25, 'S'); // neighbor
    state = applyCustomSegmentDart(state, 0, 'S'); // miss

    expect(state.hits).toBe(1);
    expect(state.neighbors).toBe(1);
    expect(state.misses).toBe(1);
    expect(state.totalScore).toBe(50);
  });

  it('completes when dart limit is reached and ignores further throws', () => {
    let state = createInitialCustomSegmentState({
      target: { number: 16, multiplier: 'D' },
      dartLimit: 9,
      countNeighborSingles: false,
    });

    for (let i = 0; i < 9; i++) {
      state = applyCustomSegmentDart(state, i < 3 ? 16 : 0, i < 3 ? 'D' : 'S');
    }

    expect(state.status).toBe('completed');
    expect(state.dartsThrown).toBe(9);
    expect(state.hits).toBe(3);
    expect(state.totalScore).toBe(96);

    const extra = applyCustomSegmentDart(state, 16, 'D');
    expect(extra).toBe(state);
  });

  it('supports multi-step undo across turns and from completed state', () => {
    let state = createInitialCustomSegmentState({
      target: { number: 20, multiplier: 'T' },
      dartLimit: 9,
      countNeighborSingles: true,
    });

    for (let i = 0; i < 9; i++) {
      state = applyCustomSegmentDart(state, i === 8 ? 20 : 20, i === 8 ? 'T' : 'S');
    }
    expect(state.status).toBe('completed');
    expect(state.hits).toBe(1);

    state = undoCustomSegmentAction(state);
    expect(state.status).toBe('active');
    expect(state.dartsThrown).toBe(8);
    expect(state.hits).toBe(0);
    expect(state.neighbors).toBe(8);
    expect(state.currentThrows).toHaveLength(2);

    state = undoCustomSegmentAction(state);
    expect(state.dartsThrown).toBe(7);
    expect(state.neighbors).toBe(7);
    expect(state.currentThrows).toHaveLength(1);
  });

  it('sanitizes persisted best records safely', () => {
    const cleaned = sanitizeCustomSegmentBests({
      T20_50: { bestQuote: 120, bestScore: 3000 },
      DBull_30: { bestQuote: 25.5, bestScore: 400 },
      badKey: { bestQuote: 'nope', bestScore: -5 },
      '../evil': { bestQuote: 50, bestScore: 100 },
    });

    expect(cleaned).toEqual({
      T20_50: { bestQuote: 100, bestScore: 3000 },
      DBull_30: { bestQuote: 25.5, bestScore: 400 },
    });
    expect(sanitizeCustomSegmentBests(null)).toEqual({});
  });
});
