import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  MAX_BACKUP_BYTES,
  MAX_IMPORTED_PLAYERS,
  MAX_PLAYER_NAME_LENGTH,
  MATCHES_STORAGE_KEY,
  ACTIVE_MATCH_STORAGE_KEY,
  PLAYERS_STORAGE_KEY,
  buildBackupJson,
  createEmptyStats,
  defaultSettings,
  loadPlayersFromStorage,
  normalizeActiveMatch,
  normalizeMatchRecord,
  normalizePlayer,
  parseBackupJson,
  sanitizeSettings,
} from '../storage';
import { webBridge } from '../../platform/webBridge';
import { SpielerProfil } from '../../types';

const makePlayer = (id: number, name: string): SpielerProfil => ({
  id,
  name,
  statistiken: createEmptyStats(),
});

describe('storage & webBridge', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('normalizes corrupted player records safely', () => {
    expect(normalizePlayer(null)).toBeNull();
    expect(normalizePlayer({ id: '1', name: 'Alice' })).toBeNull();
    expect(normalizePlayer({ id: 1, name: '   ' })).toBeNull();

    const longName = 'X'.repeat(MAX_PLAYER_NAME_LENGTH + 15);
    const normalized = normalizePlayer({
      id: 1.8,
      name: `  ${longName}  `,
      statistiken: {
        gespielteSpiele: 4,
        gewonneneSpiele: 99,
        x01Spiele: 10,
        threeDartAverage: 250,
        totalPointsScored: -100,
        totalDartsThrown: -30,
        checkoutVersuche: 3,
        checkoutTreffer: 8,
        anzahl180er: -2,
        highestScore: 999,
        highestCheckout: -5,
        averageHistory: [45, Number.NaN, 220, -10, 60.5],
      },
    });

    expect(normalized).not.toBeNull();
    if (!normalized) return;
    expect(normalized.id).toBe(2);
    expect(normalized.name.length).toBe(MAX_PLAYER_NAME_LENGTH);
    expect(normalized.statistiken.gewonneneSpiele).toBe(4);
    expect(normalized.statistiken.x01Spiele).toBe(4);
    expect(normalized.statistiken.threeDartAverage).toBe(180);
    expect(normalized.statistiken.totalPointsScored).toBe(0);
    expect(normalized.statistiken.totalDartsThrown).toBe(0);
    expect(normalized.statistiken.checkoutTreffer).toBe(3);
    expect(normalized.statistiken.checkoutQuote).toBe(100);
    expect(normalized.statistiken.anzahl180er).toBe(0);
    expect(normalized.statistiken.highestScore).toBe(180);
    expect(normalized.statistiken.highestCheckout).toBe(0);
    expect(normalized.statistiken.averageHistory).toEqual([45, 180, 0, 60.5]);
  });

  it('sanitizes settings strictly and rejects unsafe keys and values', () => {
    const dirty = JSON.parse(
      '{"scale":0.1,"theme":"light","accentColor":"#abcdef","masterVolume":150,"uiVolume":-10,"announcerVolume":"bad","defaultInputMode":"visit","showCheckoutSuggestion":"yes","__proto__":{"polluted":true},"unknownKey":42}'
    );
    const clean = sanitizeSettings(dirty, defaultSettings);
    expect(clean.scale).toBe(0.8);
    expect(clean.theme).toBe('light');
    expect(clean.accentColor).toBe('#abcdef');
    expect(clean.masterVolume).toBe(100);
    expect(clean.uiVolume).toBe(0);
    expect(clean.announcerVolume).toBe(defaultSettings.announcerVolume);
    expect(clean.defaultInputMode).toBe('visit');
    expect(clean.showCheckoutSuggestion).toBe(defaultSettings.showCheckoutSuggestion);
    expect(Object.prototype.hasOwnProperty.call(clean, 'unknownKey')).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('roundtrips backup JSON and enforces size, emptiness, and dedup rules', () => {
    const json = buildBackupJson([makePlayer(1, 'Alice'), makePlayer(2, 'Bob')], defaultSettings);
    const ok = parseBackupJson(json);
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.players).toHaveLength(2);
      expect(ok.settings).toEqual(defaultSettings);
    }

    expect(parseBackupJson('a'.repeat(MAX_BACKUP_BYTES + 1)).ok).toBe(false);
    expect(parseBackupJson(JSON.stringify({ players: [] })).ok).toBe(false);
  });

  it('reports runtime === "web" and surfaces SaveResult error when localStorage throws', async () => {
    expect(webBridge.runtime).toBe('web');

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    });

    const pRes = await webBridge.savePlayers([makePlayer(1, 'Alice')]);
    expect(pRes.ok).toBe(false);
    expect(pRes.error).toBeDefined();

    const sRes = await webBridge.saveSettings(defaultSettings);
    expect(sRes.ok).toBe(false);
    expect(sRes.error).toBeDefined();
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });

  it('normalizes MatchRecord and ActiveMatchSnapshot identically across adapters', async () => {
    expect(normalizeMatchRecord(null)).toBeNull();
    expect(normalizeMatchRecord({ mode: 'x01' })).toBeNull();

    const validMatch = normalizeMatchRecord({
      id: 7,
      mode: 'invalid',
      playedAt: '2026-12-19T12:00:00Z',
      winnerId: 1,
      summary: {
        variant: '501 · Double-Out',
        winnerName: 'Alice',
        participants: [
          { id: 1, name: 'Alice', legsWon: 1, average: 60.5 },
          { bad: true },
        ],
      },
    });
    expect(validMatch).not.toBeNull();
    expect(validMatch?.mode).toBe('x01');
    expect(validMatch?.summary.participants).toHaveLength(1);

    expect(normalizeActiveMatch(null)).toBeNull();
    expect(normalizeActiveMatch({ players: [] })).toBeNull();
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T12:00:00Z',
        players: [makePlayer(1, 'Alice')],
        config: { mode: 501, legsToWin: 1, outMode: 'double', inMode: 'straight' },
        engineState: {
          players: [makePlayer(1, 'Alice')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).not.toBeNull();

    // Missing required config / engineState fields must be rejected
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T12:00:00Z',
        players: [makePlayer(1, 'Alice')],
        config: { mode: 501, legsToWin: 1, outMode: 'double', inMode: 'straight' },
        engineState: { currentPlayerIndex: 0 },
      })
    ).toBeNull();
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T12:00:00Z',
        players: [makePlayer(1, 'Alice')],
        config: { mode: 999 },
        engineState: {
          players: [makePlayer(1, 'Alice')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).toBeNull();

    // MatchRecord enforces participant count and string length caps
    const longStr = 'X'.repeat(500);
    const cappedMatch = normalizeMatchRecord({
      id: 9,
      mode: 'cricket',
      playedAt: longStr,
      winnerId: 1,
      summary: {
        variant: longStr,
        winnerName: longStr,
        participants: Array.from({ length: 12 }, (_, i) => ({
          id: i + 1,
          name: longStr,
        })),
      },
    });
    expect(cappedMatch).not.toBeNull();
    expect(cappedMatch?.playedAt.length).toBe(40);
    expect(cappedMatch?.summary.variant.length).toBe(60);
    expect(cappedMatch?.summary.winnerName.length).toBe(MAX_PLAYER_NAME_LENGTH);
    expect(cappedMatch?.summary.participants).toHaveLength(8);
    expect(cappedMatch?.summary.participants[0].name.length).toBe(MAX_PLAYER_NAME_LENGTH);

    // webBridge sanitizes corrupted localStorage entries
    const store = new Map<string, string>();
    store.set(
      MATCHES_STORAGE_KEY,
      JSON.stringify([{ bad: true }, validMatch])
    );
    store.set(ACTIVE_MATCH_STORAGE_KEY, JSON.stringify({ players: 'not-an-array' }));
    store.set(
      PLAYERS_STORAGE_KEY,
      JSON.stringify(Array.from({ length: 220 }, (_, i) => makePlayer(i + 1, `P${i + 1}`)))
    );
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
      clear: () => store.clear(),
      key: () => null,
      length: store.size,
    });

    const matches = await webBridge.loadMatches(50);
    expect(matches).toHaveLength(1);
    expect(matches[0].id).toBe(7);
    expect(await webBridge.loadActiveMatch()).toBeNull();
    expect(loadPlayersFromStorage()).toHaveLength(MAX_IMPORTED_PLAYERS);

    // Backward compatibility: legacy summary_json without First-9/Best-Leg & new summary_json with them
    const legacyRecord = normalizeMatchRecord({
      id: 1,
      mode: 'x01',
      playedAt: '2026-12-01T18:00:00Z',
      winnerId: 1,
      summary: {
        variant: '501 · Double-Out',
        winnerName: 'Alice',
        participants: [{ id: 1, name: 'Alice', legsWon: 2, average: 58.3 }],
      },
    });
    expect(legacyRecord).not.toBeNull();
    expect(legacyRecord?.summary.participants[0].first9Average).toBeUndefined();
    expect(legacyRecord?.summary.participants[0].bestLegDarts).toBeUndefined();

    const newRecord = normalizeMatchRecord({
      id: 2,
      mode: 'x01',
      playedAt: '2026-12-19T18:00:00Z',
      winnerId: 1,
      summary: {
        variant: '501 · Double-Out',
        winnerName: 'Alice',
        participants: [
          {
            id: 1,
            name: 'Alice',
            legsWon: 2,
            average: 62.5,
            first9Average: 75.0,
            checkoutPercent: 33.3,
            bestVisit: 140,
            bestLegDarts: 18,
          },
        ],
      },
    });
    expect(newRecord?.summary.participants[0].first9Average).toBe(75);
    expect(newRecord?.summary.participants[0].checkoutPercent).toBe(33.3);
    expect(newRecord?.summary.participants[0].bestVisit).toBe(140);
    expect(newRecord?.summary.participants[0].bestLegDarts).toBe(18);

    // Sets & Legs config validation in normalizeActiveMatch & setsWon in normalizeMatchRecord
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T12:00:00Z',
        players: [makePlayer(1, 'Alice')],
        config: { mode: 501, setsToWin: 3, legsToWin: 2, outMode: 'double', inMode: 'straight' },
        engineState: {
          players: [makePlayer(1, 'Alice')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).not.toBeNull();
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T12:00:00Z',
        players: [makePlayer(1, 'Alice')],
        config: { mode: 501, setsToWin: -1, legsToWin: 2, outMode: 'double', inMode: 'straight' },
        engineState: {
          players: [makePlayer(1, 'Alice')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).toBeNull();
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T12:00:00Z',
        players: [makePlayer(1, 'Alice')],
        config: { mode: 501, setsToWin: 2.5, legsToWin: 2, outMode: 'double', inMode: 'straight' },
        engineState: {
          players: [makePlayer(1, 'Alice')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).toBeNull();

    const setsRecord = normalizeMatchRecord({
      id: 3,
      mode: 'x01',
      playedAt: '2026-12-19T20:00:00Z',
      winnerId: 1,
      summary: {
        variant: '501 · Double-Out · First to 3 Sets',
        winnerName: 'Alice',
        participants: [{ id: 1, name: 'Alice', setsWon: 3, legsWon: 2, average: 64.2 }],
      },
    });
    expect(setsRecord?.summary.participants[0].setsWon).toBe(3);

    // Bob's 27 settings sanitization
    const bobsClean = sanitizeSettings(
      {
        bobs27BestScore: 245,
        bobs27BestRound: 99,
        bobs27BestCompletionRate: 150,
      },
      defaultSettings
    );
    expect(bobsClean.bobs27BestScore).toBe(245);
    expect(bobsClean.bobs27BestRound).toBe(21);
    expect(bobsClean.bobs27BestCompletionRate).toBe(100);

    const bobsNeg = sanitizeSettings(
      {
        bobs27BestScore: -42,
        bobs27BestRound: -3,
        bobs27BestCompletionRate: -10,
      },
      defaultSettings
    );
    expect(bobsNeg.bobs27BestScore).toBe(-42);
    expect(bobsNeg.bobs27BestRound).toBe(0);
    expect(bobsNeg.bobs27BestCompletionRate).toBe(0);

    // Around the Clock settings & active match validation
    const atcClean = sanitizeSettings({ atcBestDarts: 28 }, defaultSettings);
    expect(atcClean.atcBestDarts).toBe(28);
    expect(sanitizeSettings({ atcBestDarts: -5 }, defaultSettings).atcBestDarts).toBe(0);

    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T22:00:00Z',
        players: [makePlayer(1, 'Alice')],
        config: { mode: 'atc', variant: 'doubles', fastTrack: false },
        engineState: {
          players: [makePlayer(1, 'Alice')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).not.toBeNull();
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T22:00:00Z',
        players: [makePlayer(1, 'Alice')],
        config: { mode: 'atc', variant: 'invalid', fastTrack: false },
        engineState: {
          players: [makePlayer(1, 'Alice')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).toBeNull();

    // JDC Challenge history sanitization (caps at 20 entries, clamps 0..5000)
    const jdcClean = sanitizeSettings(
      {
        jdcBestScore: 720,
        jdcHistory: [-10, Number.NaN, ...Array.from({ length: 25 }, (_, i) => i * 20), 9999],
      },
      defaultSettings
    );
    expect(jdcClean.jdcBestScore).toBe(720);
    expect(jdcClean.jdcHistory).toHaveLength(20);
    expect(jdcClean.jdcHistory?.[19]).toBe(5000);

    // Shanghai active match validation
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T22:15:00Z',
        players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
        config: { mode: 'shanghai', range: 'classic' },
        engineState: {
          players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).not.toBeNull();
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T22:15:00Z',
        players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
        config: { mode: 'shanghai', range: 'invalid' },
        engineState: {
          players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).toBeNull();

    // Killer active match validation
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T22:20:00Z',
        players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob'), makePlayer(3, 'Charlie')],
        config: { mode: 'killer', maxLives: 3, playerNumbers: [5, 10, 15] },
        engineState: {
          players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob'), makePlayer(3, 'Charlie')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).not.toBeNull();
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T22:20:00Z',
        players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob'), makePlayer(3, 'Charlie')],
        config: { mode: 'killer', maxLives: 4, playerNumbers: [5, 5, 15] },
        engineState: {
          players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob'), makePlayer(3, 'Charlie')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).toBeNull();

    // Halve-It active match validation
    expect(
      normalizeActiveMatch({
        savedAt: '2026-12-19T22:25:00Z',
        players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
        config: { mode: 'halveit' },
        engineState: {
          players: [makePlayer(1, 'Alice'), makePlayer(2, 'Bob')],
          currentPlayerIndex: 0,
          currentThrows: [],
          history: [],
        },
      })
    ).not.toBeNull();
  });
});
