import {
  AroundTheClockGameMode,
  CricketGameMode,
  HalveItGameMode,
  KillerGameMode,
  ShanghaiGameMode,
  X01GameMode,
} from './lib/constants';
import { CustomSegmentBestMap } from './lib/customSegmentEngine';
import { TournamentState } from './lib/tournamentEngine';
import { LeagueState } from './lib/leagueEngine';
import { Keybindings } from './lib/keybindings';
import { PlayerAvatarIcon } from './lib/playerProfileMeta';

export type Multiplier = 'S' | 'D' | 'T';

export type OutMode = 'double' | 'straight' | 'master';
export type InMode = 'straight' | 'double';
export type InputMode = 'dart' | 'visit' | 'board';
export type CricketVariant = 'standard' | 'cutthroat';
export type AroundTheClockVariant = 'all' | 'singles' | 'doubles' | 'triples';
export type ShanghaiRange = 'classic' | 'high';
export type Language = 'en' | 'de';

export interface AppSettings {
  scale: number;
  theme: 'light' | 'dark';
  language: Language;
  accentColor: string;
  masterVolume: number;
  announcerVolume: number;
  sfxVolume: number;
  uiVolume: number;
  showCheckoutSuggestion: boolean;
  defaultInputMode: InputMode;
  autoAdvanceTurn: boolean;
  keepScreenAwake: boolean;
  checkoutTrainerBestQuote?: number;
  checkoutTrainerBestStreak?: number;
  bobs27BestScore?: number;
  bobs27BestRound?: number;
  bobs27BestCompletionRate?: number;
  atcBestDarts?: number;
  jdcBestScore?: number;
  jdcHistory?: number[];
  customSegmentBests?: CustomSegmentBestMap;
  activeTournament?: TournamentState | null;
  activeLeague?: LeagueState | null;
  keybindings?: Keybindings;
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
  first9Darts: number;
  first9Points: number;
  first9Average: number;
  bestLegDarts: number | null;
  cricketSpiele: number;
  cricketSiege: number;
  cricketStandardSpiele: number;
  cricketCutThroatSpiele: number;
  cricketTotalMarks: number;
  cricketTotalDarts: number;
  cricketMprHistory: number[];
}

export interface SpielerProfil {
  id: number;
  name: string;
  nickname?: string;
  avatarIcon?: PlayerAvatarIcon;
  accentColor?: string;
  isBot?: boolean;
  botTargetAverage?: number;
  botTargetMpr?: number;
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
  setsToWin?: number;
  outMode: OutMode;
  inMode: InMode;
  playerStartingScores?: Record<number, number>;
  teamMode?: boolean;
  teamNames?: [string, string];
}

export interface CricketConfig {
  mode: CricketGameMode;
  variant: CricketVariant;
  teamMode?: boolean;
  teamNames?: [string, string];
}

export interface AroundTheClockConfig {
  mode: AroundTheClockGameMode;
  variant: AroundTheClockVariant;
  fastTrack: boolean;
}

export interface ShanghaiConfig {
  mode: ShanghaiGameMode;
  range: ShanghaiRange;
}

export interface KillerConfig {
  mode: KillerGameMode;
  maxLives: 3 | 5;
  playerNumbers: number[];
}

export interface HalveItConfig {
  mode: HalveItGameMode;
}

export type GameConfig =
  | X01Config
  | CricketConfig
  | AroundTheClockConfig
  | ShanghaiConfig
  | KillerConfig
  | HalveItConfig;

export type SegmentHitMap = Record<string, number>;

export interface DoubleAttemptEntry {
  attempts: number;
  hits: number;
}

export type DoubleAttemptMap = Record<string, DoubleAttemptEntry>;

export interface X01MatchPlayerSummary {
  id: number;
  name: string;
  isBot?: boolean;
  teamIndex?: 0 | 1;
  teamName?: string;
  startingScore?: number;
  legsWon: number;
  setsWon?: number;
  totalLegsWon?: number;
  matchPointsScored: number;
  matchDartsThrown: number;
  matchAverage: number;
  first9Darts: number;
  first9Points: number;
  first9Average: number;
  bestLegDarts: number | null;
  count180: number;
  count140Plus: number;
  count100Plus: number;
  checkoutAttempts: number;
  checkoutHits: number;
  highestVisit: number;
  highestCheckout: number;
  segmentHits?: SegmentHitMap;
  doubleStats?: DoubleAttemptMap;
}

export interface CricketMatchPlayerSummary {
  id: number;
  name: string;
  isBot?: boolean;
  teamIndex?: 0 | 1;
  teamName?: string;
  score: number;
  totalMarks: number;
  dartsThrown: number;
  mpr: number;
}

export interface MatchParticipantRecord {
  id: number;
  name: string;
  isBot?: boolean;
  teamIndex?: 0 | 1;
  teamName?: string;
  // X01 fields
  startingScore?: number;
  legsWon?: number;
  setsWon?: number;
  average?: number;
  first9Average?: number;
  checkoutPercent?: number;
  bestVisit?: number;
  bestLegDarts?: number;
  count180?: number;
  highestCheckout?: number;
  segmentHits?: SegmentHitMap;
  doubleStats?: DoubleAttemptMap;
  // Cricket fields
  score?: number;
  mpr?: number;
  totalMarks?: number;
}

export interface MatchRecordSummary {
  variant: string;
  winnerName: string;
  participants: MatchParticipantRecord[];
}

export interface MatchRecord {
  id?: number;
  mode: 'x01' | 'cricket';
  playedAt: string;
  winnerId: number | null;
  summary: MatchRecordSummary;
}

export interface ActiveMatchSnapshot {
  savedAt: string;
  players: SpielerProfil[];
  config: GameConfig;
  engineState: unknown;
}

export interface BackupEntry {
  fileName: string;
  sizeBytes: number;
  modifiedAt: string | null;
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  players: SpielerProfil[];
  settings: AppSettings;
}
