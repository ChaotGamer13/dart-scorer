import { describe, it, expect } from 'vitest';
import {
  ATC_BULL_INDEX,
  ATC_TARGETS,
  applyAtcDart,
  createInitialAtcState,
  getAtcHitRate,
  getAtcTargetLabel,
  undoAtcAction,
} from '../aroundTheClockEngine';
import { createEmptyStats } from '../storage';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('Around the Clock Engine', () => {
  it('initializes players on target 1 with 21 targets ending on BULL', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const state = createInitialAtcState([p1, p2], {
      mode: 'atc',
      variant: 'all',
      fastTrack: false,
    });

    expect(ATC_TARGETS).toHaveLength(21);
    expect(ATC_BULL_INDEX).toBe(20);
    expect(getAtcTargetLabel(ATC_TARGETS[0])).toBe('1');
    expect(getAtcTargetLabel(ATC_TARGETS[19])).toBe('20');
    expect(getAtcTargetLabel(ATC_TARGETS[20])).toBe('BULL');
    expect(state.players[0].targetIndex).toBe(0);
    expect(state.players[1].targetIndex).toBe(0);
    expect(state.winnerId).toBeNull();
  });

  it('advances target on hit, rotates turn after 3 darts, and tracks hit rate', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialAtcState([p1, p2], {
      mode: 'atc',
      variant: 'all',
      fastTrack: false,
    });

    // Alice throws S1 (hit -> target 2), S5 (miss), D2 (hit -> target 3)
    state = applyAtcDart(state, 1, 'S', true);
    expect(state.players[0].targetIndex).toBe(1);
    state = applyAtcDart(state, 5, 'S', true);
    expect(state.players[0].targetIndex).toBe(1);
    state = applyAtcDart(state, 2, 'D', true);

    // Turn auto-advances to Bob after dart 3
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.players[0].targetIndex).toBe(2); // now on target 3
    expect(state.players[0].dartsThrown).toBe(3);
    expect(state.players[0].hits).toBe(2);
    expect(getAtcHitRate(state.players[0])).toBeCloseTo((2 / 3) * 100, 3);
  });

  it('applies Fast-Track jumps (D = +2, T = +3) and caps jumps at BULL without skipping it', () => {
    const p1 = makePlayer(1, 'Alice');
    let state = createInitialAtcState([p1], {
      mode: 'atc',
      variant: 'all',
      fastTrack: true,
    });

    // Target 1 (idx 0): T1 -> jumps 3 forward to 4 (idx 3)
    state = applyAtcDart(state, 1, 'T', true);
    expect(state.players[0].targetIndex).toBe(3);

    // Target 4 (idx 3): D4 -> jumps 2 forward to 6 (idx 5)
    state = applyAtcDart(state, 4, 'D', true);
    expect(state.players[0].targetIndex).toBe(5);

    // Walk up to target 19 (idx 18)
    for (let t = 6; t <= 18; t++) {
      state = applyAtcDart(state, t, 'S', true);
    }
    expect(state.players[0].targetIndex).toBe(18); // Target 19

    // T19 on Fast-Track MUST cap at BULL (idx 20), NOT win immediately!
    state = applyAtcDart(state, 19, 'T', true);
    expect(state.players[0].targetIndex).toBe(ATC_BULL_INDEX);
    expect(state.winnerId).toBeNull();

    // Hitting Bull (25 S or D) wins the game immediately!
    state = applyAtcDart(state, 25, 'D', true);
    expect(state.winnerId).toBe(1);
    expect(state.players[0].finished).toBe(true);
  });

  it('enforces Singles Only, Doubles Only, and Triples Only (with Bull fallback) variant filters', () => {
    const p1 = makePlayer(1, 'Alice');

    // Singles Only: D1 and T1 must miss, S1 hits
    let sState = createInitialAtcState([p1], { mode: 'atc', variant: 'singles', fastTrack: false });
    sState = applyAtcDart(sState, 1, 'D', true);
    sState = applyAtcDart(sState, 1, 'T', true);
    expect(sState.players[0].targetIndex).toBe(0);
    sState = applyAtcDart(sState, 1, 'S', true);
    expect(sState.players[0].targetIndex).toBe(1);

    // Doubles Only: S1 and T1 must miss, D1 hits
    let dState = createInitialAtcState([p1], { mode: 'atc', variant: 'doubles', fastTrack: false });
    dState = applyAtcDart(dState, 1, 'S', true);
    dState = applyAtcDart(dState, 1, 'T', true);
    expect(dState.players[0].targetIndex).toBe(0);
    dState = applyAtcDart(dState, 1, 'D', true);
    expect(dState.players[0].targetIndex).toBe(1);

    // Triples Only: S1 and D1 must miss, T1 hits; Bull allows D25 (Bull 50)
    let tState = createInitialAtcState([p1], { mode: 'atc', variant: 'triples', fastTrack: false });
    tState = applyAtcDart(tState, 1, 'S', true);
    tState = applyAtcDart(tState, 1, 'D', true);
    expect(tState.players[0].targetIndex).toBe(0);
    tState = applyAtcDart(tState, 1, 'T', true);
    expect(tState.players[0].targetIndex).toBe(1);

    for (let t = 2; t <= 20; t++) {
      tState = applyAtcDart(tState, t, 'T', true);
    }
    expect(tState.players[0].targetIndex).toBe(ATC_BULL_INDEX);
    // Single 25 does not finish Triples Only; Double Bull (D25) wins!
    tState = applyAtcDart(tState, 25, 'S', true);
    expect(tState.winnerId).toBeNull();
    tState = applyAtcDart(tState, 25, 'D', true);
    expect(tState.winnerId).toBe(1);
  });

  it('supports multi-step Undo across player switches, Fast-Track jumps, and wins', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let state = createInitialAtcState([p1, p2], {
      mode: 'atc',
      variant: 'all',
      fastTrack: true,
    });

    // Alice hits T1 (1 -> 4), S4 (4 -> 5), S5 (5 -> 6), auto-advances to Bob
    state = applyAtcDart(state, 1, 'T', true);
    state = applyAtcDart(state, 4, 'S', true);
    state = applyAtcDart(state, 5, 'S', true);
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.players[0].targetIndex).toBe(5);

    // Undo dart 3 -> back to Alice on target 5 (idx 4)
    state = undoAtcAction(state);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.players[0].targetIndex).toBe(4);
    expect(state.players[0].dartsThrown).toBe(2);
    expect(state.currentThrows).toHaveLength(2);

    // Undo dart 2 and dart 1 -> back to target 1 (idx 0)
    state = undoAtcAction(state);
    state = undoAtcAction(state);
    expect(state.players[0].targetIndex).toBe(0);
    expect(state.players[0].dartsThrown).toBe(0);
    expect(state.players[0].hits).toBe(0);
    expect(state.currentThrows).toHaveLength(0);
  });
});
