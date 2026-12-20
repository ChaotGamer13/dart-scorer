import { describe, expect, it } from 'vitest';
import {
  LEAGUE_MAX_PLAYERS,
  LEAGUE_MIN_PLAYERS,
  LeagueConfig,
  createLeagueState,
  getLeagueStandings,
  isLeagueCompleted,
  recordLeagueMatchResult,
  sanitizeLeagueState,
} from '../leagueEngine';
import { TournamentParticipant } from '../tournamentEngine';

const makePlayers = (count: number): TournamentParticipant[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Player ${i + 1}`,
    isGuest: i >= 2,
  }));

const baseConfig: LeagueConfig = {
  mode: 501,
  legsToWin: 2,
  outMode: 'double',
  inMode: 'straight',
  doubleRoundRobin: false,
};

describe('leagueEngine', () => {
  it('rejects participant counts outside 3..6', () => {
    expect(createLeagueState('Too Small', makePlayers(LEAGUE_MIN_PLAYERS - 1), baseConfig)).toBeNull();
    expect(createLeagueState('Too Big', makePlayers(LEAGUE_MAX_PLAYERS + 1), baseConfig)).toBeNull();
  });

  it('generates correct single and double round-robin schedules for 3, 4, 5, and 6 players', () => {
    const cases: Array<{ players: number; singleMatches: number; doubleMatches: number }> = [
      { players: 3, singleMatches: 3, doubleMatches: 6 },
      { players: 4, singleMatches: 6, doubleMatches: 12 },
      { players: 5, singleMatches: 10, doubleMatches: 20 },
      { players: 6, singleMatches: 15, doubleMatches: 30 },
    ];

    for (const c of cases) {
      const single = createLeagueState(`Single ${c.players}`, makePlayers(c.players), {
        ...baseConfig,
        doubleRoundRobin: false,
      });
      expect(single).not.toBeNull();
      expect(single!.matches).toHaveLength(c.singleMatches);

      // Verify every unique pair appears exactly once in single round-robin
      const seenPairs = new Set<string>();
      for (const m of single!.matches) {
        const key = [m.player1.id, m.player2.id].sort((a, b) => a - b).join('-');
        expect(seenPairs.has(key)).toBe(false);
        expect(m.player1.id).not.toBe(m.player2.id);
        seenPairs.add(key);
      }

      const dbl = createLeagueState(`Double ${c.players}`, makePlayers(c.players), {
        ...baseConfig,
        doubleRoundRobin: true,
      });
      expect(dbl).not.toBeNull();
      expect(dbl!.matches).toHaveLength(c.doubleMatches);

      // Each pair appears exactly twice in double round-robin (home & away)
      const directedPairs = new Set<string>();
      for (const m of dbl!.matches) {
        const dirKey = `${m.player1.id}->${m.player2.id}`;
        expect(directedPairs.has(dirKey)).toBe(false);
        directedPairs.add(dirKey);
      }
    }
  });

  it('sorts standings by points, leg difference, then legs won (tie-breakers)', () => {
    const players = makePlayers(3);
    let state = createLeagueState('Tiebreak League', players, baseConfig)!;

    // P1 beats P2 2-0 (+2 diff, 2 pts)
    // P2 beats P3 2-0 (+2/-2)
    // P3 beats P1 2-1 (+1/-1)
    // Result: all 3 players have 2 pts (1 win, 1 loss):
    //   P1: legs 3-2 (+1)
    //   P2: legs 2-2 (0)
    //   P3: legs 2-3 (-1)
    const findMatch = (a: number, b: number) =>
      state.matches.find(
        (m) =>
          (m.player1.id === a && m.player2.id === b) ||
          (m.player1.id === b && m.player2.id === a)
      )!;

    const m12 = findMatch(1, 2);
    state = recordLeagueMatchResult(state, m12.id, 1, 2, 0);

    const m23 = findMatch(2, 3);
    state = recordLeagueMatchResult(state, m23.id, 2, 2, 0);

    const m31 = findMatch(3, 1);
    state = recordLeagueMatchResult(state, m31.id, 3, 2, 1);

    expect(isLeagueCompleted(state)).toBe(true);

    const standings = getLeagueStandings(state);
    expect(standings.map((s) => s.player.id)).toEqual([1, 2, 3]);
    expect(standings[0].points).toBe(2);
    expect(standings[0].legDiff).toBe(1);
    expect(standings[1].legDiff).toBe(0);
    expect(standings[2].legDiff).toBe(-1);
  });

  it('uses legs won as tie-breaker when points and leg difference are identical', () => {
    const players = makePlayers(4);
    let state = createLeagueState('Legs Won Tiebreak', players, baseConfig)!;

    const findMatch = (a: number, b: number) =>
      state.matches.find(
        (m) =>
          (m.player1.id === a && m.player2.id === b) ||
          (m.player1.id === b && m.player2.id === a)
      )!;

    // P1 beats P3 2-1 (+1 diff, 2 legs won)
    // P2 beats P4 3-2 (+1 diff, 3 legs won) -> P2 must rank above P1!
    state = recordLeagueMatchResult(state, findMatch(1, 3).id, 1, 2, 1);
    state = recordLeagueMatchResult(state, findMatch(2, 4).id, 2, 3, 2);

    const standings = getLeagueStandings(state);
    expect(standings[0].player.id).toBe(2);
    expect(standings[1].player.id).toBe(1);
    expect(standings[0].points).toBe(2);
    expect(standings[1].points).toBe(2);
    expect(standings[0].legDiff).toBe(1);
    expect(standings[1].legDiff).toBe(1);
    expect(standings[0].legsWon).toBe(3);
    expect(standings[1].legsWon).toBe(2);
  });

  it('round-trips safely through sanitizeLeagueState and rejects invalid payloads', () => {
    const state = createLeagueState('Persist League', makePlayers(4), {
      ...baseConfig,
      doubleRoundRobin: true,
    })!;
    const m0 = state.matches[0];
    const updated = recordLeagueMatchResult(state, m0.id, m0.player1.id, 2, 1);

    const sanitized = sanitizeLeagueState(JSON.parse(JSON.stringify(updated)));
    expect(sanitized).not.toBeNull();
    expect(sanitized?.name).toBe('Persist League');
    expect(sanitized?.config.doubleRoundRobin).toBe(true);
    expect(sanitized?.matches).toHaveLength(12);
    expect(sanitized?.matches[0].winnerId).toBe(m0.player1.id);
    expect(sanitized?.matches[0].player1Legs).toBe(2);
    expect(sanitized?.matches[0].player2Legs).toBe(1);

    expect(sanitizeLeagueState(null)).toBeNull();
    expect(sanitizeLeagueState({ id: 'bad', matches: [] })).toBeNull();
  });
});
