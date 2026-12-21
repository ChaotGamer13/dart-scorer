import { describe, it, expect } from 'vitest';
import {
  correctCricketVisit,
  correctX01Visit,
  getCricketVisitHistory,
  getX01VisitHistory,
  jumpToCricketVisit,
  jumpToX01Visit,
} from '../visitHistory';
import {
  applyVisitScore,
  createInitialX01State,
  redoLastX01Action,
  undoLastX01Action,
} from '../x01Engine';
import {
  applyCricketDart,
  createInitialCricketState,
  redoLastCricketAction,
  undoLastCricketAction,
} from '../cricketEngine';
import { createEmptyStats } from '../storage';
import { translate } from '../../i18n';
import { CricketConfig, SpielerProfil, X01Config } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('visitHistory & 1-round safe correction', () => {
  describe('X01 1v1', () => {
    const config: X01Config = {
      mode: 501,
      legsToWin: 2,
      outMode: 'double',
      inMode: 'straight',
    };

    it('limits jump & correction strictly to at most 1 complete round (2 visits in 1v1)', () => {
      let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
      state = applyVisitScore(state, 100).state; // Round 1 Alice
      state = applyVisitScore(state, 60).state; // Round 1 Bob
      state = applyVisitScore(state, 85).state; // Round 2 Alice
      state = applyVisitScore(state, 41).state; // Round 2 Bob

      const visits = getX01VisitHistory(state);
      expect(visits).toHaveLength(4);
      // Only last 2 visits (indices 2 and 3) are editable/jumpable!
      expect(visits.map((v) => v.canEdit)).toEqual([false, false, true, true]);
      expect(visits[0].roundNumber).toBe(1);
      expect(visits[2].roundNumber).toBe(2);

      // Trying to correct index 0 (older than 1 round) MUST fail
      const blocked = correctX01Visit(state, 0, 140);
      expect(blocked.error).toBeDefined();
      expect(blocked.state).toBe(state);

      // Trying to jump to index 0 (older than 1 round) MUST be ignored
      const blockedJump = jumpToX01Visit(state, 0);
      expect(blockedJump).toBe(state);
    });

    it('re-simulates remaining scores, averages, and busts after correcting a previous visit', () => {
      let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
      state = applyVisitScore(state, 100).state; // Alice -> 401
      state = applyVisitScore(state, 60).state; // Bob -> 441
      // Now correct Alice (index 0, within 1 round!) from 100 -> 140
      const corrected = correctX01Visit(state, 0, 140);
      expect(corrected.error).toBeUndefined();

      state = corrected.state;
      // Alice's score updated from 401 -> 361, Bob's visit (60) re-simulated cleanly -> 441
      expect(state.players[0].score).toBe(361);
      expect(state.players[0].matchPointsScored).toBe(140);
      expect(state.players[0].count140Plus).toBe(1);
      expect(state.players[1].score).toBe(441);
      expect(state.players[1].matchPointsScored).toBe(60);

      // Undo & Redo work cleanly after correction
      const undone = undoLastX01Action(state);
      expect(undone.players[1].score).toBe(501);
      expect(undone.players[0].score).toBe(361);

      const redone = redoLastX01Action(undone);
      expect(redone.players[1].score).toBe(441);
      expect(redone.players[0].score).toBe(361);
    });

    it('handles correction that immediately checks out the leg and rejects invalid scores', () => {
      let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], {
        mode: 101,
        legsToWin: 2,
        outMode: 'straight',
        inMode: 'straight',
      });
      state = applyVisitScore(state, 60).state; // Alice -> 41
      state = applyVisitScore(state, 40).state; // Bob -> 61

      // Reject impossible 3-dart score 163
      const bad = correctX01Visit(state, 0, 163);
      expect(bad.error).toBeDefined();

      // Reject out-of-range score > 180 or < 0
      expect(correctX01Visit(state, 0, 181).error).toBeDefined();
      expect(correctX01Visit(state, 0, -5).error).toBeDefined();

      // Correct Alice (index 0) from 60 -> 101 (checks out leg 1 immediately!)
      const won = correctX01Visit(state, 0, 101, { dartsUsed: 2 });
      expect(won.error).toBeUndefined();
      expect(won.state.currentLegNumber).toBe(2);
      expect(won.state.players[0].legsWon).toBe(1);
      // Bob's subsequent turn in leg 1 must NOT have been replayed into leg 2!
      expect(won.state.players[1].matchDartsThrown).toBe(0);
      expect(won.state.players[0].score).toBe(101);
      expect(won.state.players[1].score).toBe(101);
    });

    it('locks all visits from completed legs (no jump/edit across leg boundaries)', () => {
      let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], {
        mode: 101,
        legsToWin: 2,
        outMode: 'straight',
        inMode: 'straight',
      });
      state = applyVisitScore(state, 101, { dartsUsed: 2 }).state; // Alice wins Leg 1 immediately!

      expect(state.currentLegNumber).toBe(2);
      const visits = getX01VisitHistory(state);
      // Current leg (Leg 2) has 0 completed visits yet!
      expect(visits).toHaveLength(0);
      // Attempting to edit or jump fails safely
      expect(correctX01Visit(state, 0, 60).error).toBeDefined();
      expect(jumpToX01Visit(state, 0)).toBe(state);
    });

    it('supports Time-Travel jump inside current leg within 1 round', () => {
      let state = createInitialX01State([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
      state = applyVisitScore(state, 100).state; // index 0
      state = applyVisitScore(state, 60).state; // index 1
      expect(state.currentPlayerIndex).toBe(0);
      expect(state.players[0].score).toBe(401);
      expect(state.players[1].score).toBe(441);

      // Jump back to BEFORE visit index 1 (Bob's turn)
      const jumped = jumpToX01Visit(state, 1);
      expect(jumped.currentPlayerIndex).toBe(1);
      expect(jumped.players[0].score).toBe(401);
      expect(jumped.players[1].score).toBe(501);
      expect(jumped.redoStack?.length).toBeGreaterThan(0);

      // Redo restores the full state
      const restored = redoLastX01Action(jumped);
      expect(restored.players[1].score).toBe(441);
    });
  });

  describe('X01 2v2 Teams', () => {
    it('allows up to 4 visits (1 full A1->B1->A2->B2 round) and re-simulates shared team score', () => {
      const players = [
        makePlayer(1, 'A1'),
        makePlayer(2, 'B1'),
        makePlayer(3, 'A2'),
        makePlayer(4, 'B2'),
      ];
      const teamConfig: X01Config = {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        teamMode: true,
        teamNames: ['Alpha', 'Bravo'],
      };
      let state = createInitialX01State(players, teamConfig);
      state = applyVisitScore(state, 60).state; // A1 (index 0) -> Team A 441
      state = applyVisitScore(state, 40).state; // B1 (index 1) -> Team B 461
      state = applyVisitScore(state, 100).state; // A2 (index 2) -> Team A 341
      state = applyVisitScore(state, 80).state; // B2 (index 3) -> Team B 381

      const visits = getX01VisitHistory(state);
      expect(visits).toHaveLength(4);
      expect(visits.every((v) => v.canEdit)).toBe(true); // All 4 are within 1 full 2v2 round!
      expect(visits[0].teamName).toBe('Alpha');

      // Correct A1 (index 0) from 60 -> 100 (+40 extra)
      const corrected = correctX01Visit(state, 0, 100);
      expect(corrected.error).toBeUndefined();
      // Team A shared score updates 341 -> 301 for BOTH A1 and A2!
      expect(corrected.state.players[0].score).toBe(301);
      expect(corrected.state.players[2].score).toBe(301);
      expect(corrected.state.players[0].matchPointsScored).toBe(100);
      expect(corrected.state.players[2].matchPointsScored).toBe(100);
      // Team B unaffected
      expect(corrected.state.players[1].score).toBe(381);
      expect(corrected.state.players[3].score).toBe(381);
    });
  });

  describe('Cricket (1v1 & 2v2)', () => {
    it('re-simulates Cricket marks, scores, and individual MPR after correcting a visit', () => {
      const config: CricketConfig = { mode: 'cricket', variant: 'standard' };
      let state = createInitialCricketState([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);

      // Alice throws S20, S20, Miss (2 marks on 20)
      state = applyCricketDart(state, 20, 'S', true);
      state = applyCricketDart(state, 20, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
      // Bob throws T19, Miss, Miss (3 marks on 19)
      state = applyCricketDart(state, 19, 'T', true);
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);

      const visits = getCricketVisitHistory(state);
      expect(visits).toHaveLength(2);
      expect(visits.every((v) => v.canEdit)).toBe(true);

      // Correct Alice (index 0) from S20, S20, Miss -> T20, S20, Miss (closes 20 + 20 pts!)
      const corrected = correctCricketVisit(state, 0, [
        { value: 20, multiplier: 'T' },
        { value: 20, multiplier: 'S' },
        { value: 0, multiplier: 'S' },
      ]);
      expect(corrected.error).toBeUndefined();
      expect(corrected.state.players[0].marks[20]).toBe(3);
      expect(corrected.state.players[0].score).toBe(20);
      expect(corrected.state.players[0].totalMarks).toBe(4);
      // Bob's subsequent turn re-simulated intact!
      expect(corrected.state.players[1].marks[19]).toBe(3);
      expect(corrected.state.players[1].totalMarks).toBe(3);

      // Undo & redo work cleanly after Cricket correction
      const undone = undoLastCricketAction(corrected.state);
      expect(undone.players[1].dartsThrown).toBe(2);
      const redone = redoLastCricketAction(undone);
      expect(redone.players[1].marks[19]).toBe(3);
    });

    it('rejects invalid dart segments on Cricket correction', () => {
      const config: CricketConfig = { mode: 'cricket', variant: 'standard' };
      let state = createInitialCricketState([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
      state = applyCricketDart(state, 20, 'S', true);
      state = applyCricketDart(state, 20, 'S', true);
      state = applyCricketDart(state, 20, 'S', true);

      const bad = correctCricketVisit(state, 0, [
        { value: 25, multiplier: 'T' }, // Invalid: Triple Bull does not exist!
      ]);
      expect(bad.error).toBeDefined();
    });

    it('supports Time-Travel jump in Cricket within 1 round and locks older visits', () => {
      const config: CricketConfig = { mode: 'cricket', variant: 'standard' };
      let state = createInitialCricketState([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], config);
      // 3 turns (round 1 Alice, round 1 Bob, round 2 Alice)
      for (let t = 0; t < 3; t++) {
        state = applyCricketDart(state, 20, 'S', true);
        state = applyCricketDart(state, 0, 'S', true);
        state = applyCricketDart(state, 0, 'S', true);
      }

      const visits = getCricketVisitHistory(state);
      expect(visits).toHaveLength(3);
      expect(visits.map((v) => v.canEdit)).toEqual([false, true, true]);
      expect(jumpToCricketVisit(state, 0)).toBe(state);

      const jumped = jumpToCricketVisit(state, 2);
      expect(jumped.currentPlayerIndex).toBe(0);
      expect(jumped.redoStack?.length).toBeGreaterThan(0);
    });
  });

  describe('i18n keys (EN & DE)', () => {
    it('provides EN and DE translations for visit history & correction keys', () => {
      const keys = [
        'history.title',
        'history.button',
        'history.empty',
        'history.round',
        'history.editableBadge',
        'history.lockedBadge',
        'history.jump',
        'history.edit',
        'history.save',
        'history.cancel',
        'history.ruleHint',
        'history.undoSteps',
        'history.redoSteps',
        'history.redoNext',
        'history.invalidScore',
        'history.invalidDart',
      ] as const;

      for (const key of keys) {
        expect(translate('en', key)).not.toBe(key);
        expect(translate('de', key)).not.toBe(key);
      }
    });
  });
});
