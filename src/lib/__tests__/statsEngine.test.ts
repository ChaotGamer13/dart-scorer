import { describe, it, expect } from 'vitest';
import {
  aggregatePlayerStatsFromMatches,
  applyCricketMatchToProfiles,
  applyX01MatchToProfiles,
  computeHeadToHeadStats,
  createNewPlayerProfile,
  filterMatchesByTimeRange,
  updatePlayerProfile,
} from '../statsEngine';
import { MAX_PLAYER_NAME_LENGTH, createEmptyStats } from '../storage';
import { MatchRecord, SpielerProfil, X01MatchPlayerSummary } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('statsEngine', () => {
  it('creates new player profiles with trimming, length limit, duplicate check, and unique IDs', () => {
    const empty = createNewPlayerProfile([], '   ');
    expect(empty.ok).toBe(false);

    const longName = 'A'.repeat(MAX_PLAYER_NAME_LENGTH + 20);
    const created = createNewPlayerProfile([], `  ${longName}  `);
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.player.name.length).toBe(MAX_PLAYER_NAME_LENGTH);

    const p1 = makePlayer(10, 'Alice');
    const dup = createNewPlayerProfile([p1], 'alice');
    expect(dup.ok).toBe(false);

    const p2Res = createNewPlayerProfile([p1], 'Bob');
    expect(p2Res.ok).toBe(true);
    if (p2Res.ok) {
      expect(p2Res.player.id).toBeGreaterThan(p1.id);
    }
  });

  it('updates player profiles allowing own case change while blocking duplicates', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');

    const ownCase = updatePlayerProfile([p1, p2], { ...p1, name: 'ALICE' });
    expect(ownCase.ok).toBe(true);
    if (ownCase.ok) {
      expect(ownCase.players[0].name).toBe('ALICE');
    }

    const conflict = updatePlayerProfile([p1, p2], { ...p1, name: 'bob' });
    expect(conflict.ok).toBe(false);

    const blank = updatePlayerProfile([p1, p2], { ...p1, name: '   ' });
    expect(blank.ok).toBe(false);
  });

  it('aggregates X01 matches accurately, ignores bots, and caps averageHistory at 20', () => {
    const alice = makePlayer(1, 'Alice');
    alice.statistiken.averageHistory = Array.from({ length: 20 }, (_, i) => i + 30);
    const bob = makePlayer(2, 'Bob');

    const summary: X01MatchPlayerSummary[] = [
      {
        id: 1,
        name: 'Alice',
        legsWon: 2,
        matchPointsScored: 1002,
        matchDartsThrown: 30,
        matchAverage: 100.2,
        first9Darts: 9,
        first9Points: 360,
        first9Average: 120,
        bestLegDarts: 14,
        count180: 1,
        count140Plus: 2,
        count100Plus: 4,
        checkoutAttempts: 4,
        checkoutHits: 2,
        highestVisit: 180,
        highestCheckout: 110,
      },
      {
        id: -1050,
        name: 'Bot (Ø 50)',
        isBot: true,
        legsWon: 0,
        matchPointsScored: 500,
        matchDartsThrown: 30,
        matchAverage: 50,
        first9Darts: 9,
        first9Points: 150,
        first9Average: 50,
        bestLegDarts: null,
        count180: 0,
        count140Plus: 0,
        count100Plus: 1,
        checkoutAttempts: 1,
        checkoutHits: 0,
        highestVisit: 100,
        highestCheckout: 0,
      },
    ];

    const updated = applyX01MatchToProfiles([alice, bob], summary, 1);
    const uAlice = updated[0].statistiken;
    const uBob = updated[1].statistiken;

    expect(uAlice.gespielteSpiele).toBe(1);
    expect(uAlice.gewonneneSpiele).toBe(1);
    expect(uAlice.x01Spiele).toBe(1);
    expect(uAlice.threeDartAverage).toBeCloseTo(100.2, 5);
    expect(uAlice.checkoutQuote).toBeCloseTo(50, 5);
    expect(uAlice.anzahl180er).toBe(1);
    expect(uAlice.anzahl140Plus).toBe(2);
    expect(uAlice.anzahl100Plus).toBe(4);
    expect(uAlice.highestScore).toBe(180);
    expect(uAlice.highestCheckout).toBe(110);
    expect(uAlice.first9Darts).toBe(9);
    expect(uAlice.first9Points).toBe(360);
    expect(uAlice.first9Average).toBeCloseTo(120, 5);
    expect(uAlice.bestLegDarts).toBe(14);
    expect(uAlice.averageHistory).toHaveLength(20);
    expect(uAlice.averageHistory[19]).toBe(100.2);

    // Bob did not participate in this match
    expect(uBob.gespielteSpiele).toBe(0);
    expect(updated).toHaveLength(2);
  });

  it('aggregates Cricket matches for participants with variant, marks, darts, and MPR history', () => {
    const p1 = makePlayer(1, 'Alice');
    const p2 = makePlayer(2, 'Bob');
    const p3 = makePlayer(3, 'Charlie');

    const updated = applyCricketMatchToProfiles([p1, p2, p3], [1, 2], 2, {
      variant: 'cutthroat',
      summary: [
        { id: 1, name: 'Alice', score: 40, totalMarks: 15, dartsThrown: 18, mpr: 2.5 },
        { id: 2, name: 'Bob', score: 0, totalMarks: 21, dartsThrown: 18, mpr: 3.5 },
      ],
    });
    expect(updated[0].statistiken.gespielteSpiele).toBe(1);
    expect(updated[0].statistiken.gewonneneSpiele).toBe(0);
    expect(updated[0].statistiken.x01Spiele).toBe(0);
    expect(updated[0].statistiken.cricketSpiele).toBe(1);
    expect(updated[0].statistiken.cricketSiege).toBe(0);
    expect(updated[0].statistiken.cricketCutThroatSpiele).toBe(1);
    expect(updated[0].statistiken.cricketStandardSpiele).toBe(0);
    expect(updated[0].statistiken.cricketTotalMarks).toBe(15);
    expect(updated[0].statistiken.cricketTotalDarts).toBe(18);
    expect(updated[0].statistiken.cricketMprHistory).toEqual([2.5]);

    expect(updated[1].statistiken.gespielteSpiele).toBe(1);
    expect(updated[1].statistiken.gewonneneSpiele).toBe(1);
    expect(updated[1].statistiken.x01Spiele).toBe(0);
    expect(updated[1].statistiken.cricketSiege).toBe(1);
    expect(updated[1].statistiken.cricketMprHistory).toEqual([3.5]);

    expect(updated[2].statistiken.gespielteSpiele).toBe(0);
    expect(updated[2].statistiken.cricketSpiele).toBe(0);
  });
});

describe('statsEngine time-range filtering & aggregation', () => {
  const fixedNow = new Date(2026, 11, 19, 15, 30, 0); // Dec 19, 2026 15:30 local

  const mkMatch = (
    id: number,
    playedAt: string,
    mode: 'x01' | 'cricket' = 'x01',
    overrides: Partial<MatchRecord> = {}
  ): MatchRecord => ({
    id,
    mode,
    playedAt,
    winnerId: 1,
    summary: {
      variant: mode === 'x01' ? '501 · Double Out' : 'Standard',
      winnerName: 'Alice',
      participants: [
        mode === 'x01'
          ? {
              id: 1,
              name: 'Alice',
              legsWon: 2,
              average: 60,
              first9Average: 72,
              checkoutPercent: 25,
              bestVisit: 140,
              bestLegDarts: 18,
              count180: 1,
              highestCheckout: 80,
            }
          : {
              id: 1,
              name: 'Alice',
              score: 120,
              mpr: 2.5,
              totalMarks: 20,
            },
      ],
    },
    ...overrides,
  });

  it('filters matches accurately for today, 30d, year, and all boundaries', () => {
    const todayEarly = new Date(2026, 11, 19, 0, 5, 0).toISOString();
    const yesterdayLate = new Date(2026, 11, 18, 23, 55, 0).toISOString();
    const exactly30dAgo = new Date(fixedNow.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const justOver30dAgo = new Date(fixedNow.getTime() - 30 * 24 * 60 * 60 * 1000 - 1000).toISOString();
    const startOfYear = new Date(2026, 0, 1, 0, 0, 0).toISOString();
    const prevYear = new Date(2025, 11, 31, 23, 59, 59).toISOString();

    const list: MatchRecord[] = [
      mkMatch(1, todayEarly),
      mkMatch(2, yesterdayLate),
      mkMatch(3, exactly30dAgo),
      mkMatch(4, justOver30dAgo),
      mkMatch(5, startOfYear),
      mkMatch(6, prevYear),
      mkMatch(7, 'not-a-valid-date'),
    ];

    expect(filterMatchesByTimeRange(list, 'all', fixedNow).map((m) => m.id)).toEqual([
      1, 2, 3, 4, 5, 6, 7,
    ]);
    expect(filterMatchesByTimeRange(list, 'today', fixedNow).map((m) => m.id)).toEqual([1]);
    expect(filterMatchesByTimeRange(list, '30d', fixedNow).map((m) => m.id)).toEqual([1, 2, 3]);
    expect(filterMatchesByTimeRange(list, 'year', fixedNow).map((m) => m.id)).toEqual([
      1, 2, 3, 4, 5,
    ]);
  });

  it('aggregates player metrics dynamically from filtered X01 and Cricket matches', () => {
    const empty = aggregatePlayerStatsFromMatches([], 1);
    expect(empty.gespielteSpiele).toBe(0);
    expect(empty.winRate).toBeNull();
    expect(empty.threeDartAverage).toBeNull();
    expect(empty.first9Average).toBeNull();
    expect(empty.checkoutPercent).toBeNull();
    expect(empty.bestLegDarts).toBeNull();
    expect(empty.cricketMpr).toBeNull();
    expect(empty.averageHistory).toEqual([]);

    const matches: MatchRecord[] = [
      {
        id: 10,
        mode: 'x01',
        playedAt: '2026-12-19T12:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: '501 · Double Out',
          winnerName: 'Alice',
          participants: [
            {
              id: 1,
              name: 'Alice',
              legsWon: 2,
              average: 70,
              first9Average: 80,
              checkoutPercent: 50,
              bestVisit: 180,
              bestLegDarts: 15,
              count180: 1,
              highestCheckout: 110,
            },
          ],
        },
      },
      {
        id: 11,
        mode: 'x01',
        playedAt: '2026-12-18T12:00:00.000Z',
        winnerId: 2,
        summary: {
          variant: '501 · Double Out',
          winnerName: 'Bob',
          participants: [
            {
              id: 1,
              name: 'Alice',
              legsWon: 1,
              average: 50,
              // Older summary without optional fields
            },
          ],
        },
      },
      {
        id: 12,
        mode: 'cricket',
        playedAt: '2026-12-17T12:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: 'Cut-Throat',
          winnerName: 'Alice',
          participants: [{ id: 1, name: 'Alice', score: 0, mpr: 2.8, totalMarks: 28 }],
        },
      },
    ];

    const agg = aggregatePlayerStatsFromMatches(matches, 1);
    expect(agg.gespielteSpiele).toBe(3);
    expect(agg.gewonneneSpiele).toBe(2);
    expect(agg.winRate).toBeCloseTo((2 / 3) * 100, 4);
    expect(agg.x01Spiele).toBe(2);
    expect(agg.threeDartAverage).toBeCloseTo(60, 4);
    expect(agg.first9Average).toBeCloseTo(80, 4);
    expect(agg.checkoutPercent).toBeCloseTo(50, 4);
    expect(agg.bestLegDarts).toBe(15);
    expect(agg.anzahl180er).toBe(1);
    expect(agg.anzahl140Plus).toBeNull();
    expect(agg.anzahl100Plus).toBeNull();
    expect(agg.highestScore).toBe(180);
    expect(agg.highestCheckout).toBe(110);
    // Chronological order oldest -> newest for chart
    expect(agg.averageHistory).toEqual([50, 70]);
    expect(agg.cricketSpiele).toBe(1);
    expect(agg.cricketSiege).toBe(1);
    expect(agg.cricketWinRate).toBe(100);
    expect(agg.cricketStandardSpiele).toBe(0);
    expect(agg.cricketCutThroatSpiele).toBe(1);
    expect(agg.cricketMpr).toBeCloseTo(2.8, 4);
  });
});

describe('statsEngine head-to-head aggregation', () => {
  it('returns empty summary when there are 0 shared matches or same player selected', () => {
    const soloMatch: MatchRecord = {
      id: 1,
      mode: 'x01',
      playedAt: '2026-12-10T10:00:00.000Z',
      winnerId: 1,
      summary: {
        variant: '501 · Double Out',
        winnerName: 'Alice',
        participants: [{ id: 1, name: 'Alice', average: 55 }],
      },
    };

    const none = computeHeadToHeadStats([soloMatch], 1, 2);
    expect(none.totalMatches).toBe(0);
    expect(none.matches).toEqual([]);
    expect(none.currentStreak).toEqual({ playerId: null, count: 0 });
    expect(none.playerA.threeDartAverage).toBeNull();
    expect(none.playerB.threeDartAverage).toBeNull();

    const same = computeHeadToHeadStats([soloMatch], 1, 1);
    expect(same.totalMatches).toBe(0);
  });

  it('aggregates direct duels including backwards-compatible summary_json objects and streaks', () => {
    const matches: MatchRecord[] = [
      // Most recent: Alice wins (Cricket)
      {
        id: 4,
        mode: 'cricket',
        playedAt: '2026-12-19T14:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: 'Standard',
          winnerName: 'Alice',
          participants: [
            { id: 1, name: 'Alice', score: 150, mpr: 3.2, totalMarks: 32 },
            { id: 2, name: 'Bob', score: 80, mpr: 2.1, totalMarks: 21 },
          ],
        },
      },
      // Alice wins (X01, full modern summary)
      {
        id: 3,
        mode: 'x01',
        playedAt: '2026-12-15T18:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: '501 · Double Out',
          winnerName: 'Alice',
          participants: [
            {
              id: 1,
              name: 'Alice',
              isBot: false,
              legsWon: 3,
              average: 70,
              first9Average: 85,
              bestVisit: 180,
              highestCheckout: 121,
            },
            {
              id: 2,
              name: 'Bob',
              isBot: false,
              legsWon: 1,
              average: 60,
              first9Average: 65,
              bestVisit: 140,
              highestCheckout: 40,
            },
          ],
        },
      },
      // Bob wins (older minimal summary_json without optional stats)
      {
        id: 2,
        mode: 'x01',
        playedAt: '2026-12-01T18:00:00.000Z',
        winnerId: 2,
        summary: {
          variant: '301 · Straight Out',
          winnerName: 'Bob',
          participants: [
            { id: 1, name: 'Alice', average: 50 },
            { id: 2, name: 'Bob', average: 64 },
          ],
        },
      },
      // Match involving a bot with same ID should be excluded
      {
        id: 99,
        mode: 'x01',
        playedAt: '2026-12-18T12:00:00.000Z',
        winnerId: 1,
        summary: {
          variant: '501 · Double Out',
          winnerName: 'Alice',
          participants: [
            { id: 1, name: 'Alice', average: 99 },
            { id: 2, name: 'Bot Bob', isBot: true, average: 50 },
          ],
        },
      },
      // 3-player match won by Charlie (id: 3) -> counts as duel between 1 & 2, winner neither
      {
        id: 1,
        mode: 'x01',
        playedAt: '2026-11-20T18:00:00.000Z',
        winnerId: 3,
        summary: {
          variant: '501 · Double Out',
          winnerName: 'Charlie',
          participants: [
            { id: 1, name: 'Alice', average: 60 },
            { id: 2, name: 'Bob', average: 56 },
            { id: 3, name: 'Charlie', average: 75 },
          ],
        },
      },
    ];

    const h2h = computeHeadToHeadStats(matches, 1, 2);
    expect(h2h.totalMatches).toBe(4);
    expect(h2h.draws).toBe(1);
    expect(h2h.matches.map((m) => m.id)).toEqual([4, 3, 2, 1]);
    expect(h2h.currentStreak).toEqual({ playerId: 1, count: 2 });

    expect(h2h.playerA.wins).toBe(2);
    expect(h2h.playerA.winRate).toBeCloseTo(50, 4);
    expect(h2h.playerA.x01Matches).toBe(3);
    expect(h2h.playerA.threeDartAverage).toBeCloseTo((70 + 50 + 60) / 3, 4);
    expect(h2h.playerA.first9Average).toBeCloseTo(85, 4);
    expect(h2h.playerA.bestVisit).toBe(180);
    expect(h2h.playerA.bestCheckout).toBe(121);
    expect(h2h.playerA.cricketMatches).toBe(1);
    expect(h2h.playerA.cricketMpr).toBeCloseTo(3.2, 4);

    expect(h2h.playerB.wins).toBe(1);
    expect(h2h.playerB.winRate).toBeCloseTo(25, 4);
    expect(h2h.playerB.x01Matches).toBe(3);
    expect(h2h.playerB.threeDartAverage).toBeCloseTo((60 + 64 + 56) / 3, 4);
    expect(h2h.playerB.first9Average).toBeCloseTo(65, 4);
    expect(h2h.playerB.bestVisit).toBe(140);
    expect(h2h.playerB.bestCheckout).toBe(40);
    expect(h2h.playerB.cricketMatches).toBe(1);
    expect(h2h.playerB.cricketMpr).toBeCloseTo(2.1, 4);
  });
});
