import { describe, it, expect } from 'vitest';
import {
  applyCricketMatchToProfiles,
  applyX01MatchToProfiles,
  createNewPlayerProfile,
  updatePlayerProfile,
} from '../statsEngine';
import { MAX_PLAYER_NAME_LENGTH, createEmptyStats } from '../storage';
import { SpielerProfil, X01MatchPlayerSummary } from '../../types';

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
