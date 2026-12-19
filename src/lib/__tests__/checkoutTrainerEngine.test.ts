import { describe, it, expect } from 'vitest';
import {
  CheckoutTrainerConfig,
  applyTrainerDart,
  createInitialTrainerState,
  getTrainerCandidateTargets,
  isValidTrainerTarget,
  nextTrainerTarget,
  pickTrainerTarget,
  shouldShowTrainerHint,
  undoTrainerDart,
} from '../checkoutTrainerEngine';
import { BOGEY_DOUBLE_OUT_SCORES } from '../constants';

const baseConfig: CheckoutTrainerConfig = {
  range: 'pro',
  customTarget: 40,
  dartsAllowed: 3,
  outMode: 'double',
  hintMode: 'always',
};

describe('checkoutTrainerEngine', () => {
  it('excludes all bogey numbers in pro double-out mode across candidate pool and random picks', () => {
    const candidates = getTrainerCandidateTargets('pro', 'double', 3);
    for (const bogey of BOGEY_DOUBLE_OUT_SCORES) {
      expect(candidates).not.toContain(bogey);
      expect(isValidTrainerTarget(bogey, 'double', 3)).toBe(false);
    }

    for (let i = 0; i < 200; i++) {
      const target = pickTrainerTarget(baseConfig, () => (i * 0.0049) % 1);
      expect(target).toBeGreaterThanOrEqual(101);
      expect(target).toBeLessThanOrEqual(170);
      expect(BOGEY_DOUBLE_OUT_SCORES.has(target)).toBe(false);
    }
  });

  it('ends attempt as bust on remaining === 1 or non-double finish in double-out mode', () => {
    let state = createInitialTrainerState({ ...baseConfig, range: 'custom', customTarget: 40 });
    expect(state.targetScore).toBe(40);

    // S20 -> 20 left, S19 -> 1 left => BUST!
    state = applyTrainerDart(state, 20, 'S');
    expect(state.status).toBe('active');
    state = applyTrainerDart(state, 19, 'S');
    expect(state.status).toBe('bust');
    expect(state.attempts).toBe(1);
    expect(state.hits).toBe(0);
    expect(state.currentStreak).toBe(0);

    // Undo bust -> back to active with 20 remaining and 0 attempts!
    state = undoTrainerDart(state);
    expect(state.status).toBe('active');
    expect(state.remainingScore).toBe(20);
    expect(state.attempts).toBe(0);

    // S20 -> 0 left without Double => BUST!
    state = applyTrainerDart(state, 20, 'S');
    expect(state.status).toBe('bust');
    expect(state.attempts).toBe(1);
    expect(state.hits).toBe(0);
  });

  it('tracks streak, bestStreak, undo after hit, and bestQuote only from 10 attempts onward', () => {
    let state = createInitialTrainerState({ ...baseConfig, range: 'custom', customTarget: 40 });

    // Complete 9 consecutive hits -> sessionBestQuote must still be 0 (< 10 attempts)
    for (let i = 1; i <= 9; i++) {
      state = applyTrainerDart(state, 20, 'D');
      expect(state.status).toBe('hit');
      expect(state.hits).toBe(i);
      expect(state.currentStreak).toBe(i);
      expect(state.bestStreak).toBe(i);
      expect(state.sessionBestQuote).toBe(0);
      if (i < 9) {
        state = nextTrainerTarget(state);
      }
    }

    // Undo 9th hit -> cleanly restores 8 hits & streak 8
    state = undoTrainerDart(state);
    expect(state.status).toBe('active');
    expect(state.attempts).toBe(8);
    expect(state.hits).toBe(8);
    expect(state.currentStreak).toBe(8);
    expect(state.bestStreak).toBe(8);

    // Redo 9th hit, advance, complete 10th hit -> sessionBestQuote becomes 100
    state = applyTrainerDart(state, 20, 'D');
    state = nextTrainerTarget(state);
    state = applyTrainerDart(state, 20, 'D');
    expect(state.attempts).toBe(10);
    expect(state.hits).toBe(10);
    expect(state.sessionBestQuote).toBe(100);

    // Next attempt misses 3 times -> status miss, streak resets, bestStreak/bestQuote stay
    state = nextTrainerTarget(state);
    state = applyTrainerDart(state, 0, 'S');
    state = applyTrainerDart(state, 0, 'S');
    state = applyTrainerDart(state, 0, 'S');
    expect(state.status).toBe('miss');
    expect(state.attempts).toBe(11);
    expect(state.currentStreak).toBe(0);
    expect(state.bestStreak).toBe(10);
    expect(state.sessionBestQuote).toBe(100);
  });

  it('supports 6-dart mode and hint visibility modes', () => {
    let state = createInitialTrainerState({
      ...baseConfig,
      range: 'custom',
      customTarget: 40,
      dartsAllowed: 6,
      hintMode: 'after_miss',
    });

    expect(shouldShowTrainerHint(state)).toBe(false);
    state = applyTrainerDart(state, 0, 'S');
    expect(shouldShowTrainerHint(state)).toBe(true);

    state = applyTrainerDart(state, 0, 'S');
    state = applyTrainerDart(state, 0, 'S');
    expect(state.status).toBe('active'); // still active after 3 darts!

    state = applyTrainerDart(state, 0, 'S');
    state = applyTrainerDart(state, 0, 'S');
    state = applyTrainerDart(state, 0, 'S');
    expect(state.status).toBe('miss');

    expect(shouldShowTrainerHint({ ...state, config: { ...state.config, hintMode: 'off' } })).toBe(
      false
    );
    expect(
      shouldShowTrainerHint({ ...state, config: { ...state.config, hintMode: 'always' } })
    ).toBe(true);
  });
});
