import { describe, it, expect } from 'vitest';
import {
  BOBS27_START_SCORE,
  BOBS27_TARGETS,
  applyBobs27Dart,
  applyBobs27Hits,
  createInitialBobs27State,
  getBobs27DoubleValue,
  getBobs27Summary,
  getBobs27TargetLabel,
  undoBobs27Action,
} from '../bobs27Engine';

describe("Bob's 27 Engine", () => {
  it('initializes with 27 points and 21 double targets from D1 to BULL', () => {
    const state = createInitialBobs27State({ continueBelowZero: false });
    expect(state.score).toBe(BOBS27_START_SCORE);
    expect(state.score).toBe(27);
    expect(BOBS27_TARGETS).toHaveLength(21);
    expect(getBobs27TargetLabel(BOBS27_TARGETS[0])).toBe('D1');
    expect(getBobs27TargetLabel(BOBS27_TARGETS[19])).toBe('D20');
    expect(getBobs27TargetLabel(BOBS27_TARGETS[20])).toBe('BULL');
    expect(getBobs27DoubleValue(5)).toBe(10);
    expect(getBobs27DoubleValue(25)).toBe(50);
    expect(state.status).toBe('active');
    expect(state.roundIndex).toBe(0);
    expect(state.reachedRound).toBe(1);
  });

  it('adds double value per hit and subtracts double value on 0 hits (quick select)', () => {
    let state = createInitialBobs27State({ continueBelowZero: false });

    // Round 1 (D1 = 2): 0 hits -> -2 -> 25
    state = applyBobs27Hits(state, 0);
    expect(state.score).toBe(25);
    expect(state.roundIndex).toBe(1);
    expect(state.reachedRound).toBe(2);
    expect(state.rounds[0].delta).toBe(-2);

    // Round 2 (D2 = 4): 2 hits -> +8 -> 33
    state = applyBobs27Hits(state, 2);
    expect(state.score).toBe(33);
    expect(state.rounds[1].delta).toBe(8);
    expect(state.totalHits).toBe(2);
    expect(state.totalDarts).toBe(6);

    // Round 3 (D3 = 6): 1 hit -> +6 -> 39
    state = applyBobs27Hits(state, 1);
    expect(state.score).toBe(39);

    // Round 4 (D4 = 8): 3 hits -> +24 -> 63
    state = applyBobs27Hits(state, 3);
    expect(state.score).toBe(63);
    expect(state.rounds[3].delta).toBe(24);
    expect(state.roundsHit).toBe(3);
  });

  it('triggers Game Over immediately when score drops below 0', () => {
    let state = createInitialBobs27State({ continueBelowZero: false });

    // Miss D1 (-2 -> 25), D2 (-4 -> 21), D3 (-6 -> 15), D4 (-8 -> 7), D5 (-10 -> -3 -> Game Over!)
    state = applyBobs27Hits(state, 0); // 25
    state = applyBobs27Hits(state, 0); // 21
    state = applyBobs27Hits(state, 0); // 15
    state = applyBobs27Hits(state, 0); // 7
    expect(state.status).toBe('active');

    state = applyBobs27Hits(state, 0); // -3
    expect(state.score).toBe(-3);
    expect(state.status).toBe('game_over');
    expect(state.reachedRound).toBe(5);

    // Further throws are ignored after game over
    const unchanged = applyBobs27Hits(state, 3);
    expect(unchanged.score).toBe(-3);
    expect(unchanged.status).toBe('game_over');
  });

  it('allows continuing below 0 when continueBelowZero toggle is enabled and completes after BULL', () => {
    let state = createInitialBobs27State({ continueBelowZero: true });

    for (let i = 0; i < 20; i++) {
      state = applyBobs27Hits(state, 0);
      expect(state.status).toBe('active');
    }
    expect(state.score).toBeLessThan(0);
    expect(state.roundIndex).toBe(20); // BULL

    // Finish round 21 (BULL)
    state = applyBobs27Hits(state, 1); // +50
    expect(state.status).toBe('completed');
    expect(state.reachedRound).toBe(21);
    const summary = getBobs27Summary(state);
    expect(summary.totalDarts).toBe(63);
    expect(summary.totalHits).toBe(1);
    expect(summary.roundsHit).toBe(1);
    expect(summary.completionRate).toBeCloseTo((1 / 21) * 100, 3);
  });

  it('supports single-dart keypad input and counts only exact double hits on current target', () => {
    let state = createInitialBobs27State({ continueBelowZero: false });

    // Round 1 target is D1: S1 (miss), D2 (wrong double -> miss), D1 (hit!)
    state = applyBobs27Dart(state, 1, 'S');
    expect(state.currentThrows).toHaveLength(1);
    expect(state.roundIndex).toBe(0);

    state = applyBobs27Dart(state, 2, 'D');
    expect(state.currentThrows).toHaveLength(2);

    state = applyBobs27Dart(state, 1, 'D');
    expect(state.currentThrows).toHaveLength(0);
    expect(state.roundIndex).toBe(1);
    expect(state.score).toBe(29); // 27 + 2
    expect(state.totalHits).toBe(1);
    expect(state.totalDarts).toBe(3);
  });

  it('supports multi-step Undo across single darts, rounds, and Game Over', () => {
    let state = createInitialBobs27State({ continueBelowZero: false });

    // Miss D1..D4 via quick select
    state = applyBobs27Hits(state, 0); // 25
    state = applyBobs27Hits(state, 0); // 21
    state = applyBobs27Hits(state, 0); // 15
    state = applyBobs27Hits(state, 0); // 7

    // In Round 5 (D5), throw 2 misses then 1 miss -> Game Over (-3)
    state = applyBobs27Dart(state, 0, 'S');
    state = applyBobs27Dart(state, 5, 'S');
    state = applyBobs27Dart(state, 5, 'S');
    expect(state.status).toBe('game_over');
    expect(state.score).toBe(-3);

    // Undo final dart -> back to active in Round 5 with 2 throws recorded
    state = undoBobs27Action(state);
    expect(state.status).toBe('active');
    expect(state.score).toBe(7);
    expect(state.roundIndex).toBe(4);
    expect(state.currentThrows).toHaveLength(2);

    // Undo remaining 2 throws in Round 5
    state = undoBobs27Action(state);
    state = undoBobs27Action(state);
    expect(state.currentThrows).toHaveLength(0);

    // Undo Round 4 -> back to score 15, Round 4
    state = undoBobs27Action(state);
    expect(state.score).toBe(15);
    expect(state.roundIndex).toBe(3);
    expect(state.rounds).toHaveLength(3);
  });

  it('caps undo history at 150 snapshots', () => {
    let state = createInitialBobs27State({ continueBelowZero: true });
    for (let i = 0; i < 60; i++) {
      state = applyBobs27Dart(state, 0, 'S');
    }
    expect(state.history.length).toBeLessThanOrEqual(150);
  });
});
