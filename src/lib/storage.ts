import {
  ActiveMatchSnapshot,
  AppSettings,
  BackupPayload,
  GameConfig,
  MatchParticipantRecord,
  MatchRecord,
  SpielerProfil,
  Statistiken,
} from '../types';
import { sanitizeDoubleStats, sanitizeSegmentHits } from './dartboardStats';
import { sanitizeCustomSegmentBests } from './customSegmentEngine';
import { sanitizeTournamentState } from './tournamentEngine';
import { sanitizeLeagueState } from './leagueEngine';
import { DEFAULT_KEYBINDINGS, sanitizeKeybindings } from './keybindings';
import { sanitizeAvatarIcon, sanitizeNickname, sanitizePlayerColor } from './playerProfileMeta';
import { isValidX01StartingScore } from './x01Engine';

export const PLAYERS_STORAGE_KEY = 'dart-scorer-players';
export const SETTINGS_STORAGE_KEY = 'dart-scorer-settings';
export const MATCHES_STORAGE_KEY = 'dart-scorer-matches';
export const ACTIVE_MATCH_STORAGE_KEY = 'dart-scorer-active-match';

export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;
export const MAX_IMPORTED_PLAYERS = 200;
export const MAX_PLAYER_NAME_LENGTH = 50;
export const MAX_MATCH_PARTICIPANTS = 8;
export const MAX_MATCH_VARIANT_LENGTH = 60;
export const MAX_PLAYED_AT_LENGTH = 40;

const VALID_X01_MODES: ReadonlySet<number> = new Set([101, 201, 301, 401, 501, 701]);

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

function clampNumber(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
  round = false
): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const clamped = Math.max(min, Math.min(max, value));
  return round ? Math.round(clamped) : clamped;
}

export function sanitizeSettings(
  raw: unknown,
  fallback: AppSettings = defaultSettings
): AppSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const hasOwn = (key: string) => Object.prototype.hasOwnProperty.call(obj, key);

  const theme = hasOwn('theme')
    ? obj.theme === 'light'
      ? 'light'
      : obj.theme === 'dark'
        ? 'dark'
        : fallback.theme
    : fallback.theme;

  const language = hasOwn('language')
    ? obj.language === 'de'
      ? 'de'
      : obj.language === 'en'
        ? 'en'
        : fallback.language
    : fallback.language;

  const defaultInputMode = hasOwn('defaultInputMode')
    ? obj.defaultInputMode === 'visit'
      ? 'visit'
      : obj.defaultInputMode === 'board'
        ? 'board'
        : obj.defaultInputMode === 'dart'
          ? 'dart'
          : fallback.defaultInputMode
    : fallback.defaultInputMode;

  const accentColor =
    hasOwn('accentColor') &&
    typeof obj.accentColor === 'string' &&
    HEX_COLOR_RE.test(obj.accentColor)
      ? obj.accentColor
      : fallback.accentColor;

  const bool = (key: keyof AppSettings, fb: boolean): boolean =>
    hasOwn(key) && typeof obj[key] === 'boolean' ? (obj[key] as boolean) : fb;

  return {
    scale: hasOwn('scale') ? clampNumber(obj.scale, 0.8, 1.25, fallback.scale) : fallback.scale,
    theme,
    language,
    accentColor,
    masterVolume: hasOwn('masterVolume')
      ? clampNumber(obj.masterVolume, 0, 100, fallback.masterVolume, true)
      : fallback.masterVolume,
    announcerVolume: hasOwn('announcerVolume')
      ? clampNumber(obj.announcerVolume, 0, 100, fallback.announcerVolume, true)
      : fallback.announcerVolume,
    sfxVolume: hasOwn('sfxVolume')
      ? clampNumber(obj.sfxVolume, 0, 100, fallback.sfxVolume, true)
      : fallback.sfxVolume,
    uiVolume: hasOwn('uiVolume')
      ? clampNumber(obj.uiVolume, 0, 100, fallback.uiVolume, true)
      : fallback.uiVolume,
    showCheckoutSuggestion: bool('showCheckoutSuggestion', fallback.showCheckoutSuggestion),
    defaultInputMode,
    autoAdvanceTurn: bool('autoAdvanceTurn', fallback.autoAdvanceTurn),
    keepScreenAwake: bool('keepScreenAwake', fallback.keepScreenAwake),
    checkoutTrainerBestQuote: hasOwn('checkoutTrainerBestQuote')
      ? clampNumber(obj.checkoutTrainerBestQuote, 0, 100, fallback.checkoutTrainerBestQuote ?? 0)
      : (fallback.checkoutTrainerBestQuote ?? 0),
    checkoutTrainerBestStreak: hasOwn('checkoutTrainerBestStreak')
      ? clampNumber(
          obj.checkoutTrainerBestStreak,
          0,
          100000,
          fallback.checkoutTrainerBestStreak ?? 0,
          true
        )
      : (fallback.checkoutTrainerBestStreak ?? 0),
    bobs27BestScore: hasOwn('bobs27BestScore')
      ? clampNumber(obj.bobs27BestScore, -1000, 10000, fallback.bobs27BestScore ?? 0, true)
      : (fallback.bobs27BestScore ?? 0),
    bobs27BestRound: hasOwn('bobs27BestRound')
      ? clampNumber(obj.bobs27BestRound, 0, 21, fallback.bobs27BestRound ?? 0, true)
      : (fallback.bobs27BestRound ?? 0),
    bobs27BestCompletionRate: hasOwn('bobs27BestCompletionRate')
      ? clampNumber(
          obj.bobs27BestCompletionRate,
          0,
          100,
          fallback.bobs27BestCompletionRate ?? 0
        )
      : (fallback.bobs27BestCompletionRate ?? 0),
    atcBestDarts: hasOwn('atcBestDarts')
      ? clampNumber(obj.atcBestDarts, 0, 10000, fallback.atcBestDarts ?? 0, true)
      : (fallback.atcBestDarts ?? 0),
    jdcBestScore: hasOwn('jdcBestScore')
      ? clampNumber(obj.jdcBestScore, 0, 5000, fallback.jdcBestScore ?? 0, true)
      : (fallback.jdcBestScore ?? 0),
    jdcHistory:
      hasOwn('jdcHistory') && Array.isArray(obj.jdcHistory)
        ? obj.jdcHistory
            .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
            .map((n) => Math.max(0, Math.min(5000, Math.round(n))))
            .slice(-20)
        : (fallback.jdcHistory ?? []),
    customSegmentBests: hasOwn('customSegmentBests')
      ? sanitizeCustomSegmentBests(obj.customSegmentBests)
      : sanitizeCustomSegmentBests(fallback.customSegmentBests),
    activeTournament: hasOwn('activeTournament')
      ? obj.activeTournament
        ? sanitizeTournamentState(obj.activeTournament)
        : null
      : (fallback.activeTournament ?? null),
    activeLeague: hasOwn('activeLeague')
      ? obj.activeLeague
        ? sanitizeLeagueState(obj.activeLeague)
        : null
      : (fallback.activeLeague ?? null),
    keybindings: hasOwn('keybindings')
      ? sanitizeKeybindings(obj.keybindings, DEFAULT_KEYBINDINGS)
      : sanitizeKeybindings(fallback.keybindings, DEFAULT_KEYBINDINGS),
  };
}

export const defaultSettings: AppSettings = {
  scale: 1.0,
  theme: 'dark',
  language: 'en',
  accentColor: '#1f8a4c',
  masterVolume: 100,
  announcerVolume: 100,
  sfxVolume: 100,
  uiVolume: 80,
  showCheckoutSuggestion: true,
  defaultInputMode: 'dart',
  autoAdvanceTurn: true,
  keepScreenAwake: true,
  checkoutTrainerBestQuote: 0,
  checkoutTrainerBestStreak: 0,
  bobs27BestScore: 0,
  bobs27BestRound: 0,
  bobs27BestCompletionRate: 0,
  atcBestDarts: 0,
  jdcBestScore: 0,
  jdcHistory: [],
  customSegmentBests: {},
  activeTournament: null,
  activeLeague: null,
  keybindings: { ...DEFAULT_KEYBINDINGS },
};

export function createEmptyStats(): Statistiken {
  return {
    gespielteSpiele: 0,
    gewonneneSpiele: 0,
    x01Spiele: 0,
    threeDartAverage: 0,
    totalPointsScored: 0,
    totalDartsThrown: 0,
    checkoutVersuche: 0,
    checkoutTreffer: 0,
    checkoutQuote: 0,
    anzahl180er: 0,
    anzahl140Plus: 0,
    anzahl100Plus: 0,
    highestScore: 0,
    highestCheckout: 0,
    averageHistory: [],
    first9Darts: 0,
    first9Points: 0,
    first9Average: 0,
    bestLegDarts: null,
    cricketSpiele: 0,
    cricketSiege: 0,
    cricketStandardSpiele: 0,
    cricketCutThroatSpiele: 0,
    cricketTotalMarks: 0,
    cricketTotalDarts: 0,
    cricketMprHistory: [],
  };
}

/**
 * Safely migrates legacy player objects from earlier versions of Dart Scorer
 * so no existing localStorage data is ever lost.
 */
export function normalizePlayer(raw: unknown): SpielerProfil | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'number' || !Number.isFinite(obj.id) || typeof obj.name !== 'string') {
    return null;
  }
  const trimmedName = obj.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!trimmedName) return null;

  const rawStats =
    obj.statistiken && typeof obj.statistiken === 'object' && !Array.isArray(obj.statistiken)
      ? (obj.statistiken as Record<string, unknown>)
      : {};

  const nonNegInt = (val: unknown, fallback = 0): number =>
    typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.round(val)) : fallback;

  const nonNegNum = (val: unknown, max: number, fallback = 0): number =>
    typeof val === 'number' && Number.isFinite(val)
      ? Math.max(0, Math.min(max, val))
      : fallback;

  const history = Array.isArray(rawStats.averageHistory)
    ? rawStats.averageHistory
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        .map((n) => Math.max(0, Math.min(180, n)))
    : [];

  const mprHistory = Array.isArray(rawStats.cricketMprHistory)
    ? rawStats.cricketMprHistory
        .filter((n): n is number => typeof n === 'number' && Number.isFinite(n))
        .map((n) => Math.max(0, Math.min(9, n)))
    : [];

  const gespielteSpiele = nonNegInt(rawStats.gespielteSpiele);
  const gewonneneSpiele = Math.min(gespielteSpiele, nonNegInt(rawStats.gewonneneSpiele));
  const x01Spiele = Math.min(gespielteSpiele, nonNegInt(rawStats.x01Spiele, history.length));
  const cricketSpiele = Math.min(gespielteSpiele, nonNegInt(rawStats.cricketSpiele));
  const cricketSiege = Math.min(cricketSpiele, nonNegInt(rawStats.cricketSiege));
  const cricketStandardSpiele = Math.min(cricketSpiele, nonNegInt(rawStats.cricketStandardSpiele));
  const cricketCutThroatSpiele = Math.min(
    cricketSpiele,
    nonNegInt(rawStats.cricketCutThroatSpiele)
  );
  const checkoutVersuche = nonNegInt(rawStats.checkoutVersuche);
  const checkoutTreffer = Math.min(checkoutVersuche, nonNegInt(rawStats.checkoutTreffer));
  const checkoutQuote =
    checkoutVersuche > 0
      ? (checkoutTreffer / checkoutVersuche) * 100
      : nonNegNum(rawStats.checkoutQuote, 100);

  const first9Darts = nonNegInt(rawStats.first9Darts);
  const first9Points = nonNegInt(rawStats.first9Points);
  const first9Average =
    first9Darts > 0
      ? Math.min(180, (first9Points / first9Darts) * 3)
      : nonNegNum(rawStats.first9Average, 180);
  const rawBestLeg = rawStats.bestLegDarts;
  const bestLegDarts =
    typeof rawBestLeg === 'number' && Number.isFinite(rawBestLeg) && rawBestLeg >= 1
      ? Math.round(rawBestLeg)
      : null;

  const nickname = sanitizeNickname(obj.nickname);
  const avatarIcon = sanitizeAvatarIcon(obj.avatarIcon);
  const accentColor = sanitizePlayerColor(obj.accentColor);

  return {
    id: Math.round(obj.id),
    name: trimmedName,
    ...(nickname ? { nickname } : {}),
    ...(avatarIcon ? { avatarIcon } : {}),
    ...(accentColor ? { accentColor } : {}),
    statistiken: {
      gespielteSpiele,
      gewonneneSpiele,
      x01Spiele,
      threeDartAverage: nonNegNum(rawStats.threeDartAverage, 180),
      totalPointsScored: nonNegInt(rawStats.totalPointsScored),
      totalDartsThrown: nonNegInt(rawStats.totalDartsThrown),
      checkoutVersuche,
      checkoutTreffer,
      checkoutQuote,
      anzahl180er: nonNegInt(rawStats.anzahl180er),
      anzahl140Plus: nonNegInt(rawStats.anzahl140Plus),
      anzahl100Plus: nonNegInt(rawStats.anzahl100Plus),
      highestScore: nonNegNum(rawStats.highestScore, 180),
      highestCheckout: nonNegNum(rawStats.highestCheckout, 180),
      averageHistory: history.slice(-20),
      first9Darts,
      first9Points,
      first9Average,
      bestLegDarts,
      cricketSpiele,
      cricketSiege,
      cricketStandardSpiele,
      cricketCutThroatSpiele,
      cricketTotalMarks: nonNegInt(rawStats.cricketTotalMarks),
      cricketTotalDarts: nonNegInt(rawStats.cricketTotalDarts),
      cricketMprHistory: mprHistory.slice(-20),
    },
  };
}

export function loadPlayersFromStorage(): SpielerProfil[] {
  try {
    const raw = localStorage.getItem(PLAYERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .slice(0, MAX_IMPORTED_PLAYERS)
      .map(normalizePlayer)
      .filter((p): p is SpielerProfil => p !== null);
  } catch (error) {
    console.error('Failed to load players from localStorage', error);
    return [];
  }
}

export interface SaveResult {
  ok: boolean;
  error?: string;
}

export function savePlayersToStorage(players: SpielerProfil[]): SaveResult {
  try {
    localStorage.setItem(PLAYERS_STORAGE_KEY, JSON.stringify(players));
    return { ok: true };
  } catch (error) {
    console.error('Failed to save players to localStorage', error);
    return { ok: false, error: 'Spielerprofile konnten nicht im lokalen Speicher gesichert werden.' };
  }
}

export function loadSettingsFromStorage(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return defaultSettings;
    const parsed: unknown = JSON.parse(raw);
    return sanitizeSettings(parsed, defaultSettings);
  } catch (error) {
    console.error('Failed to load settings from localStorage', error);
    return defaultSettings;
  }
}

export function saveSettingsToStorage(settings: AppSettings): SaveResult {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    return { ok: true };
  } catch (error) {
    console.error('Failed to save settings to localStorage', error);
    return { ok: false, error: 'Einstellungen konnten nicht im lokalen Speicher gesichert werden.' };
  }
}

export function buildBackupJson(players: SpielerProfil[], settings: AppSettings): string {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    players,
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

export function exportJsonFile(json: string, fileName: string): SaveResult {
  try {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return { ok: true };
  } catch (error) {
    console.error('Failed to export JSON backup', error);
    return { ok: false, error: 'Backup-Datei konnte nicht exportiert werden.' };
  }
}

export function downloadBackupJson(players: SpielerProfil[], settings: AppSettings): SaveResult {
  const json = buildBackupJson(players, settings);
  const dateStr = new Date().toISOString().slice(0, 10);
  return exportJsonFile(json, `dart-scorer-backup-${dateStr}.json`);
}

export function parseBackupJson(
  rawText: string
): { ok: true; players: SpielerProfil[]; settings?: AppSettings } | { ok: false; error: string } {
  if (rawText.length > MAX_BACKUP_BYTES) {
    return { ok: false, error: 'Die Backup-Datei ist zu groß (max. 2 MB).' };
  }
  try {
    const parsed: unknown = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Ungültiges JSON-Format.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.players)) {
      return { ok: false, error: 'Die Backup-Datei enthält keine gültige Spielerliste.' };
    }

    const normalized = obj.players
      .slice(0, MAX_IMPORTED_PLAYERS)
      .map(normalizePlayer)
      .filter((p): p is SpielerProfil => p !== null);

    // Deduplicate names (case-insensitive) and guarantee unique numeric IDs
    const seenNames = new Set<string>();
    const usedIds = new Set<number>();
    let nextFallbackId = Math.max(Date.now(), ...normalized.map((p) => p.id), 0) + 1;
    const players: SpielerProfil[] = [];

    for (const p of normalized) {
      const nameKey = p.name.toLowerCase();
      if (seenNames.has(nameKey)) continue;
      seenNames.add(nameKey);

      let id = p.id;
      if (usedIds.has(id)) {
        id = nextFallbackId++;
      }
      usedIds.add(id);
      players.push(id === p.id ? p : { ...p, id });
    }

    if (players.length === 0) {
      return { ok: false, error: 'Die Backup-Datei enthält keine gültigen Spielerprofile.' };
    }

    const settings =
      obj.settings && typeof obj.settings === 'object' && !Array.isArray(obj.settings)
        ? sanitizeSettings(obj.settings, defaultSettings)
        : undefined;

    return { ok: true, players, settings };
  } catch {
    return { ok: false, error: 'Die Datei konnte nicht als JSON gelesen werden.' };
  }
}

export function normalizeMatchRecord(raw: unknown): MatchRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const playedAt =
    typeof obj.playedAt === 'string' && obj.playedAt
      ? obj.playedAt.slice(0, MAX_PLAYED_AT_LENGTH)
      : null;
  const rawSummary =
    obj.summary && typeof obj.summary === 'object' && !Array.isArray(obj.summary)
      ? (obj.summary as Record<string, unknown>)
      : null;

  if (!playedAt || !rawSummary || !Array.isArray(rawSummary.participants)) {
    return null;
  }

  const participants: MatchParticipantRecord[] = [];
  for (const entry of rawSummary.participants.slice(0, MAX_MATCH_PARTICIPANTS)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const p = entry as Record<string, unknown>;
    if (typeof p.id !== 'number' || !Number.isFinite(p.id) || typeof p.name !== 'string') {
      continue;
    }
    participants.push({
      id: p.id,
      name: p.name.slice(0, MAX_PLAYER_NAME_LENGTH),
      isBot: typeof p.isBot === 'boolean' ? p.isBot : undefined,
      teamIndex: p.teamIndex === 0 || p.teamIndex === 1 ? p.teamIndex : undefined,
      teamName:
        typeof p.teamName === 'string' && p.teamName.trim()
          ? p.teamName.trim().slice(0, 30)
          : undefined,
      startingScore: isValidX01StartingScore(p.startingScore) ? p.startingScore : undefined,
      legsWon: typeof p.legsWon === 'number' && Number.isFinite(p.legsWon) ? p.legsWon : undefined,
      setsWon:
        typeof p.setsWon === 'number' && Number.isFinite(p.setsWon) && p.setsWon >= 0
          ? Math.round(p.setsWon)
          : undefined,
      average: typeof p.average === 'number' && Number.isFinite(p.average) ? p.average : undefined,
      first9Average:
        typeof p.first9Average === 'number' && Number.isFinite(p.first9Average)
          ? Math.max(0, Math.min(180, p.first9Average))
          : undefined,
      checkoutPercent:
        typeof p.checkoutPercent === 'number' && Number.isFinite(p.checkoutPercent)
          ? Math.max(0, Math.min(100, p.checkoutPercent))
          : undefined,
      bestVisit:
        typeof p.bestVisit === 'number' && Number.isFinite(p.bestVisit)
          ? Math.max(0, Math.min(180, p.bestVisit))
          : undefined,
      bestLegDarts:
        typeof p.bestLegDarts === 'number' && Number.isFinite(p.bestLegDarts) && p.bestLegDarts > 0
          ? Math.round(p.bestLegDarts)
          : undefined,
      count180:
        typeof p.count180 === 'number' && Number.isFinite(p.count180) ? p.count180 : undefined,
      highestCheckout:
        typeof p.highestCheckout === 'number' && Number.isFinite(p.highestCheckout)
          ? p.highestCheckout
          : undefined,
      segmentHits: sanitizeSegmentHits(p.segmentHits),
      doubleStats: sanitizeDoubleStats(p.doubleStats),
      score: typeof p.score === 'number' && Number.isFinite(p.score) ? p.score : undefined,
      mpr: typeof p.mpr === 'number' && Number.isFinite(p.mpr) ? p.mpr : undefined,
      totalMarks:
        typeof p.totalMarks === 'number' && Number.isFinite(p.totalMarks)
          ? p.totalMarks
          : undefined,
    });
  }

  if (participants.length === 0) return null;

  return {
    id: typeof obj.id === 'number' && Number.isFinite(obj.id) ? obj.id : undefined,
    mode: obj.mode === 'cricket' ? 'cricket' : 'x01',
    playedAt,
    winnerId: typeof obj.winnerId === 'number' && Number.isFinite(obj.winnerId) ? obj.winnerId : null,
    summary: {
      variant:
        typeof rawSummary.variant === 'string'
          ? rawSummary.variant.slice(0, MAX_MATCH_VARIANT_LENGTH)
          : '',
      winnerName:
        typeof rawSummary.winnerName === 'string'
          ? rawSummary.winnerName.slice(0, MAX_PLAYER_NAME_LENGTH)
          : '—',
      participants,
    },
  };
}

export function normalizeActiveMatch(raw: unknown): ActiveMatchSnapshot | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.players) || obj.players.length === 0) return null;
  if (!obj.config || typeof obj.config !== 'object' || Array.isArray(obj.config)) return null;
  if (!obj.engineState || typeof obj.engineState !== 'object' || Array.isArray(obj.engineState)) {
    return null;
  }

  const cfg = obj.config as Record<string, unknown>;
  const isValidX01Sets =
    cfg.setsToWin === undefined ||
    (typeof cfg.setsToWin === 'number' &&
      Number.isInteger(cfg.setsToWin) &&
      cfg.setsToWin >= 1 &&
      cfg.setsToWin <= 10);
  const isValidPlayerStartingScores =
    cfg.playerStartingScores === undefined ||
    (Boolean(cfg.playerStartingScores) &&
      typeof cfg.playerStartingScores === 'object' &&
      !Array.isArray(cfg.playerStartingScores) &&
      Object.values(cfg.playerStartingScores as Record<string, unknown>).every(
        isValidX01StartingScore
      ));
  const isValidTeamNames =
    cfg.teamNames === undefined ||
    (Array.isArray(cfg.teamNames) &&
      cfg.teamNames.length === 2 &&
      typeof cfg.teamNames[0] === 'string' &&
      typeof cfg.teamNames[1] === 'string');
  const isValidTeamMode =
    cfg.teamMode === undefined ||
    (typeof cfg.teamMode === 'boolean' && (!cfg.teamMode || obj.players.length === 4));
  const isValidX01Config =
    typeof cfg.mode === 'number' &&
    VALID_X01_MODES.has(cfg.mode) &&
    typeof cfg.legsToWin === 'number' &&
    Number.isInteger(cfg.legsToWin) &&
    cfg.legsToWin >= 1 &&
    isValidX01Sets &&
    isValidPlayerStartingScores &&
    isValidTeamMode &&
    isValidTeamNames &&
    (cfg.outMode === 'double' || cfg.outMode === 'straight' || cfg.outMode === 'master') &&
    (cfg.inMode === 'straight' || cfg.inMode === 'double');
  const isValidCricketConfig =
    cfg.mode === 'cricket' &&
    (cfg.variant === 'standard' || cfg.variant === 'cutthroat') &&
    isValidTeamMode &&
    isValidTeamNames;
  const isValidAtcConfig =
    cfg.mode === 'atc' &&
    (cfg.variant === 'all' ||
      cfg.variant === 'singles' ||
      cfg.variant === 'doubles' ||
      cfg.variant === 'triples') &&
    typeof cfg.fastTrack === 'boolean';
  const isValidShanghaiConfig =
    cfg.mode === 'shanghai' && (cfg.range === 'classic' || cfg.range === 'high');
  const isValidKillerConfig =
    cfg.mode === 'killer' &&
    (cfg.maxLives === 3 || cfg.maxLives === 5) &&
    Array.isArray(cfg.playerNumbers) &&
    cfg.playerNumbers.length >= 3 &&
    cfg.playerNumbers.length <= 6 &&
    new Set(cfg.playerNumbers).size === cfg.playerNumbers.length &&
    cfg.playerNumbers.every(
      (n) => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 20
    );
  const isValidHalveItConfig = cfg.mode === 'halveit';
  if (
    !isValidX01Config &&
    !isValidCricketConfig &&
    !isValidAtcConfig &&
    !isValidShanghaiConfig &&
    !isValidKillerConfig &&
    !isValidHalveItConfig
  ) {
    return null;
  }

  const es = obj.engineState as Record<string, unknown>;
  if (!Array.isArray(es.players) || es.players.length === 0) return null;
  if (
    typeof es.currentPlayerIndex !== 'number' ||
    !Number.isInteger(es.currentPlayerIndex) ||
    es.currentPlayerIndex < 0 ||
    es.currentPlayerIndex >= es.players.length
  ) {
    return null;
  }
  if (!Array.isArray(es.currentThrows) || !Array.isArray(es.history)) return null;

  const players = obj.players
    .slice(0, MAX_MATCH_PARTICIPANTS)
    .map(normalizePlayer)
    .filter((p): p is SpielerProfil => p !== null);
  if (players.length === 0) return null;

  return {
    savedAt:
      typeof obj.savedAt === 'string'
        ? obj.savedAt.slice(0, MAX_PLAYED_AT_LENGTH)
        : new Date().toISOString(),
    players,
    config: obj.config as GameConfig,
    engineState: obj.engineState,
  };
}
