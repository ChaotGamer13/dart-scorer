import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildLeagueCardData,
  buildTournamentCardData,
  sanitizePngFileName,
} from '../competitionCard';
import { createTournamentState, recordTournamentMatchWinner } from '../tournamentEngine';
import { createLeagueState, recordLeagueMatchResult } from '../leagueEngine';
import { webBridge } from '../../platform/webBridge';

describe('competitionCard helper & savePngImage', () => {
  it('sanitizes PNG filenames safely including umlauts, slashes, and empty titles', () => {
    expect(sanitizePngFileName('Frühlings-Turnier 2026!', 'tournament', '2026-12-21T12:00:00Z')).toBe(
      'dart-scorer-tournament-fruehlings-turnier-2026-2026-12-21.png'
    );
    expect(sanitizePngFileName('../../etc/passwd\\evil', 'league', '2026-12-21T12:00:00Z')).toBe(
      'dart-scorer-league-etc-passwd-evil-2026-12-21.png'
    );
    expect(sanitizePngFileName('   !!!   ', 'tournament', '2026-12-21T12:00:00Z')).toBe(
      'dart-scorer-tournament-2026-12-21.png'
    );
    expect(sanitizePngFileName('Größe & Spaß', 'match', '2026-12-21T12:00:00Z')).toBe(
      'dart-scorer-match-groesse-spass-2026-12-21.png'
    );
  });

  it('builds tournament export models for 4–16 participants with/without 3rd place podium', () => {
    let t4 = createTournamentState(
      'Final Four',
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
      }
    )!;
    expect(buildTournamentCardData(t4, 'en').status).toBe('live');

    t4 = recordTournamentMatchWinner(t4, t4.rounds[0].matches[0].id, 1, '2–0');
    t4 = recordTournamentMatchWinner(t4, t4.rounds[0].matches[1].id, 2, '2–1');
    t4 = recordTournamentMatchWinner(t4, t4.thirdPlaceMatch!.id, 3, '2–1');
    t4 = recordTournamentMatchWinner(t4, t4.rounds[1].matches[0].id, 1, '2–1');

    const data4 = buildTournamentCardData(t4, 'de');
    expect(data4.status).toBe('final');
    expect(data4.hasThirdPlace).toBe(true);
    expect(data4.podium).toEqual({ first: 'Alice', second: 'Bob', third: 'Cara' });

    const t16 = createTournamentState(
      'Grand 16',
      Array.from({ length: 16 }, (_, i) => ({ id: i + 1, name: `P${i + 1}` })),
      { mode: 501, legsToWin: 2, outMode: 'double', inMode: 'straight', seedingMode: 'manual' }
    )!;
    const data16 = buildTournamentCardData(t16, 'en');
    expect(data16.bracketSize).toBe(16);
    expect(data16.rounds).toHaveLength(4);
    expect(data16.hasThirdPlace).toBe(false);
  });

  it('builds league export models for 3–16 players and switches to two columns above 10 players', () => {
    let l12 = createLeagueState(
      'Big League',
      Array.from({ length: 12 }, (_, i) => ({ id: i + 1, name: `Player ${i + 1}` })),
      {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        doubleRoundRobin: true,
      }
    )!;
    l12 = recordLeagueMatchResult(l12, l12.matches[0].id, l12.matches[0].player1.id, 2, 0, {
      winnerAverage: 74.5,
      loserAverage: 58.2,
    });

    const data = buildLeagueCardData(l12, 'en');
    expect(data.status).toBe('live');
    expect(data.useTwoColumns).toBe(true);
    expect(data.standings).toHaveLength(12);
    expect(data.modeLabel).toBe('doubleRound');
    expect(data.highlights.leaderPoints).toBe(2);
    expect(data.highlights.bestAvgValue).toBe(74.5);

    const l4 = createLeagueState(
      'Small League',
      Array.from({ length: 4 }, (_, i) => ({ id: i + 1, name: `Player ${i + 1}` })),
      {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        doubleRoundRobin: false,
      }
    )!;
    expect(buildLeagueCardData(l4, 'en').useTwoColumns).toBe(false);
  });

  describe('webBridge.savePngImage', () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it('rejects non-PNG data URLs cleanly', async () => {
      const res = await webBridge.savePngImage('test.png', 'not-a-data-url');
      expect(res.ok).toBe(false);
    });
  });
});
