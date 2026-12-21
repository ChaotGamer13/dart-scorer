import { describe, it, expect } from 'vitest';
import {
  X01_MAX_STARTING_SCORE,
  X01_MIN_STARTING_SCORE,
} from '../constants';
import {
  applyDartThrow,
  applyVisitScore,
  buildMatchSummary,
  createInitialX01State,
  getLivePlayerStats,
  getPlayerStartingScore,
  hasX01Handicap,
  isValidX01StartingScore,
  redoLastX01Action,
  sanitizeX01StartingScore,
  undoLastX01Action,
  X01EngineState,
} from '../x01Engine';
import { getCheckoutSuggestion, isCheckoutPossible } from '../checkout';
import { generateBotVisit } from '../botEngine';
import { createEmptyStats, normalizeActiveMatch, normalizeMatchRecord } from '../storage';
import { buildX01ScoreboardState, validateScoreboardState } from '../scoreboard';
import { buildMatchCardFromRecord, buildMatchCardFromX01 } from '../matchCard';
import { translate } from '../../i18n';
import { SpielerProfil, X01Config } from '../../types';

const makePlayer = (id: number, name: string, extra?: Partial<SpielerProfil>): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
  ...extra,
});

describe('X01 Handicap starting scores', () => {
  describe('validation & sanitization', () => {
    it('accepts integer scores in range 101..1001', () => {
      expect(X01_MIN_STARTING_SCORE).toBe(101);
      expect(X01_MAX_STARTING_SCORE).toBe(1001);
      expect(isValidX01StartingScore(101)).toBe(true);
      expect(isValidX01StartingScore(301)).toBe(true);
      expect(isValidX01StartingScore(501)).toBe(true);
      expect(isValidX01StartingScore(1001)).toBe(true);
    });

    it('rejects < 101, > 1001, NaN, Infinity, decimals, and non-numbers', () => {
      const invalid: unknown[] = [
        100,
        0,
        -501,
        1002,
        5000,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        301.5,
        501.01,
        '301',
        null,
        undefined,
        {},
      ];
      for (const value of invalid) {
        expect(isValidX01StartingScore(value)).toBe(false);
        expect(sanitizeX01StartingScore(value, 501)).toBe(501);
      }
    });
  });

  describe('asymmetric match flow & leg/set resets', () => {
    it('starts players with individual scores (501 vs 301) and resets each player to their own starting score on new leg', () => {
      const p1 = makePlayer(1, 'Alice');
      const p2 = makePlayer(2, 'Bob');
      const config: X01Config = {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        playerStartingScores: { 1: 501, 2: 301 },
      };

      let state = createInitialX01State([p1, p2], config);
      expect(state.players[0].startingScore).toBe(501);
      expect(state.players[0].score).toBe(501);
      expect(state.players[1].startingScore).toBe(301);
      expect(state.players[1].score).toBe(301);
      expect(state.turnStartScore).toBe(501);
      expect(hasX01Handicap(state.players, config.mode)).toBe(true);

      // Alice scores 100 -> 401
      let res = applyVisitScore(state, 100);
      state = res.state;
      expect(state.players[0].score).toBe(401);
      expect(state.turnStartScore).toBe(301);

      // Bob scores 140 -> 161 (bogey score on double-out!)
      res = applyVisitScore(state, 140);
      state = res.state;
      expect(state.players[1].score).toBe(161);
      // 161 IS checkoutable (T20, T17, Bull); check bogey 162 next
      expect(isCheckoutPossible(161, 3, 'double')).toBe(true);
      expect(getCheckoutSuggestion(162, 3, 'double')).toBe('');

      // Alice scores 100 -> 301
      res = applyVisitScore(state, 100);
      state = res.state;

      // Bob scores 121 -> 40 (D20 finish)
      res = applyVisitScore(state, 121);
      state = res.state;
      expect(state.players[1].score).toBe(40);

      // Alice scores 60 -> 241
      res = applyVisitScore(state, 60);
      state = res.state;

      // Bob checks out 40 in 1 dart -> wins Leg 1!
      res = applyVisitScore(state, 40, { dartsUsed: 1 });
      state = res.state;
      expect(state.currentLegNumber).toBe(2);
      expect(state.legStarterIndex).toBe(1);
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.players[1].legsWon).toBe(1);
      // CRITICAL: Each player resets to their OWN startingScore!
      expect(state.players[0].score).toBe(501);
      expect(state.players[1].score).toBe(301);
      expect(state.turnStartScore).toBe(301);

      // Verify averages & First-9 stats
      const summary = buildMatchSummary(state);
      expect(summary[0].startingScore).toBe(501);
      expect(summary[0].matchPointsScored).toBe(260);
      expect(summary[0].matchDartsThrown).toBe(9);
      expect(summary[0].matchAverage).toBeCloseTo((260 / 9) * 3, 5);
      expect(summary[0].first9Average).toBeCloseTo((260 / 9) * 3, 5);

      expect(summary[1].startingScore).toBe(301);
      expect(summary[1].matchPointsScored).toBe(301);
      expect(summary[1].matchDartsThrown).toBe(7);
      expect(summary[1].matchAverage).toBeCloseTo((301 / 7) * 3, 5);
      expect(summary[1].first9Average).toBeCloseTo((301 / 7) * 3, 5);
    });

    it('supports Multi-Step Undo & Redo across a leg change with asymmetric starting scores', () => {
      const p1 = makePlayer(1, 'Alice');
      const p2 = makePlayer(2, 'Bob');
      const config: X01Config = {
        mode: 501,
        legsToWin: 2,
        outMode: 'straight',
        inMode: 'straight',
        playerStartingScores: { 1: 501, 2: 201 },
      };

      let state = createInitialX01State([p1, p2], config);
      state = applyVisitScore(state, 100).state; // Alice -> 401
      state = applyVisitScore(state, 101).state; // Bob -> 100
      state = applyVisitScore(state, 100).state; // Alice -> 301
      // Bob wins leg 1 with 100 in 2 darts -> Leg 2 starts with Bob (201) vs Alice (501)
      state = applyVisitScore(state, 100, { dartsUsed: 2 }).state;
      const leg2Start = state;

      expect(leg2Start.currentLegNumber).toBe(2);
      expect(leg2Start.players[0].score).toBe(501);
      expect(leg2Start.players[1].score).toBe(201);
      expect(leg2Start.turnStartScore).toBe(201);

      // Undo back into leg 1
      state = undoLastX01Action(state);
      expect(state.currentLegNumber).toBe(1);
      expect(state.players[0].score).toBe(301);
      expect(state.players[1].score).toBe(100);
      expect(state.players[1].legsWon).toBe(0);
      expect(state.turnStartScore).toBe(100);

      // Undo one more step
      state = undoLastX01Action(state);
      expect(state.currentPlayerIndex).toBe(0);
      expect(state.players[0].score).toBe(401);
      expect(state.turnStartScore).toBe(401);

      // Redo both steps back across the leg boundary
      state = redoLastX01Action(state);
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.players[1].score).toBe(100);
      expect(state.turnStartScore).toBe(100);

      state = redoLastX01Action(state);
      expect(state.currentLegNumber).toBe(2);
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.players[0].score).toBe(501);
      expect(state.players[1].score).toBe(201);
      expect(state.players[0].startingScore).toBe(501);
      expect(state.players[1].startingScore).toBe(201);
      expect(state.players[1].legsWon).toBe(1);
      expect(state.turnStartScore).toBe(201);
    });

    it('resets individual starting scores cleanly on Set boundary as well', () => {
      const p1 = makePlayer(1, 'Alice');
      const p2 = makePlayer(2, 'Bob');
      const config: X01Config = {
        mode: 501,
        setsToWin: 2,
        legsToWin: 1,
        outMode: 'straight',
        inMode: 'straight',
        playerStartingScores: { 1: 401, 2: 201 },
      };

      let state = createInitialX01State([p1, p2], config);
      state = applyVisitScore(state, 180).state; // Alice -> 221
      state = applyVisitScore(state, 180).state; // Bob -> 21
      state = applyVisitScore(state, 180).state; // Alice -> 41
      state = applyVisitScore(state, 21, { dartsUsed: 1 }).state; // Bob wins Set 1

      expect(state.currentSetNumber).toBe(2);
      expect(state.currentLegNumber).toBe(1);
      expect(state.players[1].setsWon).toBe(1);
      expect(state.players[0].score).toBe(401);
      expect(state.players[1].score).toBe(201);
      expect(state.turnStartScore).toBe(201);
    });

    it('keeps Bot decisions and checkout suggestions accurate with individual starting score', () => {
      const human = makePlayer(1, 'Alice');
      const bot = makePlayer(-1050, 'Bot (Ø 50)', { isBot: true, botTargetAverage: 50 });
      const config: X01Config = {
        mode: 501,
        legsToWin: 1,
        outMode: 'double',
        inMode: 'straight',
        playerStartingScores: { 1: 501, [-1050]: 150 },
      };

      const state = createInitialX01State([human, bot], config, 1);
      const live = getLivePlayerStats(state);
      expect(live.remainingScore).toBe(150);
      expect(getCheckoutSuggestion(live.remainingScore, 3, 'double')).toBe('T20, T18, D18');

      // Deterministic RNG returning 0.05 hits targets cleanly -> bot plays finish route for 150
      const botVisit = generateBotVisit(live.remainingScore, 50, 'double', () => 0.05);
      expect(botVisit.score).toBe(150);
      expect(botVisit.isBust).toBe(false);
    });
  });

  describe('backwards compatibility & persistence', () => {
    it('falls back to config.mode when older engine states have no startingScore field', () => {
      const p1 = makePlayer(1, 'Alice');
      const p2 = makePlayer(2, 'Bob');
      const config: X01Config = {
        mode: 501,
        legsToWin: 2,
        outMode: 'straight',
        inMode: 'straight',
      };
      const legacyState = createInitialX01State([p1, p2], config);
      delete legacyState.players[0].startingScore;
      delete legacyState.players[1].startingScore;

      expect(getPlayerStartingScore(legacyState.players[0], 501)).toBe(501);
      expect(hasX01Handicap(legacyState.players, 501)).toBe(false);

      // Leg win still resets both players to config.mode (501)
      let state: X01EngineState = {
        ...legacyState,
        players: legacyState.players.map((p, i) => (i === 0 ? { ...p, score: 40 } : p)),
        turnStartScore: 40,
      };
      state = applyDartThrow(state, 20, 'D', true);
      expect(state.currentLegNumber).toBe(2);
      expect(state.players[0].score).toBe(501);
      expect(state.players[1].score).toBe(501);
    });

    it('validates playerStartingScores in normalizeActiveMatch and startingScore in normalizeMatchRecord', () => {
      const valid = normalizeActiveMatch({
        savedAt: '2026-12-21T12:00:00.000Z',
        players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
        config: {
          mode: 501,
          legsToWin: 2,
          outMode: 'double',
          inMode: 'straight',
          playerStartingScores: { 1: 501, 2: 301 },
        },
        engineState: { players: [{ id: 1 }, { id: 2 }], currentPlayerIndex: 0, currentThrows: [], history: [] },
      });
      expect(valid).not.toBeNull();

      const invalidLow = normalizeActiveMatch({
        savedAt: '2026-12-21T12:00:00.000Z',
        players: [makePlayer(1, 'Alice')],
        config: {
          mode: 501,
          legsToWin: 1,
          outMode: 'double',
          inMode: 'straight',
          playerStartingScores: { 1: 50 },
        },
        engineState: { players: [{ id: 1 }], currentPlayerIndex: 0, currentThrows: [], history: [] },
      });
      expect(invalidLow).toBeNull();

      const invalidHigh = normalizeActiveMatch({
        savedAt: '2026-12-21T12:00:00.000Z',
        players: [makePlayer(1, 'Alice')],
        config: {
          mode: 501,
          legsToWin: 1,
          outMode: 'double',
          inMode: 'straight',
          playerStartingScores: { 1: 1500 },
        },
        engineState: { players: [{ id: 1 }], currentPlayerIndex: 0, currentThrows: [], history: [] },
      });
      expect(invalidHigh).toBeNull();

      const rec = normalizeMatchRecord({
        mode: 'x01',
        playedAt: '2026-12-21T12:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: '501 · Double-Out · Handicap',
          winnerName: 'Alice',
          participants: [
            { id: 1, name: 'Alice', legsWon: 2, average: 60, startingScore: 501 },
            { id: 2, name: 'Bob', legsWon: 1, average: 45, startingScore: 301 },
            { id: 3, name: 'Bad', legsWon: 0, average: 30, startingScore: 99 },
          ],
        },
      });
      expect(rec?.summary.participants[0].startingScore).toBe(501);
      expect(rec?.summary.participants[1].startingScore).toBe(301);
      expect(rec?.summary.participants[2].startingScore).toBeUndefined();
    });
  });

  describe('TV scoreboard & match card sync', () => {
    it('syncs startingScore and isHandicap through scoreboard validation and match cards', () => {
      const p1 = makePlayer(1, 'Alice');
      const p2 = makePlayer(2, 'Bob');
      const config: X01Config = {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        playerStartingScores: { 1: 501, 2: 301 },
      };
      const engine = createInitialX01State([p1, p2], config);
      const sb = buildX01ScoreboardState(engine, config, 501, '');
      const validated = validateScoreboardState(JSON.parse(JSON.stringify(sb)));

      expect(validated?.mode).toBe('x01');
      if (validated?.mode === 'x01') {
        expect(validated.isHandicap).toBe(true);
        expect(validated.players[0].startingScore).toBe(501);
        expect(validated.players[1].startingScore).toBe(301);
      }

      const summary = buildMatchSummary(engine);
      const card = buildMatchCardFromX01({
        summary,
        winnerId: 1,
        modeLabel: '501 Double-Out · Handicap',
        playedAtIso: '2026-12-21T12:00:00.000Z',
        language: 'en',
      });
      expect(card.isHandicap).toBe(true);
      expect(card.participants[0].startingScore).toBe(501);
      expect(card.participants[1].startingScore).toBe(301);

      const recordCard = buildMatchCardFromRecord(
        {
          mode: 'x01',
          playedAt: '2026-12-21T12:00:00.000Z',
          winnerId: 1,
          summary: {
            variant: '501 · Double-Out · Handicap',
            winnerName: 'Alice',
            participants: [
              { id: 1, name: 'Alice', legsWon: 2, average: 55, startingScore: 501 },
              { id: 2, name: 'Bob', legsWon: 1, average: 42, startingScore: 301 },
            ],
          },
        },
        undefined,
        'en'
      );
      expect(recordCard.isHandicap).toBe(true);
      expect(recordCard.participants[0].startingScore).toBe(501);
      expect(recordCard.participants[1].startingScore).toBe(301);
    });
  });

  describe('i18n keys (EN & DE)', () => {
    it('provides EN and DE translations for X01 Handicap keys', () => {
      const keys = [
        'setup.handicap',
        'setup.handicapDesc',
        'setup.handicapReset',
        'setup.handicapError',
        'setup.handicapActive',
        'game.handicapBadge',
        'game.startScore',
      ] as const;

      for (const key of keys) {
        expect(translate('en', key)).not.toBe(key);
        expect(translate('de', key)).not.toBe(key);
      }

      expect(translate('en', 'setup.handicapReset', { score: 501 })).toContain('501');
      expect(translate('de', 'setup.handicapReset', { score: 501 })).toContain('501');
      expect(translate('en', 'game.startScore', { score: 301 })).toContain('301');
      expect(translate('de', 'game.startScore', { score: 301 })).toContain('301');
    });
  });
});
