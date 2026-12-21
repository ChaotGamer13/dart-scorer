import { CricketVariant, InMode, OutMode } from '../types';
import { X01GameMode } from './constants';
import {
  TOURNAMENT_MAX_LEGS,
  TOURNAMENT_MAX_SETS,
  TournamentDiscipline,
  TournamentParticipant,
  clampTournamentLegs,
  clampTournamentSets,
  sanitizeParticipantName,
  sanitizeTournamentName,
} from './tournamentEngine';

export const LEAGUE_MIN_PLAYERS = 3;
export const LEAGUE_MAX_PLAYERS = 16;
export const LEAGUE_WIN_POINTS = 2;
export const LEAGUE_MAX_MATCHES = 240; // 16 * 15 double round-robin
export const LEAGUE_MAX_BYES = 32; // 15 * 2 = 30 max for odd <= 15

const VALID_X01_MODES: ReadonlySet<number> = new Set([101, 201, 301, 401, 501, 701]);

export interface LeagueConfig {
  mode: X01GameMode;
  legsToWin: number;
  setsToWin?: number;
  outMode: OutMode;
  inMode: InMode;
  discipline?: TournamentDiscipline;
  cricketVariant?: CricketVariant;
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
  player1Sets?: number;
  player2Sets?: number;
  player1Average?: number;
  player2Average?: number;
}

export interface LeagueBye {
  roundNumber: number;
  isReturnLeg: boolean;
  player: TournamentParticipant;
}

export interface LeagueMatchResultExtras {
  winnerSets?: number;
  loserSets?: number;
  winnerAverage?: number;
  loserAverage?: number;
}

export interface LeagueStanding {
  rank: number;
  player: TournamentParticipant;
  played: number;
  wins: number;
  losses: number;
  setsWon: number;
  setsLost: number;
  setDiff: number;
  legsWon: number;
  legsLost: number;
  legDiff: number;
  points: number;
  average: number;
}

export interface LeagueState {
  id: string;
  name: string;
  createdAt: string;
  config: LeagueConfig;
  participants: TournamentParticipant[];
  matches: LeagueMatch[];
  byes?: LeagueBye[];
  activeMatchId: string | null;
}

export function getLeagueTotalRounds(state: LeagueState): number {
  const n = state.participants.length;
  const perLeg = n % 2 === 0 ? n - 1 : n;
  return state.config.doubleRoundRobin ? perLeg * 2 : perLeg;
}

/**
 * Generates a fair round-robin schedule using the Circle Method (Berger/Polygon).
 * For odd player counts, a virtual bye slot is inserted and recorded per matchday
 * so every participant receives exactly 1 bye per leg.
 */
function buildCircleSchedule(
  participants: readonly TournamentParticipant[],
  doubleRoundRobin: boolean
): { matches: LeagueMatch[]; byes: LeagueBye[] } {
  const rotation: Array<TournamentParticipant | null> = [...participants];
  if (rotation.length % 2 === 1) {
    rotation.push(null);
  }

  const n = rotation.length;
  const totalFirstRounds = n - 1;
  const matchesPerRound = n / 2;
  const firstLegMatches: LeagueMatch[] = [];
  const firstLegByes: LeagueBye[] = [];
  let matchCounter = 0;

  const working = [...rotation];
  for (let round = 0; round < totalFirstRounds; round++) {
    const roundNumber = round + 1;
    for (let i = 0; i < matchesPerRound; i++) {
      const a = working[i];
      const b = working[n - 1 - i];
      if (!a && !b) continue;
      if (!a || !b) {
        const byePlayer = a ?? b;
        if (byePlayer) {
          firstLegByes.push({
            roundNumber,
            isReturnLeg: false,
            player: byePlayer,
          });
        }
        continue;
      }

      const swap = (round + i) % 2 === 1;
      const player1 = swap ? b : a;
      const player2 = swap ? a : b;
      firstLegMatches.push({
        id: `l-m${matchCounter++}`,
        roundNumber,
        isReturnLeg: false,
        player1,
        player2,
        winnerId: null,
        player1Legs: 0,
        player2Legs: 0,
      });
    }
    // Rotate all positions except index 0
    const last = working.pop();
    if (last !== undefined) {
      working.splice(1, 0, last);
    }
  }

  if (!doubleRoundRobin) {
    return { matches: firstLegMatches, byes: firstLegByes };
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

  const returnLegByes: LeagueBye[] = firstLegByes.map((b) => ({
    roundNumber: b.roundNumber + totalFirstRounds,
    isReturnLeg: true,
    player: b.player,
  }));

  return {
    matches: [...firstLegMatches, ...returnLegMatches],
    byes: [...firstLegByes, ...returnLegByes],
  };
}

export function createLeagueState(
  rawName: string,
  participants: readonly TournamentParticipant[],
  config: LeagueConfig
): LeagueState | null {
  if (participants.length < LEAGUE_MIN_PLAYERS || participants.length > LEAGUE_MAX_PLAYERS) {
    return null;
  }

  const cleanParticipants: TournamentParticipant[] = participants.map((p, idx) => ({
    id: Math.round(p.id),
    name: sanitizeParticipantName(p.name) || `Player ${idx + 1}`,
    ...(p.isGuest ? { isGuest: true } : {}),
    ...(p.isBot ? { isBot: true } : {}),
    ...(typeof p.average === 'number' && Number.isFinite(p.average) && p.average >= 0
      ? { average: Number(p.average.toFixed(2)) }
      : {}),
  }));

  const { matches, byes } = buildCircleSchedule(
    cleanParticipants,
    Boolean(config.doubleRoundRobin)
  );

  const discipline: TournamentDiscipline = config.discipline === 'cricket' ? 'cricket' : 'x01';
  const cricketVariant: CricketVariant =
    config.cricketVariant === 'cutthroat' ? 'cutthroat' : 'standard';
  const safeLegs = clampTournamentLegs(config.legsToWin, 1);
  const safeSets = clampTournamentSets(config.setsToWin, 1);

  return {
    id: `lg_${Date.now()}`,
    name: sanitizeTournamentName(rawName) || 'Dart League',
    createdAt: new Date().toISOString(),
    config: {
      mode: VALID_X01_MODES.has(config.mode) ? config.mode : 501,
      legsToWin: Math.min(TOURNAMENT_MAX_LEGS, safeLegs),
      ...(safeSets > 1 ? { setsToWin: Math.min(TOURNAMENT_MAX_SETS, safeSets) } : {}),
      outMode:
        config.outMode === 'straight' || config.outMode === 'master' ? config.outMode : 'double',
      inMode: config.inMode === 'double' ? 'double' : 'straight',
      discipline,
      ...(discipline === 'cricket' ? { cricketVariant } : {}),
      doubleRoundRobin: Boolean(config.doubleRoundRobin),
    },
    participants: cleanParticipants,
    matches,
    ...(byes.length > 0 ? { byes } : {}),
    activeMatchId: null,
  };
}

export function recordLeagueMatchResult(
  state: LeagueState,
  matchId: string,
  winnerId: number,
  winnerLegs: number,
  loserLegs: number,
  extras?: LeagueMatchResultExtras
): LeagueState {
  const idx = state.matches.findIndex((m) => m.id === matchId);
  if (idx < 0) return state;

  const target = state.matches[idx];
  const p1Won = target.player1.id === winnerId;
  const p2Won = target.player2.id === winnerId;
  if (!p1Won && !p2Won) return state;

  const safeWinnerLegs = Math.max(0, Math.round(winnerLegs));
  const safeLoserLegs = Math.max(0, Math.round(loserLegs));

  const safeWinnerSets =
    typeof extras?.winnerSets === 'number' && Number.isFinite(extras.winnerSets)
      ? Math.max(0, Math.round(extras.winnerSets))
      : undefined;
  const safeLoserSets =
    typeof extras?.loserSets === 'number' && Number.isFinite(extras.loserSets)
      ? Math.max(0, Math.round(extras.loserSets))
      : undefined;
  const safeWinnerAvg =
    typeof extras?.winnerAverage === 'number' && Number.isFinite(extras.winnerAverage)
      ? Math.max(0, Number(extras.winnerAverage.toFixed(2)))
      : undefined;
  const safeLoserAvg =
    typeof extras?.loserAverage === 'number' && Number.isFinite(extras.loserAverage)
      ? Math.max(0, Number(extras.loserAverage.toFixed(2)))
      : undefined;

  const nextMatches = state.matches.map((m, i) =>
    i === idx
      ? {
          ...m,
          winnerId,
          player1Legs: p1Won ? safeWinnerLegs : safeLoserLegs,
          player2Legs: p2Won ? safeWinnerLegs : safeLoserLegs,
          ...(safeWinnerSets !== undefined && safeLoserSets !== undefined
            ? {
                player1Sets: p1Won ? safeWinnerSets : safeLoserSets,
                player2Sets: p2Won ? safeWinnerSets : safeLoserSets,
              }
            : {}),
          ...(safeWinnerAvg !== undefined && safeLoserAvg !== undefined
            ? {
                player1Average: p1Won ? safeWinnerAvg : safeLoserAvg,
                player2Average: p2Won ? safeWinnerAvg : safeLoserAvg,
              }
            : {}),
        }
      : m
  );

  return {
    ...state,
    matches: nextMatches,
    activeMatchId: state.activeMatchId === matchId ? null : state.activeMatchId,
  };
}

interface MiniTableStats {
  points: number;
  setDiff: number;
  legDiff: number;
  legsWon: number;
}

function computeH2hMiniTable(
  matches: readonly LeagueMatch[],
  tiedIds: ReadonlySet<number>
): Map<number, MiniTableStats> {
  const mini = new Map<number, MiniTableStats>();
  for (const id of tiedIds) {
    mini.set(id, { points: 0, setDiff: 0, legDiff: 0, legsWon: 0 });
  }

  for (const m of matches) {
    if (m.winnerId === null) continue;
    if (!tiedIds.has(m.player1.id) || !tiedIds.has(m.player2.id)) continue;

    const a = mini.get(m.player1.id);
    const b = mini.get(m.player2.id);
    if (!a || !b) continue;

    a.legsWon += m.player1Legs;
    a.legDiff += m.player1Legs - m.player2Legs;
    b.legsWon += m.player2Legs;
    b.legDiff += m.player2Legs - m.player1Legs;

    const s1 = m.player1Sets ?? 0;
    const s2 = m.player2Sets ?? 0;
    a.setDiff += s1 - s2;
    b.setDiff += s2 - s1;

    if (m.winnerId === m.player1.id) {
      a.points += LEAGUE_WIN_POINTS;
    } else if (m.winnerId === m.player2.id) {
      b.points += LEAGUE_WIN_POINTS;
    }
  }

  return mini;
}

/**
 * Computes live league standings with strict deterministic tiebreaker order:
 * 1. Points (desc)
 * 2. Set difference (desc, if sets played)
 * 3. Leg difference (desc)
 * 4. Legs won overall (desc)
 * 5. Head-to-Head mini-table among tied players (H2H points, H2H setDiff, H2H legDiff, H2H legsWon)
 * 6. League average / MPR (desc)
 * 7. Player name (asc)
 */
export function getLeagueStandings(state: LeagueState): LeagueStanding[] {
  const useSets = Boolean(state.config.setsToWin && state.config.setsToWin > 1);
  const table = new Map<
    number,
    Omit<LeagueStanding, 'rank' | 'average'> & { avgSum: number; avgCount: number }
  >();

  for (const p of state.participants) {
    table.set(p.id, {
      player: p,
      played: 0,
      wins: 0,
      losses: 0,
      setsWon: 0,
      setsLost: 0,
      setDiff: 0,
      legsWon: 0,
      legsLost: 0,
      legDiff: 0,
      points: 0,
      avgSum: 0,
      avgCount: 0,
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

    const p1Sets = m.player1Sets ?? 0;
    const p2Sets = m.player2Sets ?? 0;
    s1.setsWon += p1Sets;
    s1.setsLost += p2Sets;
    s2.setsWon += p2Sets;
    s2.setsLost += p1Sets;

    if (typeof m.player1Average === 'number' && Number.isFinite(m.player1Average) && m.player1Average > 0) {
      s1.avgSum += m.player1Average;
      s1.avgCount += 1;
    }
    if (typeof m.player2Average === 'number' && Number.isFinite(m.player2Average) && m.player2Average > 0) {
      s2.avgSum += m.player2Average;
      s2.avgCount += 1;
    }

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

  const rows: Array<Omit<LeagueStanding, 'rank'>> = Array.from(table.values()).map((row) => ({
    player: row.player,
    played: row.played,
    wins: row.wins,
    losses: row.losses,
    setsWon: row.setsWon,
    setsLost: row.setsLost,
    setDiff: row.setsWon - row.setsLost,
    legsWon: row.legsWon,
    legsLost: row.legsLost,
    legDiff: row.legsWon - row.legsLost,
    points: row.points,
    average:
      row.avgCount > 0
        ? Number((row.avgSum / row.avgCount).toFixed(2))
        : Number((row.player.average ?? 0).toFixed(2)),
  }));

  // First sort by primary metrics (1–4)
  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (useSets && b.setDiff !== a.setDiff) return b.setDiff - a.setDiff;
    if (b.legDiff !== a.legDiff) return b.legDiff - a.legDiff;
    if (b.legsWon !== a.legsWon) return b.legsWon - a.legsWon;
    return 0;
  });

  // Resolve tied groups with H2H mini-table (5), then Average (6), then Name (7)
  const resolved: Array<Omit<LeagueStanding, 'rank'>> = [];
  let i = 0;
  while (i < rows.length) {
    let j = i + 1;
    while (
      j < rows.length &&
      rows[j].points === rows[i].points &&
      (!useSets || rows[j].setDiff === rows[i].setDiff) &&
      rows[j].legDiff === rows[i].legDiff &&
      rows[j].legsWon === rows[i].legsWon
    ) {
      j += 1;
    }

    if (j - i === 1) {
      resolved.push(rows[i]);
    } else {
      const group = rows.slice(i, j);
      const tiedIds = new Set(group.map((r) => r.player.id));
      const mini = computeH2hMiniTable(state.matches, tiedIds);

      group.sort((a, b) => {
        const ha = mini.get(a.player.id)!;
        const hb = mini.get(b.player.id)!;
        if (hb.points !== ha.points) return hb.points - ha.points;
        if (useSets && hb.setDiff !== ha.setDiff) return hb.setDiff - ha.setDiff;
        if (hb.legDiff !== ha.legDiff) return hb.legDiff - ha.legDiff;
        if (hb.legsWon !== ha.legsWon) return hb.legsWon - ha.legsWon;
        if (b.average !== a.average) return b.average - a.average;
        return a.player.name.localeCompare(b.player.name);
      });
      resolved.push(...group);
    }

    i = j;
  }

  return resolved.map((row, idx) => ({ rank: idx + 1, ...row }));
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
    ...(obj.isBot === true ? { isBot: true } : {}),
    ...(typeof obj.average === 'number' && Number.isFinite(obj.average) && obj.average >= 0
      ? { average: Number(obj.average.toFixed(2)) }
      : {}),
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
  for (const rm of obj.matches.slice(0, LEAGUE_MAX_MATCHES)) {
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
      ...(typeof m.player1Sets === 'number' && Number.isFinite(m.player1Sets)
        ? { player1Sets: Math.max(0, Math.round(m.player1Sets)) }
        : {}),
      ...(typeof m.player2Sets === 'number' && Number.isFinite(m.player2Sets)
        ? { player2Sets: Math.max(0, Math.round(m.player2Sets)) }
        : {}),
      ...(typeof m.player1Average === 'number' && Number.isFinite(m.player1Average) && m.player1Average >= 0
        ? { player1Average: Number(m.player1Average.toFixed(2)) }
        : {}),
      ...(typeof m.player2Average === 'number' && Number.isFinite(m.player2Average) && m.player2Average >= 0
        ? { player2Average: Number(m.player2Average.toFixed(2)) }
        : {}),
    });
  }

  if (matches.length === 0) return null;

  const byes: LeagueBye[] = [];
  if (Array.isArray(obj.byes)) {
    for (const rb of obj.byes.slice(0, LEAGUE_MAX_BYES)) {
      if (!rb || typeof rb !== 'object' || Array.isArray(rb)) continue;
      const b = rb as Record<string, unknown>;
      const player = sanitizeParticipant(b.player);
      if (!player) continue;
      byes.push({
        roundNumber:
          typeof b.roundNumber === 'number' && Number.isFinite(b.roundNumber)
            ? Math.max(1, Math.round(b.roundNumber))
            : 1,
        isReturnLeg: b.isReturnLeg === true,
        player,
      });
    }
  }

  const discipline: TournamentDiscipline = cfg.discipline === 'cricket' ? 'cricket' : 'x01';
  const cricketVariant: CricketVariant =
    cfg.cricketVariant === 'cutthroat' ? 'cutthroat' : 'standard';
  const safeLegs = clampTournamentLegs(cfg.legsToWin, 1);
  const safeSets = clampTournamentSets(cfg.setsToWin, 1);

  return {
    id: obj.id.slice(0, 40),
    name: sanitizeTournamentName(typeof obj.name === 'string' ? obj.name : '') || 'Dart League',
    createdAt:
      typeof obj.createdAt === 'string' ? obj.createdAt.slice(0, 40) : new Date().toISOString(),
    config: {
      mode: cfg.mode as X01GameMode,
      legsToWin: Math.min(TOURNAMENT_MAX_LEGS, safeLegs),
      ...(safeSets > 1 ? { setsToWin: Math.min(TOURNAMENT_MAX_SETS, safeSets) } : {}),
      outMode: cfg.outMode === 'straight' || cfg.outMode === 'master' ? cfg.outMode : 'double',
      inMode: cfg.inMode === 'double' ? 'double' : 'straight',
      discipline,
      ...(discipline === 'cricket' ? { cricketVariant } : {}),
      doubleRoundRobin: cfg.doubleRoundRobin === true,
    },
    participants,
    matches,
    ...(byes.length > 0 ? { byes } : {}),
    activeMatchId:
      typeof obj.activeMatchId === 'string' ? obj.activeMatchId.slice(0, 20) : null,
  };
}
