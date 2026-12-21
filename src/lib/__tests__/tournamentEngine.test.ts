import { describe, expect, it } from 'vitest';
import {
  TOURNAMENT_NAME_MAX_LENGTH,
  TournamentConfig,
  TournamentParticipant,
  buildTournamentMatchConfig,
  createTournamentState,
  findTournamentMatch,
  generateSeedOrder,
  getMatchStatus,
  getNextPowerOfTwo,
  getRoundLabelKey,
  getTournamentChampion,
  getTournamentMatchDistance,
  getTournamentPodium,
  recordTournamentMatchWinner,
  sanitizeTournamentName,
  sanitizeTournamentState,
  sortParticipantsByAverage,
} from '../tournamentEngine';

const makeParticipants = (count: number): TournamentParticipant[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Player ${i + 1}`,
    isGuest: i >= 2,
  }));

const defaultConfig: TournamentConfig = {
  mode: 501,
  legsToWin: 2,
  outMode: 'double',
  inMode: 'straight',
};

const fixedRng = () => 0.42;

describe('tournamentEngine', () => {
  it('sanitizes tournament names and enforces max length', () => {
    expect(sanitizeTournamentName('  Friday   Open  ')).toBe('Friday Open');
    const long = 'A'.repeat(TOURNAMENT_NAME_MAX_LENGTH + 20);
    expect(sanitizeTournamentName(long)).toHaveLength(TOURNAMENT_NAME_MAX_LENGTH);
    expect(sanitizeTournamentName('   ')).toBe('');
  });

  it('rejects participant counts outside 4..16', () => {
    expect(createTournamentState('Too Small', makeParticipants(3), defaultConfig, fixedRng)).toBeNull();
    expect(createTournamentState('Too Big', makeParticipants(17), defaultConfig, fixedRng)).toBeNull();
  });

  it('computes bracket sizes and round label keys correctly', () => {
    expect(getNextPowerOfTwo(4)).toBe(4);
    expect(getNextPowerOfTwo(5)).toBe(8);
    expect(getNextPowerOfTwo(6)).toBe(8);
    expect(getNextPowerOfTwo(8)).toBe(8);
    expect(getNextPowerOfTwo(9)).toBe(16);
    expect(getNextPowerOfTwo(12)).toBe(16);
    expect(getNextPowerOfTwo(16)).toBe(16);

    expect(getRoundLabelKey(0, 4)).toBe('tournament.roundOf16');
    expect(getRoundLabelKey(1, 4)).toBe('tournament.quarterFinal');
    expect(getRoundLabelKey(2, 4)).toBe('tournament.semiFinal');
    expect(getRoundLabelKey(3, 4)).toBe('tournament.final');
    expect(getRoundLabelKey(0, 2)).toBe('tournament.semiFinal');
    expect(getRoundLabelKey(1, 2)).toBe('tournament.final');
  });

  it('generates clean brackets with fair bye distribution for 4, 6, 8, 12, and 16 players', () => {
    const cases: Array<{ players: number; bracket: number; rounds: number; byes: number }> = [
      { players: 4, bracket: 4, rounds: 2, byes: 0 },
      { players: 6, bracket: 8, rounds: 3, byes: 2 },
      { players: 8, bracket: 8, rounds: 3, byes: 0 },
      { players: 12, bracket: 16, rounds: 4, byes: 4 },
      { players: 16, bracket: 16, rounds: 4, byes: 0 },
    ];

    for (const c of cases) {
      const state = createTournamentState(
        `Cup ${c.players}`,
        makeParticipants(c.players),
        defaultConfig,
        fixedRng
      );
      expect(state).not.toBeNull();
      if (!state) continue;

      expect(state.bracketSize).toBe(c.bracket);
      expect(state.rounds).toHaveLength(c.rounds);
      expect(state.rounds[0].matches).toHaveLength(c.bracket / 2);

      const round0Byes = state.rounds[0].matches.filter((m) => m.isBye);
      expect(round0Byes).toHaveLength(c.byes);

      // Every bye match must have exactly one real player and already have a winnerId
      for (const bye of round0Byes) {
        const hasOne = (bye.player1 !== null) !== (bye.player2 !== null);
        expect(hasOne).toBe(true);
        expect(bye.winnerId).not.toBeNull();
        expect(getMatchStatus(bye)).toBe('bye');
      }

      // Count unique players placed in round 0
      const placedIds = state.rounds[0].matches.flatMap((m) =>
        [m.player1?.id, m.player2?.id].filter((id): id is number => id !== undefined)
      );
      expect(placedIds).toHaveLength(c.players);
      expect(new Set(placedIds).size).toBe(c.players);

      // All bye winners must already be promoted into round 1
      if (c.byes > 0) {
        const round1Ids = state.rounds[1].matches.flatMap((m) =>
          [m.player1?.id, m.player2?.id].filter((id): id is number => id !== undefined)
        );
        expect(round1Ids).toHaveLength(c.byes);
      }
    }
  });

  it('advances match winners automatically and crowns the champion', () => {
    let state = createTournamentState('Mini Cup', makeParticipants(4), defaultConfig, fixedRng);
    expect(state).not.toBeNull();
    if (!state) return;

    const sf1 = state.rounds[0].matches[0];
    const sf2 = state.rounds[0].matches[1];
    expect(getMatchStatus(sf1)).toBe('ready');
    expect(getMatchStatus(sf2)).toBe('ready');

    const w1 = sf1.player1!.id;
    const w2 = sf2.player2!.id;
    state = recordTournamentMatchWinner(state, sf1.id, w1, '2–0');
    state = recordTournamentMatchWinner(state, sf2.id, w2, '2–1');

    const finalMatch = state.rounds[1].matches[0];
    expect(finalMatch.player1?.id).toBe(w1);
    expect(finalMatch.player2?.id).toBe(w2);
    expect(getMatchStatus(finalMatch)).toBe('ready');

    state = recordTournamentMatchWinner(state, finalMatch.id, w2, '2–1');
    expect(state.championId).toBe(w2);
    expect(getTournamentChampion(state)?.id).toBe(w2);
    expect(getMatchStatus(state.rounds[1].matches[0])).toBe('finished');
  });

  it('handles winner promotion correctly in a 6-player tournament with byes', () => {
    let state = createTournamentState('Six Cup', makeParticipants(6), defaultConfig, fixedRng);
    expect(state).not.toBeNull();
    if (!state) return;

    const openR1 = state.rounds[0].matches.filter((m) => getMatchStatus(m) === 'ready');
    expect(openR1).toHaveLength(2);

    for (const m of openR1) {
      state = recordTournamentMatchWinner(state, m.id, m.player1!.id, '2–0');
    }

    // Both semifinals should now be completely filled & ready
    const semis = state.rounds[1].matches;
    expect(semis).toHaveLength(2);
    expect(getMatchStatus(semis[0])).toBe('ready');
    expect(getMatchStatus(semis[1])).toBe('ready');
  });

  it('round-trips safely through sanitizeTournamentState and rejects corrupt payloads', () => {
    const state = createTournamentState('Persist Cup', makeParticipants(6), defaultConfig, fixedRng);
    expect(state).not.toBeNull();
    if (!state) return;

    const sanitized = sanitizeTournamentState(JSON.parse(JSON.stringify(state)));
    expect(sanitized).not.toBeNull();
    expect(sanitized?.name).toBe('Persist Cup');
    expect(sanitized?.bracketSize).toBe(8);
    expect(sanitized?.participants).toHaveLength(6);
    expect(sanitized?.rounds).toHaveLength(3);

    expect(sanitizeTournamentState(null)).toBeNull();
    expect(sanitizeTournamentState({ id: 'bad', rounds: [] })).toBeNull();
    expect(sanitizeTournamentState({ ...state, bracketSize: 12 })).toBeNull();
  });

  it('generates classic seeding order and assigns byes to top seeds for 4, 5, 6, 8, and 12 participants', () => {
    expect(generateSeedOrder(4)).toEqual([1, 4, 2, 3]);
    expect(generateSeedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
    expect(generateSeedOrder(16)).toEqual([1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11]);

    // 8 players manual seeding: 1 vs 8, 4 vs 5, 2 vs 7, 3 vs 6
    const p8 = makeParticipants(8);
    const s8 = createTournamentState('Seeded 8', p8, { ...defaultConfig, seedingMode: 'manual' })!;
    expect(s8.rounds[0].matches.map((m) => [m.player1?.seed, m.player2?.seed])).toEqual([
      [1, 8],
      [4, 5],
      [2, 7],
      [3, 6],
    ]);

    // Check bye assignment to top seeds for 5, 6, and 12 participants
    for (const [count, expectedByes] of [
      [4, 0],
      [5, 3],
      [6, 2],
      [8, 0],
      [12, 4],
    ] as const) {
      const state = createTournamentState(
        `Seeded ${count}`,
        makeParticipants(count),
        { ...defaultConfig, seedingMode: 'manual' }
      )!;
      const byes = state.rounds[0].matches.filter((m) => m.isBye);
      expect(byes).toHaveLength(expectedByes);

      // Top seeds 1..expectedByes must be the ones receiving byes
      const byeSeeds = byes.map((m) => m.player1?.seed).sort((a, b) => (a ?? 0) - (b ?? 0));
      expect(byeSeeds).toEqual(Array.from({ length: expectedByes }, (_, i) => i + 1));

      // No early top-seed clash (#1 and #2 in opposite bracket halves)
      const half = state.rounds[0].matches.length / 2;
      const topHalfIds = new Set(
        state.rounds[0].matches
          .slice(0, half)
          .flatMap((m) => [m.player1?.id, m.player2?.id].filter((id): id is number => id !== undefined))
      );
      expect(topHalfIds.has(1)).toBe(true);
      expect(topHalfIds.has(2)).toBe(false);
    }
  });

  it('auto-seeds participants by average descending', () => {
    const players: TournamentParticipant[] = [
      { id: 10, name: 'Low', average: 42.5 },
      { id: 20, name: 'Best', average: 78.2 },
      { id: 30, name: 'Mid', average: 55.0 },
      { id: 40, name: 'High', average: 68.4 },
    ];
    const sorted = sortParticipantsByAverage(players);
    expect(sorted.map((p) => p.id)).toEqual([20, 40, 30, 10]);

    const state = createTournamentState('Avg Cup', players, {
      ...defaultConfig,
      seedingMode: 'average',
    })!;
    expect(state.rounds[0].matches[0].player1?.id).toBe(20); // #1
    expect(state.rounds[0].matches[0].player2?.id).toBe(10); // #4
    expect(state.rounds[0].matches[1].player1?.id).toBe(40); // #2
    expect(state.rounds[0].matches[1].player2?.id).toBe(30); // #3
  });

  it('populates Final and 3rd Place Match from semifinals and computes podium (1st/2nd/3rd)', () => {
    let state = createTournamentState('Podium Cup', makeParticipants(4), {
      ...defaultConfig,
      seedingMode: 'manual',
      thirdPlaceMatch: true,
    })!;

    expect(state.thirdPlaceMatch).not.toBeNull();
    expect(state.thirdPlaceMatch?.isThirdPlace).toBe(true);
    expect(findTournamentMatch(state, state.thirdPlaceMatch!.id)).not.toBeNull();

    const sf1 = state.rounds[0].matches[0]; // #1 vs #4
    const sf2 = state.rounds[0].matches[1]; // #2 vs #3
    state = recordTournamentMatchWinner(state, sf1.id, sf1.player1!.id, '2–0'); // #1 wins, #4 loses
    state = recordTournamentMatchWinner(state, sf2.id, sf2.player2!.id, '2–1'); // #3 wins, #2 loses

    const finalMatch = state.rounds[1].matches[0];
    expect(finalMatch.player1?.id).toBe(1);
    expect(finalMatch.player2?.id).toBe(3);
    expect(getMatchStatus(finalMatch)).toBe('ready');

    const thirdMatch = state.thirdPlaceMatch!;
    expect(thirdMatch.player1?.id).toBe(4);
    expect(thirdMatch.player2?.id).toBe(2);
    expect(getMatchStatus(thirdMatch)).toBe('ready');

    // Play 3rd place match first
    state = recordTournamentMatchWinner(state, thirdMatch.id, 2, '3–1');
    expect(state.thirdPlaceMatch?.winnerId).toBe(2);
    expect(state.championId).toBeNull();

    // Play Final
    state = recordTournamentMatchWinner(state, finalMatch.id, 1, '3–2');
    const podium = getTournamentPodium(state);
    expect(podium.first?.id).toBe(1);
    expect(podium.second?.id).toBe(3);
    expect(podium.third?.id).toBe(2);

    // Persists cleanly through sanitizeTournamentState
    const reloaded = sanitizeTournamentState(JSON.parse(JSON.stringify(state)));
    expect(reloaded?.thirdPlaceMatch?.winnerId).toBe(2);
    expect(getTournamentPodium(reloaded!).third?.id).toBe(2);
  });

  it('applies custom distance (Sets & Legs) only to Final and 3rd Place Match', () => {
    const state = createTournamentState('Sets Cup', makeParticipants(4), {
      mode: 501,
      discipline: 'x01',
      legsToWin: 2,
      setsToWin: 1,
      outMode: 'master',
      inMode: 'straight',
      useCustomFinalDistance: true,
      finalSetsToWin: 3,
      finalLegsToWin: 2,
      thirdPlaceMatch: true,
    })!;

    const sf = state.rounds[0].matches[0];
    const finalMatch = state.rounds[1].matches[0];
    const thirdMatch = state.thirdPlaceMatch!;

    expect(getTournamentMatchDistance(state, sf)).toEqual({ legsToWin: 2, setsToWin: 1 });
    expect(getTournamentMatchDistance(state, finalMatch)).toEqual({ legsToWin: 2, setsToWin: 3 });
    expect(getTournamentMatchDistance(state, thirdMatch)).toEqual({ legsToWin: 2, setsToWin: 3 });

    const finalGameCfg = buildTournamentMatchConfig(state, finalMatch);
    expect(finalGameCfg.mode).toBe(501);
    if (typeof finalGameCfg.mode === 'number') {
      expect(finalGameCfg.setsToWin).toBe(3);
      expect(finalGameCfg.legsToWin).toBe(2);
      expect(finalGameCfg.outMode).toBe('master');
    }
  });

  it('supports Cricket discipline and 2v2 Teams in knockout tournaments', () => {
    const teams: TournamentParticipant[] = [
      {
        id: 1,
        name: 'Team Alpha',
        average: 62.5,
        members: [
          { id: 101, name: 'Alice' },
          { id: 102, name: 'Alex' },
        ],
      },
      {
        id: 2,
        name: 'Team Bravo',
        average: 58.0,
        members: [
          { id: 201, name: 'Bob' },
          { id: 202, name: 'Ben' },
        ],
      },
      {
        id: 3,
        name: 'Team Charlie',
        average: 54.0,
        members: [
          { id: 301, name: 'Cara' },
          { id: 302, name: 'Chris' },
        ],
      },
      {
        id: 4,
        name: 'Team Delta',
        average: 49.0,
        members: [
          { id: 401, name: 'Dana' },
          { id: 402, name: 'Dan', isBot: true },
        ],
      },
    ];

    const state = createTournamentState('2v2 Cricket Cup', teams, {
      mode: 501,
      discipline: 'cricket',
      cricketVariant: 'cutthroat',
      teamMode: true,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
      seedingMode: 'average',
      thirdPlaceMatch: true,
    })!;

    expect(state.config.discipline).toBe('cricket');
    expect(state.config.cricketVariant).toBe('cutthroat');
    expect(state.config.teamMode).toBe(true);

    const sf1 = state.rounds[0].matches[0];
    const matchCfg = buildTournamentMatchConfig(state, sf1);
    expect(matchCfg.mode).toBe('cricket');
    if (matchCfg.mode === 'cricket') {
      expect(matchCfg.variant).toBe('cutthroat');
      expect(matchCfg.teamMode).toBe(true);
      expect(matchCfg.teamNames).toEqual([sf1.player1!.name, sf1.player2!.name]);
    }

    const reloaded = sanitizeTournamentState(JSON.parse(JSON.stringify(state)));
    expect(reloaded?.config.discipline).toBe('cricket');
    expect(reloaded?.config.teamMode).toBe(true);
    expect(reloaded?.participants[0].members).toHaveLength(2);
  });
});
