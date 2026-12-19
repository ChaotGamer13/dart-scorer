import { ActiveMatchSnapshot, MatchRecord } from '../types';
import {
  ACTIVE_MATCH_STORAGE_KEY,
  MATCHES_STORAGE_KEY,
  exportJsonFile,
  loadPlayersFromStorage,
  loadSettingsFromStorage,
  savePlayersToStorage,
  saveSettingsToStorage,
} from '../lib/storage';
import { PlatformBridge, SaveResult } from './PlatformBridge';

const MAX_WEB_MATCHES = 100;

function readMatchesWeb(): MatchRecord[] {
  try {
    const raw = localStorage.getItem(MATCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MatchRecord[]) : [];
  } catch {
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
    } catch {
      return { ok: false, error: 'Match-Verlauf konnte nicht gespeichert werden.' };
    }
  },
  async loadMatches(limit = 100): Promise<MatchRecord[]> {
    return readMatchesWeb().slice(0, limit);
  },
  async saveActiveMatch(snapshot: ActiveMatchSnapshot): Promise<SaveResult> {
    try {
      localStorage.setItem(ACTIVE_MATCH_STORAGE_KEY, JSON.stringify(snapshot));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Laufendes Match konnte nicht gesichert werden.' };
    }
  },
  async loadActiveMatch(): Promise<ActiveMatchSnapshot | null> {
    try {
      const raw = localStorage.getItem(ACTIVE_MATCH_STORAGE_KEY);
      if (!raw) return null;
      const parsed: unknown = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as ActiveMatchSnapshot) : null;
    } catch {
      return null;
    }
  },
  async clearActiveMatch(): Promise<SaveResult> {
    try {
      localStorage.removeItem(ACTIVE_MATCH_STORAGE_KEY);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  },
  async exportBackup(jsonContent, suggestedFileName) {
    return exportJsonFile(jsonContent, suggestedFileName);
  },
};
