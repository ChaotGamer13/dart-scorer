import { InMode, OutMode } from '../types';
import { X01GameMode } from './constants';
import { shufflePlayers } from './playerOrder';

export const TOURNAMENT_MIN_PLAYERS = 4;
export const TOURNAMENT_MAX_PLAYERS = 16;
export const TOURNAMENT_NAME_MAX_LENGTH = 40;
export const TOURNAMENT_PLAYER_NAME_MAX_LENGTH = 30;

const VALID_X01_MODES: ReadonlySet<number> = new Set([101, 201, 301, 401, 501, 701]);

export type TournamentMatchStatus = 'pending' | 'ready' | 'bye' | 'finished';

export type TournamentRoundLabelKey =
  | 'tournament.roundOf16'
  | 'tournament.quarterFinal'
  | 'tournament.semiFinal'
  | 'tournament.final';

export interface TournamentParticipant {
  id: number;
  name: string;
  isGuest?: boolean;
}

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  matchIndex: number;
  player1: TournamentParticipant | null;
  player2: TournamentParticipant | null;
  winnerId: number | null;
  isBye: boolean;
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
}

export interface TournamentState {
  id: string;
  name: string;
  createdAt: string;
  config: TournamentConfig;
  bracketSize: 4 | 8 | 16;
  participants: TournamentParticipant[];
  rounds: TournamentRound[];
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

export function getRoundLabelKey(roundIndex: number, totalRounds: number): TournamentRoundLabelKey {
  const fromEnd = totalRounds - 1 - roundIndex;
  if (fromEnd === 0) return 'tournament.final';
  if (fromEnd === 1) return 'tournament.semiFinal';
  if (fromEnd === 2) return 'tournament.quarterFinal';
  return 'tournament.roundOf16';
}

export function getMatchStatus(match: TournamentMatch): TournamentMatchStatus {
  if (match.isBye) return 'bye';
  if (match.winnerId !== null) return 'finished';
  if (match.player1 && match.player2) return 'ready';
  return 'pending';
}

/**
 * Generates balanced Round 1 match indices for bye assignment so byes are
 * distributed evenly across top and bottom bracket halves (no Bye vs Bye).
 */
function pickBalancedByeIndices(matchCount: number, byeCount: number): Set<number> {
  const chosen = new Set<number>();
  if (byeCount <= 0) return chosen;

  const order: number[] = [];
  let left = 0;
  let right = matchCount - 1;
  while (left <= right) {
    order.push(left);
    if (left !== right) {
      order.push(right);
    }
    left += 1;
    right -= 1;
  }

  for (let i = 0; i < Math.min(byeCount, order.length); i++) {
    chosen.add(order[i]);
  }
  return chosen;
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

  const cleanParticipants = participants.map((p, idx) => ({
    id: p.id,
    name: sanitizeParticipantName(p.name) || `Player ${idx + 1}`,
    ...(p.isGuest ? { isGuest: true } : {}),
  }));

  const shuffled = shufflePlayers(cleanParticipants, rng);
  const bracketSize = getNextPowerOfTwo(shuffled.length);
  const totalRounds = Math.log2(bracketSize);
  const firstRoundMatchCount = bracketSize / 2;
  const byeCount = bracketSize - shuffled.length;
  const byeIndices = pickBalancedByeIndices(firstRoundMatchCount, byeCount);

  const rounds: TournamentRound[] = [];

  // Round 0
  const round0Matches: TournamentMatch[] = [];
  let cursor = 0;
  for (let m = 0; m < firstRoundMatchCount; m++) {
    const isBye = byeIndices.has(m);
    const p1 = shuffled[cursor++] ?? null;
    const p2 = isBye ? null : (shuffled[cursor++] ?? null);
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
        rounds[1].matches[nextMatchIdx][slot] = m.player1;
      }
    }
  }

  const name = sanitizeTournamentName(rawName) || 'Dart Tournament';
  const safeLegs = Math.max(1, Math.min(3, Math.round(config.legsToWin)));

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
    },
    bracketSize,
    participants: shuffled,
    rounds,
    championId: null,
    activeMatchId: null,
  };
}

export function findTournamentMatch(
  state: TournamentState,
  matchId: string
): TournamentMatch | null {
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

  let championId = state.championId;
  if (targetMatch.roundIndex < rounds.length - 1) {
    const nextMatchIdx = Math.floor(targetMatch.matchIndex / 2);
    const slot = targetMatch.matchIndex % 2 === 0 ? 'player1' : 'player2';
    rounds[targetMatch.roundIndex + 1].matches[nextMatchIdx][slot] = { ...winner };
  } else {
    championId = winner.id;
  }

  return {
    ...state,
    rounds,
    championId,
    activeMatchId: state.activeMatchId === matchId ? null : state.activeMatchId,
  };
}

export function getTournamentChampion(state: TournamentState): TournamentParticipant | null {
  if (state.championId === null) return null;
  return state.participants.find((p) => p.id === state.championId) ?? null;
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
  return open;
}

function sanitizeParticipant(raw: unknown): TournamentParticipant | null {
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
    ...(obj.isGuest === true ? { isGuest: true } : {}),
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
      const rm = rawRound.matches[m] as Record<string, unknown>;
      if (!rm || typeof rm !== 'object' || typeof rm.id !== 'string') return null;
      matches.push({
        id: rm.id.slice(0, 20),
        roundIndex: r,
        matchIndex: m,
        player1: rm.player1 ? sanitizeParticipant(rm.player1) : null,
        player2: rm.player2 ? sanitizeParticipant(rm.player2) : null,
        winnerId:
          typeof rm.winnerId === 'number' && Number.isFinite(rm.winnerId)
            ? Math.round(rm.winnerId)
            : null,
        isBye: rm.isBye === true,
        ...(typeof rm.scoreLabel === 'string' && rm.scoreLabel
          ? { scoreLabel: rm.scoreLabel.slice(0, 16) }
          : {}),
      });
    }
    rounds.push({ index: r, matches });
  }

  return {
    id: obj.id.slice(0, 40),
    name: sanitizeTournamentName(typeof obj.name === 'string' ? obj.name : '') || 'Dart Tournament',
    createdAt:
      typeof obj.createdAt === 'string' ? obj.createdAt.slice(0, 40) : new Date().toISOString(),
    config: {
      mode: cfg.mode as X01GameMode,
      legsToWin:
        typeof cfg.legsToWin === 'number' && Number.isFinite(cfg.legsToWin)
          ? Math.max(1, Math.min(3, Math.round(cfg.legsToWin)))
          : 1,
      outMode: cfg.outMode === 'straight' || cfg.outMode === 'master' ? cfg.outMode : 'double',
      inMode: cfg.inMode === 'double' ? 'double' : 'straight',
    },
    bracketSize: obj.bracketSize,
    participants,
    rounds,
    championId:
      typeof obj.championId === 'number' && Number.isFinite(obj.championId)
        ? Math.round(obj.championId)
        : null,
    activeMatchId:
      typeof obj.activeMatchId === 'string' ? obj.activeMatchId.slice(0, 20) : null,
  };
}
