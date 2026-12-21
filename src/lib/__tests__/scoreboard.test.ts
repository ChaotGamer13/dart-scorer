import { describe, it, expect } from 'vitest';
import {
  buildAtcScoreboardState,
  buildBobs27ScoreboardState,
  buildCheckoutTrainerScoreboardState,
  buildCricketScoreboardState,
  buildCustomSegmentScoreboardState,
  buildHalveItScoreboardState,
  buildJdcScoreboardState,
  buildKillerScoreboardState,
  buildLeagueScoreboardState,
  buildShanghaiScoreboardState,
  buildTournamentScoreboardState,
  buildX01ScoreboardState,
  getNextLeagueMatchForBroadcast,
  getNextTournamentMatchForBroadcast,
  validateScoreboardState,
} from '../scoreboard';
import { createInitialTrainerState, applyTrainerDart } from '../checkoutTrainerEngine';
import { createInitialCustomSegmentState, applyCustomSegmentDart } from '../customSegmentEngine';
import { createTournamentState, recordTournamentMatchWinner } from '../tournamentEngine';
import { createLeagueState, recordLeagueMatchResult } from '../leagueEngine';
import { createInitialJdcState, applyJdcDart } from '../jdcChallengeEngine';
import { createInitialHalveItState, applyHalveItDart } from '../halveItEngine';
import { createInitialKillerState, applyKillerDart } from '../killerEngine';
import { createInitialShanghaiState, applyShanghaiDart } from '../shanghaiEngine';
import { createInitialAtcState, applyAtcDart } from '../aroundTheClockEngine';
import { createInitialBobs27State, applyBobs27Hits } from '../bobs27Engine';
import { createInitialX01State, applyDartThrow } from '../x01Engine';
import { createInitialCricketState, applyCricketDart } from '../cricketEngine';
import { createCricketBotProfile } from '../cricketBotEngine';
import { createEmptyStats } from '../storage';
import { webBridge } from '../../platform/webBridge';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('scoreboard payloads & webBridge fallback', () => {
  it('provides safe no-op fallbacks on webBridge', async () => {
    expect(webBridge.supportsScoreboard).toBe(false);
    expect(await webBridge.isScoreboardOpen?.()).toBe(false);

    const openRes = await webBridge.openScoreboardWindow?.();
    expect(openRes?.ok).toBe(false);

    const closeRes = await webBridge.closeScoreboardWindow?.();
    expect(closeRes?.ok).toBe(true);

    await expect(webBridge.emitGameState?.({ mode: 'idle' })).resolves.toBeUndefined();
    const unsub = await webBridge.subscribeGameState?.(() => {});
    expect(typeof unsub).toBe('function');
    unsub?.();
  });

  it('builds compact, validatable X01 scoreboard payloads without history arrays', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const config = { mode: 501 as const, legsToWin: 2, outMode: 'double' as const, inMode: 'straight' as const };
    let engine = createInitialX01State([p1, p2], config);
    engine = applyDartThrow(engine, 20, 'T', true);

    const payload = buildX01ScoreboardState(engine, config, 441, '');
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated).not.toBeNull();
    expect(validated?.mode).toBe('x01');
    if (validated?.mode === 'x01') {
      expect(validated.players[0].score).toBe(441);
      expect(validated.currentThrows).toEqual(['T20']);
      expect(validated.turnScore).toBe(60);
      expect(validated.setsToWin).toBe(1);
      expect(validated.setNumber).toBe(1);
    }
  });

  it('builds and validates X01 scoreboard payloads in Sets & Legs mode', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const config = {
      mode: 501 as const,
      setsToWin: 3,
      legsToWin: 2,
      outMode: 'double' as const,
      inMode: 'straight' as const,
    };
    const engine = createInitialX01State([p1, p2], config);

    const payload = buildX01ScoreboardState(engine, config, 501, '');
    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('x01');
    if (validated?.mode === 'x01') {
      expect(validated.setsToWin).toBe(3);
      expect(validated.maxSets).toBe(5);
      expect(validated.setNumber).toBe(1);
      expect(validated.legsToWin).toBe(2);
      expect(validated.maxLegs).toBe(3);
      expect(validated.players[0].setsWon).toBe(0);
    }

    // Legacy payload without set fields stays valid with safe defaults
    const legacy = validateScoreboardState({
      mode: 'x01',
      legNumber: 2,
      maxLegs: 3,
      legsToWin: 2,
      startMode: 501,
      outLabel: 'Double-Out',
      inLabel: 'Straight-In',
      currentPlayerIndex: 0,
      currentThrows: [],
      turnScore: 0,
      checkoutSuggestion: '',
      lastEvent: null,
      players: [{ id: 1, name: 'Alice', score: 301, legsWon: 1, matchAverage: 55, legDartsThrown: 6, lastVisitDisplay: [] }],
    });
    expect(legacy?.mode).toBe('x01');
    if (legacy?.mode === 'x01') {
      expect(legacy.setsToWin).toBe(1);
      expect(legacy.setNumber).toBe(1);
      expect(legacy.players[0].setsWon).toBe(0);
    }
  });

  it('builds validatable Cricket scoreboard payloads and rejects malformed data', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const config = { mode: 'cricket' as const, variant: 'cutthroat' as const };
    let engine = createInitialCricketState([p1, p2], config);
    engine = applyCricketDart(engine, 20, 'T', true);

    const payload = buildCricketScoreboardState(engine, config);
    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('cricket');
    if (validated?.mode === 'cricket') {
      expect(validated.variantLabel).toBe('Cut-Throat');
      expect(validated.players[0].marks[20]).toBe(3);
    }

    // Cricket payload with Bot flag preserves isBot and live marks
    const bot = createCricketBotProfile(2.5);
    const botEngine = createInitialCricketState([p1, bot], { mode: 'cricket', variant: 'standard' });
    const botPayload = buildCricketScoreboardState(botEngine, { mode: 'cricket', variant: 'standard' });
    const validatedBot = validateScoreboardState(JSON.parse(JSON.stringify(botPayload)));
    if (validatedBot?.mode === 'cricket') {
      expect(validatedBot.players[1].isBot).toBe(true);
      expect(validatedBot.players[0].isBot).toBeFalsy();
    }

    expect(validateScoreboardState(null)).toBeNull();
    expect(validateScoreboardState({ mode: 'unknown' })).toBeNull();
    expect(validateScoreboardState({ mode: 'x01', players: [], currentPlayerIndex: 0 })).toBeNull();
    expect(
      validateScoreboardState({ mode: 'cricket', players: [{ id: 1, name: 'A', score: 0 }], currentPlayerIndex: 5 })
    ).toBeNull();
  });

  it("builds and validates Bob's 27 scoreboard payloads", () => {
    let engine = createInitialBobs27State({ continueBelowZero: false });
    engine = applyBobs27Hits(engine, 2); // D1: +4 -> 31

    const payload = buildBobs27ScoreboardState(engine);
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('bobs27');
    if (validated?.mode === 'bobs27') {
      expect(validated.score).toBe(31);
      expect(validated.roundNumber).toBe(2);
      expect(validated.targetLabel).toBe('D2');
      expect(validated.doubleValue).toBe(4);
      expect(validated.lastDelta).toBe(4);
      expect(validated.totalHits).toBe(2);
    }

    expect(validateScoreboardState({ mode: 'bobs27', score: 'bad' })).toBeNull();
  });

  it('builds and validates Around the Clock scoreboard payloads', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const config = { mode: 'atc' as const, variant: 'all' as const, fastTrack: true };
    let engine = createInitialAtcState([p1, p2], config);
    engine = applyAtcDart(engine, 1, 'D', true); // Fast-Track: target 1 -> 3

    const payload = buildAtcScoreboardState(engine);
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('atc');
    if (validated?.mode === 'atc') {
      expect(validated.variant).toBe('all');
      expect(validated.fastTrack).toBe(true);
      expect(validated.players[0].targetLabel).toBe('3');
      expect(validated.players[0].dartsThrown).toBe(1);
    }

    expect(validateScoreboardState({ mode: 'atc', players: [] })).toBeNull();
  });

  it('builds and validates Shanghai scoreboard payloads', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const config = { mode: 'shanghai' as const, range: 'classic' as const };
    let engine = createInitialShanghaiState([p1, p2], config);
    engine = applyShanghaiDart(engine, 1, 'D');
    engine = applyShanghaiDart(engine, 1, 'T');
    engine = applyShanghaiDart(engine, 1, 'S'); // SHANGHAI!

    const payload = buildShanghaiScoreboardState(engine);
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('shanghai');
    if (validated?.mode === 'shanghai') {
      expect(validated.winReason).toBe('shanghai');
      expect(validated.winnerName).toBe('Alice');
      expect(validated.players[0].score).toBe(6);
    }
  });

  it('builds and validates Killer scoreboard payloads', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');
    const config = { mode: 'killer' as const, maxLives: 3 as const, playerNumbers: [5, 10, 15] };
    let engine = createInitialKillerState([p1, p2, p3], config);
    engine = applyKillerDart(engine, 5, 'T'); // Alice becomes KILLER

    const payload = buildKillerScoreboardState(engine);
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('killer');
    if (validated?.mode === 'killer') {
      expect(validated.players[0].number).toBe(5);
      expect(validated.players[0].lives).toBe(3);
      expect(validated.players[0].isKiller).toBe(true);
      expect(validated.players[1].eliminated).toBe(false);
    }
  });

  it('builds and validates Halve-It scoreboard payloads', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    let engine = createInitialHalveItState([p1, p2], { mode: 'halveit' });
    engine = applyHalveItDart(engine, 20, 'S'); // 60

    const payload = buildHalveItScoreboardState(engine);
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('halveit');
    if (validated?.mode === 'halveit') {
      expect(validated.targetLabel).toBe('20');
      expect(validated.players[0].score).toBe(60);
    }
  });

  it('builds and validates Checkout-Trainer scoreboard payloads', () => {
    let engine = createInitialTrainerState({
      range: 'custom',
      customTarget: 40,
      dartsAllowed: 3,
      outMode: 'double',
      hintMode: 'always',
    });
    engine = applyTrainerDart(engine, 20, 'D'); // Checkout hit!

    const payload = buildCheckoutTrainerScoreboardState(engine, '');
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('checkout_trainer');
    if (validated?.mode === 'checkout_trainer') {
      expect(validated.status).toBe('hit');
      expect(validated.targetScore).toBe(40);
      expect(validated.remainingScore).toBe(0);
      expect(validated.hits).toBe(1);
      expect(validated.attempts).toBe(1);
      expect(validated.currentStreak).toBe(1);
    }

    expect(
      validateScoreboardState({ mode: 'checkout_trainer', targetScore: 'bad', remainingScore: 0 })
    ).toBeNull();
  });

  it('builds and validates JDC Challenge scoreboard payloads', () => {
    let engine = createInitialJdcState();
    engine = applyJdcDart(engine, 10, 'S');
    engine = applyJdcDart(engine, 10, 'D');
    engine = applyJdcDart(engine, 10, 'T'); // Shanghai on 10 -> 60 + 100 = 160

    const payload = buildJdcScoreboardState(engine);
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('jdc');
    if (validated?.mode === 'jdc') {
      expect(validated.phase).toBe(1);
      expect(validated.phase1Score).toBe(160);
      expect(validated.totalScore).toBe(160);
      expect(validated.totalDartsThrown).toBe(3);
      expect(validated.lastShanghai).toBe(true);
    }

    expect(validateScoreboardState({ mode: 'jdc', totalScore: 'bad' })).toBeNull();
  });

  it('builds and validates Custom Segment Practice scoreboard payloads', () => {
    let engine = createInitialCustomSegmentState({
      target: { number: 20, multiplier: 'T' },
      dartLimit: 30,
      countNeighborSingles: true,
    });
    engine = applyCustomSegmentDart(engine, 20, 'T'); // hit (+60)
    engine = applyCustomSegmentDart(engine, 20, 'S'); // neighbor
    engine = applyCustomSegmentDart(engine, 5, 'S'); // miss

    const payload = buildCustomSegmentScoreboardState(engine);
    expect(Object.prototype.hasOwnProperty.call(payload, 'history')).toBe(false);

    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('custom_segment');
    if (validated?.mode === 'custom_segment') {
      expect(validated.targetLabel).toBe('T20');
      expect(validated.dartLimit).toBe(30);
      expect(validated.dartsThrown).toBe(3);
      expect(validated.dartsRemaining).toBe(27);
      expect(validated.hits).toBe(1);
      expect(validated.neighbors).toBe(1);
      expect(validated.misses).toBe(1);
      expect(validated.totalScore).toBe(60);
      expect(validated.hitRate).toBe(33.3);
      expect(validated.countNeighborSingles).toBe(true);
      expect(validated.lastOutcome).toBe('miss');
    }

    expect(
      validateScoreboardState({ mode: 'custom_segment', targetLabel: 123, dartLimit: 'bad' })
    ).toBeNull();
  });

  it('builds and validates Tournament bracket scoreboard payloads', () => {
    const participants = [
      { id: 1, name: 'Alice' },
      { id: 2, name: 'Bob' },
      { id: 3, name: 'Charlie' },
      { id: 4, name: 'Dana' },
    ];
    let state = createTournamentState(
      'Friday Open',
      participants,
      { mode: 501, legsToWin: 2, outMode: 'double', inMode: 'straight' },
      () => 0.25
    )!;
    const sf1 = state.rounds[0].matches[0];
    state = recordTournamentMatchWinner(state, sf1.id, sf1.player1!.id, '2–1');

    const payload = buildTournamentScoreboardState(state);
    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('tournament');
    if (validated?.mode === 'tournament') {
      expect(validated.name).toBe('Friday Open');
      expect(validated.bracketSize).toBe(4);
      expect(validated.rounds).toHaveLength(2);
      expect(validated.rounds[0].matches[0].scoreLabel).toBe('2–1');
    }

    expect(validateScoreboardState({ mode: 'tournament', name: 42 })).toBeNull();
  });

  it('syncs extended tournament metadata, 3rd place match, podium, and cricket tournament context', () => {
    const participants = [
      { id: 1, name: 'Alice', average: 70 },
      { id: 2, name: 'Bob', average: 60 },
      { id: 3, name: 'Charlie', average: 50 },
      { id: 4, name: 'Dana', average: 40 },
    ];
    let state = createTournamentState(
      'Pro Cup',
      participants,
      {
        mode: 501,
        discipline: 'x01',
        legsToWin: 2,
        setsToWin: 1,
        outMode: 'double',
        inMode: 'straight',
        useCustomFinalDistance: true,
        finalSetsToWin: 2,
        finalLegsToWin: 2,
        seedingMode: 'average',
        thirdPlaceMatch: true,
      }
    )!;
    state = recordTournamentMatchWinner(state, state.rounds[0].matches[0].id, 1, '2–0');
    state = recordTournamentMatchWinner(state, state.rounds[0].matches[1].id, 2, '2–1');
    state = recordTournamentMatchWinner(state, state.thirdPlaceMatch!.id, 3, '1–0');
    state = recordTournamentMatchWinner(state, state.rounds[1].matches[0].id, 1, '2–1');

    const payload = buildTournamentScoreboardState(state);
    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('tournament');
    if (validated?.mode === 'tournament') {
      expect(validated.discipline).toBe('x01');
      expect(validated.seedingMode).toBe('average');
      expect(validated.thirdPlaceMatch?.winnerName).toBe('Charlie');
      expect(validated.podium?.firstName).toBe('Alice');
      expect(validated.podium?.secondName).toBe('Bob');
      expect(validated.podium?.thirdName).toBe('Charlie');
      expect(validated.rounds[0].matches[0].player1Seed).toBe(1);
    }

    // Cricket scoreboard with tournamentContext
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const cricketCfg = { mode: 'cricket' as const, variant: 'standard' as const };
    const cricketEngine = createInitialCricketState([p1, p2], cricketCfg);
    const cricketPayload = buildCricketScoreboardState(cricketEngine, cricketCfg, {
      tournamentName: 'Pro Cricket Open',
      roundLabel: 'Final',
      distanceLabel: 'Bo5 Legs',
    });
    const validatedCricket = validateScoreboardState(JSON.parse(JSON.stringify(cricketPayload)));
    expect(validatedCricket?.mode).toBe('cricket');
    if (validatedCricket?.mode === 'cricket') {
      expect(validatedCricket.tournamentContext?.tournamentName).toBe('Pro Cricket Open');
      expect(validatedCricket.tournamentContext?.roundLabel).toBe('Final');
      expect(validatedCricket.tournamentContext?.distanceLabel).toBe('Bo5 Legs');
    }
  });

  it('builds and validates Round-Robin League scoreboard payloads', () => {
    const players = [
      { id: 1, name: 'Alice' },
      { id: 2, name: 'Bob' },
      { id: 3, name: 'Charlie' },
    ];
    let state = createLeagueState('Spring League', players, {
      mode: 501,
      legsToWin: 2,
      outMode: 'double',
      inMode: 'straight',
      doubleRoundRobin: false,
    })!;
    const m0 = state.matches[0];
    state = recordLeagueMatchResult(state, m0.id, m0.player1.id, 2, 0);

    const payload = buildLeagueScoreboardState(state);
    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('league');
    if (validated?.mode === 'league') {
      expect(validated.name).toBe('Spring League');
      expect(validated.completed).toBe(false);
      expect(validated.standings).toHaveLength(3);
      expect(validated.standings[0].name).toBe(m0.player1.name);
      expect(validated.standings[0].points).toBe(2);
      expect(validated.standings[0].legDiff).toBe(2);
    }

    expect(validateScoreboardState({ mode: 'league', name: 'X', standings: [] })).toBeNull();
  });

  it('validates extended League scoreboard payloads up to 16 players with metadata', () => {
    const players = Array.from({ length: 12 }, (_, i) => ({
      id: i + 1,
      name: `Player ${i + 1}`,
    }));
    const state = createLeagueState('Pro League', players, {
      mode: 501,
      legsToWin: 2,
      setsToWin: 2,
      outMode: 'double',
      inMode: 'straight',
      doubleRoundRobin: true,
    })!;
    const payload = buildLeagueScoreboardState(state);
    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('league');
    if (validated?.mode === 'league') {
      expect(validated.standings).toHaveLength(12);
      expect(validated.doubleRoundRobin).toBe(true);
      expect(validated.totalRounds).toBe(22);
      expect(validated.formatLabel).toContain('501');
    }
  });

  it('computes Next Up for K.O. tournaments prioritizing semifinals -> 3rd place -> final -> null', () => {
    let state = createTournamentState(
      'Broadcast Open',
      [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
        { id: 3, name: 'Cara' },
        { id: 4, name: 'Dan' },
      ],
      {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        seedingMode: 'manual',
        thirdPlaceMatch: true,
        useCustomFinalDistance: true,
        finalLegsToWin: 3,
      }
    )!;

    // 1. Semifinal 1 is Next Up
    const next1 = getNextTournamentMatchForBroadcast(state);
    expect(next1?.id).toBe(state.rounds[0].matches[0].id);
    expect(next1?.roundLabelKey).toBe('tournament.semiFinal');
    expect(next1?.player1Seed).toBe(1);
    expect(next1?.player2Seed).toBe(4);
    expect(next1?.distanceLabel).toBe('Bo3 Legs');

    // Finish both semifinals -> 3rd Place Match is prioritized BEFORE Final!
    state = recordTournamentMatchWinner(state, state.rounds[0].matches[0].id, 1, '2–0');
    state = recordTournamentMatchWinner(state, state.rounds[0].matches[1].id, 2, '2–1');
    const next3rd = getNextTournamentMatchForBroadcast(state);
    expect(next3rd?.id).toBe(state.thirdPlaceMatch!.id);
    expect(next3rd?.roundLabelKey).toBe('tournament.thirdPlace');
    expect(next3rd?.distanceLabel).toBe('Bo5 Legs');

    // Finish 3rd Place Match -> Final is Next Up!
    state = recordTournamentMatchWinner(state, state.thirdPlaceMatch!.id, 3, '3–1');
    const nextFinal = getNextTournamentMatchForBroadcast(state);
    expect(nextFinal?.id).toBe(state.rounds[1].matches[0].id);
    expect(nextFinal?.roundLabelKey).toBe('tournament.final');
    expect(nextFinal?.distanceLabel).toBe('Bo5 Legs');

    // Validate payload carries nextUp cleanly
    const payload = buildTournamentScoreboardState(state);
    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('tournament');
    if (validated?.mode === 'tournament') {
      expect(validated.completed).toBe(false);
      expect(validated.nextUp?.roundLabelKey).toBe('tournament.final');
      expect(validated.nextUp?.distanceLabel).toBe('Bo5 Legs');
    }

    // Finish Final -> completed = true, nextUp = null
    state = recordTournamentMatchWinner(state, state.rounds[1].matches[0].id, 1, '3–2');
    expect(getNextTournamentMatchForBroadcast(state)).toBeNull();
    const donePayload = buildTournamentScoreboardState(state);
    const validatedDone = validateScoreboardState(JSON.parse(JSON.stringify(donePayload)));
    if (validatedDone?.mode === 'tournament') {
      expect(validatedDone.completed).toBe(true);
      expect(validatedDone.nextUp).toBeNull();
    }
  });

  it('computes Next Up for leagues skipping completed matches and byes', () => {
    let state = createLeagueState(
      'Broadcast League',
      [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
        { id: 3, name: 'Cara' },
        { id: 4, name: 'Dan' },
        { id: 5, name: 'Eve' },
      ],
      {
        mode: 501,
        legsToWin: 3,
        outMode: 'double',
        inMode: 'straight',
        doubleRoundRobin: true,
      }
    )!;

    const firstMatch = state.matches[0];
    const next0 = getNextLeagueMatchForBroadcast(state);
    expect(next0?.id).toBe(firstMatch.id);
    expect(next0?.roundNumber).toBe(firstMatch.roundNumber);
    expect(next0?.isReturnLeg).toBe(false);
    expect(next0?.distanceLabel).toBe('Bo5 Legs');

    // Record first match -> Next Up advances to second match (never a Bye!)
    state = recordLeagueMatchResult(state, firstMatch.id, firstMatch.player1.id, 3, 1);
    const next1 = getNextLeagueMatchForBroadcast(state);
    expect(next1?.id).toBe(state.matches[1].id);
    expect(next1?.player1Name).not.toBe(next1?.player2Name);

    // Validate payload round-trip
    const payload = buildLeagueScoreboardState(state);
    const validated = validateScoreboardState(JSON.parse(JSON.stringify(payload)));
    expect(validated?.mode).toBe('league');
    if (validated?.mode === 'league') {
      expect(validated.nextUp?.id).toBe(state.matches[1].id);
      expect(validated.nextUp?.distanceLabel).toBe('Bo5 Legs');
    }

    // Complete all matches -> nextUp becomes null
    for (const m of state.matches) {
      if (m.winnerId === null) {
        state = recordLeagueMatchResult(state, m.id, m.player1.id, 3, 0);
      }
    }
    expect(getNextLeagueMatchForBroadcast(state)).toBeNull();
  });
});
