import { describe, it, expect } from 'vitest';
import {
  chooseCricketBotTarget,
  createCricketBotProfile,
  simulateCricketBotDart,
  undoLastHumanCricketAction,
} from '../cricketBotEngine';
import { applyCricketDart, createInitialCricketState } from '../cricketEngine';
import { createEmptyStats } from '../storage';
import { isValidSingleDart } from '../x01Engine';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('Cricket Bot Engine (Standard & Cut-Throat)', () => {
  it('creates a valid Cricket Bot profile clamped to MPR 1.0..4.5 in 0.5 steps', () => {
    const bot = createCricketBotProfile(2.5);
    expect(bot.isBot).toBe(true);
    expect(bot.botTargetMpr).toBe(2.5);
    expect(bot.name).toBe('Bot (MPR 2.5)');

    expect(createCricketBotProfile(0.2).botTargetMpr).toBe(1.0);
    expect(createCricketBotProfile(9.9).botTargetMpr).toBe(4.5);
    expect(createCricketBotProfile(2.74).botTargetMpr).toBe(2.5);
    expect(createCricketBotProfile(2.76).botTargetMpr).toBe(3.0);
  });

  it('targets highest unclosed number (20 -> 19 -> ... -> Bull) when not behind on points', () => {
    const human = makePlayer(1, 'Alice');
    const bot = createCricketBotProfile(2.5);
    const state = createInitialCricketState([human, bot], {
      mode: 'cricket',
      variant: 'standard',
    });

    // Both at 0 points, nothing closed -> bot aims at 20
    expect(chooseCricketBotTarget(state.players, 1, 'standard')).toBe(20);

    // Bot closes 20 and 19 -> aims at 18
    state.players[1].marks[20] = 3;
    state.players[1].marks[19] = 3;
    expect(chooseCricketBotTarget(state.players, 1, 'standard')).toBe(18);

    // Bot closes 20..15 -> aims at Bull (25)
    for (const num of [20, 19, 18, 17, 16, 15]) {
      state.players[1].marks[num] = 3;
    }
    expect(chooseCricketBotTarget(state.players, 1, 'standard')).toBe(25);
  });

  it('switches to scoring/penalizing open opponent targets when behind in Standard & Cut-Throat', () => {
    const human = makePlayer(1, 'Alice');
    const bot = createCricketBotProfile(3.0);

    // Standard: bot closed 20, human has 20 open and leads in points (60 vs 0)
    const stdState = createInitialCricketState([human, bot], {
      mode: 'cricket',
      variant: 'standard',
    });
    stdState.players[1].marks[20] = 3;
    stdState.players[0].score = 60;
    stdState.players[1].score = 0;
    stdState.players[0].marks[20] = 0;
    expect(chooseCricketBotTarget(stdState.players, 1, 'standard')).toBe(20);

    // Cut-Throat: bot closed 19, human has 19 open, bot has MORE penalty points (40 vs 0)
    const ctState = createInitialCricketState([human, bot], {
      mode: 'cricket',
      variant: 'cutthroat',
    });
    ctState.players[1].marks[20] = 3;
    ctState.players[0].marks[20] = 3; // 20 closed by both -> dead
    ctState.players[1].marks[19] = 3;
    ctState.players[0].marks[19] = 1; // 19 open on Alice
    ctState.players[1].score = 40; // Bot has penalty points!
    ctState.players[0].score = 0;
    expect(chooseCricketBotTarget(ctState.players, 1, 'cutthroat')).toBe(19);
  });

  it('simulates valid darts calibrated closely to the configured target MPR', () => {
    // Deterministic PRNG for stable CI/test runs
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (const targetMpr of [1.0, 2.5, 4.0]) {
      let totalMarks = 0;
      const darts = 600;
      for (let i = 0; i < darts; i++) {
        const thrown = simulateCricketBotDart(20, targetMpr, rng);
        expect(isValidSingleDart(thrown.value, thrown.multiplier)).toBe(true);
        if (thrown.value === 20) {
          totalMarks += thrown.multiplier === 'T' ? 3 : thrown.multiplier === 'D' ? 2 : 1;
        }
      }
      const actualMpr = (totalMarks / darts) * 3;
      expect(actualMpr).toBeGreaterThan(targetMpr - 0.6);
      expect(actualMpr).toBeLessThan(targetMpr + 0.6);
    }

    // Bull simulation never produces Triple Bull
    for (let i = 0; i < 100; i++) {
      const bullThrow = simulateCricketBotDart(25, 4.5, rng);
      expect(isValidSingleDart(bullThrow.value, bullThrow.multiplier)).toBe(true);
      expect(!(bullThrow.value === 25 && bullThrow.multiplier === 'T')).toBe(true);
    }
  });

  it('undoes the entire bot turn together with the preceding human dart', () => {
    const human = makePlayer(1, 'Alice');
    const bot = createCricketBotProfile(2.5);
    let state = createInitialCricketState([human, bot], {
      mode: 'cricket',
      variant: 'standard',
    });

    // Human throws 3 darts on 20 (turn advances to Bot)
    state = applyCricketDart(state, 20, 'S', true);
    state = applyCricketDart(state, 20, 'S', true);
    state = applyCricketDart(state, 20, 'S', true);
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.players[0].marks[20]).toBe(3);

    // Bot throws 3 darts (turn returns to Human)
    state = applyCricketDart(state, 20, 'D', true);
    state = applyCricketDart(state, 19, 'S', true);
    state = applyCricketDart(state, 0, 'S', true);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.players[1].dartsThrown).toBe(3);

    // Single human Undo reverts ALL 3 bot darts + human's 3rd dart!
    state = undoLastHumanCricketAction(state);
    expect(state.currentPlayerIndex).toBe(0);
    expect(state.players[1].dartsThrown).toBe(0);
    expect(state.players[1].marks[20]).toBe(0);
    expect(state.players[0].dartsThrown).toBe(2);
    expect(state.currentThrows).toHaveLength(2);
  });
});
