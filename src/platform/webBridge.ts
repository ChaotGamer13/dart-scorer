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
import {
  COMPETITIONS_STORAGE_KEY,
  CompetitionRecord,
  MAX_WEB_COMPETITIONS,
  sanitizeCompetitionRecord,
} from '../lib/competitions';
import { PlatformBridge, PngSaveResult, SaveResult } from './PlatformBridge';

const MAX_WEB_MATCHES = 500;

function readCompetitionsWeb(): CompetitionRecord[] {
  try {
    const raw = localStorage.getItem(COMPETITIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(sanitizeCompetitionRecord)
      .filter((c): c is CompetitionRecord => c !== null)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    console.error('Failed to read competitions from localStorage', error);
    return [];
  }
}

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
  async saveCompetition(record: CompetitionRecord): Promise<SaveResult> {
    try {
      const clean = sanitizeCompetitionRecord(record);
      if (!clean) {
        return { ok: false, error: 'Ungültiger Wettbewerbs-Datensatz.' };
      }
      const existing = readCompetitionsWeb().filter((c) => c.id !== clean.id);
      const next = [clean, ...existing]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, MAX_WEB_COMPETITIONS);
      localStorage.setItem(COMPETITIONS_STORAGE_KEY, JSON.stringify(next));
      return { ok: true };
    } catch (error) {
      console.error('Failed to save competition to localStorage', error);
      return { ok: false, error: 'Wettbewerb konnte nicht gespeichert werden.' };
    }
  },
  async listCompetitions(): Promise<CompetitionRecord[]> {
    return readCompetitionsWeb();
  },
  async getCompetition(id: string): Promise<CompetitionRecord | null> {
    if (!id || typeof id !== 'string') return null;
    return readCompetitionsWeb().find((c) => c.id === id) ?? null;
  },
  async deleteCompetition(id: string): Promise<SaveResult> {
    try {
      const next = readCompetitionsWeb().filter((c) => c.id !== id);
      localStorage.setItem(COMPETITIONS_STORAGE_KEY, JSON.stringify(next));
      return { ok: true };
    } catch (error) {
      console.error('Failed to delete competition from localStorage', error);
      return { ok: false, error: 'Wettbewerb konnte nicht gelöscht werden.' };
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
  async savePngImage(defaultFileName: string, pngDataUrl: string): Promise<PngSaveResult> {
    if (typeof pngDataUrl !== 'string' || !pngDataUrl.startsWith('data:image/png;base64,')) {
      return { ok: false, error: 'Ungültige PNG-Bilddaten.' };
    }
    const safeName =
      defaultFileName
        .replace(/[^a-zA-Z0-9._-]/g, '-')
        .replace(/\.{2,}/g, '.')
        .slice(0, 100) || 'dart-scorer-export.png';
    const finalName = safeName.toLowerCase().endsWith('.png') ? safeName : `${safeName}.png`;

    try {
      const base64 = pngDataUrl.slice('data:image/png;base64,'.length);
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'image/png' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = finalName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { ok: true, filePath: finalName };
    } catch (error) {
      console.error('Failed to save PNG image in web browser', error);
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
