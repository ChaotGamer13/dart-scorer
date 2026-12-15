import { AppSettings, BackupPayload, SpielerProfil, Statistiken } from '../types';

export const PLAYERS_STORAGE_KEY = 'dart-scorer-players';
export const SETTINGS_STORAGE_KEY = 'dart-scorer-settings';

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
  };
}

/**
 * Safely migrates legacy player objects from earlier versions of Dart Scorer
 * so no existing localStorage data is ever lost.
 */
export function normalizePlayer(raw: unknown): SpielerProfil | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'number' || typeof obj.name !== 'string' || !obj.name.trim()) {
    return null;
  }

  const rawStats =
    obj.statistiken && typeof obj.statistiken === 'object'
      ? (obj.statistiken as Record<string, unknown>)
      : {};

  const num = (val: unknown, fallback = 0): number =>
    typeof val === 'number' && Number.isFinite(val) ? val : fallback;

  const history = Array.isArray(rawStats.averageHistory)
    ? rawStats.averageHistory.filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
    : [];

  const checkoutVersuche = num(rawStats.checkoutVersuche);
  const checkoutTreffer = num(rawStats.checkoutTreffer);
  const checkoutQuote =
    checkoutVersuche > 0
      ? (checkoutTreffer / checkoutVersuche) * 100
      : num(rawStats.checkoutQuote);

  return {
    id: obj.id,
    name: obj.name.trim(),
    statistiken: {
      gespielteSpiele: num(rawStats.gespielteSpiele),
      gewonneneSpiele: num(rawStats.gewonneneSpiele),
      x01Spiele: num(rawStats.x01Spiele, history.length),
      threeDartAverage: num(rawStats.threeDartAverage),
      totalPointsScored: num(rawStats.totalPointsScored),
      totalDartsThrown: num(rawStats.totalDartsThrown),
      checkoutVersuche,
      checkoutTreffer,
      checkoutQuote,
      anzahl180er: num(rawStats.anzahl180er),
      anzahl140Plus: num(rawStats.anzahl140Plus),
      anzahl100Plus: num(rawStats.anzahl100Plus),
      highestScore: num(rawStats.highestScore),
      highestCheckout: num(rawStats.highestCheckout),
      averageHistory: history.slice(-20),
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

export function savePlayersToStorage(players: SpielerProfil[]): void {
  try {
    localStorage.setItem(PLAYERS_STORAGE_KEY, JSON.stringify(players));
  } catch (error) {
    console.error('Failed to save players to localStorage', error);
  }
}

export function loadSettingsFromStorage(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...defaultSettings,
      ...parsed,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      defaultInputMode: parsed.defaultInputMode === 'visit' ? 'visit' : 'dart',
    };
  } catch (error) {
    console.error('Failed to load settings from localStorage', error);
    return defaultSettings;
  }
}

export function saveSettingsToStorage(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error('Failed to save settings to localStorage', error);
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

export function downloadBackupJson(players: SpielerProfil[], settings: AppSettings): void {
  const json = buildBackupJson(players, settings);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStr = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dart-scorer-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupJson(
  rawText: string
): { ok: true; players: SpielerProfil[]; settings?: Partial<AppSettings> } | { ok: false; error: string } {
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Ungültiges JSON-Format.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.players)) {
      return { ok: false, error: 'Die Backup-Datei enthält keine gültige Spielerliste.' };
    }
    const players = obj.players
      .map(normalizePlayer)
      .filter((p): p is SpielerProfil => p !== null);

    if (players.length === 0 && obj.players.length > 0) {
      return { ok: false, error: 'Keine gültigen Spielerprofile in der Datei gefunden.' };
    }

    const settings =
      obj.settings && typeof obj.settings === 'object'
        ? (obj.settings as Partial<AppSettings>)
        : undefined;

    return { ok: true, players, settings };
  } catch {
    return { ok: false, error: 'Die Datei konnte nicht als JSON gelesen werden.' };
  }
}
