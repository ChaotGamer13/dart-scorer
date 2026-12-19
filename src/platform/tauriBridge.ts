import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import {
  ActiveMatchSnapshot,
  AppSettings,
  BackupEntry,
  MatchRecord,
  MatchRecordSummary,
  SpielerProfil,
} from '../types';
import { defaultSettings, normalizePlayer, sanitizeSettings } from '../lib/storage';
import {
  BackupCreateResult,
  PlatformBridge,
  SaveResult,
  StorageChangeResult,
  StorageInfo,
} from './PlatformBridge';

interface RawMatchPayload {
  id: number | null;
  mode: string;
  playedAt: string;
  winnerId: number | null;
  summaryJson: MatchRecordSummary;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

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
      return raw.map((r) => ({
        id: r.id ?? undefined,
        mode: r.mode === 'cricket' ? 'cricket' : 'x01',
        playedAt: r.playedAt,
        winnerId: r.winnerId,
        summary: r.summaryJson,
      }));
    } catch {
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
      const raw = await invoke<ActiveMatchSnapshot | null>('load_active_match');
      return raw ?? null;
    } catch {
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
    } catch {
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
};
