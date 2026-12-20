import { describe, expect, it } from 'vitest';
import {
  TOURNAMENT_NAME_MAX_LENGTH,
  TournamentConfig,
  TournamentParticipant,
  createTournamentState,
  getMatchStatus,
  getNextPowerOfTwo,
  getRoundLabelKey,
  getTournamentChampion,
  recordTournamentMatchWinner,
  sanitizeTournamentName,
  sanitizeTournamentState,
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
});
