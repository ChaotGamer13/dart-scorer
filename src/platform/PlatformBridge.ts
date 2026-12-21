import {
  ActiveMatchSnapshot,
  AppSettings,
  BackupEntry,
  MatchRecord,
  SpielerProfil,
} from '../types';
import { ScoreboardStatePayload } from '../lib/scoreboard';
import { CompetitionRecord } from '../lib/competitions';

export interface SaveResult {
  ok: boolean;
  error?: string;
}

export interface PngSaveResult {
  ok: boolean;
  cancelled?: boolean;
  filePath?: string;
  error?: string;
}

export interface StorageInfo {
  currentPath: string;
  defaultPath: string;
  dbFilePath: string;
  isCustomPath: boolean;
  backupCount: number;
  lastBackupAt: string | null;
}

export interface StorageChangeResult {
  ok: boolean;
  cancelled?: boolean;
  newPath?: string;
  error?: string;
}

export interface BackupCreateResult {
  ok: boolean;
  fileName?: string;
  error?: string;
}

export interface UpdateInfo {
  version: string;
  body: string;
  date?: string;
}

export interface PlatformBridge {
  readonly runtime: 'web' | 'desktop';
  loadPlayersSync?: () => SpielerProfil[];
  loadSettingsSync?: () => AppSettings;
  loadPlayers(): Promise<SpielerProfil[]>;
  savePlayers(players: SpielerProfil[]): Promise<SaveResult>;
  loadSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<SaveResult>;
  saveMatch(record: MatchRecord): Promise<SaveResult>;
  loadMatches(limit?: number): Promise<MatchRecord[]>;
  saveActiveMatch(snapshot: ActiveMatchSnapshot): Promise<SaveResult>;
  loadActiveMatch(): Promise<ActiveMatchSnapshot | null>;
  clearActiveMatch(): Promise<SaveResult>;
  saveCompetition(record: CompetitionRecord): Promise<SaveResult>;
  listCompetitions(): Promise<CompetitionRecord[]>;
  getCompetition(id: string): Promise<CompetitionRecord | null>;
  deleteCompetition(id: string): Promise<SaveResult>;
  exportBackup(jsonContent: string, suggestedFileName: string): Promise<SaveResult>;
  exportImage(blob: Blob, suggestedFileName: string): Promise<SaveResult>;
  savePngImage(defaultFileName: string, pngDataUrl: string): Promise<PngSaveResult>;
  getStorageInfo?: () => Promise<StorageInfo>;
  chooseStorageDirectory?: () => Promise<StorageChangeResult>;
  resetStorageDirectory?: () => Promise<StorageChangeResult>;
  openStorageDirectory?: () => Promise<SaveResult>;
  createBackupNow?: () => Promise<BackupCreateResult>;
  listBackups?: () => Promise<BackupEntry[]>;
  restoreBackup?: (fileName: string) => Promise<SaveResult>;
  toggleFullscreen?: () => Promise<boolean>;
  supportsScoreboard?: boolean;
  openScoreboardWindow?: () => Promise<SaveResult>;
  closeScoreboardWindow?: () => Promise<SaveResult>;
  isScoreboardOpen?: () => Promise<boolean>;
  emitGameState?: (payload: ScoreboardStatePayload) => Promise<void>;
  subscribeGameState?: (callback: (payload: ScoreboardStatePayload) => void) => Promise<() => void>;
  supportsAutoUpdate?: boolean;
  checkForUpdates?: () => Promise<UpdateInfo | null>;
  downloadAndInstallUpdate?: (onProgress?: (percent: number | null) => void) => Promise<SaveResult>;
}
