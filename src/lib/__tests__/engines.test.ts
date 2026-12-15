import { describe, it, expect } from 'vitest';
import {
  applyDartThrow,
  applyVisitScore,
  buildMatchSummary,
  commitCurrentTurn,
  createInitialX01State,
  isValidSingleDart,
  isValidVisitScore,
  undoLastX01Action,
} from '../x01Engine';
import {
  applyCricketDart,
  createInitialCricketState,
  undoLastCricketAction,
} from '../cricketEngine';
import {
  getCheckoutSuggestion,
  getPossibleCheckoutDartCounts,
  isCheckoutPossible,
} from '../checkout';
import { generateBotVisit } from '../botEngine';
import {
  buildBackupJson,
  createEmptyStats,
  defaultSettings,
  parseBackupJson,
} from '../storage';
import { IMPOSSIBLE_3_DART_SCORES } from '../constants';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('Checkout Engine (Single Source of Truth)', () => {
  it('fixes legacy bug for 99 (no D21!) and covers 41..49 and odd < 40', () => {
    const c99 = getCheckoutSuggestion(99, 3, 'double');
    expect(c99).not.toContain('D21');
    expect(c99).toBe('T20, 7, D16');
    expect(getCheckoutSuggestion(49, 3, 'double')).toBe('17, D16');
    expect(getCheckoutSuggestion(39, 3, 'double')).toBe('7, D16');
    expect(getCheckoutSuggestion(3, 2, 'double')).toBe('1, D1');
  });

  it('validates possible checkout dart counts for 170, 100, 99, 50, 40', () => {
    expect(getPossibleCheckoutDartCounts(170, 'double')).toEqual([3]);
    expect(getPossibleCheckoutDartCounts(100, 'double')).toEqual([2, 3]);
    expect(getPossibleCheckoutDartCounts(99, 'double')).toEqual([3]);
    expect(getPossibleCheckoutDartCounts(50, 'double')).toEqual([1, 2, 3]);
    expect(getPossibleCheckoutDartCounts(40, 'double')).toEqual([1, 2, 3]);
    expect(getPossibleCheckoutDartCounts(159, 'double')).toEqual([]);
  });

  it('supports Master-Out and Straight-Out checkout calculations up to 180', () => {
    expect(isCheckoutPossible(60, 1, 'master')).toBe(true);
    expect(isCheckoutPossible(180, 3, 'master')).toBe(true);
    expect(isCheckoutPossible(180, 2, 'master')).toBe(false);
    expect(isCheckoutPossible(1, 1, 'straight')).toBe(true);
    expect(isCheckoutPossible(1, 1, 'double')).toBe(false);
  });
});

describe('X01 Engine Rules & Multi-Step Undo', () => {
  it('blocks impossible 3-dart visit scores and Triple Bull', () => {
    expect(isValidSingleDart(25, 'T')).toBe(false);
    expect(isValidSingleDart(25, 'D')).toBe(true);
    expect(isValidSingleDart(25, 'S')).toBe(true);

    for (const bad of IMPOSSIBLE_3_DART_SCORES) {
      expect(isValidVisitScore(bad).valid).toBe(false);
    }
    expect(isValidVisitScore(-1).valid).toBe(false);
    expect(isValidVisitScore(181).valid).toBe(false);
    expect(isValidVisitScore(180).valid).toBe(true);
    expect(isValidVisitScore(0).valid).toBe(true);
  });

  it('enforces Double-Out bust rules and reverts turn score on bust', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialX01State([p1, p2], {
      mode: 101,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    });

    state = applyVisitScore(state, 61).state;
    state = applyVisitScore(state, 20).state;
    expect(state.players[0].score).toBe(40);

    // Alice hits S20 (20 left), then S20 (0 left without Double!) -> BUST!
    state = applyDartThrow(state, 20, 'S', true);
    state = applyDartThrow(state, 20, 'S', true);
    expect(state.lastEvent?.type).toBe('bust');
    expect(state.players[0].score).toBe(40);
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('enforces remaining === 1 as a bust in Double-Out and Master-Out, but not Straight-Out', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');

    let doubleState = createInitialX01State([p1, p2], {
      mode: 101,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    });
    doubleState = applyVisitScore(doubleState, 100).state;
    expect(doubleState.lastEvent?.type).toBe('bust');
    expect(doubleState.players[0].score).toBe(101);

    let straightState = createInitialX01State([p1, p2], {
      mode: 101,
      legsToWin: 1,
      outMode: 'straight',
      inMode: 'straight',
    });
    straightState = applyVisitScore(straightState, 100).state;
    expect(straightState.lastEvent).toBeNull();
    expect(straightState.players[0].score).toBe(1);
  });

  it('supports Double-In: ignores non-doubles until first double and resets on bust', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialX01State([p1, p2], {
      mode: 101,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'double',
    });

    // Single 20 before doubling in scores 0
    state = applyDartThrow(state, 20, 'S', true);
    expect(state.currentThrows[0].points).toBe(0);

    // Double 20 doubles in (40 points)
    state = applyDartThrow(state, 20, 'D', true);
    expect(state.currentThrows[1].points).toBe(40);

    // Triple 20 (60 points) -> 101 - 100 = 1 -> BUST!
    // Must revert score to 101 AND revert hasDoubledIn back to false!
    state = applyDartThrow(state, 20, 'T', true);
    expect(state.lastEvent?.type).toBe('bust');
    expect(state.players[0].score).toBe(101);
    expect(state.players[0].hasDoubledIn).toBe(false);
  });

  it('supports Master-Out: allows Triple finish and rejects Single finish', () => {
    const p1 = makePlayer(1, 'Alice');
    let state = createInitialX01State([p1], {
      mode: 101,
      legsToWin: 1,
      outMode: 'master',
      inMode: 'straight',
    });

    // Reduce to 60 via 41 (S1 + D20 or visit 41)
    state = applyVisitScore(state, 41).state;
    expect(state.players[0].score).toBe(60);

    // Finish on T20 -> valid Master-Out win!
    state = applyDartThrow(state, 20, 'T', true);
    expect(state.matchWinnerId).toBe(1);
    expect(state.players[0].highestCheckout).toBe(60);
  });

  it('rejects impossible visit checkout dart counts in applyVisitScore', () => {
    const p1 = makePlayer(1, 'Alice');
    const state = createInitialX01State([p1], {
      mode: 101,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    });

    const after41 = applyVisitScore(state, 1).state; // 100 remaining
    const bad1Dart = applyVisitScore(after41, 100, { dartsUsed: 1 });
    expect(bad1Dart.error).toBeDefined();

    const ok2Darts = applyVisitScore(after41, 100, { dartsUsed: 2 });
    expect(ok2Darts.error).toBeUndefined();
    expect(ok2Darts.state.matchWinnerId).toBe(1);
  });

  it('rotates starting player cleanly across 3 players and 3 legs', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');
    let state = createInitialX01State([p1, p2, p3], {
      mode: 101,
      legsToWin: 2,
      outMode: 'straight',
      inMode: 'straight',
    });

    // Leg 1 starter: Alice (0)
    expect(state.currentPlayerIndex).toBe(0);
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.players[0].legsWon).toBe(1);
    expect(state.currentLegNumber).toBe(2);
    // Leg 2 starter: Bob (1)
    expect(state.currentPlayerIndex).toBe(1);

    // Bob wins Leg 2
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.players[1].legsWon).toBe(1);
    expect(state.currentLegNumber).toBe(3);
    // Leg 3 starter: Charlie (2)
    expect(state.currentPlayerIndex).toBe(2);
  });

  it('supports multi-step Undo across leg boundaries and recalculates all stats', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialX01State([p1, p2], {
      mode: 101,
      legsToWin: 2,
      outMode: 'double',
      inMode: 'straight',
    });

    state = applyVisitScore(state, 61).state;
    state = applyVisitScore(state, 60).state;
    state = applyVisitScore(state, 40, { dartsUsed: 1 }).state;

    expect(state.players[0].legsWon).toBe(1);
    expect(state.currentLegNumber).toBe(2);
    expect(state.currentPlayerIndex).toBe(1);

    // Undo leg win
    state = undoLastX01Action(state);
    expect(state.currentLegNumber).toBe(1);
    expect(state.players[0].legsWon).toBe(0);
    expect(state.players[0].score).toBe(40);
    expect(state.players[0].highestCheckout).toBe(0);
    expect(state.currentPlayerIndex).toBe(0);

    // Undo Bob's visit
    state = undoLastX01Action(state);
    expect(state.players[1].score).toBe(101);
    expect(state.players[1].matchDartsThrown).toBe(0);

    // Prevent 0-dart manual turn skip
    const unchanged = commitCurrentTurn(state);
    expect(unchanged.currentPlayerIndex).toBe(1);

    const summary = buildMatchSummary(state);
    expect(summary[0].matchPointsScored).toBe(61);
  });
});

describe('Cricket Engine (Standard & Cut-Throat)', () => {
  const closeAllExceptBull = (
    initial: ReturnType<typeof createInitialCricketState>
  ) => {
    let s = initial;
    for (const target of [20, 19, 18, 17, 16, 15]) {
      // Close target in 1 dart (Triple), then 2 misses to advance/finish turn cleanly
      s = applyCricketDart(s, target, 'T', true);
      s = applyCricketDart(s, 0, 'S', true);
      s = applyCricketDart(s, 0, 'S', true);
      // Opponent throws 3 misses
      s = applyCricketDart(s, 0, 'S', true);
      s = applyCricketDart(s, 0, 'S', true);
      s = applyCricketDart(s, 0, 'S', true);
    }
    return s;
  };

  it('scores Standard Cricket and wins only when all closed AND score >= opponents', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialCricketState([p1, p2], {
      mode: 'cricket',
      variant: 'standard',
    });

    state = closeAllExceptBull(state);
    // Alice closes Bull (25D + 25S) -> all targets closed & 0 >= 0 -> Alice wins!
    state = applyCricketDart(state, 25, 'D', true);
    state = applyCricketDart(state, 25, 'S', true);
    expect(state.winnerId).toBe(1);
  });

  it('scores Cut-Throat Cricket on open opponents and prevents win if behind in points', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');
    let state = createInitialCricketState([p1, p2, p3], {
      mode: 'cricket',
      variant: 'cutthroat',
    });

    // Alice hits T20 (closes 20), then S20 -> gives 20 penalty points to Bob and Charlie!
    state = applyCricketDart(state, 20, 'T', true);
    state = applyCricketDart(state, 20, 'S', true);
    expect(state.players[0].score).toBe(0);
    expect(state.players[1].score).toBe(20);
    expect(state.players[2].score).toBe(20);

    // Undo restores Bob & Charlie to 0
    state = undoLastCricketAction(state);
    expect(state.players[1].score).toBe(0);
    expect(state.players[2].score).toBe(0);
  });

  it('requires lowest or equal score to win Cut-Throat Cricket', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialCricketState([p1, p2], {
      mode: 'cricket',
      variant: 'cutthroat',
    });

    // Alice misses 3 times; Bob closes 20 and gives Alice 20 penalty points
    state = applyCricketDart(state, 0, 'S', true);
    state = applyCricketDart(state, 0, 'S', true);
    state = applyCricketDart(state, 0, 'S', true);
    state = applyCricketDart(state, 20, 'T', true);
    state = applyCricketDart(state, 20, 'S', true);
    state = applyCricketDart(state, 0, 'S', true);
    expect(state.players[0].score).toBe(20);
    expect(state.players[1].score).toBe(0);

    // Even if Alice closed all targets while having 20 vs Bob's 0, Alice cannot win yet
    for (const target of [20, 19, 18, 17, 16, 15]) {
      state = applyCricketDart(state, target, 'T', true);
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
    }
    state = applyCricketDart(state, 25, 'D', true);
    state = applyCricketDart(state, 25, 'S', true);
    expect(state.winnerId).toBeNull();
  });
});

describe('Bot Engine & JSON Storage', () => {
  it('generates valid visit scores above and within finish range', () => {
    for (let i = 0; i < 40; i++) {
      const high = generateBotVisit(350, 65, 'double');
      expect(isValidVisitScore(high.score).valid).toBe(true);

      const finish = generateBotVisit(64, 65, 'double');
      expect(isValidVisitScore(finish.score).valid).toBe(true);
    }
  });

  it('bot adjusts logically on odd leaves (16 -> hits 1 -> 15 -> 7 -> D4)', () => {
    // Deterministic RNG sequence for rem = 16 (target D8):
    // Dart 1 (D8): roll=0.95 (miss to neighbor), neighborRoll=0.05 (wait: neighbors of 8 are [16, 11]),
    // Let's test rem = 15 (target 7, D4):
    // Dart 1 (7): roll=0.1 -> hits 7 -> rem = 8
    // Dart 2 (D4): roll=0.05 -> hits D4 -> Checkout in 2 darts!
    const seq = [0.1, 0.05];
    let idx = 0;
    const rng = () => seq[idx++] ?? 0.1;

    const result = generateBotVisit(15, 70, 'double', rng);
    expect(result.score).toBe(15);
    expect(result.dartsUsed).toBe(2);
    expect(result.hadCheckoutAttempt).toBe(true);
  });

  it('bot triggers bust (score 0) when hitting invalid finish or going below 2', () => {
    // Remaining 16 (target D8). Roll=0.98 -> neighbor, neighborRoll=0.1 -> S16 -> 16 - 16 = 0 on Single -> BUST!
    const seq = [0.98, 0.1];
    let idx = 0;
    const rng = () => seq[idx++] ?? 0.5;

    const result = generateBotVisit(16, 50, 'double', rng);
    expect(result.score).toBe(0);
    expect(result.hadCheckoutAttempt).toBe(true);
  });

  it('exports and imports JSON backup cleanly', () => {
    const players = [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')];
    const json = buildBackupJson(players, defaultSettings);
    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.players).toHaveLength(2);
      expect(parsed.players[0].name).toBe('Alice');
    }
  });
});
