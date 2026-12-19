import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  MAX_BACKUP_BYTES,
  MAX_PLAYER_NAME_LENGTH,
  buildBackupJson,
  createEmptyStats,
  defaultSettings,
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
});
