import {
  exportJsonFile,
  loadPlayersFromStorage,
  loadSettingsFromStorage,
  savePlayersToStorage,
  saveSettingsToStorage,
} from '../lib/storage';
import { PlatformBridge } from './PlatformBridge';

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
  async exportBackup(jsonContent, suggestedFileName) {
    return exportJsonFile(jsonContent, suggestedFileName);
  },
};
