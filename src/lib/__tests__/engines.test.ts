import { describe, it, expect } from 'vitest';
import {
  applyDartThrow,
  applyVisitScore,
  buildMatchSummary,
  commitCurrentTurn,
  createInitialX01State,
  isValidSingleDart,
  isValidVisitScore,
  undoLastHumanX01Action,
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
import { createBotProfile, generateBotVisit } from '../botEngine';
import {
  MAX_BACKUP_BYTES,
  buildBackupJson,
  createEmptyStats,
  defaultSettings,
  parseBackupJson,
  sanitizeSettings,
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

  it('prefers Singles for Straight-Out, Doubles before Triples for Master-Out, and Double first for Double-In', () => {
    expect(getCheckoutSuggestion(3, 1, 'straight')).toBe('3');
    expect(getCheckoutSuggestion(18, 1, 'straight')).toBe('18');
    expect(getCheckoutSuggestion(18, 1, 'master')).toBe('D9');
    expect(getCheckoutSuggestion(12, 1, 'master')).toBe('D6');

    const di101 = getCheckoutSuggestion(101, 3, 'double', true);
    expect(di101.startsWith('D') || di101.startsWith('Bull')).toBe(true);
    expect(isCheckoutPossible(1, 1, 'straight', true)).toBe(false);
    expect(isCheckoutPossible(180, 3, 'master', true)).toBe(false);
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
    expect(state.players[0].legDartsThrown).toBe(6);
    expect(state.players[0].matchDartsThrown).toBe(6);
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

  it('validates Double-In visit scores, records explicit busts, and counts per-dart checkout attempts', () => {
    // Double-In visit validation
    for (const invalid of [1, 159, 162, 163, 165, 166, 168, 169, 171, 174, 177, 180]) {
      expect(isValidVisitScore(invalid, true).valid).toBe(false);
    }
    for (const valid of [0, 2, 40, 158, 160, 161, 164, 167, 170]) {
      expect(isValidVisitScore(valid, true).valid).toBe(true);
    }

    // Explicit bust via applyVisitScore (e.g. bot bust) emits bust event
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let bustState = createInitialX01State([p1, p2], {
      mode: 101,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    });
    bustState = applyVisitScore(bustState, 0, { isBust: true, hadCheckoutAttempt: true }).state;
    expect(bustState.lastEvent?.type).toBe('bust');
    expect(bustState.players[0].lastVisitDisplay).toEqual(['BUST']);
    expect(bustState.players[0].checkoutAttempts).toBe(1);
    expect(bustState.players[0].score).toBe(101);

    // Visit mode does NOT count a checkout attempt at 170 unless on 1-dart finish
    let attemptState = createInitialX01State([p1, p2], {
      mode: 301,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    });
    attemptState = applyVisitScore(attemptState, 131).state; // 170 remaining
    attemptState = applyVisitScore(attemptState, 60).state;
    attemptState = applyVisitScore(attemptState, 45).state; // threw 45 at 170
    expect(attemptState.players[0].checkoutAttempts).toBe(0);

    // Single-dart mode counts every dart thrown on a 1-dart finish
    let dartsState = createInitialX01State([p1], {
      mode: 101,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    });
    dartsState = applyVisitScore(dartsState, 61).state; // 40 remaining
    dartsState = applyDartThrow(dartsState, 20, 'S', true); // attempt 1 -> 20 left
    dartsState = applyDartThrow(dartsState, 10, 'S', true); // attempt 2 -> 10 left
    dartsState = applyDartThrow(dartsState, 5, 'D', true);  // attempt 3 -> checkout!
    expect(dartsState.matchWinnerId).toBe(1);
    expect(dartsState.players[0].checkoutAttempts).toBe(3);
    expect(dartsState.players[0].checkoutHits).toBe(1);
  });

  it('prevents human Undo from crossing back into a won leg when the Bot opened the new leg', () => {
    const human = makePlayer(1, 'Alice');
    const bot = createBotProfile(50);
    let state = createInitialX01State([human, bot], {
      mode: 101,
      legsToWin: 2,
      outMode: 'straight',
      inMode: 'straight',
    });

    // Alice wins Leg 1 in 2 darts; Bot opens Leg 2
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.currentLegNumber).toBe(2);
    expect(state.currentPlayerIndex).toBe(1);

    // Bot throws 60 in Leg 2; now Alice is up
    state = applyVisitScore(state, 60).state;
    expect(state.currentPlayerIndex).toBe(0);

    // Clicking Undo must NOT revert Alice's Leg 1 win
    const afterUndo = undoLastHumanX01Action(state);
    expect(afterUndo.currentLegNumber).toBe(2);
    expect(afterUndo.players[0].legsWon).toBe(1);
  });

  it('caps undo history at 150 snapshots in X01 and Cricket engines', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');

    let x01 = createInitialX01State([p1, p2], {
      mode: 701,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    });
    for (let i = 0; i < 180; i++) {
      x01 = applyDartThrow(x01, 1, 'S', true);
    }
    expect(x01.history.length).toBeLessThanOrEqual(150);

    let cricket = createInitialCricketState([p1, p2], {
      mode: 'cricket',
      variant: 'standard',
    });
    for (let i = 0; i < 180; i++) {
      cricket = applyCricketDart(cricket, 0, 'S', true);
    }
    expect(cricket.history.length).toBeLessThanOrEqual(150);
  });

  it('tracks First-9-Average and Best Leg accurately and reverts them on Undo across leg boundaries', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialX01State(
      [p1, p2],
      { mode: 501, legsToWin: 2, outMode: 'straight', inMode: 'straight' },
      0
    );

    // Leg 1: Alice throws 100 (3D), 140 (3D), 120 (3D) -> First 9 = 360 / 9 * 3 = 120.0
    // Then 40 (3D) -> MUST NOT affect First 9!
    state = applyVisitScore(state, 100).state;
    state = applyVisitScore(state, 60).state;
    state = applyVisitScore(state, 140).state;
    state = applyVisitScore(state, 60).state;
    state = applyVisitScore(state, 120).state;
    state = applyVisitScore(state, 60).state;
    state = applyVisitScore(state, 40).state;

    expect(state.players[0].first9Darts).toBe(9);
    expect(state.players[0].first9Points).toBe(360);
    expect(buildMatchSummary(state)[0].first9Average).toBeCloseTo(120, 5);

    // Bob throws 60, Alice checks out 101 in 2 darts (14 total darts in Leg 1)
    state = applyVisitScore(state, 60).state;
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.currentLegNumber).toBe(2);
    expect(state.players[0].bestLegDarts).toBe(14);
    expect(state.currentPlayerIndex).toBe(1); // Bob starts Leg 2

    // Undo leg-winning checkout -> bestLegDarts reverts to null & leg returns to 1
    state = undoLastX01Action(state);
    expect(state.currentLegNumber).toBe(1);
    expect(state.players[0].bestLegDarts).toBeNull();
    expect(state.players[0].first9Darts).toBe(9);
    expect(state.players[0].first9Points).toBe(360);

    // Starting player index rotation on rematch init
    const rotated = createInitialX01State(
      [p1, p2],
      { mode: 501, legsToWin: 1, outMode: 'double', inMode: 'straight' },
      1
    );
    expect(rotated.currentPlayerIndex).toBe(1);
    expect(rotated.legStarterIndex).toBe(1);
  });
});

describe('X01 Sets & Legs Mode (PDC Throw-Off Rotation)', () => {
  it('handles set win, resets current-set legs, and ends match when setsToWin is reached', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialX01State([p1, p2], {
      mode: 101,
      setsToWin: 2,
      legsToWin: 2, // Best of 3 legs per set
      outMode: 'straight',
      inMode: 'straight',
    });

    expect(state.currentSetNumber).toBe(1);
    expect(state.currentLegNumber).toBe(1);
    expect(state.setStarterIndex).toBe(0);
    expect(state.legStarterIndex).toBe(0);
    expect(state.players[0].setsWon).toBe(0);
    expect(state.players[1].setsWon).toBe(0);

    // Set 1, Leg 1: Alice wins
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.lastEvent?.type).toBe('leg_won');
    expect(state.players[0].legsWon).toBe(1);
    expect(state.players[0].setsWon).toBe(0);
    expect(state.currentSetNumber).toBe(1);
    expect(state.currentLegNumber).toBe(2);
    expect(state.currentPlayerIndex).toBe(1); // Bob starts Leg 2

    // Set 1, Leg 2: Bob throws 60, Alice wins Leg 2 -> Alice wins Set 1 (2-0)!
    state = applyVisitScore(state, 60).state;
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.lastEvent?.type).toBe('set_won');
    expect(state.players[0].setsWon).toBe(1);
    expect(state.players[1].setsWon).toBe(0);
    // Legs reset for Set 2
    expect(state.players[0].legsWon).toBe(0);
    expect(state.players[1].legsWon).toBe(0);
    expect(state.currentSetNumber).toBe(2);
    expect(state.currentLegNumber).toBe(1);
    // PDC rule: Set 2 ALWAYS starts with Bob (index 1), even though Bob already started Set 1 Leg 2
    expect(state.setStarterIndex).toBe(1);
    expect(state.legStarterIndex).toBe(1);
    expect(state.currentPlayerIndex).toBe(1);

    // Set 2, Leg 1: Bob wins
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.players[1].legsWon).toBe(1);
    expect(state.currentPlayerIndex).toBe(0); // Alice starts Set 2 Leg 2

    // Set 2, Leg 2: Alice wins
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.players[0].legsWon).toBe(1);
    expect(state.currentPlayerIndex).toBe(1); // Bob starts Set 2 Leg 3 (decider)

    // Set 2, Leg 3: Bob wins Set 2 (2-1) -> Match tied 1-1 in Sets!
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.lastEvent?.type).toBe('set_won');
    expect(state.players[0].setsWon).toBe(1);
    expect(state.players[1].setsWon).toBe(1);
    expect(state.currentSetNumber).toBe(3);
    expect(state.currentLegNumber).toBe(1);
    // PDC rule: Set 3 starts with Alice (index 0)
    expect(state.setStarterIndex).toBe(0);
    expect(state.legStarterIndex).toBe(0);
    expect(state.currentPlayerIndex).toBe(0);

    // Set 3, Leg 1: Alice wins
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    // Set 3, Leg 2: Bob throws 50, Alice wins Leg 2 -> Alice wins Set 3 & Match (2-1 in sets)!
    state = applyVisitScore(state, 50).state;
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;

    expect(state.matchWinnerId).toBe(1);
    expect(state.lastEvent?.type).toBe('match_won');
    expect(state.players[0].setsWon).toBe(2);
    expect(state.players[0].legsWon).toBe(2);
    expect(state.players[1].setsWon).toBe(1);
    expect(state.players[1].legsWon).toBe(0);

    const summary = buildMatchSummary(state);
    expect(summary[0].setsWon).toBe(2);
    expect(summary[1].setsWon).toBe(1);
    expect(summary[0].totalLegsWon).toBe(5);
    expect(summary[1].totalLegsWon).toBe(2);
  });

  it('rotates set and leg starters accurately with 3 players', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');
    let state = createInitialX01State([p1, p2, p3], {
      mode: 101,
      setsToWin: 3,
      legsToWin: 2,
      outMode: 'straight',
      inMode: 'straight',
    });

    // Set 1 starts with Alice (0)
    expect(state.setStarterIndex).toBe(0);
    expect(state.currentPlayerIndex).toBe(0);

    // Alice wins Set 1 Leg 1 -> Leg 2 starts with Bob (1)
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.currentPlayerIndex).toBe(1);
    // Bob throws 10, Charlie throws 10, Alice wins Set 1 Leg 2 -> Set 2 starts with Bob (1)
    state = applyVisitScore(state, 10).state;
    state = applyVisitScore(state, 10).state;
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.currentSetNumber).toBe(2);
    expect(state.setStarterIndex).toBe(1);
    expect(state.legStarterIndex).toBe(1);
    expect(state.currentPlayerIndex).toBe(1);

    // Bob wins Set 2 Leg 1 -> Leg 2 starts with Charlie (2)
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.currentPlayerIndex).toBe(2);
    // Charlie throws 10, Alice throws 10, Bob wins Set 2 Leg 2 -> Set 3 starts with Charlie (2)
    state = applyVisitScore(state, 10).state;
    state = applyVisitScore(state, 10).state;
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.currentSetNumber).toBe(3);
    expect(state.setStarterIndex).toBe(2);
    expect(state.legStarterIndex).toBe(2);
    expect(state.currentPlayerIndex).toBe(2);
  });

  it('supports multi-step Undo across set boundaries and restores all stats & starters', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialX01State([p1, p2], {
      mode: 101,
      setsToWin: 2,
      legsToWin: 2,
      outMode: 'double',
      inMode: 'straight',
    });

    // Set 1, Leg 1: Alice scores 61, Bob scores 60, Alice checks out 40 (1D)
    state = applyVisitScore(state, 61).state;
    state = applyVisitScore(state, 60).state;
    state = applyVisitScore(state, 40, { dartsUsed: 1 }).state;
    expect(state.players[0].legsWon).toBe(1);
    expect(state.currentLegNumber).toBe(2);
    expect(state.currentPlayerIndex).toBe(1);

    // Set 1, Leg 2: Bob scores 60, Alice scores 61, Bob scores 20, Alice checks out 40 (1D) -> wins Set 1!
    state = applyVisitScore(state, 60).state;
    state = applyVisitScore(state, 61).state;
    state = applyVisitScore(state, 20).state;
    state = applyVisitScore(state, 40, { dartsUsed: 1 }).state;

    expect(state.currentSetNumber).toBe(2);
    expect(state.currentLegNumber).toBe(1);
    expect(state.setStarterIndex).toBe(1);
    expect(state.legStarterIndex).toBe(1);
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.players[0].setsWon).toBe(1);
    expect(state.players[0].legsWon).toBe(0);
    expect(state.players[0].totalLegsWon).toBe(2);

    // Throw a dart in Set 2, Leg 1
    state = applyVisitScore(state, 41).state;
    expect(state.players[1].score).toBe(60);

    // Undo visit in Set 2, Leg 1
    state = undoLastX01Action(state);
    expect(state.players[1].score).toBe(101);
    expect(state.currentSetNumber).toBe(2);
    expect(state.currentLegNumber).toBe(1);

    // Undo Set-1-winning checkout -> back into Set 1, Leg 2!
    state = undoLastX01Action(state);
    expect(state.currentSetNumber).toBe(1);
    expect(state.currentLegNumber).toBe(2);
    expect(state.setStarterIndex).toBe(0);
    expect(state.legStarterIndex).toBe(1);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.players[0].setsWon).toBe(0);
    expect(state.players[0].legsWon).toBe(1);
    expect(state.players[0].totalLegsWon).toBe(1);
    expect(state.players[0].score).toBe(40);
    expect(state.players[1].score).toBe(21);
  });

  it('prevents human Undo from crossing back across a set boundary when Bot started the new set', () => {
    const human = makePlayer(1, 'Alice');
    const bot = createBotProfile(50);
    let state = createInitialX01State([human, bot], {
      mode: 101,
      setsToWin: 2,
      legsToWin: 2,
      outMode: 'straight',
      inMode: 'straight',
    });

    // Alice wins Set 1, Leg 1
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    // Bot throws 40, Alice wins Set 1, Leg 2 -> Alice wins Set 1, Bot starts Set 2!
    state = applyVisitScore(state, 40).state;
    state = applyVisitScore(state, 101, { dartsUsed: 2 }).state;
    expect(state.currentSetNumber).toBe(2);
    expect(state.currentLegNumber).toBe(1);
    expect(state.currentPlayerIndex).toBe(1);

    // Bot throws 60 in Set 2, Leg 1; now Alice is at the oche
    state = applyVisitScore(state, 60).state;
    expect(state.currentPlayerIndex).toBe(0);

    // Clicking Undo must NOT revert Alice's Set 1 win
    const afterUndo = undoLastHumanX01Action(state);
    expect(afterUndo.currentSetNumber).toBe(2);
    expect(afterUndo.currentLegNumber).toBe(1);
    expect(afterUndo.players[0].setsWon).toBe(1);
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

  it('does not count dead marks after a target is closed by all players', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialCricketState([p1, p2], {
      mode: 'cricket',
      variant: 'standard',
    });

    // Alice closes 20 with T20 (3 effective marks)
    state = applyCricketDart(state, 20, 'T', true);
    expect(state.players[0].totalMarks).toBe(3);
    // Misses to end Alice's turn
    state = applyCricketDart(state, 0, 'S', true);
    state = applyCricketDart(state, 0, 'S', true);

    // Bob closes 20 with T20 (3 effective marks)
    state = applyCricketDart(state, 20, 'T', true);
    expect(state.players[1].totalMarks).toBe(3);

    // Bob hits another T20 on dead number 20 -> score & totalMarks unchanged
    state = applyCricketDart(state, 20, 'T', true);
    expect(state.players[1].totalMarks).toBe(3);
    expect(state.players[1].score).toBe(0);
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
    expect(result.isBust).toBe(true);
    expect(result.hadCheckoutAttempt).toBe(true);
  });

  it('bot avoids T19 self-bust on odd low finish leaves and respects Double-In', () => {
    // Remaining 41 with 1 dart: simulate missing D20 twice? No, 41 has 2-dart route 9, D16.
    // Force rem = 55, dart 1 misses 15 to neighbor 10 -> 45, dart 2 misses 13 to neighbor 4 -> 41, dart 3 aims S1 (NOT T19!).
    // With roll=0.05 on dart 3, bot hits S1 -> 40 left, no bust!
    const rngSafe = (() => {
      const seq = [
        0.95, 0.1, // dart 1 on 15 -> neighbor 10 (wait: neighbors of 15 are [10, 2])
        0.95, 0.1, // dart 2 on 13 -> neighbor 4 (neighbors of 13 are [4, 6])
        0.05,      // dart 3 on 41 (1 dart left, no 1-dart finish): aims 1 -> hits S1
      ];
      let i = 0;
      return () => seq[i++] ?? 0.05;
    })();
    const safeRes = generateBotVisit(55, 60, 'double', rngSafe);
    expect(safeRes.isBust).toBe(false);
    expect(safeRes.score).toBe(15);

    // Double-In: bot misses D20 on all 3 darts (all single hits) -> score must be 0
    const rngMissDI = () => 0.8;
    const diRes = generateBotVisit(301, 50, 'double', rngMissDI, { requiresDoubleIn: true });
    expect(diRes.score).toBe(0);
    expect(diRes.isBust).toBe(false);
  });

  it('exports and imports JSON backup cleanly with strict validation and sanitization', () => {
    const players = [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')];
    const json = buildBackupJson(players, defaultSettings);
    const parsed = parseBackupJson(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.players).toHaveLength(2);
      expect(parsed.players[0].name).toBe('Alice');
    }

    // Rejects oversized backup
    const oversized = ' '.repeat(MAX_BACKUP_BYTES + 1);
    expect(parseBackupJson(oversized).ok).toBe(false);

    // Rejects empty players list (prevents accidental wipe)
    expect(parseBackupJson(JSON.stringify({ players: [] })).ok).toBe(false);

    // Sanitizes malicious/corrupted settings and drops unknown keys
    const dirtySettings = JSON.parse(
      '{"scale":999,"masterVolume":"NaN","sfxVolume":-20,"accentColor":"javascript:alert(1)","theme":"neon","__proto__":{"polluted":true},"extra":"bad"}'
    );
    const clean = sanitizeSettings(dirtySettings, defaultSettings);
    expect(clean.scale).toBe(1.25);
    expect(clean.masterVolume).toBe(defaultSettings.masterVolume);
    expect(clean.sfxVolume).toBe(0);
    expect(clean.accentColor).toBe(defaultSettings.accentColor);
    expect(clean.theme).toBe(defaultSettings.theme);
    expect(Object.prototype.hasOwnProperty.call(clean, 'extra')).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    // Clamps negative stats and deduplicates duplicate IDs/names
    const dupPayload = JSON.stringify({
      players: [
        { id: 1, name: 'Alice', statistiken: { gespielteSpiele: 5, gewonneneSpiele: 99, anzahl180er: -4 } },
        { id: 1, name: 'Bob', statistiken: { gespielteSpiele: 2, gewonneneSpiele: 1 } },
        { id: 2, name: 'alice', statistiken: { gespielteSpiele: 1, gewonneneSpiele: 1 } },
      ],
    });
    const dedup = parseBackupJson(dupPayload);
    expect(dedup.ok).toBe(true);
    if (dedup.ok) {
      expect(dedup.players).toHaveLength(2);
      expect(dedup.players[0].id).not.toBe(dedup.players[1].id);
      expect(dedup.players[0].statistiken.gewonneneSpiele).toBe(5);
      expect(dedup.players[0].statistiken.anzahl180er).toBe(0);
    }
  });
});
