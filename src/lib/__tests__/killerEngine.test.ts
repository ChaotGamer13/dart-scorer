import { describe, it, expect } from 'vitest';
import {
  applyKillerDart,
  assignRandomKillerNumbers,
  createInitialKillerState,
  undoKillerAction,
} from '../killerEngine';
import { createEmptyStats } from '../storage';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('Killer Engine', () => {
  it('assigns unique random numbers between 1 and 20 for 3-6 players', () => {
    const nums = assignRandomKillerNumbers(6);
    expect(nums).toHaveLength(6);
    expect(new Set(nums).size).toBe(6);
    for (const n of nums) {
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(20);
    }
  });

  it('charges lives up to maxLives and activates KILLER status on exact max', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');
    let state = createInitialKillerState([p1, p2, p3], {
      mode: 'killer',
      maxLives: 3,
      playerNumbers: [5, 10, 15],
    });

    expect(state.players[0].lives).toBe(0);
    expect(state.players[0].isKiller).toBe(false);

    // Alice hits D5 (+2 lives), then S5 (+1 -> 3/3 -> KILLER!), then misses
    state = applyKillerDart(state, 5, 'D');
    expect(state.players[0].lives).toBe(2);
    expect(state.players[0].isKiller).toBe(false);

    state = applyKillerDart(state, 5, 'S');
    expect(state.players[0].lives).toBe(3);
    expect(state.players[0].isKiller).toBe(true);

    // Alice is now a Killer on dart 3; hitting miss advances to Bob
    state = applyKillerDart(state, 0, 'S');
    expect(state.currentPlayerIndex).toBe(1);
  });

  it('applies self-damage when a Killer hits their own number and eliminates at 0 lives', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');
    let state = createInitialKillerState([p1, p2, p3], {
      mode: 'killer',
      maxLives: 3,
      playerNumbers: [5, 10, 15],
    });

    // Alice charges to Killer (T5) and immediately hits D5 (self-damage -2 -> 1 life)
    state = applyKillerDart(state, 5, 'T');
    expect(state.players[0].isKiller).toBe(true);
    expect(state.players[0].lives).toBe(3);

    state = applyKillerDart(state, 5, 'D');
    expect(state.players[0].lives).toBe(1);
    expect(state.players[0].eliminated).toBe(false);

    // Alice hits S5 (self-damage -1 -> 0 lives -> eliminated!)
    state = applyKillerDart(state, 5, 'S');
    expect(state.players[0].lives).toBe(0);
    expect(state.players[0].eliminated).toBe(true);
    expect(state.players[0].isKiller).toBe(false);
    expect(state.status).toBe('active');
    expect(state.currentPlayerIndex).toBe(1); // Bob
  });

  it('eliminates opponents, skips eliminated players, and crowns the last survivor', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');
    let state = createInitialKillerState([p1, p2, p3], {
      mode: 'killer',
      maxLives: 3,
      playerNumbers: [5, 10, 15],
    });

    // Alice becomes Killer (T5), Bob charges to 3 (T10), Charlie stays at 0 (not eliminated yet? wait: starts at 0!)
    // IMPORTANT: players starting at 0 lives are NOT eliminated until a Killer hits them while active!
    state = applyKillerDart(state, 5, 'T');
    state = applyKillerDart(state, 10, 'S'); // Bob has 0 lives -> still 0, NOT eliminated until hit after having lives?
    // Wait: hitting an opponent with 0 lives drops them to max(0, 0 - 1) = 0 -> eliminated!
    expect(state.players[1].eliminated).toBe(true);
    state = applyKillerDart(state, 15, 'S'); // Charlie eliminated too -> Alice is last survivor!
    expect(state.players[2].eliminated).toBe(true);
    expect(state.status).toBe('finished');
    expect(state.winnerId).toBe(1);
  });

  it('supports multi-step Undo across killer activation, eliminations, and win', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');
    let state = createInitialKillerState([p1, p2, p3], {
      mode: 'killer',
      maxLives: 3,
      playerNumbers: [5, 10, 15],
    });

    state = applyKillerDart(state, 5, 'T'); // Killer
    state = applyKillerDart(state, 10, 'S'); // Bob eliminated
    state = applyKillerDart(state, 15, 'S'); // Charlie eliminated -> Alice wins
    expect(state.status).toBe('finished');
    expect(state.winnerId).toBe(1);

    // Undo winning dart
    state = undoKillerAction(state);
    expect(state.status).toBe('active');
    expect(state.winnerId).toBeNull();
    expect(state.players[2].eliminated).toBe(false);
    expect(state.players[1].eliminated).toBe(true);

    // Undo Bob elimination & Killer activation
    state = undoKillerAction(state);
    expect(state.players[1].eliminated).toBe(false);
    state = undoKillerAction(state);
    expect(state.players[0].isKiller).toBe(false);
    expect(state.players[0].lives).toBe(0);
  });
});
