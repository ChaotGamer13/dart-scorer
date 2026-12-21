import { describe, it, expect } from 'vitest';
import {
  applyDartThrow,
  applyVisitScore,
  buildMatchSummary,
  createInitialX01State,
  getTeamX01Stats,
  redoLastX01Action,
  undoLastX01Action,
} from '../x01Engine';
import {
  applyCricketDart,
  createInitialCricketState,
  getCricketTeams,
  redoLastCricketAction,
  undoLastCricketAction,
} from '../cricketEngine';
import { chooseCricketBotTarget } from '../cricketBotEngine';
import { createEmptyStats, normalizeActiveMatch } from '../storage';
import {
  buildCricketScoreboardState,
  buildX01ScoreboardState,
  validateScoreboardState,
} from '../scoreboard';
import { buildMatchCardFromCricket, buildMatchCardFromX01 } from '../matchCard';
import { translate } from '../../i18n';
import { CricketConfig, SpielerProfil, X01Config } from '../../types';

const makePlayer = (id: number, name: string, extra?: Partial<SpielerProfil>): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
  ...extra,
});

// PDC rotation order: [A1, B1, A2, B2]
const makeFourPlayers = () => [
  makePlayer(1, 'A1'),
  makePlayer(2, 'B1'),
  makePlayer(3, 'A2'),
  makePlayer(4, 'B2'),
];

describe('2v2 Team / Doubles Mode', () => {
  describe('X01 2v2', () => {
    const teamConfig: X01Config = {
      mode: 501,
      legsToWin: 2,
      outMode: 'double',
      inMode: 'straight',
      teamMode: true,
      teamNames: ['Team Alpha', 'Team Bravo'],
    };

    it('rotates throw order strictly A1 -> B1 -> A2 -> B2 and rotates starter on new leg', () => {
      const players = makeFourPlayers();
      let state = createInitialX01State(players, teamConfig);

      expect(state.players.map((p) => p.teamIndex)).toEqual([0, 1, 0, 1]);
      expect(state.players.map((p) => p.teamName)).toEqual([
        'Team Alpha',
        'Team Bravo',
        'Team Alpha',
        'Team Bravo',
      ]);

      // Turn 1: A1 throws 100 -> Team A = 401
      expect(state.players[state.currentPlayerIndex].name).toBe('A1');
      state = applyVisitScore(state, 100).state;
      expect(state.players[0].score).toBe(401);
      expect(state.players[2].score).toBe(401); // Teammate A2 synced
      expect(state.players[1].score).toBe(501);
      expect(state.players[3].score).toBe(501);

      // Turn 2: B1 throws 60 -> Team B = 441
      expect(state.players[state.currentPlayerIndex].name).toBe('B1');
      state = applyVisitScore(state, 60).state;
      expect(state.players[1].score).toBe(441);
      expect(state.players[3].score).toBe(441);

      // Turn 3: A2 throws 140 -> Team A = 261
      expect(state.players[state.currentPlayerIndex].name).toBe('A2');
      state = applyVisitScore(state, 140).state;
      expect(state.players[0].score).toBe(261);
      expect(state.players[2].score).toBe(261);

      // Turn 4: B2 throws 41 -> Team B = 400
      expect(state.players[state.currentPlayerIndex].name).toBe('B2');
      state = applyVisitScore(state, 41).state;
      expect(state.players[1].score).toBe(400);
      expect(state.players[3].score).toBe(400);

      // Back to A1 -> turnStartScore must be Team A's shared score (261)!
      expect(state.players[state.currentPlayerIndex].name).toBe('A1');
      expect(state.turnStartScore).toBe(261);

      // Check individual stats stay strictly separate while team score is shared
      expect(state.players[0].matchPointsScored).toBe(100);
      expect(state.players[0].matchDartsThrown).toBe(3);
      expect(state.players[2].matchPointsScored).toBe(140);
      expect(state.players[2].matchDartsThrown).toBe(3);
      expect(state.players[2].count140Plus).toBe(1);
      expect(state.players[0].count140Plus).toBe(0);

      const teamA = getTeamX01Stats(state.players, 0, teamConfig.mode, teamConfig.teamNames);
      expect(teamA.score).toBe(261);
      expect(teamA.matchPointsScored).toBe(240);
      expect(teamA.matchDartsThrown).toBe(6);
      expect(teamA.matchAverage).toBeCloseTo(120, 5);
    });

    it('handles busts, checkout by teammate, team handicap, and leg reset properly', () => {
      const players = makeFourPlayers();
      const hcConfig: X01Config = {
        ...teamConfig,
        playerStartingScores: { 1: 301, 2: 501, 3: 301, 4: 501 },
      };
      let state = createInitialX01State(players, hcConfig);

      // A1 throws 180 -> Team A = 121
      state = applyVisitScore(state, 180).state;
      expect(state.players[0].score).toBe(121);
      expect(state.players[2].score).toBe(121);

      // B1 throws 100 -> Team B = 401
      state = applyVisitScore(state, 100).state;
      expect(state.players[1].score).toBe(401);
      expect(state.players[3].score).toBe(401);

      // A2 busts immediately on dart 2 (T20, T20 = 120 -> leaves 1 on Double-Out!)
      state = applyDartThrow(state, 20, 'T', true);
      state = applyDartThrow(state, 20, 'T', true);
      expect(state.lastEvent?.type).toBe('bust');
      // Team A stays at 121
      expect(state.players[0].score).toBe(121);
      expect(state.players[2].score).toBe(121);
      // B2 throws next
      expect(state.players[state.currentPlayerIndex].name).toBe('B2');
      state = applyVisitScore(state, 100).state;

      // A1 checks out 121 in 3 darts -> Team A wins Leg 1!
      state = applyVisitScore(state, 121, { dartsUsed: 3 }).state;
      expect(state.currentLegNumber).toBe(2);
      // Team A both have 1 leg won
      expect(state.players[0].legsWon).toBe(1);
      expect(state.players[2].legsWon).toBe(1);
      expect(state.players[1].legsWon).toBe(0);
      expect(state.players[3].legsWon).toBe(0);
      // Starter rotates from A1 (0) -> B1 (1)
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.players[state.currentPlayerIndex].name).toBe('B1');
      // Team handicap starting scores preserved on leg reset!
      expect(state.players[0].score).toBe(301);
      expect(state.players[2].score).toBe(301);
      expect(state.players[1].score).toBe(501);
      expect(state.players[3].score).toBe(501);
      expect(state.turnStartScore).toBe(501);

      // Checkout hit credited only to A1
      expect(state.players[0].checkoutHits).toBe(1);
      expect(state.players[2].checkoutHits).toBe(0);

      const summary = buildMatchSummary(state);
      expect(summary[0].teamIndex).toBe(0);
      expect(summary[0].teamName).toBe('Team Alpha');
      expect(summary[1].teamIndex).toBe(1);
      expect(summary[1].teamName).toBe('Team Bravo');
    });

    it('supports Multi-Step Undo & Redo across team turns and leg boundaries in X01 2v2', () => {
      const players = makeFourPlayers();
      const shortConfig: X01Config = {
        mode: 101,
        legsToWin: 2,
        outMode: 'straight',
        inMode: 'straight',
        teamMode: true,
        teamNames: ['Alpha', 'Bravo'],
      };
      let state = createInitialX01State(players, shortConfig);
      state = applyVisitScore(state, 50).state; // A1 -> Team A = 51
      state = applyVisitScore(state, 40).state; // B1 -> Team B = 61
      state = applyVisitScore(state, 51, { dartsUsed: 2 }).state; // A2 wins Leg 1 -> Leg 2, starter B1

      expect(state.currentLegNumber).toBe(2);
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.players[0].legsWon).toBe(1);
      expect(state.players[2].legsWon).toBe(1);
      expect(state.players[0].score).toBe(101);
      expect(state.players[2].score).toBe(101);

      // Undo back into Leg 1 (A2's turn)
      state = undoLastX01Action(state);
      expect(state.currentLegNumber).toBe(1);
      expect(state.currentPlayerIndex).toBe(2);
      expect(state.players[0].legsWon).toBe(0);
      expect(state.players[2].legsWon).toBe(0);
      expect(state.players[0].score).toBe(51);
      expect(state.players[2].score).toBe(51);
      expect(state.players[1].score).toBe(61);
      expect(state.players[3].score).toBe(61);

      // Undo one more step (B1's turn)
      state = undoLastX01Action(state);
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.players[1].score).toBe(101);
      expect(state.players[3].score).toBe(101);

      // Redo both steps back to Leg 2
      state = redoLastX01Action(state);
      expect(state.currentPlayerIndex).toBe(2);
      expect(state.players[1].score).toBe(61);
      expect(state.players[3].score).toBe(61);

      state = redoLastX01Action(state);
      expect(state.currentLegNumber).toBe(2);
      expect(state.currentPlayerIndex).toBe(1);
      expect(state.players[0].legsWon).toBe(1);
      expect(state.players[2].legsWon).toBe(1);
      expect(state.players[0].score).toBe(101);
      expect(state.players[2].score).toBe(101);
    });
  });

  describe('Cricket 2v2 (Standard & Cut-Throat)', () => {
    it('shares marks and points between teammates while keeping individual MPR separate (Standard)', () => {
      const players = makeFourPlayers();
      const config: CricketConfig = {
        mode: 'cricket',
        variant: 'standard',
        teamMode: true,
        teamNames: ['Team Alpha', 'Team Bravo'],
      };
      let state = createInitialCricketState(players, config);

      // A1 throws S20, S20, Miss -> Team A has 2 marks on 20
      state = applyCricketDart(state, 20, 'S', true);
      state = applyCricketDart(state, 20, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
      expect(state.players[0].marks[20]).toBe(2);
      expect(state.players[2].marks[20]).toBe(2);
      expect(state.players[state.currentPlayerIndex].name).toBe('B1');

      // B1 throws 3 misses
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
      expect(state.players[state.currentPlayerIndex].name).toBe('A2');

      // A2 throws T20 (closes 20 + 2 overflow -> 40 pts for Team A!), Miss, Miss
      state = applyCricketDart(state, 20, 'T', true);
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);

      // Both A1 and A2 share 3 marks and 40 team points!
      expect(state.players[0].marks[20]).toBe(3);
      expect(state.players[2].marks[20]).toBe(3);
      expect(state.players[0].score).toBe(40);
      expect(state.players[2].score).toBe(40);
      // Individual stats strictly separate
      expect(state.players[0].totalMarks).toBe(2);
      expect(state.players[0].dartsThrown).toBe(3);
      expect(state.players[2].totalMarks).toBe(3);
      expect(state.players[2].dartsThrown).toBe(3);

      const teams = getCricketTeams(state.players, config.teamNames);
      expect(teams[0].score).toBe(40);
      expect(teams[0].totalMarks).toBe(5);
      expect(teams[0].dartsThrown).toBe(6);
      expect(teams[0].mpr).toBeCloseTo(2.5, 5);
    });

    it('awards Cut-Throat penalty points once per opposing team (no double-charging)', () => {
      const players = makeFourPlayers();
      const config: CricketConfig = {
        mode: 'cricket',
        variant: 'cutthroat',
        teamMode: true,
        teamNames: ['Alpha', 'Bravo'],
      };
      let state = createInitialCricketState(players, config);

      // A1 closes 20 and scores 1 overflow -> Team B gets EXACTLY +20 (not +40!)
      state = applyCricketDart(state, 20, 'T', true);
      state = applyCricketDart(state, 20, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);

      expect(state.players[0].score).toBe(0);
      expect(state.players[2].score).toBe(0);
      expect(state.players[1].score).toBe(20);
      expect(state.players[3].score).toBe(20);

      // Undo and Redo across the overflow dart
      state = undoLastCricketAction(state); // undo Miss
      state = undoLastCricketAction(state); // undo S20 overflow
      expect(state.players[1].score).toBe(0);
      expect(state.players[3].score).toBe(0);

      state = redoLastCricketAction(state);
      expect(state.players[1].score).toBe(20);
      expect(state.players[3].score).toBe(20);
    });

    it('Cricket bot ignores teammate marks when choosing tactical target in 2v2', () => {
      const players = [
        makePlayer(1, 'A1'),
        makePlayer(2, 'B1'),
        makePlayer(-2025, 'Bot A2', { isBot: true, botTargetMpr: 2.5 }),
        makePlayer(4, 'B2'),
      ];
      const config: CricketConfig = {
        mode: 'cricket',
        variant: 'standard',
        teamMode: true,
        teamNames: ['Alpha', 'Bravo'],
      };
      let state = createInitialCricketState(players, config);
      // Team A closes 20 and is behind? No, Team B scores on 19
      state = applyCricketDart(state, 20, 'T', true);
      state = applyCricketDart(state, 0, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);
      // B1 closes 19 + scores 19
      state = applyCricketDart(state, 19, 'T', true);
      state = applyCricketDart(state, 19, 'S', true);
      state = applyCricketDart(state, 0, 'S', true);

      // Now it's Bot A2's turn: Team A is behind (0 < 19), 20 is closed by Team A & open on Team B -> Bot targets 20!
      expect(state.currentPlayerIndex).toBe(2);
      const target = chooseCricketBotTarget(state.players, state.currentPlayerIndex, 'standard');
      expect(target).toBe(20);
    });
  });

  describe('storage, TV scoreboard & match card sync', () => {
    it('validates 2v2 configs strictly in normalizeActiveMatch', () => {
      const valid = normalizeActiveMatch({
        savedAt: '2026-12-21T12:00:00.000Z',
        players: makeFourPlayers(),
        config: {
          mode: 501,
          legsToWin: 2,
          outMode: 'double',
          inMode: 'straight',
          teamMode: true,
          teamNames: ['Alpha', 'Bravo'],
        },
        engineState: {
          players: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      });
      expect(valid).not.toBeNull();

      // Reject teamMode with != 4 players
      const invalidCount = normalizeActiveMatch({
        savedAt: '2026-12-21T12:00:00.000Z',
        players: makeFourPlayers().slice(0, 2),
        config: {
          mode: 501,
          legsToWin: 1,
          outMode: 'double',
          inMode: 'straight',
          teamMode: true,
        },
        engineState: {
          players: [{ id: 1 }, { id: 2 }],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      });
      expect(invalidCount).toBeNull();
    });

    it('syncs 2v2 teamMode, teamNames, and teamIndex to TV scoreboard and match cards', () => {
      const players = makeFourPlayers();
      const x01Cfg: X01Config = {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        teamMode: true,
        teamNames: ['Alpha', 'Bravo'],
      };
      const x01Engine = createInitialX01State(players, x01Cfg);
      const x01Sb = validateScoreboardState(
        JSON.parse(JSON.stringify(buildX01ScoreboardState(x01Engine, x01Cfg, 501, '')))
      );
      expect(x01Sb?.mode).toBe('x01');
      if (x01Sb?.mode === 'x01') {
        expect(x01Sb.teamMode).toBe(true);
        expect(x01Sb.teamNames).toEqual(['Alpha', 'Bravo']);
        expect(x01Sb.players.map((p) => p.teamIndex)).toEqual([0, 1, 0, 1]);
      }

      const cricketCfg: CricketConfig = {
        mode: 'cricket',
        variant: 'standard',
        teamMode: true,
        teamNames: ['Red', 'Blue'],
      };
      const cricketEngine = createInitialCricketState(players, cricketCfg);
      const cricketSb = validateScoreboardState(
        JSON.parse(JSON.stringify(buildCricketScoreboardState(cricketEngine, cricketCfg)))
      );
      expect(cricketSb?.mode).toBe('cricket');
      if (cricketSb?.mode === 'cricket') {
        expect(cricketSb.teamMode).toBe(true);
        expect(cricketSb.teamNames).toEqual(['Red', 'Blue']);
        expect(cricketSb.players.map((p) => p.teamIndex)).toEqual([0, 1, 0, 1]);
      }

      const x01Card = buildMatchCardFromX01({
        summary: buildMatchSummary(x01Engine),
        winnerId: 1,
        modeLabel: '501 Double-Out · 2v2',
        playedAtIso: '2026-12-21T12:00:00.000Z',
        language: 'en',
        teamMode: true,
        teamNames: ['Alpha', 'Bravo'],
      });
      expect(x01Card.isTeamMode).toBe(true);
      expect(x01Card.participants[0].teamName).toBe('Alpha');

      const cricketCard = buildMatchCardFromCricket({
        summary: cricketEngine.players.map((p) => ({
          id: p.id,
          name: p.name,
          teamIndex: p.teamIndex,
          teamName: p.teamName,
          score: p.score,
          totalMarks: p.totalMarks,
          dartsThrown: p.dartsThrown,
          mpr: 0,
        })),
        winnerId: 1,
        variantLabel: 'Standard · 2v2',
        playedAtIso: '2026-12-21T12:00:00.000Z',
        language: 'en',
        teamMode: true,
        teamNames: ['Red', 'Blue'],
      });
      expect(cricketCard.isTeamMode).toBe(true);
      expect(cricketCard.participants[0].teamName).toBe('Red');
    });
  });

  describe('i18n keys (EN & DE)', () => {
    it('provides EN and DE translations for 2v2 team keys', () => {
      const keys = [
        'setup.modeSingles',
        'setup.modeTeams2v2',
        'setup.teamA',
        'setup.teamB',
        'setup.teamName',
        'setup.slotSelectPlayer',
        'setup.slotBot',
        'setup.teamsDuplicatePlayer',
        'setup.teamsIncomplete',
        'game.teamBadge',
        'game.teamAvg',
        'game.teamMpr',
      ] as const;

      for (const key of keys) {
        expect(translate('en', key)).not.toBe(key);
        expect(translate('de', key)).not.toBe(key);
      }
    });
  });
});
