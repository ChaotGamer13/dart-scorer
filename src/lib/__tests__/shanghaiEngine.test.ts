import { describe, it, expect } from 'vitest';
import {
  applyShanghaiDart,
  createInitialShanghaiState,
  getShanghaiCurrentTarget,
  getShanghaiTargets,
  undoShanghaiAction,
} from '../shanghaiEngine';
import { createEmptyStats } from '../storage';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('Shanghai Engine', () => {
  it('supports Classic (1-7) and High-Numbers (15-20) round sets', () => {
    expect(getShanghaiTargets('classic')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(getShanghaiTargets('high')).toEqual([15, 16, 17, 18, 19, 20]);

    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const state = createInitialShanghaiState([p1, p2], { mode: 'shanghai', range: 'high' });
    expect(getShanghaiCurrentTarget(state)).toBe(15);
    expect(state.roundIndex).toBe(0);
    expect(state.status).toBe('active');
  });

  it('scores only hits on the current round target (S=1x, D=2x, T=3x; others=0)', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialShanghaiState([p1, p2], { mode: 'shanghai', range: 'classic' });

    // Round 1 (target 1): S1 (+1), T20 (0), D1 (+2) -> total 3, advances to Bob
    state = applyShanghaiDart(state, 1, 'S');
    state = applyShanghaiDart(state, 20, 'T');
    state = applyShanghaiDart(state, 1, 'D');
    expect(state.players[0].score).toBe(3);
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.roundIndex).toBe(0);

    // Bob hits T1 (+3), T1 (+3), T1 (+3) -> total 9 (NOT Shanghai!), advances to Round 2 (Alice)
    state = applyShanghaiDart(state, 1, 'T');
    state = applyShanghaiDart(state, 1, 'T');
    state = applyShanghaiDart(state, 1, 'T');
    expect(state.players[1].score).toBe(9);
    expect(state.status).toBe('active');
    expect(state.winReason).toBeNull();
    expect(state.roundIndex).toBe(1);
    expect(getShanghaiCurrentTarget(state)).toBe(2);
    expect(state.currentPlayerIndex).toBe(0);
  });

  it('detects instant SHANGHAI win in any order within the 3-dart visit', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialShanghaiState([p1, p2], { mode: 'shanghai', range: 'classic' });

    // Order: Triple, Single, Double on 1 -> SHANGHAI!
    state = applyShanghaiDart(state, 1, 'T');
    state = applyShanghaiDart(state, 1, 'S');
    expect(state.status).toBe('active');
    state = applyShanghaiDart(state, 1, 'D');

    expect(state.status).toBe('finished');
    expect(state.winReason).toBe('shanghai');
    expect(state.winnerId).toBe(1);
    expect(state.players[0].score).toBe(6);

    // Further throws after instant win are ignored
    const unchanged = applyShanghaiDart(state, 2, 'T');
    expect(unchanged.players[0].score).toBe(6);
    expect(unchanged.winnerId).toBe(1);
  });

  it('handles draw/tie cleanly after the final round', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialShanghaiState([p1, p2], { mode: 'shanghai', range: 'high' });

    // Rounds 15..19: all misses (0-0)
    for (let r = 0; r < 5; r++) {
      for (let d = 0; d < 6; d++) {
        state = applyShanghaiDart(state, 0, 'S');
      }
    }
    expect(getShanghaiCurrentTarget(state)).toBe(20);

    // Final round (20): Alice hits S20 (+20), Bob hits S20 (+20) -> 20-20 TIE!
    state = applyShanghaiDart(state, 20, 'S');
    state = applyShanghaiDart(state, 0, 'S');
    state = applyShanghaiDart(state, 0, 'S');
    state = applyShanghaiDart(state, 20, 'S');
    state = applyShanghaiDart(state, 0, 'S');
    state = applyShanghaiDart(state, 0, 'S');

    expect(state.status).toBe('finished');
    expect(state.winReason).toBe('draw');
    expect(state.winnerId).toBeNull();
    expect(state.tiedWinnerIds).toEqual([1, 2]);
  });

  it('supports multi-step Undo including reverting an instant SHANGHAI win', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialShanghaiState([p1, p2], { mode: 'shanghai', range: 'classic' });

    // Trigger Shanghai on 1 (D, T, S)
    state = applyShanghaiDart(state, 1, 'D');
    state = applyShanghaiDart(state, 1, 'T');
    state = applyShanghaiDart(state, 1, 'S');
    expect(state.status).toBe('finished');
    expect(state.winReason).toBe('shanghai');
    expect(state.winnerId).toBe(1);

    // Undo the winning 3rd dart -> back to active!
    state = undoShanghaiAction(state);
    expect(state.status).toBe('active');
    expect(state.winReason).toBeNull();
    expect(state.winnerId).toBeNull();
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.players[0].score).toBe(5);
    expect(state.currentThrows).toHaveLength(2);
  });
});
