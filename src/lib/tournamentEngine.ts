import { CricketConfig, CricketVariant, GameConfig, InMode, OutMode, X01Config } from '../types';
import { X01GameMode } from './constants';
import { shufflePlayers } from './playerOrder';

export const TOURNAMENT_MIN_PLAYERS = 4;
export const TOURNAMENT_MAX_PLAYERS = 16;
export const TOURNAMENT_NAME_MAX_LENGTH = 40;
export const TOURNAMENT_PLAYER_NAME_MAX_LENGTH = 30;
export const TOURNAMENT_MAX_LEGS = 11;
export const TOURNAMENT_MAX_SETS = 7;
export const TOURNAMENT_THIRD_PLACE_ID = 'third-place';

const VALID_X01_MODES: ReadonlySet<number> = new Set([101, 201, 301, 401, 501, 701]);

export type TournamentMatchStatus = 'pending' | 'ready' | 'bye' | 'finished';
export type TournamentDiscipline = 'x01' | 'cricket';
export type TournamentSeedingMode = 'shuffle' | 'manual' | 'average';

export type TournamentRoundLabelKey =
  | 'tournament.roundOf16'
  | 'tournament.quarterFinal'
  | 'tournament.semiFinal'
  | 'tournament.final'
  | 'tournament.thirdPlace';

export interface TournamentTeamMember {
  id: number;
  name: string;
  isBot?: boolean;
  isGuest?: boolean;
}

export interface TournamentParticipant {
  id: number;
  name: string;
  isGuest?: boolean;
  isBot?: boolean;
  seed?: number;
  average?: number;
  members?: [TournamentTeamMember, TournamentTeamMember];
}

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  matchIndex: number;
  player1: TournamentParticipant | null;
  player2: TournamentParticipant | null;
  winnerId: number | null;
  isBye: boolean;
  isThirdPlace?: boolean;
  scoreLabel?: string;
}

export interface TournamentRound {
  index: number;
  matches: TournamentMatch[];
}

export interface TournamentConfig {
  mode: X01GameMode;
  legsToWin: number;
  outMode: OutMode;
  inMode: InMode;
  discipline?: TournamentDiscipline;
  cricketVariant?: CricketVariant;
  teamMode?: boolean;
  setsToWin?: number;
  useCustomFinalDistance?: boolean;
  finalLegsToWin?: number;
  finalSetsToWin?: number;
  seedingMode?: TournamentSeedingMode;
  thirdPlaceMatch?: boolean;
}

export interface TournamentPodium {
  first: TournamentParticipant | null;
  second: TournamentParticipant | null;
  third: TournamentParticipant | null;
}

export interface TournamentState {
  id: string;
  name: string;
  createdAt: string;
  config: TournamentConfig;
  bracketSize: 4 | 8 | 16;
  participants: TournamentParticipant[];
  rounds: TournamentRound[];
  thirdPlaceMatch?: TournamentMatch | null;
  championId: number | null;
  activeMatchId: string | null;
}

export function sanitizeTournamentName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, TOURNAMENT_NAME_MAX_LENGTH);
}

export function sanitizeParticipantName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, TOURNAMENT_PLAYER_NAME_MAX_LENGTH);
}

export function getNextPowerOfTwo(count: number): 4 | 8 | 16 {
  if (count <= 4) return 4;
  if (count <= 8) return 8;
  return 16;
}

export function clampTournamentLegs(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(TOURNAMENT_MAX_LEGS, Math.round(value)));
}

export function clampTournamentSets(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(1, Math.min(TOURNAMENT_MAX_SETS, Math.round(value)));
}

export function getRoundLabelKey(roundIndex: number, totalRounds: number): TournamentRoundLabelKey {
  const fromEnd = totalRounds - 1 - roundIndex;
  if (fromEnd === 0) return 'tournament.final';
  if (fromEnd === 1) return 'tournament.semiFinal';
  if (fromEnd === 2) return 'tournament.quarterFinal';
  return 'tournament.roundOf16';
}

export function getMatchRoundLabelKey(
  state: TournamentState,
  match: TournamentMatch
): TournamentRoundLabelKey {
  if (match.isThirdPlace || match.id === TOURNAMENT_THIRD_PLACE_ID) {
    return 'tournament.thirdPlace';
  }
  return getRoundLabelKey(match.roundIndex, state.rounds.length);
}

export function getMatchStatus(match: TournamentMatch): TournamentMatchStatus {
  if (match.isBye) return 'bye';
  if (match.winnerId !== null) return 'finished';
  if (match.player1 && match.player2) return 'ready';
  return 'pending';
}

/**
 * Generates standard tournament bracket seed positions using recursive folding.
 * E.g. 4 -> [1, 4, 2, 3], 8 -> [1, 8, 4, 5, 2, 7, 3, 6],
 * 16 -> [1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11].
 */
export function generateSeedOrder(bracketSize: 4 | 8 | 16): number[] {
  let order = [1];
  while (order.length < bracketSize) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize + 1 - seed);
    }
    order = expanded;
  }
  return order;
}

export function sortParticipantsByAverage(
  participants: readonly TournamentParticipant[]
): TournamentParticipant[] {
  return [...participants].sort((a, b) => {
    const avgA = typeof a.average === 'number' && Number.isFinite(a.average) ? a.average : -1;
    const avgB = typeof b.average === 'number' && Number.isFinite(b.average) ? b.average : -1;
    if (avgB !== avgA) return avgB - avgA;
    return a.name.localeCompare(b.name);
  });
}

export function isTournamentFinalOrThirdPlace(
  state: TournamentState,
  match: TournamentMatch
): boolean {
  if (match.isThirdPlace || match.id === TOURNAMENT_THIRD_PLACE_ID) return true;
  return match.roundIndex === state.rounds.length - 1;
}

export function getTournamentMatchDistance(
  state: TournamentState,
  match: TournamentMatch
): { legsToWin: number; setsToWin: number } {
  const baseLegs = clampTournamentLegs(state.config.legsToWin, 1);
  const baseSets = clampTournamentSets(state.config.setsToWin, 1);

  if (state.config.useCustomFinalDistance && isTournamentFinalOrThirdPlace(state, match)) {
    return {
      legsToWin: clampTournamentLegs(state.config.finalLegsToWin, baseLegs),
      setsToWin: clampTournamentSets(state.config.finalSetsToWin, baseSets),
    };
  }

  return { legsToWin: baseLegs, setsToWin: baseSets };
}

export function formatTournamentDistanceLabel(
  legsToWin: number,
  setsToWin = 1
): string {
  const safeLegs = clampTournamentLegs(legsToWin, 1);
  const safeSets = clampTournamentSets(setsToWin, 1);
  const legBestOf = safeLegs * 2 - 1;
  if (safeSets > 1) {
    const setBestOf = safeSets * 2 - 1;
    return `Bo${setBestOf} Sets · Bo${legBestOf} Legs`;
  }
  return `Bo${legBestOf} Legs`;
}

export function buildTournamentMatchConfig(
  state: TournamentState,
  match: TournamentMatch
): GameConfig {
  const isTeam = Boolean(state.config.teamMode);
  const teamNames: [string, string] | undefined =
    isTeam && match.player1 && match.player2
      ? [match.player1.name, match.player2.name]
      : undefined;

  if (state.config.discipline === 'cricket') {
    const cricketConfig: CricketConfig = {
      mode: 'cricket',
      variant: state.config.cricketVariant === 'cutthroat' ? 'cutthroat' : 'standard',
      ...(teamNames ? { teamMode: true, teamNames } : {}),
    };
    return cricketConfig;
  }

  const { legsToWin, setsToWin } = getTournamentMatchDistance(state, match);
  const x01Config: X01Config = {
    mode: VALID_X01_MODES.has(state.config.mode) ? state.config.mode : 501,
    legsToWin,
    ...(setsToWin > 1 ? { setsToWin } : {}),
    outMode:
      state.config.outMode === 'straight' || state.config.outMode === 'master'
        ? state.config.outMode
        : 'double',
    inMode: state.config.inMode === 'double' ? 'double' : 'straight',
    ...(teamNames ? { teamMode: true, teamNames } : {}),
  };
  return x01Config;
}

export function createTournamentState(
  rawName: string,
  participants: readonly TournamentParticipant[],
  config: TournamentConfig,
  rng: () => number = Math.random
): TournamentState | null {
  if (participants.length < TOURNAMENT_MIN_PLAYERS || participants.length > TOURNAMENT_MAX_PLAYERS) {
    return null;
  }

  const cleanParticipants: TournamentParticipant[] = participants.map((p, idx) => ({
    id: Math.round(p.id),
    name: sanitizeParticipantName(p.name) || `Player ${idx + 1}`,
    ...(p.isGuest ? { isGuest: true } : {}),
    ...(p.isBot ? { isBot: true } : {}),
    ...(typeof p.average === 'number' && Number.isFinite(p.average)
      ? { average: Number(p.average.toFixed(1)) }
      : {}),
    ...(p.members && p.members.length === 2
      ? {
          members: [
            {
              id: Math.round(p.members[0].id),
              name: sanitizeParticipantName(p.members[0].name) || 'Player 1',
              ...(p.members[0].isBot ? { isBot: true } : {}),
              ...(p.members[0].isGuest ? { isGuest: true } : {}),
            },
            {
              id: Math.round(p.members[1].id),
              name: sanitizeParticipantName(p.members[1].name) || 'Player 2',
              ...(p.members[1].isBot ? { isBot: true } : {}),
              ...(p.members[1].isGuest ? { isGuest: true } : {}),
            },
          ] as [TournamentTeamMember, TournamentTeamMember],
        }
      : {}),
  }));

  const seedingMode: TournamentSeedingMode =
    config.seedingMode === 'manual' || config.seedingMode === 'average'
      ? config.seedingMode
      : 'shuffle';

  const ordered =
    seedingMode === 'average'
      ? sortParticipantsByAverage(cleanParticipants)
      : seedingMode === 'manual'
        ? cleanParticipants
        : shufflePlayers(cleanParticipants, rng);

  const seededParticipants: TournamentParticipant[] = ordered.map((p, idx) => ({
    ...p,
    seed: idx + 1,
  }));

  const bracketSize = getNextPowerOfTwo(seededParticipants.length);
  const totalRounds = Math.log2(bracketSize);
  const firstRoundMatchCount = bracketSize / 2;
  const seedOrder = generateSeedOrder(bracketSize);

  const rounds: TournamentRound[] = [];

  // Round 0 using classic bracket seed placement (byes go automatically to top seeds)
  const round0Matches: TournamentMatch[] = [];
  for (let m = 0; m < firstRoundMatchCount; m++) {
    const seedA = seedOrder[m * 2];
    const seedB = seedOrder[m * 2 + 1];
    const slotA = seedA <= seededParticipants.length ? { ...seededParticipants[seedA - 1] } : null;
    const slotB = seedB <= seededParticipants.length ? { ...seededParticipants[seedB - 1] } : null;

    const isBye = (slotA !== null) !== (slotB !== null);
    const p1 = slotA ?? slotB;
    const p2 = slotA && slotB ? slotB : null;

    round0Matches.push({
      id: `r0-m${m}`,
      roundIndex: 0,
      matchIndex: m,
      player1: p1,
      player2: p2,
      winnerId: isBye && p1 ? p1.id : null,
      isBye,
    });
  }
  rounds.push({ index: 0, matches: round0Matches });

  // Remaining rounds
  for (let r = 1; r < totalRounds; r++) {
    const count = bracketSize / Math.pow(2, r + 1);
    const matches: TournamentMatch[] = [];
    for (let m = 0; m < count; m++) {
      matches.push({
        id: `r${r}-m${m}`,
        roundIndex: r,
        matchIndex: m,
        player1: null,
        player2: null,
        winnerId: null,
        isBye: false,
      });
    }
    rounds.push({ index: r, matches });
  }

  // Promote bye winners directly into Round 1
  if (rounds.length > 1) {
    for (const m of rounds[0].matches) {
      if (m.isBye && m.winnerId !== null && m.player1) {
        const nextMatchIdx = Math.floor(m.matchIndex / 2);
        const slot = m.matchIndex % 2 === 0 ? 'player1' : 'player2';
        rounds[1].matches[nextMatchIdx][slot] = { ...m.player1 };
      }
    }
  }

  const name = sanitizeTournamentName(rawName) || 'Dart Tournament';
  const discipline: TournamentDiscipline = config.discipline === 'cricket' ? 'cricket' : 'x01';
  const cricketVariant: CricketVariant =
    config.cricketVariant === 'cutthroat' ? 'cutthroat' : 'standard';
  const safeLegs = clampTournamentLegs(config.legsToWin, 1);
  const safeSets = clampTournamentSets(config.setsToWin, 1);
  const useCustomFinalDistance = Boolean(config.useCustomFinalDistance);
  const finalLegsToWin = clampTournamentLegs(config.finalLegsToWin, safeLegs);
  const finalSetsToWin = clampTournamentSets(config.finalSetsToWin, safeSets);
  const thirdPlaceEnabled = Boolean(config.thirdPlaceMatch);

  const thirdPlaceMatch: TournamentMatch | null = thirdPlaceEnabled
    ? {
        id: TOURNAMENT_THIRD_PLACE_ID,
        roundIndex: totalRounds - 1,
        matchIndex: 1,
        player1: null,
        player2: null,
        winnerId: null,
        isBye: false,
        isThirdPlace: true,
      }
    : null;

  return {
    id: `t_${Date.now()}`,
    name,
    createdAt: new Date().toISOString(),
    config: {
      mode: VALID_X01_MODES.has(config.mode) ? config.mode : 501,
      legsToWin: safeLegs,
      outMode:
        config.outMode === 'straight' || config.outMode === 'master' ? config.outMode : 'double',
      inMode: config.inMode === 'double' ? 'double' : 'straight',
      discipline,
      ...(discipline === 'cricket' ? { cricketVariant } : {}),
      ...(config.teamMode ? { teamMode: true } : {}),
      ...(safeSets > 1 ? { setsToWin: safeSets } : {}),
      ...(useCustomFinalDistance
        ? {
            useCustomFinalDistance: true,
            finalLegsToWin,
            finalSetsToWin,
          }
        : {}),
      seedingMode,
      ...(thirdPlaceEnabled ? { thirdPlaceMatch: true } : {}),
    },
    bracketSize,
    participants: seededParticipants,
    rounds,
    ...(thirdPlaceMatch ? { thirdPlaceMatch } : {}),
    championId: null,
    activeMatchId: null,
  };
}

export function findTournamentMatch(
  state: TournamentState,
  matchId: string
): TournamentMatch | null {
  if (state.thirdPlaceMatch && state.thirdPlaceMatch.id === matchId) {
    return state.thirdPlaceMatch;
  }
  for (const round of state.rounds) {
    const found = round.matches.find((m) => m.id === matchId);
    if (found) return found;
  }
  return null;
}

export function recordTournamentMatchWinner(
  state: TournamentState,
  matchId: string,
  winnerId: number,
  scoreLabel?: string
): TournamentState {
  const targetMatch = findTournamentMatch(state, matchId);
  if (!targetMatch || targetMatch.isBye) return state;

  const winner =
    targetMatch.player1?.id === winnerId
      ? targetMatch.player1
      : targetMatch.player2?.id === winnerId
        ? targetMatch.player2
        : null;
  if (!winner) return state;

  const loser =
    targetMatch.player1?.id === winnerId ? targetMatch.player2 : targetMatch.player1;

  // 3rd Place Match result
  if (state.thirdPlaceMatch && state.thirdPlaceMatch.id === matchId) {
    return {
      ...state,
      thirdPlaceMatch: {
        ...state.thirdPlaceMatch,
        winnerId: winner.id,
        ...(scoreLabel ? { scoreLabel: scoreLabel.slice(0, 16) } : {}),
      },
      activeMatchId: state.activeMatchId === matchId ? null : state.activeMatchId,
    };
  }

  const rounds: TournamentRound[] = state.rounds.map((r) => ({
    ...r,
    matches: r.matches.map((m) => ({ ...m })),
  }));

  const current = rounds[targetMatch.roundIndex]?.matches[targetMatch.matchIndex];
  if (!current) return state;
  current.winnerId = winner.id;
  if (scoreLabel) {
    current.scoreLabel = scoreLabel.slice(0, 16);
  }

  let nextThirdPlace = state.thirdPlaceMatch ? { ...state.thirdPlaceMatch } : state.thirdPlaceMatch;
  let championId = state.championId;

  if (targetMatch.roundIndex < rounds.length - 1) {
    const nextMatchIdx = Math.floor(targetMatch.matchIndex / 2);
    const slot = targetMatch.matchIndex % 2 === 0 ? 'player1' : 'player2';
    rounds[targetMatch.roundIndex + 1].matches[nextMatchIdx][slot] = { ...winner };

    // Populate 3rd Place Match when a semifinal completes
    const isSemiFinal = targetMatch.roundIndex === rounds.length - 2;
    if (isSemiFinal && nextThirdPlace && loser) {
      const thirdSlot = targetMatch.matchIndex === 0 ? 'player1' : 'player2';
      nextThirdPlace[thirdSlot] = { ...loser };
    }
  } else {
    championId = winner.id;
  }

  return {
    ...state,
    rounds,
    ...(nextThirdPlace !== undefined ? { thirdPlaceMatch: nextThirdPlace } : {}),
    championId,
    activeMatchId: state.activeMatchId === matchId ? null : state.activeMatchId,
  };
}

export function getTournamentChampion(state: TournamentState): TournamentParticipant | null {
  if (state.championId === null) return null;
  return state.participants.find((p) => p.id === state.championId) ?? null;
}

export function getTournamentPodium(state: TournamentState): TournamentPodium {
  const finalRound = state.rounds[state.rounds.length - 1];
  const finalMatch = finalRound?.matches[0] ?? null;

  let first: TournamentParticipant | null = null;
  let second: TournamentParticipant | null = null;
  if (finalMatch && finalMatch.winnerId !== null) {
    first =
      finalMatch.player1?.id === finalMatch.winnerId
        ? finalMatch.player1
        : finalMatch.player2?.id === finalMatch.winnerId
          ? finalMatch.player2
          : null;
    second =
      finalMatch.player1?.id === finalMatch.winnerId
        ? finalMatch.player2
        : finalMatch.player2?.id === finalMatch.winnerId
          ? finalMatch.player1
          : null;
  }

  let third: TournamentParticipant | null = null;
  if (state.thirdPlaceMatch && state.thirdPlaceMatch.winnerId !== null) {
    third =
      state.thirdPlaceMatch.player1?.id === state.thirdPlaceMatch.winnerId
        ? state.thirdPlaceMatch.player1
        : state.thirdPlaceMatch.player2?.id === state.thirdPlaceMatch.winnerId
          ? state.thirdPlaceMatch.player2
          : null;
  }

  return { first, second, third };
}

export function getOpenTournamentMatches(state: TournamentState): TournamentMatch[] {
  const open: TournamentMatch[] = [];
  for (const round of state.rounds) {
    for (const match of round.matches) {
      if (getMatchStatus(match) === 'ready') {
        open.push(match);
      }
    }
  }
  if (state.thirdPlaceMatch && getMatchStatus(state.thirdPlaceMatch) === 'ready') {
    open.push(state.thirdPlaceMatch);
  }
  return open;
}

function sanitizeTeamMember(raw: unknown): TournamentTeamMember | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'number' || !Number.isFinite(obj.id) || typeof obj.name !== 'string') {
    return null;
  }
  const name = sanitizeParticipantName(obj.name);
  if (!name) return null;
  return {
    id: Math.round(obj.id),
    name,
    ...(obj.isBot === true ? { isBot: true } : {}),
    ...(obj.isGuest === true ? { isGuest: true } : {}),
  };
}

function sanitizeParticipant(raw: unknown): TournamentParticipant | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'number' || !Number.isFinite(obj.id) || typeof obj.name !== 'string') {
    return null;
  }
  const name = sanitizeParticipantName(obj.name);
  if (!name) return null;

  let members: [TournamentTeamMember, TournamentTeamMember] | undefined;
  if (Array.isArray(obj.members) && obj.members.length === 2) {
    const m1 = sanitizeTeamMember(obj.members[0]);
    const m2 = sanitizeTeamMember(obj.members[1]);
    if (m1 && m2) {
      members = [m1, m2];
    }
  }

  return {
    id: Math.round(obj.id),
    name,
    ...(obj.isGuest === true ? { isGuest: true } : {}),
    ...(obj.isBot === true ? { isBot: true } : {}),
    ...(typeof obj.seed === 'number' && Number.isFinite(obj.seed) && obj.seed >= 1
      ? { seed: Math.round(obj.seed) }
      : {}),
    ...(typeof obj.average === 'number' && Number.isFinite(obj.average) && obj.average >= 0
      ? { average: Number(obj.average.toFixed(1)) }
      : {}),
    ...(members ? { members } : {}),
  };
}

function sanitizeMatch(
  raw: unknown,
  fallbackRoundIndex: number,
  fallbackMatchIndex: number,
  isThirdPlace = false
): TournamentMatch | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const rm = raw as Record<string, unknown>;
  if (typeof rm.id !== 'string' || !rm.id) return null;

  return {
    id: rm.id.slice(0, 20),
    roundIndex: fallbackRoundIndex,
    matchIndex: fallbackMatchIndex,
    player1: rm.player1 ? sanitizeParticipant(rm.player1) : null,
    player2: rm.player2 ? sanitizeParticipant(rm.player2) : null,
    winnerId:
      typeof rm.winnerId === 'number' && Number.isFinite(rm.winnerId)
        ? Math.round(rm.winnerId)
        : null,
    isBye: rm.isBye === true,
    ...(isThirdPlace || rm.isThirdPlace === true ? { isThirdPlace: true } : {}),
    ...(typeof rm.scoreLabel === 'string' && rm.scoreLabel
      ? { scoreLabel: rm.scoreLabel.slice(0, 16) }
      : {}),
  };
}

export function sanitizeTournamentState(raw: unknown): TournamentState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id) return null;
  if (obj.bracketSize !== 4 && obj.bracketSize !== 8 && obj.bracketSize !== 16) return null;
  if (!Array.isArray(obj.participants) || !Array.isArray(obj.rounds)) return null;
  if (!obj.config || typeof obj.config !== 'object' || Array.isArray(obj.config)) return null;

  const expectedRounds = Math.log2(obj.bracketSize);
  if (obj.rounds.length !== expectedRounds) return null;

  const participants = obj.participants
    .slice(0, TOURNAMENT_MAX_PLAYERS)
    .map(sanitizeParticipant)
    .filter((p): p is TournamentParticipant => p !== null);
  if (participants.length < TOURNAMENT_MIN_PLAYERS) return null;

  const cfg = obj.config as Record<string, unknown>;
  if (typeof cfg.mode !== 'number' || !VALID_X01_MODES.has(cfg.mode)) return null;

  const rounds: TournamentRound[] = [];
  for (let r = 0; r < expectedRounds; r++) {
    const rawRound = obj.rounds[r] as Record<string, unknown>;
    if (!rawRound || typeof rawRound !== 'object' || !Array.isArray(rawRound.matches)) {
      return null;
    }
    const expectedMatches = obj.bracketSize / Math.pow(2, r + 1);
    if (rawRound.matches.length !== expectedMatches) return null;

    const matches: TournamentMatch[] = [];
    for (let m = 0; m < expectedMatches; m++) {
      const sanitized = sanitizeMatch(rawRound.matches[m], r, m, false);
      if (!sanitized) return null;
      matches.push(sanitized);
    }
    rounds.push({ index: r, matches });
  }

  const discipline: TournamentDiscipline = cfg.discipline === 'cricket' ? 'cricket' : 'x01';
  const cricketVariant: CricketVariant =
    cfg.cricketVariant === 'cutthroat' ? 'cutthroat' : 'standard';
  const safeLegs = clampTournamentLegs(cfg.legsToWin, 1);
  const safeSets = clampTournamentSets(cfg.setsToWin, 1);
  const useCustomFinalDistance = cfg.useCustomFinalDistance === true;
  const finalLegsToWin = clampTournamentLegs(cfg.finalLegsToWin, safeLegs);
  const finalSetsToWin = clampTournamentSets(cfg.finalSetsToWin, safeSets);
  const seedingMode: TournamentSeedingMode =
    cfg.seedingMode === 'manual' || cfg.seedingMode === 'average'
      ? cfg.seedingMode
      : 'shuffle';
  const thirdPlaceEnabled = cfg.thirdPlaceMatch === true;

  const thirdPlaceMatch =
    thirdPlaceEnabled && obj.thirdPlaceMatch
      ? sanitizeMatch(obj.thirdPlaceMatch, expectedRounds - 1, 1, true)
      : null;

  return {
    id: obj.id.slice(0, 40),
    name: sanitizeTournamentName(typeof obj.name === 'string' ? obj.name : '') || 'Dart Tournament',
    createdAt:
      typeof obj.createdAt === 'string' ? obj.createdAt.slice(0, 40) : new Date().toISOString(),
    config: {
      mode: cfg.mode as X01GameMode,
      legsToWin: safeLegs,
      outMode: cfg.outMode === 'straight' || cfg.outMode === 'master' ? cfg.outMode : 'double',
      inMode: cfg.inMode === 'double' ? 'double' : 'straight',
      discipline,
      ...(discipline === 'cricket' ? { cricketVariant } : {}),
      ...(cfg.teamMode === true ? { teamMode: true } : {}),
      ...(safeSets > 1 ? { setsToWin: safeSets } : {}),
      ...(useCustomFinalDistance
        ? {
            useCustomFinalDistance: true,
            finalLegsToWin,
            finalSetsToWin,
          }
        : {}),
      seedingMode,
      ...(thirdPlaceEnabled ? { thirdPlaceMatch: true } : {}),
    },
    bracketSize: obj.bracketSize,
    participants,
    rounds,
    ...(thirdPlaceMatch ? { thirdPlaceMatch } : {}),
    championId:
      typeof obj.championId === 'number' && Number.isFinite(obj.championId)
        ? Math.round(obj.championId)
        : null,
    activeMatchId:
      typeof obj.activeMatchId === 'string' ? obj.activeMatchId.slice(0, 20) : null,
  };
}
