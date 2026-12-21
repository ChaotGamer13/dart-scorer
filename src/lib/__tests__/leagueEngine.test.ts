import { describe, expect, it } from 'vitest';
import {
  LEAGUE_MAX_PLAYERS,
  LEAGUE_MIN_PLAYERS,
  LeagueConfig,
  createLeagueState,
  getLeagueStandings,
  getLeagueTotalRounds,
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

const findMatch = (
  state: ReturnType<typeof createLeagueState>,
  a: number,
  b: number,
  isReturnLeg = false
) =>
  state!.matches.find(
    (m) =>
      m.isReturnLeg === isReturnLeg &&
      ((m.player1.id === a && m.player2.id === b) ||
        (m.player1.id === b && m.player2.id === a))
  )!;

describe('leagueEngine', () => {
  it('rejects participant counts outside 3..16', () => {
    expect(LEAGUE_MIN_PLAYERS).toBe(3);
    expect(LEAGUE_MAX_PLAYERS).toBe(16);
    expect(createLeagueState('Too Small', makePlayers(LEAGUE_MIN_PLAYERS - 1), baseConfig)).toBeNull();
    expect(createLeagueState('Too Big', makePlayers(LEAGUE_MAX_PLAYERS + 1), baseConfig)).toBeNull();
  });

  it('generates correct Circle-Method schedules and round counts for even (4, 8, 16) and odd (3, 5, 7) fields', () => {
    const cases: Array<{
      players: number;
      singleRounds: number;
      singleMatches: number;
      doubleMatches: number;
      byesPerLeg: number;
    }> = [
      { players: 3, singleRounds: 3, singleMatches: 3, doubleMatches: 6, byesPerLeg: 3 },
      { players: 4, singleRounds: 3, singleMatches: 6, doubleMatches: 12, byesPerLeg: 0 },
      { players: 5, singleRounds: 5, singleMatches: 10, doubleMatches: 20, byesPerLeg: 5 },
      { players: 7, singleRounds: 7, singleMatches: 21, doubleMatches: 42, byesPerLeg: 7 },
      { players: 8, singleRounds: 7, singleMatches: 28, doubleMatches: 56, byesPerLeg: 0 },
      { players: 16, singleRounds: 15, singleMatches: 120, doubleMatches: 240, byesPerLeg: 0 },
    ];

    for (const c of cases) {
      const single = createLeagueState(`Single ${c.players}`, makePlayers(c.players), {
        ...baseConfig,
        doubleRoundRobin: false,
      })!;
      expect(single).not.toBeNull();
      expect(getLeagueTotalRounds(single)).toBe(c.singleRounds);
      expect(single.matches).toHaveLength(c.singleMatches);
      expect(single.byes ?? []).toHaveLength(c.byesPerLeg);

      // Every unique pair appears exactly once in single round-robin; no self-match
      const seenPairs = new Set<string>();
      for (const m of single.matches) {
        expect(m.player1.id).not.toBe(m.player2.id);
        const key = [m.player1.id, m.player2.id].sort((a, b) => a - b).join('-');
        expect(seenPairs.has(key)).toBe(false);
        seenPairs.add(key);
      }

      // Odd player count: every player has EXACTLY 1 bye in the first leg, max 1 per round
      if (c.players % 2 === 1) {
        const byeCounts = new Map<number, number>();
        const roundByes = new Map<number, number>();
        for (const b of single.byes ?? []) {
          byeCounts.set(b.player.id, (byeCounts.get(b.player.id) ?? 0) + 1);
          roundByes.set(b.roundNumber, (roundByes.get(b.roundNumber) ?? 0) + 1);
        }
        expect(byeCounts.size).toBe(c.players);
        for (const count of byeCounts.values()) {
          expect(count).toBe(1);
        }
        for (const count of roundByes.values()) {
          expect(count).toBe(1);
        }
      }

      // Double round-robin reverses home/away for every match and doubles rounds/byes
      const dbl = createLeagueState(`Double ${c.players}`, makePlayers(c.players), {
        ...baseConfig,
        doubleRoundRobin: true,
      })!;
      expect(getLeagueTotalRounds(dbl)).toBe(c.singleRounds * 2);
      expect(dbl.matches).toHaveLength(c.doubleMatches);
      expect(dbl.byes ?? []).toHaveLength(c.byesPerLeg * 2);

      const directedPairs = new Set<string>();
      for (const m of dbl.matches) {
        const dirKey = `${m.player1.id}->${m.player2.id}`;
        expect(directedPairs.has(dirKey)).toBe(false);
        directedPairs.add(dirKey);
      }
    }
  });

  it('does not count byes toward points, played games, or leg difference', () => {
    const state = createLeagueState('Odd League', makePlayers(5), baseConfig)!;
    const standings = getLeagueStandings(state);
    expect(standings).toHaveLength(5);
    for (const row of standings) {
      expect(row.played).toBe(0);
      expect(row.wins).toBe(0);
      expect(row.losses).toBe(0);
      expect(row.points).toBe(0);
      expect(row.legDiff).toBe(0);
    }
  });

  it('sorts standings by points, leg difference, then legs won', () => {
    const players = makePlayers(3);
    let state = createLeagueState('Tiebreak League', players, baseConfig)!;

    state = recordLeagueMatchResult(state, findMatch(state, 1, 2).id, 1, 2, 0);
    state = recordLeagueMatchResult(state, findMatch(state, 2, 3).id, 2, 2, 0);
    state = recordLeagueMatchResult(state, findMatch(state, 3, 1).id, 3, 2, 1);

    expect(isLeagueCompleted(state)).toBe(true);

    const standings = getLeagueStandings(state);
    expect(standings.map((s) => s.player.id)).toEqual([1, 2, 3]);
    expect(standings[0].points).toBe(2);
    expect(standings[0].legDiff).toBe(1);
    expect(standings[1].legDiff).toBe(0);
    expect(standings[2].legDiff).toBe(-1);
  });

  it('uses Head-to-Head (H2H) for a 2-player tie with identical points, leg diff, and legs won', () => {
    const players = makePlayers(4);
    let state = createLeagueState('H2H 2-Way', players, baseConfig)!;

    // P1 and P2 both finish with 4 pts (2W, 1L), legs 5:3 (+2):
    //   P2 beats P1 2-1
    //   P1 beats P3 2-0, P1 beats P4 2-1  -> 5:3 (+2)
    //   P2 beats P3 2-0, P4 beats P2 2-1  -> 5:3 (+2)
    // Since P2 beat P1 directly, P2 MUST rank above P1!
    state = recordLeagueMatchResult(state, findMatch(state, 1, 2).id, 2, 2, 1);
    state = recordLeagueMatchResult(state, findMatch(state, 1, 3).id, 1, 2, 0);
    state = recordLeagueMatchResult(state, findMatch(state, 1, 4).id, 1, 2, 1);
    state = recordLeagueMatchResult(state, findMatch(state, 2, 3).id, 2, 2, 0);
    state = recordLeagueMatchResult(state, findMatch(state, 2, 4).id, 4, 2, 1);
    state = recordLeagueMatchResult(state, findMatch(state, 3, 4).id, 3, 2, 0);

    const standings = getLeagueStandings(state);
    expect(standings[0].player.id).toBe(2);
    expect(standings[1].player.id).toBe(1);
    expect(standings[0].points).toBe(4);
    expect(standings[1].points).toBe(4);
    expect(standings[0].legDiff).toBe(2);
    expect(standings[1].legDiff).toBe(2);
    expect(standings[0].legsWon).toBe(5);
    expect(standings[1].legsWon).toBe(5);
  });

  it('uses H2H mini-table leg diff for a 3-player tie with identical overall points, diff, and legs won', () => {
    const players = makePlayers(4);
    let state = createLeagueState('H2H 3-Way', players, baseConfig)!;

    // P1, P2, P3 all beat P4 (so overall pts = 4 each: 1 win vs P4, 1 win & 1 loss in the circle).
    // Inside the {P1, P2, P3} mini-table:
    //   P1 beats P2 3-1
    //   P2 beats P3 3-1
    //   P3 beats P1 3-2
    // Wait: to keep OVERALL legsWon and legDiff identical while differing in H2H mini-table legDiff:
    //   H2H:
    //     P1 beats P2 3-0 (+3)
    //     P2 beats P3 3-1 (+2)
    //     P3 beats P1 3-2 (+1)
    //   H2H totals:
    //     P1: 5:3 (+2) -> #1
    //     P3: 4:5 (-1, 4 won) -> #2
    //     P2: 3:4 (-1, 3 won) -> #3
    //   Pad vs P4 so OVERALL legsWon & legsLost are ALL identical (9:6, diff +3):
    state = recordLeagueMatchResult(state, findMatch(state, 1, 2).id, 1, 3, 0);
    state = recordLeagueMatchResult(state, findMatch(state, 2, 3).id, 2, 3, 1);
    state = recordLeagueMatchResult(state, findMatch(state, 3, 1).id, 3, 3, 2);

    state = recordLeagueMatchResult(state, findMatch(state, 1, 4).id, 1, 4, 3); // P1 overall: 9:6 (+3)
    state = recordLeagueMatchResult(state, findMatch(state, 2, 4).id, 2, 6, 2); // P2 overall: 9:6 (+3)
    state = recordLeagueMatchResult(state, findMatch(state, 3, 4).id, 3, 5, 1); // P3 overall: 9:6 (+3)

    const standings = getLeagueStandings(state);
    expect(standings.slice(0, 3).map((s) => s.player.id)).toEqual([1, 3, 2]);
    expect(standings[0].legDiff).toBe(3);
    expect(standings[1].legDiff).toBe(3);
    expect(standings[2].legDiff).toBe(3);
    expect(standings[0].legsWon).toBe(9);
    expect(standings[1].legsWon).toBe(9);
    expect(standings[2].legsWon).toBe(9);
  });

  it('uses set difference and then league average when enabled', () => {
    const players = makePlayers(4);
    let state = createLeagueState('Sets League', players, {
      ...baseConfig,
      setsToWin: 2,
      legsToWin: 2,
    })!;

    // Both P1 and P2 win once (2 pts):
    //   P1 beats P3 2-0 in sets (4-1 legs)
    //   P2 beats P4 2-1 in sets (5-2 legs) -> same legDiff (+3), P1 has better setDiff (+2 vs +1)!
    state = recordLeagueMatchResult(state, findMatch(state, 1, 3).id, 1, 4, 1, {
      winnerSets: 2,
      loserSets: 0,
      winnerAverage: 60.0,
      loserAverage: 50.0,
    });
    state = recordLeagueMatchResult(state, findMatch(state, 2, 4).id, 2, 5, 2, {
      winnerSets: 2,
      loserSets: 1,
      winnerAverage: 70.0,
      loserAverage: 55.0,
    });

    const standings = getLeagueStandings(state);
    expect(standings[0].player.id).toBe(1);
    expect(standings[0].setDiff).toBe(2);
    expect(standings[1].player.id).toBe(2);
    expect(standings[1].setDiff).toBe(1);
  });

  it('round-trips 16-player double round-robin safely through sanitizeLeagueState', () => {
    const state = createLeagueState('Big League', makePlayers(16), {
      ...baseConfig,
      doubleRoundRobin: true,
    })!;
    const m0 = state.matches[0];
    const updated = recordLeagueMatchResult(state, m0.id, m0.player1.id, 2, 1, {
      winnerAverage: 68.4,
      loserAverage: 54.2,
    });

    const sanitized = sanitizeLeagueState(JSON.parse(JSON.stringify(updated)));
    expect(sanitized).not.toBeNull();
    expect(sanitized?.name).toBe('Big League');
    expect(sanitized?.config.doubleRoundRobin).toBe(true);
    expect(sanitized?.participants).toHaveLength(16);
    expect(sanitized?.matches).toHaveLength(240);
    expect(sanitized?.matches[0].winnerId).toBe(m0.player1.id);
    expect(sanitized?.matches[0].player1Average).toBe(68.4);

    expect(sanitizeLeagueState(null)).toBeNull();
    expect(sanitizeLeagueState({ id: 'bad', matches: [] })).toBeNull();
  });
});
