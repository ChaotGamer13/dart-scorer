import { describe, it, expect } from 'vitest';
import {
  applyDartThrow,
  applyVisitScore,
  buildMatchSummary,
  commitCurrentTurn,
  createInitialX01State,
  redoLastHumanX01Action,
  redoLastX01Action,
  undoLastHumanX01Action,
  undoLastX01Action,
} from '../x01Engine';
import {
  applyCricketDart,
  commitCricketTurn,
  createInitialCricketState,
  redoLastCricketAction,
  undoLastCricketAction,
} from '../cricketEngine';
import {
  redoLastHumanCricketAction,
  undoLastHumanCricketAction,
} from '../cricketBotEngine';
import {
  applyAtcDart,
  commitAtcTurn,
  createInitialAtcState,
  redoAtcAction,
  undoAtcAction,
} from '../aroundTheClockEngine';
import {
  applyBobs27Dart,
  applyBobs27Hits,
  createInitialBobs27State,
  redoBobs27Action,
  undoBobs27Action,
} from '../bobs27Engine';
import {
  applyTrainerDart,
  createInitialTrainerState,
  nextTrainerTarget,
  redoTrainerDart,
  undoTrainerDart,
} from '../checkoutTrainerEngine';
import {
  applyCustomSegmentDart,
  createInitialCustomSegmentState,
  redoCustomSegmentAction,
  undoCustomSegmentAction,
} from '../customSegmentEngine';
import {
  applyHalveItDart,
  createInitialHalveItState,
  redoHalveItAction,
  undoHalveItAction,
} from '../halveItEngine';
import {
  applyJdcDart,
  createInitialJdcState,
  redoJdcAction,
  undoJdcAction,
} from '../jdcChallengeEngine';
import {
  applyKillerDart,
  createInitialKillerState,
  redoKillerAction,
  undoKillerAction,
} from '../killerEngine';
import {
  applyShanghaiDart,
  createInitialShanghaiState,
  redoShanghaiAction,
  undoShanghaiAction,
} from '../shanghaiEngine';
import { createEmptyStats } from '../storage';
import { createBotProfile } from '../botEngine';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('Multi-Step Redo Stack across Game Engines', () => {
  describe('X01 Engine', () => {
    const config = {
      mode: 501 as const,
      inMode: 'straight' as const,
      outMode: 'double' as const,
      legsToWin: 2,
    };

    it('supports Undo -> Redo -> new throw clears redoStack', () => {
      let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
      expect(state.redoStack).toEqual([]);

      state = applyDartThrow(state, 20, 'T', true);
      state = applyDartThrow(state, 19, 'S', true);
      const afterTwo = state;

      // Undo last dart
      state = undoLastX01Action(state);
      expect(state.currentThrows.length).toBe(1);
      expect(state.redoStack?.length).toBe(1);

      // Redo restores exact state
      state = redoLastX01Action(state);
      expect(state.currentThrows.length).toBe(2);
      expect(state.currentThrows.map((t) => t.display)).toEqual(
        afterTwo.currentThrows.map((t) => t.display)
      );
      expect(state.redoStack?.length).toBe(0);

      // Undo twice, then new throw clears redoStack
      state = undoLastX01Action(state);
      state = undoLastX01Action(state);
      expect(state.currentThrows.length).toBe(0);
      expect(state.redoStack?.length).toBe(2);

      state = applyDartThrow(state, 18, 'D', true);
      expect(state.currentThrows.length).toBe(1);
      expect(state.redoStack?.length).toBe(0);
    });

    it('supports multiple consecutive Undo/Redo preserving visit stats', () => {
      let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
      state = applyVisitScore(state, 180).state;
      state = applyVisitScore(state, 100).state;
      const summaryBeforeUndo = buildMatchSummary(state);

      state = undoLastX01Action(state);
      state = undoLastX01Action(state);
      expect(state.players[0].score).toBe(501);
      expect(state.players[1].score).toBe(501);
      expect(state.redoStack?.length).toBe(2);

      // Redo on empty stack after full redo is a no-op
      state = redoLastX01Action(state);
      state = redoLastX01Action(state);
      expect(buildMatchSummary(state)).toEqual(summaryBeforeUndo);
      expect(state.redoStack?.length).toBe(0);

      const unchanged = redoLastX01Action(state);
      expect(unchanged).toBe(state);
    });

    it('clears redoStack on manual commitCurrentTurn', () => {
      let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
      state = applyDartThrow(state, 20, 'S', false);
      state = applyDartThrow(state, 20, 'S', false);
      state = undoLastX01Action(state);
      expect(state.redoStack?.length).toBe(1);

      state = commitCurrentTurn(state);
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.redoStack?.length).toBe(0);
    });

    it('skips over Bot turns on undoLastHumanX01Action / redoLastHumanX01Action', () => {
      const bot = createBotProfile(50);
      let state = createInitialX01State([makePlayer(1, 'Alice'), bot], config);

      // Human throws 100, then Bot throws 60 -> back to Human
      state = applyVisitScore(state, 100).state;
      expect(state.players[state.currentPlayerIndex].isBot).toBe(true);
      state = applyVisitScore(state, 60).state;
      expect(state.currentPlayerIndex).toBe(0);
      expect(state.players[1].score).toBe(441);

      state = undoLastHumanX01Action(state);
      expect(state.currentPlayerIndex).toBe(0);
      expect(state.players[0].score).toBe(501);
      expect(state.players[1].score).toBe(501);
      expect((state.redoStack ?? []).length).toBe(2);

      state = redoLastHumanX01Action(state);
      expect(state.currentPlayerIndex).toBe(0);
      expect(state.players[0].score).toBe(401);
      expect(state.players[1].score).toBe(441);
      expect(state.redoStack?.length).toBe(0);
    });
  });

  describe('Cricket Engine', () => {
    it('supports Undo/Redo, clears on new dart/commit, and skips bot turns', () => {
      let state = createInitialCricketState(
        [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
        { mode: 'cricket', variant: 'standard' }
      );
      state = applyCricketDart(state, 20, 'T', true);
      state = applyCricketDart(state, 20, 'S', true);
      expect(state.players[0].score).toBe(20);

      state = undoLastCricketAction(state);
      expect(state.players[0].score).toBe(0);
      expect(state.redoStack?.length).toBe(1);

      state = redoLastCricketAction(state);
      expect(state.players[0].score).toBe(20);
      expect(state.redoStack?.length).toBe(0);

      state = undoLastCricketAction(state);
      state = commitCricketTurn(state);
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.redoStack?.length).toBe(0);

      // Bot turn skip
      const bot: SpielerProfil = {
        ...makePlayer(2, 'CricketBot'),
        isBot: true,
        botTargetMpr: 2.5,
      };
      let vsBot = createInitialCricketState([makePlayer(1, 'Alice'), bot], {
        mode: 'cricket',
        variant: 'standard',
      });
      vsBot = applyCricketDart(vsBot, 20, 'T', true);
      vsBot = applyCricketDart(vsBot, 19, 'T', true);
      vsBot = applyCricketDart(vsBot, 18, 'T', true); // advances to bot
      expect(vsBot.currentPlayerIndex).toBe(1);
      vsBot = applyCricketDart(vsBot, 20, 'S', true);
      vsBot = applyCricketDart(vsBot, 19, 'S', true);
      vsBot = applyCricketDart(vsBot, 18, 'S', true); // back to human
      expect(vsBot.currentPlayerIndex).toBe(0);

      vsBot = undoLastHumanCricketAction(vsBot);
      expect(vsBot.currentPlayerIndex).toBe(0);
      expect(vsBot.currentThrows.length).toBe(2);

      vsBot = redoLastHumanCricketAction(vsBot);
      expect(vsBot.currentPlayerIndex).toBe(0);
      expect(vsBot.players[1].dartsThrown).toBe(3);
      expect(vsBot.redoStack?.length).toBe(0);
    });
  });

  describe('Training & Party Engines', () => {
    it('supports Undo/Redo/Clear in Around the Clock', () => {
      let state = createInitialAtcState([makePlayer(1, 'Alice')], {
        mode: 'atc',
        variant: 'all',
        fastTrack: false,
      });
      state = applyAtcDart(state, 1, 'S', false);
      state = applyAtcDart(state, 2, 'S', false);
      expect(state.players[0].targetIndex).toBe(2);

      state = undoAtcAction(state);
      state = undoAtcAction(state);
      expect(state.players[0].targetIndex).toBe(0);
      expect(state.redoStack?.length).toBe(2);

      state = redoAtcAction(state);
      expect(state.players[0].targetIndex).toBe(1);

      state = commitAtcTurn(state);
      expect(state.redoStack?.length).toBe(0);
    });

    it("supports Undo/Redo/Clear in Bob's 27", () => {
      let state = createInitialBobs27State({ continueBelowZero: false });
      state = applyBobs27Hits(state, 1); // +2 -> 29
      state = applyBobs27Dart(state, 2, 'D');
      expect(state.score).toBe(29);
      expect(state.currentThrows.length).toBe(1);

      state = undoBobs27Action(state);
      state = undoBobs27Action(state);
      expect(state.score).toBe(27);
      expect(state.redoStack?.length).toBe(2);

      state = redoBobs27Action(state);
      expect(state.score).toBe(29);
      expect(state.redoStack?.length).toBe(1);

      state = applyBobs27Dart(state, 2, 'S');
      expect(state.redoStack?.length).toBe(0);
    });

    it('supports Undo/Redo/Clear in Checkout Trainer', () => {
      let state = createInitialTrainerState({
        range: 'custom',
        customTarget: 40,
        dartsAllowed: 3,
        outMode: 'double',
        hintMode: 'always',
      });
      state = applyTrainerDart(state, 20, 'D');
      expect(state.status).toBe('hit');

      state = undoTrainerDart(state);
      expect(state.status).toBe('active');
      expect(state.redoStack?.length).toBe(1);

      state = redoTrainerDart(state);
      expect(state.status).toBe('hit');
      expect(state.redoStack?.length).toBe(0);

      state = undoTrainerDart(state);
      state = nextTrainerTarget(state);
      expect(state.redoStack?.length).toBe(0);
    });

    it('supports Undo/Redo/Clear in Custom Segment Trainer', () => {
      let state = createInitialCustomSegmentState({
        target: { number: 20, multiplier: 'T' },
        dartLimit: 10,
        countNeighborSingles: true,
      });
      state = applyCustomSegmentDart(state, 20, 'T');
      state = applyCustomSegmentDart(state, 20, 'S');
      expect(state.totalScore).toBe(60);
      expect(state.neighbors).toBe(1);

      state = undoCustomSegmentAction(state);
      expect(state.neighbors).toBe(0);
      state = redoCustomSegmentAction(state);
      expect(state.neighbors).toBe(1);

      state = undoCustomSegmentAction(state);
      state = applyCustomSegmentDart(state, 1, 'S');
      expect(state.redoStack?.length).toBe(0);
    });

    it('supports Undo/Redo/Clear in Halve-It', () => {
      let state = createInitialHalveItState([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], {
        mode: 'halveit',
      });
      state = applyHalveItDart(state, 20, 'S');
      const scoreAfterHit = state.players[0].score;
      state = undoHalveItAction(state);
      expect(state.players[0].score).toBeLessThan(scoreAfterHit);
      state = redoHalveItAction(state);
      expect(state.players[0].score).toBe(scoreAfterHit);

      state = undoHalveItAction(state);
      state = applyHalveItDart(state, 0, 'S');
      expect(state.redoStack?.length).toBe(0);
    });

    it('supports Undo/Redo/Clear in JDC Challenge', () => {
      let state = createInitialJdcState();
      state = applyJdcDart(state, 10, 'T');
      expect(state.totalDartsThrown).toBe(1);
      state = undoJdcAction(state);
      expect(state.totalDartsThrown).toBe(0);
      state = redoJdcAction(state);
      expect(state.totalDartsThrown).toBe(1);

      state = undoJdcAction(state);
      state = applyJdcDart(state, 10, 'S');
      expect(state.redoStack?.length).toBe(0);
    });

    it('supports Undo/Redo/Clear in Killer', () => {
      let state = createInitialKillerState(
        [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
        { mode: 'killer', maxLives: 3, playerNumbers: [20, 10] }
      );
      state = applyKillerDart(state, 20, 'D');
      expect(state.players[0].lives).toBe(2);
      state = undoKillerAction(state);
      expect(state.players[0].lives).toBe(0);
      state = redoKillerAction(state);
      expect(state.players[0].lives).toBe(2);

      state = undoKillerAction(state);
      state = applyKillerDart(state, 20, 'S');
      expect(state.redoStack?.length).toBe(0);
    });

    it('supports Undo/Redo/Clear in Shanghai', () => {
      let state = createInitialShanghaiState(
        [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
        { mode: 'shanghai', range: 'classic' }
      );
      state = applyShanghaiDart(state, 1, 'T');
      expect(state.players[0].score).toBe(3);
      state = undoShanghaiAction(state);
      expect(state.players[0].score).toBe(0);
      state = redoShanghaiAction(state);
      expect(state.players[0].score).toBe(3);

      state = undoShanghaiAction(state);
      state = applyShanghaiDart(state, 1, 'D');
      expect(state.redoStack?.length).toBe(0);
    });
  });
});
