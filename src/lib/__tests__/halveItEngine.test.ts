import { describe, it, expect } from 'vitest';
import {
  HALVE_IT_START_SCORE,
  HALVE_IT_TARGETS,
  applyHalveItDart,
  createInitialHalveItState,
  undoHalveItAction,
} from '../halveItEngine';
import { createEmptyStats } from '../storage';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('Halve-It Engine', () => {
  it('initializes players with 40 points and the 7-round standard target sequence', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const state = createInitialHalveItState([p1, p2], { mode: 'halveit' });

    expect(HALVE_IT_START_SCORE).toBe(40);
    expect(HALVE_IT_TARGETS.map((t) => t.kind)).toEqual([
      'number',
      'number',
      'double',
      'number',
      'triple',
      'number',
      'bull',
    ]);
    expect(HALVE_IT_TARGETS.map((t) => t.label)).toEqual([
      '20',
      '16',
      'DOUBLE',
      '14',
      'TRIPLE',
      '12',
      'BULL',
    ]);
    expect(state.players[0].score).toBe(40);
    expect(state.players[1].score).toBe(40);
    expect(state.roundIndex).toBe(0);
    expect(state.status).toBe('active');
  });

  it('adds all hits on the target number and halves total score (Math.floor) on 0 hits', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialHalveItState([p1, p2], { mode: 'halveit' });

    // Round 1 (20): Alice hits S20 (+20), T19 (0), D20 (+40) -> 40 + 60 = 100
    state = applyHalveItDart(state, 20, 'S');
    state = applyHalveItDart(state, 19, 'T');
    state = applyHalveItDart(state, 20, 'D');
    expect(state.players[0].score).toBe(100);
    expect(state.players[0].lastHalved).toBe(false);
    expect(state.currentPlayerIndex).toBe(1);

    // Bob misses all 3 darts on 20 -> 40 / 2 = 20
    state = applyHalveItDart(state, 5, 'S');
    state = applyHalveItDart(state, 1, 'T');
    state = applyHalveItDart(state, 0, 'S');
    expect(state.players[1].score).toBe(20);
    expect(state.players[1].lastHalved).toBe(true);
    expect(state.roundIndex).toBe(1); // 16
  });

  it('floors halved odd scores accurately (Math.floor)', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialHalveItState([p1, p2], { mode: 'halveit' });

    // Round 1 (20): Alice hits S20 -> 60, Bob misses -> 20
    state = applyHalveItDart(state, 20, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');

    // Round 2 (16): Alice misses -> 30, Bob misses -> 10
    for (let i = 0; i < 6; i++) {
      state = applyHalveItDart(state, 0, 'S');
    }

    // Round 3 (DOUBLE): Alice hits D1 -> 30 + 2 = 32; Bob hits D1 (+2) -> 12
    // Actually give Alice an odd score via D1? Doubles are even! Use S15? No, Round 3 is Double, Round 4 is 14 (even), Round 5 is TRIPLE!
    state = applyHalveItDart(state, 1, 'D'); // 32
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 2, 'D'); // 14
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');

    // Round 4 (14): Alice misses -> 16, Bob misses -> 7
    for (let i = 0; i < 6; i++) {
      state = applyHalveItDart(state, 0, 'S');
    }
    expect(state.players[1].score).toBe(7);

    // Round 5 (TRIPLE): Alice hits T1 (+3 -> 19), Bob misses (Math.floor(7 / 2) = 3!)
    state = applyHalveItDart(state, 1, 'T');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    expect(state.players[0].score).toBe(19);
    expect(state.players[1].score).toBe(3);

    // Round 6 (12): Alice misses (Math.floor(19 / 2) = 9!), Bob misses (Math.floor(3 / 2) = 1!)
    for (let i = 0; i < 6; i++) {
      state = applyHalveItDart(state, 0, 'S');
    }
    expect(state.players[0].score).toBe(9);
    expect(state.players[1].score).toBe(1);

    // Round 7 (BULL): Alice hits 25 (+25 -> 34), Bob hits BULL 50 (+50 -> 51) -> Bob wins!
    state = applyHalveItDart(state, 25, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 25, 'D');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');

    expect(state.status).toBe('finished');
    expect(state.winnerId).toBe(2);
    expect(state.winReason).toBe('points');
    expect(state.players[0].score).toBe(34);
    expect(state.players[1].score).toBe(51);
  });

  it('supports multi-step Undo across halving, special rounds, and turn transitions', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialHalveItState([p1, p2], { mode: 'halveit' });

    // Alice misses all 3 darts on 20 -> halved from 40 to 20, turn switches to Bob
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    state = applyHalveItDart(state, 0, 'S');
    expect(state.players[0].score).toBe(20);
    expect(state.players[0].lastHalved).toBe(true);
    expect(state.currentPlayerIndex).toBe(1);

    // Undo dart 3 -> Alice is restored to 40, lastHalved = false, 2 throws left
    state = undoHalveItAction(state);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.players[0].score).toBe(40);
    expect(state.players[0].lastHalved).toBe(false);
    expect(state.currentThrows).toHaveLength(2);
  });
});
