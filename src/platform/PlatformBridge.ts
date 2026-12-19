import { AppSettings, SpielerProfil } from '../types';

export interface SaveResult {
  ok: boolean;
  error?: string;
}

export interface PlatformBridge {
  readonly runtime: 'web' | 'desktop';
  loadPlayersSync?: () => SpielerProfil[];
  loadSettingsSync?: () => AppSettings;
  loadPlayers(): Promise<SpielerProfil[]>;
  savePlayers(players: SpielerProfil[]): Promise<SaveResult>;
  loadSettings(): Promise<AppSettings>;
  saveSettings(settings: AppSettings): Promise<SaveResult>;
  exportBackup(jsonContent: string, suggestedFileName: string): Promise<SaveResult>;
}
