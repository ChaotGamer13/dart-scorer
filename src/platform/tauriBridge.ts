import { invoke } from '@tauri-apps/api/core';
import { emit, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';
import { check } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import {
  ScoreboardStatePayload,
  validateScoreboardState,
} from '../lib/scoreboard';
import {
  ActiveMatchSnapshot,
  AppSettings,
  BackupEntry,
  MatchRecord,
  MatchRecordSummary,
  SpielerProfil,
} from '../types';
import {
  defaultSettings,
  normalizeActiveMatch,
  normalizeMatchRecord,
  normalizePlayer,
  sanitizeSettings,
} from '../lib/storage';
import { CompetitionRecord, sanitizeCompetitionRecord } from '../lib/competitions';
import { isTauriRuntime } from './runtime';
import {
  BackupCreateResult,
  PlatformBridge,
  PngSaveResult,
  SaveResult,
  StorageChangeResult,
  StorageInfo,
  UpdateInfo,
} from './PlatformBridge';

interface RawMatchPayload {
  id: number | null;
  mode: string;
  playedAt: string;
  winnerId: number | null;
  summaryJson: MatchRecordSummary;
}

export { isTauriRuntime };

const SCOREBOARD_LABEL = 'scoreboard';
const SCOREBOARD_EVENT = 'dart-scorer:scoreboard-state';
const SCOREBOARD_READY_EVENT = 'dart-scorer:scoreboard-ready';

let lastEmittedScoreboardState: ScoreboardStatePayload = { mode: 'idle' };
let readyUnlisten: (() => void) | null = null;

export const tauriBridge: PlatformBridge = {
  runtime: 'desktop',

  async loadPlayers(): Promise<SpielerProfil[]> {
    const raw = await invoke<unknown>('load_players');
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizePlayer).filter((p): p is SpielerProfil => p !== null);
  },

  async savePlayers(players: SpielerProfil[]): Promise<SaveResult> {
    try {
      await invoke('save_players', { players });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'SQLite-Speicherung fehlgeschlagen.',
      };
    }
  },

  async loadSettings(): Promise<AppSettings> {
    const raw = await invoke<unknown>('load_settings');
    return sanitizeSettings(raw, defaultSettings);
  },

  async saveSettings(settings: AppSettings): Promise<SaveResult> {
    try {
      await invoke('save_settings', { settings });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Einstellungen konnten nicht gespeichert werden.',
      };
    }
  },

  async saveMatch(record: MatchRecord): Promise<SaveResult> {
    try {
      await invoke('save_match', {
        mode: record.mode,
        playedAt: record.playedAt,
        winnerId: record.winnerId,
        summaryJson: record.summary,
      });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Match konnte nicht gespeichert werden.',
      };
    }
  },

  async loadMatches(limit = 100): Promise<MatchRecord[]> {
    try {
      const raw = await invoke<RawMatchPayload[]>('load_matches', { limit });
      if (!Array.isArray(raw)) return [];
      return raw
        .map((r) =>
          normalizeMatchRecord({
            id: r.id ?? undefined,
            mode: r.mode,
            playedAt: r.playedAt,
            winnerId: r.winnerId,
            summary: r.summaryJson,
          })
        )
        .filter((m): m is MatchRecord => m !== null);
    } catch (error) {
      console.error('Failed to load matches from SQLite', error);
      return [];
    }
  },

  async saveActiveMatch(snapshot: ActiveMatchSnapshot): Promise<SaveResult> {
    try {
      await invoke('save_active_match', { payload: snapshot });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Laufendes Match konnte nicht gespeichert werden.',
      };
    }
  },

  async loadActiveMatch(): Promise<ActiveMatchSnapshot | null> {
    try {
      const raw = await invoke<unknown>('load_active_match');
      return normalizeActiveMatch(raw);
    } catch (error) {
      console.error('Failed to load active match from SQLite', error);
      return null;
    }
  },

  async clearActiveMatch(): Promise<SaveResult> {
    try {
      await invoke('clear_active_match');
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Laufendes Match konnte nicht gelöscht werden.',
      };
    }
  },

  async saveCompetition(record: CompetitionRecord): Promise<SaveResult> {
    try {
      const clean = sanitizeCompetitionRecord(record);
      if (!clean) {
        return { ok: false, error: 'Ungültiger Wettbewerbs-Datensatz.' };
      }
      await invoke('save_competition', {
        id: clean.id,
        compType: clean.type,
        title: clean.title,
        status: clean.status,
        createdAt: clean.createdAt,
        updatedAt: clean.updatedAt,
        payloadJson: clean.payload,
      });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Wettbewerb konnte nicht gespeichert werden.',
      };
    }
  },

  async listCompetitions(): Promise<CompetitionRecord[]> {
    try {
      const raw = await invoke<unknown>('list_competitions');
      if (!Array.isArray(raw)) return [];
      return raw
        .map(sanitizeCompetitionRecord)
        .filter((c): c is CompetitionRecord => c !== null);
    } catch (error) {
      console.error('Failed to list competitions from SQLite', error);
      return [];
    }
  },

  async getCompetition(id: string): Promise<CompetitionRecord | null> {
    try {
      const raw = await invoke<unknown>('get_competition', { id });
      return raw ? sanitizeCompetitionRecord(raw) : null;
    } catch (error) {
      console.error('Failed to load competition from SQLite', error);
      return null;
    }
  },

  async deleteCompetition(id: string): Promise<SaveResult> {
    try {
      await invoke('delete_competition', { id });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Wettbewerb konnte nicht gelöscht werden.',
      };
    }
  },

  async exportBackup(jsonContent: string, suggestedFileName: string): Promise<SaveResult> {
    try {
      await invoke('export_backup', { jsonContent, suggestedFileName });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Export abgebrochen oder fehlgeschlagen.',
      };
    }
  },

  async exportImage(blob: Blob, suggestedFileName: string): Promise<SaveResult> {
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            resolve(reader.result);
          } else {
            reject(new Error('Invalid PNG data URL'));
          }
        };
        reader.onerror = () => reject(new Error('Failed to read PNG blob'));
        reader.readAsDataURL(blob);
      });
      const res = await this.savePngImage(suggestedFileName, dataUrl);
      if (res.cancelled) {
        return { ok: true };
      }
      return { ok: res.ok, error: res.error };
    } catch (error) {
      console.error('Failed to export PNG image in desktop webview', error);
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
      const savedPath = await invoke<string | null>('save_png_file', {
        defaultFileName: finalName,
        base64Data: pngDataUrl,
      });
      if (!savedPath) {
        return { ok: true, cancelled: true };
      }
      return { ok: true, filePath: savedPath };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'PNG-Datei konnte nicht gespeichert werden.',
      };
    }
  },

  async getStorageInfo(): Promise<StorageInfo> {
    return invoke<StorageInfo>('get_storage_info');
  },

  async chooseStorageDirectory(): Promise<StorageChangeResult> {
    try {
      return await invoke<StorageChangeResult>('choose_storage_directory');
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Speicherordner konnte nicht geändert werden.',
      };
    }
  },

  async resetStorageDirectory(): Promise<StorageChangeResult> {
    try {
      return await invoke<StorageChangeResult>('reset_storage_directory');
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Standardpfad konnte nicht wiederhergestellt werden.',
      };
    }
  },

  async openStorageDirectory(): Promise<SaveResult> {
    try {
      await invoke('open_storage_directory');
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Speicherordner konnte nicht geöffnet werden.',
      };
    }
  },

  async createBackupNow(): Promise<BackupCreateResult> {
    try {
      return await invoke<BackupCreateResult>('create_backup_now');
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Backup konnte nicht erstellt werden.',
      };
    }
  },

  async listBackups(): Promise<BackupEntry[]> {
    try {
      return await invoke<BackupEntry[]>('list_backups');
    } catch (error) {
      console.error('Failed to list backups from SQLite storage', error);
      return [];
    }
  },

  async restoreBackup(fileName: string): Promise<SaveResult> {
    try {
      await invoke('restore_backup', { fileName });
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: typeof error === 'string' ? error : 'Backup konnte nicht wiederhergestellt werden.',
      };
    }
  },

  async toggleFullscreen(): Promise<boolean> {
    const win = getCurrentWindow();
    const isFull = await win.isFullscreen();
    await win.setFullscreen(!isFull);
    return !isFull;
  },

  supportsScoreboard: true,

  async openScoreboardWindow(): Promise<SaveResult> {
    try {
      const existing = await WebviewWindow.getByLabel(SCOREBOARD_LABEL);
      if (existing) {
        await existing.setFocus();
        await emit(SCOREBOARD_EVENT, lastEmittedScoreboardState);
        return { ok: true };
      }

      if (!readyUnlisten) {
        readyUnlisten = await listen(SCOREBOARD_READY_EVENT, () => {
          void emit(SCOREBOARD_EVENT, lastEmittedScoreboardState);
        });
      }

      const win = new WebviewWindow(SCOREBOARD_LABEL, {
        url: '/?view=scoreboard',
        title: 'Dart Scorer Pro — TV Scoreboard',
        width: 1280,
        height: 720,
        minWidth: 800,
        minHeight: 500,
        center: true,
        resizable: true,
      });

      await new Promise<void>((resolve, reject) => {
        void win.once('tauri://created', () => resolve());
        void win.once('tauri://error', (e) =>
          reject(new Error(typeof e.payload === 'string' ? e.payload : 'Fenster konnte nicht geöffnet werden.'))
        );
      });

      return { ok: true };
    } catch (error) {
      console.error('Failed to open scoreboard window', error);
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Scoreboard-Fenster konnte nicht geöffnet werden.',
      };
    }
  },

  async closeScoreboardWindow(): Promise<SaveResult> {
    try {
      const existing = await WebviewWindow.getByLabel(SCOREBOARD_LABEL);
      if (existing) {
        await existing.close();
      }
      return { ok: true };
    } catch (error) {
      console.error('Failed to close scoreboard window', error);
      return { ok: false, error: 'Scoreboard-Fenster konnte nicht geschlossen werden.' };
    }
  },

  async isScoreboardOpen(): Promise<boolean> {
    try {
      const existing = await WebviewWindow.getByLabel(SCOREBOARD_LABEL);
      return existing !== null;
    } catch {
      return false;
    }
  },

  async emitGameState(payload: ScoreboardStatePayload): Promise<void> {
    lastEmittedScoreboardState = payload;
    try {
      await emit(SCOREBOARD_EVENT, payload);
    } catch (error) {
      console.error('Failed to emit scoreboard state', error);
    }
  },

  async subscribeGameState(
    callback: (payload: ScoreboardStatePayload) => void
  ): Promise<() => void> {
    const unlisten = await listen<unknown>(SCOREBOARD_EVENT, (event) => {
      const validated = validateScoreboardState(event.payload);
      if (validated) {
        callback(validated);
      }
    });
    // Ask main window for the latest live state immediately
    void emit(SCOREBOARD_READY_EVENT, {});
    return unlisten;
  },

  supportsAutoUpdate: true,

  async checkForUpdates(): Promise<UpdateInfo | null> {
    try {
      const update = await check();
      if (!update) return null;
      return {
        version: update.version,
        body: update.body ?? '',
        date: update.date,
      };
    } catch (error) {
      // Offline mode at the dartboard or GitHub unreachable — fail silently without crashing
      console.warn('Update check skipped/failed (offline or unreachable):', error);
      return null;
    }
  },

  async downloadAndInstallUpdate(
    onProgress?: (percent: number | null) => void
  ): Promise<SaveResult> {
    try {
      const update = await check();
      if (!update) {
        return { ok: false, error: 'Kein Update verfügbar.' };
      }

      let totalBytes: number | null = null;
      let downloadedBytes = 0;

      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') {
          totalBytes =
            typeof event.data.contentLength === 'number' && event.data.contentLength > 0
              ? event.data.contentLength
              : null;
          onProgress?.(totalBytes ? 0 : null);
        } else if (event.event === 'Progress') {
          downloadedBytes += event.data.chunkLength;
          if (totalBytes) {
            onProgress?.(Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)));
          } else {
            onProgress?.(null);
          }
        } else if (event.event === 'Finished') {
          onProgress?.(100);
        }
      });

      await relaunch();
      return { ok: true };
    } catch (error) {
      console.error('Update download/install failed:', error);
      return {
        ok: false,
        error:
          error instanceof Error
            ? `Update fehlgeschlagen: ${error.message}`
            : 'Update konnte nicht installiert werden.',
      };
    }
  },
};
