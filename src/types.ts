import { CricketGameMode, X01GameMode } from './lib/constants';

export type Multiplier = 'S' | 'D' | 'T';

export type OutMode = 'double' | 'straight' | 'master';
export type InMode = 'straight' | 'double';
export type InputMode = 'dart' | 'visit';
export type CricketVariant = 'standard' | 'cutthroat';

export interface AppSettings {
  scale: number;
  theme: 'light' | 'dark';
  accentColor: string;
  masterVolume: number;
  announcerVolume: number;
  sfxVolume: number;
  uiVolume: number;
  showCheckoutSuggestion: boolean;
  defaultInputMode: InputMode;
  autoAdvanceTurn: boolean;
  keepScreenAwake: boolean;
}

export interface Statistiken {
  gespielteSpiele: number;
  gewonneneSpiele: number;
  x01Spiele: number;
  threeDartAverage: number;
  totalPointsScored: number;
  totalDartsThrown: number;
  checkoutVersuche: number;
  checkoutTreffer: number;
  checkoutQuote: number;
  anzahl180er: number;
  anzahl140Plus: number;
  anzahl100Plus: number;
  highestScore: number;
  highestCheckout: number;
  averageHistory: number[];
}

export interface SpielerProfil {
  id: number;
  name: string;
  isBot?: boolean;
  botTargetAverage?: number;
  statistiken: Statistiken;
}

export interface DartThrow {
  value: number;
  multiplier: Multiplier;
  display: string;
  points: number;
}

export interface X01Config {
  mode: X01GameMode;
  legsToWin: number;
  outMode: OutMode;
  inMode: InMode;
}

export interface CricketConfig {
  mode: CricketGameMode;
  variant: CricketVariant;
}

export type GameConfig = X01Config | CricketConfig;

export interface X01MatchPlayerSummary {
  id: number;
  name: string;
  isBot?: boolean;
  legsWon: number;
  matchPointsScored: number;
  matchDartsThrown: number;
  matchAverage: number;
  count180: number;
  count140Plus: number;
  count100Plus: number;
  checkoutAttempts: number;
  checkoutHits: number;
  highestVisit: number;
  highestCheckout: number;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  players: SpielerProfil[];
  settings: AppSettings;
}
