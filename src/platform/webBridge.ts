import { ActiveMatchSnapshot, MatchRecord } from '../types';
import {
  ACTIVE_MATCH_STORAGE_KEY,
  MATCHES_STORAGE_KEY,
  exportJsonFile,
  loadPlayersFromStorage,
  loadSettingsFromStorage,
  normalizeActiveMatch,
  normalizeMatchRecord,
  savePlayersToStorage,
  saveSettingsToStorage,
} from '../lib/storage';
import { PlatformBridge, SaveResult } from './PlatformBridge';

const MAX_WEB_MATCHES = 500;

function readMatchesWeb(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(MATCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(normalizeMatchRecord)
      .filter((m): m is MatchRecord => m !== null);
  } catch (error) {
    console.error('Failed to read matches from localStorage', error);
    return [];
  }
}

export const webBridge: PlatformBridge = {
  runtime: 'web',
  loadPlayersSync: () => loadPlayersFromStorage(),
  loadSettingsSync: () => loadSettingsFromStorage(),
  async loadPlayers() {
    return loadPlayersFromStorage();
  },
  async savePlayers(players) {
    return savePlayersToStorage(players);
  },
  async loadSettings() {
    return loadSettingsFromStorage();
  },
  async saveSettings(settings) {
    return saveSettingsToStorage(settings);
  },
  async saveMatch(record): Promise<SaveResult> {
    try {
      const existing = readMatchesWeb();
      const next: MatchRecord[] = [{ ...record, id: Date.now() }, ...existing].slice(
        0,
        MAX_WEB_MATCHES
      );
      localStorage.setItem(MATCHES_STORAGE_KEY, JSON.stringify(next));
      return { ok: true };
    } catch (error) {
      console.error('Failed to save match to localStorage', error);
      return { ok: false, error: 'Match-Verlauf konnte nicht gespeichert werden.' };
    }
  },
  async loadMatches(limit = 100): Promise<MatchRecord[]> {
    return readMatchesWeb().slice(0, Math.max(1, Math.min(MAX_WEB_MATCHES, limit)));
  },
  async saveActiveMatch(snapshot: ActiveMatchSnapshot): Promise<SaveResult> {
    try {
      localStorage.setItem(ACTIVE_MATCH_STORAGE_KEY, JSON.stringify(snapshot));
      return { ok: true };
    } catch (error) {
      console.error('Failed to save active match to localStorage', error);
      return { ok: false, error: 'Laufendes Match konnte nicht gesichert werden.' };
    }
  },
  async loadActiveMatch(): Promise<ActiveMatchSnapshot | null> {
    try {
      const raw = localStorage.getItem(ACTIVE_MATCH_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return normalizeActiveMatch(parsed);
    } catch (error) {
      console.error('Failed to load active match from localStorage', error);
      return null;
    }
  },
  async clearActiveMatch(): Promise<SaveResult> {
    try {
      localStorage.removeItem(ACTIVE_MATCH_STORAGE_KEY);
      return { ok: true };
    } catch (error) {
      console.error('Failed to clear active match from localStorage', error);
      return { ok: false, error: 'Laufendes Match konnte nicht gelöscht werden.' };
    }
  },
  async exportBackup(jsonContent, suggestedFileName) {
    return exportJsonFile(jsonContent, suggestedFileName);
  },
  async exportImage(blob, suggestedFileName): Promise<SaveResult> {
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = suggestedFileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true };
    } catch (error) {
      console.error('Failed to export PNG image', error);
      return { ok: false, error: 'Bilddatei konnte nicht gespeichert werden.' };
    }
  },
  supportsScoreboard: false,
  async openScoreboardWindow() {
    return { ok: false, error: 'Zweitmonitor-Scoreboard ist nur in der Desktop-App verfügbar.' };
  },
  async closeScoreboardWindow() {
    return { ok: true };
  },
  async isScoreboardOpen() {
    return false;
  },
  async emitGameState() {
    // Safe no-op on Web/PWA
  },
  async subscribeGameState() {
    return () => {};
  },
  supportsAutoUpdate: false,
  async checkForUpdates() {
    return null;
  },
  async downloadAndInstallUpdate() {
    return { ok: false, error: 'Auto-Updates sind nur in der Desktop-App verfügbar.' };
  },
};
