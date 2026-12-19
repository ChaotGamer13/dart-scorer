import { AppSettings, BackupPayload, SpielerProfil, Statistiken } from '../types';

export const PLAYERS_STORAGE_KEY = 'dart-scorer-players';
export const SETTINGS_STORAGE_KEY = 'dart-scorer-settings';
export const MATCHES_STORAGE_KEY = 'dart-scorer-matches';
export const ACTIVE_MATCH_STORAGE_KEY = 'dart-scorer-active-match';

export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORTED_PLAYERS = 200;
export const MAX_PLAYER_NAME_LENGTH = 50;

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  round = false
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.max(min, Math.min(max, value));
  return round ? Math.round(clamped) : clamped;
}

export function sanitizeSettings(
  raw: unknown,
  fallback: AppSettings = defaultSettings
): AppSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const hasOwn = (key: string) => Object.prototype.hasOwnProperty.call(obj, key);

  const theme = hasOwn('theme')
    ? obj.theme === 'light'
      ? 'light'
      : obj.theme === 'dark'
        ? 'dark'
        : fallback.theme
    : fallback.theme;

  const defaultInputMode = hasOwn('defaultInputMode')
    ? obj.defaultInputMode === 'visit'
      ? 'visit'
      : obj.defaultInputMode === 'dart'
        ? 'dart'
        : fallback.defaultInputMode
    : fallback.defaultInputMode;

  const accentColor =
    hasOwn('accentColor') &&
    typeof obj.accentColor === 'string' &&
    HEX_COLOR_RE.test(obj.accentColor)
      ? obj.accentColor
      : fallback.accentColor;

  const bool = (key: keyof AppSettings, fb: boolean): boolean =>
    hasOwn(key) && typeof obj[key] === 'boolean' ? (obj[key] as boolean) : fb;

  return {
    scale: hasOwn('scale') ? clampNumber(obj.scale, 0.8, 1.25, fallback.scale) : fallback.scale,
    theme,
    accentColor,
    masterVolume: hasOwn('masterVolume')
      ? clampNumber(obj.masterVolume, 0, 100, fallback.masterVolume, true)
      : fallback.masterVolume,
    announcerVolume: hasOwn('announcerVolume')
      ? clampNumber(obj.announcerVolume, 0, 100, fallback.announcerVolume, true)
      : fallback.announcerVolume,
    sfxVolume: hasOwn('sfxVolume')
      ? clampNumber(obj.sfxVolume, 0, 100, fallback.sfxVolume, true)
      : fallback.sfxVolume,
    uiVolume: hasOwn('uiVolume')
      ? clampNumber(obj.uiVolume, 0, 100, fallback.uiVolume, true)
      : fallback.uiVolume,
    showCheckoutSuggestion: bool('showCheckoutSuggestion', fallback.showCheckoutSuggestion),
    defaultInputMode,
    autoAdvanceTurn: bool('autoAdvanceTurn', fallback.autoAdvanceTurn),
    keepScreenAwake: bool('keepScreenAwake', fallback.keepScreenAwake),
  };
}

export const defaultSettings: AppSettings = {
  scale: 1.0,
  theme: 'dark',
  accentColor: '#1f8a4c',
  masterVolume: 100,
  announcerVolume: 100,
  sfxVolume: 100,
  uiVolume: 80,
  showCheckoutSuggestion: true,
  defaultInputMode: 'dart',
  autoAdvanceTurn: true,
  keepScreenAwake: true,
};

export function createEmptyStats(): Statistiken {
  return {
    gespielteSpiele: 0,
    gewonneneSpiele: 0,
    x01Spiele: 0,
    threeDartAverage: 0,
    totalPointsScored: 0,
    totalDartsThrown: 0,
    checkoutVersuche: 0,
    checkoutTreffer: 0,
    checkoutQuote: 0,
    anzahl180er: 0,
    anzahl140Plus: 0,
    anzahl100Plus: 0,
    highestScore: 0,
    highestCheckout: 0,
    averageHistory: [],
    cricketSpiele: 0,
    cricketSiege: 0,
    cricketStandardSpiele: 0,
    cricketCutThroatSpiele: 0,
    cricketTotalMarks: 0,
    cricketTotalDarts: 0,
    cricketMprHistory: [],
  };
}

/**
 * Safely migrates legacy player objects from earlier versions of Dart Scorer
 * so no existing localStorage data is ever lost.
 */
export function normalizePlayer(raw: unknown): SpielerProfil | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'number' || !Number.isFinite(obj.id) || typeof obj.name !== 'string') {
    return null;
  }
  const trimmedName = obj.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!trimmedName) return null;

  const rawStats =
    obj.statistiken && typeof obj.statistiken === 'object' && !Array.isArray(obj.statistiken)
      ? (obj.statistiken as Record<string, unknown>)
      : {};

  const nonNegInt = (val: unknown, fallback = 0): number =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.round(val)) : fallback;

  const nonNegNum = (val: unknown, max: number, fallback = 0): number =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(0, Math.min(max, val))
      : fallback;

  const history = Array.isArray(rawStats.averageHistory)
    ? rawStats.averageHistory
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        .map((n) => Math.max(0, Math.min(180, n)))
    : [];

  const mprHistory = Array.isArray(rawStats.cricketMprHistory)
    ? rawStats.cricketMprHistory
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        .map((n) => Math.max(0, Math.min(9, n)))
    : [];

  const gespielteSpiele = nonNegInt(rawStats.gespielteSpiele);
  const gewonneneSpiele = Math.min(gespielteSpiele, nonNegInt(rawStats.gewonneneSpiele));
  const x01Spiele = Math.min(gespielteSpiele, nonNegInt(rawStats.x01Spiele, history.length));
  const cricketSpiele = Math.min(gespielteSpiele, nonNegInt(rawStats.cricketSpiele));
  const cricketSiege = Math.min(cricketSpiele, nonNegInt(rawStats.cricketSiege));
  const cricketStandardSpiele = Math.min(cricketSpiele, nonNegInt(rawStats.cricketStandardSpiele));
  const cricketCutThroatSpiele = Math.min(
    cricketSpiele,
    nonNegInt(rawStats.cricketCutThroatSpiele)
  );
  const checkoutVersuche = nonNegInt(rawStats.checkoutVersuche);
  const checkoutTreffer = Math.min(checkoutVersuche, nonNegInt(rawStats.checkoutTreffer));
  const checkoutQuote =
    checkoutVersuche > 0
      ? (checkoutTreffer / checkoutVersuche) * 100
      : nonNegNum(rawStats.checkoutQuote, 100);

  return {
    id: Math.round(obj.id),
    name: trimmedName,
    statistiken: {
      gespielteSpiele,
      gewonneneSpiele,
      x01Spiele,
      threeDartAverage: nonNegNum(rawStats.threeDartAverage, 180),
      totalPointsScored: nonNegInt(rawStats.totalPointsScored),
      totalDartsThrown: nonNegInt(rawStats.totalDartsThrown),
      checkoutVersuche,
      checkoutTreffer,
      checkoutQuote,
      anzahl180er: nonNegInt(rawStats.anzahl180er),
      anzahl140Plus: nonNegInt(rawStats.anzahl140Plus),
      anzahl100Plus: nonNegInt(rawStats.anzahl100Plus),
      highestScore: nonNegNum(rawStats.highestScore, 180),
      highestCheckout: nonNegNum(rawStats.highestCheckout, 180),
      averageHistory: history.slice(-20),
      cricketSpiele,
      cricketSiege,
      cricketStandardSpiele,
      cricketCutThroatSpiele,
      cricketTotalMarks: nonNegInt(rawStats.cricketTotalMarks),
      cricketTotalDarts: nonNegInt(rawStats.cricketTotalDarts),
      cricketMprHistory: mprHistory.slice(-20),
    },
  };
}

export function loadPlayersFromStorage(): SpielerProfil[] {
  try {
    const raw = localStorage.getItem(PLAYERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizePlayer)
      .filter((p): p is SpielerProfil => p !== null);
  } catch (error) {
    console.error('Failed to load players from localStorage', error);
    return [];
  }
}

export interface SaveResult {
  ok: boolean;
  error?: string;
}

export function savePlayersToStorage(players: SpielerProfil[]): SaveResult {
  try {
    localStorage.setItem(PLAYERS_STORAGE_KEY, JSON.stringify(players));
    return { ok: true };
  } catch (error) {
    console.error('Failed to save players to localStorage', error);
    return { ok: false, error: 'Spielerprofile konnten nicht im lokalen Speicher gesichert werden.' };
  }
}

export function loadSettingsFromStorage(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaultSettings;
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSettings(parsed, defaultSettings);
  } catch (error) {
    console.error('Failed to load settings from localStorage', error);
    return defaultSettings;
  }
}

export function saveSettingsToStorage(settings: AppSettings): SaveResult {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return { ok: true };
  } catch (error) {
    console.error('Failed to save settings to localStorage', error);
    return { ok: false, error: 'Einstellungen konnten nicht im lokalen Speicher gesichert werden.' };
  }
}

export function buildBackupJson(players: SpielerProfil[], settings: AppSettings): string {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    players,
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

export function exportJsonFile(json: string, fileName: string): SaveResult {
  try {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return { ok: true };
  } catch (error) {
    console.error('Failed to export JSON backup', error);
    return { ok: false, error: 'Backup-Datei konnte nicht exportiert werden.' };
  }
}

export function downloadBackupJson(players: SpielerProfil[], settings: AppSettings): SaveResult {
  const json = buildBackupJson(players, settings);
  const dateStr = new Date().toISOString().slice(0, 10);
  return exportJsonFile(json, `dart-scorer-backup-${dateStr}.json`);
}

export function parseBackupJson(
  rawText: string
): { ok: true; players: SpielerProfil[]; settings?: AppSettings } | { ok: false; error: string } {
  if (rawText.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Die Backup-Datei ist zu groß (max. 2 MB).' };
  }
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Ungültiges JSON-Format.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.players)) {
      return { ok: false, error: 'Die Backup-Datei enthält keine gültige Spielerliste.' };
    }

    const normalized = obj.players
      .slice(0, MAX_IMPORTED_PLAYERS)
      .map(normalizePlayer)
      .filter((p): p is SpielerProfil => p !== null);

    // Deduplicate names (case-insensitive) and guarantee unique numeric IDs
    const seenNames = new Set<string>();
    const usedIds = new Set<number>();
    let nextFallbackId = Math.max(Date.now(), ...normalized.map((p) => p.id), 0) + 1;
    const players: SpielerProfil[] = [];

    for (const p of normalized) {
      const nameKey = p.name.toLowerCase();
      if (seenNames.has(nameKey)) continue;
      seenNames.add(nameKey);

      let id = p.id;
      if (usedIds.has(id)) {
        id = nextFallbackId++;
      }
      usedIds.add(id);
      players.push(id === p.id ? p : { ...p, id });
    }

    if (players.length === 0) {
      return { ok: false, error: 'Die Backup-Datei enthält keine gültigen Spielerprofile.' };
    }

    const settings =
      obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
        ? sanitizeSettings(obj.settings, defaultSettings)
        : undefined;

    return { ok: true, players, settings };
  } catch {
    return { ok: false, error: 'Die Datei konnte nicht als JSON gelesen werden.' };
  }
}
