import { InMode, OutMode } from '../types';
import { X01GameMode } from './constants';
import {
  TournamentParticipant,
  sanitizeParticipantName,
  sanitizeTournamentName,
} from './tournamentEngine';

export const LEAGUE_MIN_PLAYERS = 3;
export const LEAGUE_MAX_PLAYERS = 6;
export const LEAGUE_WIN_POINTS = 2;

const VALID_X01_MODES: ReadonlySet<number> = new Set([101, 201, 301, 401, 501, 701]);

export interface LeagueConfig {
  mode: X01GameMode;
  legsToWin: number;
  outMode: OutMode;
  inMode: InMode;
  doubleRoundRobin: boolean;
}

export interface LeagueMatch {
  id: string;
  roundNumber: number;
  isReturnLeg: boolean;
  player1: TournamentParticipant;
  player2: TournamentParticipant;
  winnerId: number | null;
  player1Legs: number;
  player2Legs: number;
}

export interface LeagueStanding {
  rank: number;
  player: TournamentParticipant;
  played: number;
  wins: number;
  losses: number;
  legsWon: number;
  legsLost: number;
  legDiff: number;
  points: number;
}

export interface LeagueState {
  id: string;
  name: string;
  createdAt: string;
  config: LeagueConfig;
  participants: TournamentParticipant[];
  matches: LeagueMatch[];
  activeMatchId: string | null;
}

/**
 * Generates a fair round-robin schedule using the Circle Method.
 * For odd player counts, a virtual bye slot is inserted and skipped.
 */
function buildCircleSchedule(
  participants: readonly TournamentParticipant[],
  doubleRoundRobin: boolean
): LeagueMatch[] {
  const rotation: Array<TournamentParticipant | null> = [...participants];
  if (rotation.length % 2 === 1) {
    rotation.push(null);
  }

  const n = rotation.length;
  const totalFirstRounds = n - 1;
  const matchesPerRound = n / 2;
  const firstLegMatches: LeagueMatch[] = [];
  let matchCounter = 0;

  const working = [...rotation];
  for (let round = 0; round < totalFirstRounds; round++) {
    for (let i = 0; i < matchesPerRound; i++) {
      const a = working[i];
      const b = working[n - 1 - i];
      if (!a || !b) continue;
      const swap = (round + i) % 2 === 1;
      const player1 = swap ? b : a;
      const player2 = swap ? a : b;
      firstLegMatches.push({
        id: `l-m${matchCounter++}`,
        roundNumber: round + 1,
        isReturnLeg: false,
        player1,
        player2,
        winnerId: null,
        player1Legs: 0,
        player2Legs: 0,
      });
    }
    // Rotate all except index 0
    const last = working.pop();
    if (last !== undefined) {
      working.splice(1, 0, last);
    }
  }

  if (!doubleRoundRobin) {
    return firstLegMatches;
  }

  const returnLegMatches: LeagueMatch[] = firstLegMatches.map((m) => ({
    id: `l-m${matchCounter++}`,
    roundNumber: m.roundNumber + totalFirstRounds,
    isReturnLeg: true,
    player1: m.player2,
    player2: m.player1,
    winnerId: null,
    player1Legs: 0,
    player2Legs: 0,
  }));

  return [...firstLegMatches, ...returnLegMatches];
}

export function createLeagueState(
  rawName: string,
  participants: readonly TournamentParticipant[],
  config: LeagueConfig
): LeagueState | null {
  if (participants.length < LEAGUE_MIN_PLAYERS || participants.length > LEAGUE_MAX_PLAYERS) {
    return null;
  }

  const cleanParticipants = participants.map((p, idx) => ({
    id: Math.round(p.id),
    name: sanitizeParticipantName(p.name) || `Player ${idx + 1}`,
    ...(p.isGuest ? { isGuest: true } : {}),
  }));

  const matches = buildCircleSchedule(cleanParticipants, Boolean(config.doubleRoundRobin));

  return {
    id: `lg_${Date.now()}`,
    name: sanitizeTournamentName(rawName) || 'Dart League',
    createdAt: new Date().toISOString(),
    config: {
      mode: VALID_X01_MODES.has(config.mode) ? config.mode : 501,
      legsToWin: Math.max(1, Math.min(3, Math.round(config.legsToWin))),
      outMode:
        config.outMode === 'straight' || config.outMode === 'master' ? config.outMode : 'double',
      inMode: config.inMode === 'double' ? 'double' : 'straight',
      doubleRoundRobin: Boolean(config.doubleRoundRobin),
    },
    participants: cleanParticipants,
    matches,
    activeMatchId: null,
  };
}

export function recordLeagueMatchResult(
  state: LeagueState,
  matchId: string,
  winnerId: number,
  winnerLegs: number,
  loserLegs: number
): LeagueState {
  const idx = state.matches.findIndex((m) => m.id === matchId);
  if (idx < 0) return state;

  const target = state.matches[idx];
  const p1Won = target.player1.id === winnerId;
  const p2Won = target.player2.id === winnerId;
  if (!p1Won && !p2Won) return state;

  const safeWinnerLegs = Math.max(0, Math.round(winnerLegs));
  const safeLoserLegs = Math.max(0, Math.round(loserLegs));

  const nextMatches = state.matches.map((m, i) =>
    i === idx
      ? {
          ...m,
          winnerId,
          player1Legs: p1Won ? safeWinnerLegs : safeLoserLegs,
          player2Legs: p2Won ? safeWinnerLegs : safeLoserLegs,
        }
      : m
  );

  return {
    ...state,
    matches: nextMatches,
    activeMatchId: state.activeMatchId === matchId ? null : state.activeMatchId,
  };
}

export function getLeagueStandings(state: LeagueState): LeagueStanding[] {
  const table = new Map<number, Omit<LeagueStanding, 'rank'>>();

  for (const p of state.participants) {
    table.set(p.id, {
      player: p,
      played: 0,
      wins: 0,
      losses: 0,
      legsWon: 0,
      legsLost: 0,
      legDiff: 0,
      points: 0,
    });
  }

  for (const m of state.matches) {
    if (m.winnerId === null) continue;
    const s1 = table.get(m.player1.id);
    const s2 = table.get(m.player2.id);
    if (!s1 || !s2) continue;

    s1.played += 1;
    s2.played += 1;
    s1.legsWon += m.player1Legs;
    s1.legsLost += m.player2Legs;
    s2.legsWon += m.player2Legs;
    s2.legsLost += m.player1Legs;

    if (m.winnerId === m.player1.id) {
      s1.wins += 1;
      s1.points += LEAGUE_WIN_POINTS;
      s2.losses += 1;
    } else if (m.winnerId === m.player2.id) {
      s2.wins += 1;
      s2.points += LEAGUE_WIN_POINTS;
      s1.losses += 1;
    }
  }

  const rows = Array.from(table.values()).map((row) => ({
    ...row,
    legDiff: row.legsWon - row.legsLost,
  }));

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.legDiff !== a.legDiff) return b.legDiff - a.legDiff;
    if (b.legsWon !== a.legsWon) return b.legsWon - a.legsWon;
    return a.player.name.localeCompare(b.player.name);
  });

  return rows.map((row, idx) => ({ rank: idx + 1, ...row }));
}

export function isLeagueCompleted(state: LeagueState): boolean {
  return state.matches.length > 0 && state.matches.every((m) => m.winnerId !== null);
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

export function sanitizeLeagueState(raw: unknown): LeagueState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id) return null;
  if (!Array.isArray(obj.participants) || !Array.isArray(obj.matches)) return null;
  if (!obj.config || typeof obj.config !== 'object' || Array.isArray(obj.config)) return null;

  const participants = obj.participants
    .slice(0, LEAGUE_MAX_PLAYERS)
    .map(sanitizeParticipant)
    .filter((p): p is TournamentParticipant => p !== null);
  if (participants.length < LEAGUE_MIN_PLAYERS) return null;

  const cfg = obj.config as Record<string, unknown>;
  if (typeof cfg.mode !== 'number' || !VALID_X01_MODES.has(cfg.mode)) return null;

  const matches: LeagueMatch[] = [];
  for (const rm of obj.matches.slice(0, 30)) {
    if (!rm || typeof rm !== 'object' || Array.isArray(rm)) return null;
    const m = rm as Record<string, unknown>;
    if (typeof m.id !== 'string') return null;
    const p1 = sanitizeParticipant(m.player1);
    const p2 = sanitizeParticipant(m.player2);
    if (!p1 || !p2) return null;
    matches.push({
      id: m.id.slice(0, 20),
      roundNumber:
        typeof m.roundNumber === 'number' && Number.isFinite(m.roundNumber)
          ? Math.max(1, Math.round(m.roundNumber))
          : 1,
      isReturnLeg: m.isReturnLeg === true,
      player1: p1,
      player2: p2,
      winnerId:
        typeof m.winnerId === 'number' && Number.isFinite(m.winnerId)
          ? Math.round(m.winnerId)
          : null,
      player1Legs:
        typeof m.player1Legs === 'number' && Number.isFinite(m.player1Legs)
          ? Math.max(0, Math.round(m.player1Legs))
          : 0,
      player2Legs:
        typeof m.player2Legs === 'number' && Number.isFinite(m.player2Legs)
          ? Math.max(0, Math.round(m.player2Legs))
          : 0,
    });
  }

  if (matches.length === 0) return null;

  return {
    id: obj.id.slice(0, 40),
    name: sanitizeTournamentName(typeof obj.name === 'string' ? obj.name : '') || 'Dart League',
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
      doubleRoundRobin: cfg.doubleRoundRobin === true,
    },
    participants,
    matches,
    activeMatchId:
      typeof obj.activeMatchId === 'string' ? obj.activeMatchId.slice(0, 20) : null,
  };
}
