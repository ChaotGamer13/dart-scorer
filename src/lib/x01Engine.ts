import {
  DartThrow,
  DoubleAttemptMap,
  InMode,
  Multiplier,
  OutMode,
  SegmentHitMap,
  SpielerProfil,
  X01Config,
  X01MatchPlayerSummary,
} from '../types';
import {
  IMPOSSIBLE_3_DART_SCORES,
  MAX_THROWS_PER_TURN,
  MAX_UNDO_HISTORY,
  X01_MAX_STARTING_SCORE,
  X01_MIN_STARTING_SCORE,
} from './constants';
import { isCheckoutPossible } from './checkout';
import { getDoubleKey, getSegmentKey } from './dartboardStats';
import { PlayerAvatarIcon } from './playerProfileMeta';

export function isValidX01StartingScore(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= X01_MIN_STARTING_SCORE &&
    value <= X01_MAX_STARTING_SCORE
  );
}

export function sanitizeX01StartingScore(value: unknown, fallback: number): number {
  return isValidX01StartingScore(value) ? value : fallback;
}

export function getPlayerStartingScore(
  player: Pick<X01PlayerState, 'startingScore'>,
  configMode: number
): number {
  return sanitizeX01StartingScore(player.startingScore, configMode);
}

export function hasX01Handicap(
  players: ReadonlyArray<Pick<X01PlayerState, 'startingScore'>>,
  configMode: number
): boolean {
  return players.some((p) => getPlayerStartingScore(p, configMode) !== configMode);
}

export interface X01PlayerState {
  id: number;
  name: string;
  nickname?: string;
  avatarIcon?: PlayerAvatarIcon;
  accentColor?: string;
  isBot?: boolean;
  botTargetAverage?: number;
  teamIndex?: 0 | 1;
  teamName?: string;
  startingScore?: number;
  score: number;
  hasDoubledIn: boolean;
  legsWon: number;
  setsWon: number;
  totalLegsWon: number;
  legDartsThrown: number;
  legPointsScored: number;
  matchDartsThrown: number;
  matchPointsScored: number;
  first9Darts: number;
  first9Points: number;
  bestLegDarts: number | null;
  count180: number;
  count140Plus: number;
  count100Plus: number;
  checkoutAttempts: number;
  checkoutHits: number;
  highestVisit: number;
  highestCheckout: number;
  lastVisitDisplay: string[];
  lastVisitTotal: number | null;
  segmentHits?: SegmentHitMap;
  doubleStats?: DoubleAttemptMap;
}

export interface X01Snapshot {
  players: X01PlayerState[];
  currentPlayerIndex: number;
  legStarterIndex: number;
  setStarterIndex: number;
  currentLegNumber: number;
  currentSetNumber: number;
  currentThrows: DartThrow[];
  turnStartScore: number;
  turnStartDoubledIn: boolean;
  turnCheckoutAttempts: number;
  lastEvent: X01Event | null;
  matchWinnerId: number | null;
}

export type X01Event =
  | { type: 'bust'; playerName: string }
  | { type: 'leg_won'; playerName: string; darts: number; checkout: number }
  | { type: 'set_won'; playerName: string; darts: number; checkout: number; setNumber: number }
  | { type: 'match_won'; playerName: string; darts: number; checkout: number }
  | { type: 'ton_180'; playerName: string };

export interface X01EngineState extends X01Snapshot {
  config: X01Config;
  history: X01Snapshot[];
  redoStack?: X01Snapshot[];
}

export interface VisitValidationResult {
  valid: boolean;
  reason?: string;
}

export function isValidSingleDart(value: number, multiplier: Multiplier): boolean {
  if (value === 0) return multiplier === 'S';
  if (value === 25) return multiplier === 'S' || multiplier === 'D';
  if (value >= 1 && value <= 20) return multiplier === 'S' || multiplier === 'D' || multiplier === 'T';
  return false;
}

export function getDartPoints(value: number, multiplier: Multiplier): number {
  if (value === 0) return 0;
  if (multiplier === 'D') return value * 2;
  if (multiplier === 'T') return value * 3;
  return value;
}

export function formatDartDisplay(value: number, multiplier: Multiplier): string {
  if (value === 0) return 'MISS';
  if (value === 25) return multiplier === 'D' ? 'BULL' : '25';
  if (multiplier === 'D') return `D${value}`;
  if (multiplier === 'T') return `T${value}`;
  return `${value}`;
}

export function isValidVisitScore(
  score: number,
  requiresDoubleIn: boolean = false
): VisitValidationResult {
  if (!Number.isInteger(score) || score < 0 || score > 180) {
    return { valid: false, reason: 'Score muss eine ganze Zahl zwischen 0 und 180 sein.' };
  }
  if (IMPOSSIBLE_3_DART_SCORES.has(score)) {
    return {
      valid: false,
      reason: `${score} ist mit 3 Darts mathematisch nicht möglich.`,
    };
  }
  if (requiresDoubleIn && score > 0 && !isCheckoutPossible(score, 3, 'double')) {
    return {
      valid: false,
      reason: `${score} ist bei Double-In mit 3 Darts nicht möglich.`,
    };
  }
  return { valid: true };
}

export function isFinishingDartValid(multiplier: Multiplier, outMode: OutMode): boolean {
  if (outMode === 'double') return multiplier === 'D';
  if (outMode === 'master') return multiplier === 'D' || multiplier === 'T';
  return true;
}

export function isRemainingScoreBust(
  remaining: number,
  outMode: OutMode
): boolean {
  if (remaining < 0) return true;
  if (remaining === 1 && (outMode === 'double' || outMode === 'master')) return true;
  return false;
}

function cloneDoubleStats(map?: DoubleAttemptMap): DoubleAttemptMap {
  if (!map) return {};
  const copy: DoubleAttemptMap = {};
  for (const [k, v] of Object.entries(map)) {
    copy[k] = { attempts: v.attempts, hits: v.hits };
  }
  return copy;
}

function recordDartTelemetry(
  player: X01PlayerState,
  value: number,
  multiplier: Multiplier,
  targetDoubleKey: string | null,
  isDoubleHit: boolean
): { segmentHits: SegmentHitMap; doubleStats: DoubleAttemptMap } {
  const segmentHits: SegmentHitMap = { ...(player.segmentHits ?? {}) };
  const segKey = getSegmentKey(value, multiplier);
  if (segKey) {
    segmentHits[segKey] = (segmentHits[segKey] ?? 0) + 1;
  }

  const doubleStats = cloneDoubleStats(player.doubleStats);
  if (targetDoubleKey) {
    const prev = doubleStats[targetDoubleKey] ?? { attempts: 0, hits: 0 };
    doubleStats[targetDoubleKey] = {
      attempts: prev.attempts + 1,
      hits: prev.hits + (isDoubleHit ? 1 : 0),
    };
  }

  return { segmentHits, doubleStats };
}

function cloneSnapshot(state: X01Snapshot): X01Snapshot {
  return {
    players: state.players.map((p) => ({
      ...p,
      lastVisitDisplay: [...p.lastVisitDisplay],
      segmentHits: p.segmentHits ? { ...p.segmentHits } : undefined,
      doubleStats: p.doubleStats ? cloneDoubleStats(p.doubleStats) : undefined,
    })),
    currentPlayerIndex: state.currentPlayerIndex,
    legStarterIndex: state.legStarterIndex,
    setStarterIndex: state.setStarterIndex,
    currentLegNumber: state.currentLegNumber,
    currentSetNumber: state.currentSetNumber,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    turnStartScore: state.turnStartScore,
    turnStartDoubledIn: state.turnStartDoubledIn,
    turnCheckoutAttempts: state.turnCheckoutAttempts,
    lastEvent: state.lastEvent ? { ...state.lastEvent } : null,
    matchWinnerId: state.matchWinnerId,
  };
}

export function isX01TeamMode(config: X01Config, playerCount: number): boolean {
  return Boolean(config.teamMode && playerCount === 4);
}

export function resolveTeamNames(teamNames?: [string, string]): [string, string] {
  const a = typeof teamNames?.[0] === 'string' && teamNames[0].trim() ? teamNames[0].trim().slice(0, 30) : 'Team A';
  const b = typeof teamNames?.[1] === 'string' && teamNames[1].trim() ? teamNames[1].trim().slice(0, 30) : 'Team B';
  return [a, b];
}

export interface X01TeamStats {
  teamIndex: 0 | 1;
  teamName: string;
  members: X01PlayerState[];
  score: number;
  startingScore: number;
  legsWon: number;
  setsWon: number;
  matchDartsThrown: number;
  matchPointsScored: number;
  matchAverage: number;
}

export function getTeamX01Stats(
  players: readonly X01PlayerState[],
  teamIndex: 0 | 1,
  configMode: number,
  teamNames?: [string, string]
): X01TeamStats {
  const [nameA, nameB] = resolveTeamNames(teamNames);
  const members = players.filter((p) => p.teamIndex === teamIndex);
  const lead = members[0];
  const matchDartsThrown = members.reduce((sum, m) => sum + m.matchDartsThrown, 0);
  const matchPointsScored = members.reduce((sum, m) => sum + m.matchPointsScored, 0);
  return {
    teamIndex,
    teamName: teamIndex === 0 ? nameA : nameB,
    members,
    score: lead ? lead.score : configMode,
    startingScore: lead ? getPlayerStartingScore(lead, configMode) : configMode,
    legsWon: lead ? lead.legsWon : 0,
    setsWon: lead ? (lead.setsWon ?? 0) : 0,
    matchDartsThrown,
    matchPointsScored,
    matchAverage: matchDartsThrown > 0 ? (matchPointsScored / matchDartsThrown) * 3 : 0,
  };
}

function syncTeamScore(
  players: X01PlayerState[],
  activeIndex: number,
  teamMode: boolean
): X01PlayerState[] {
  if (!teamMode) return players;
  const active = players[activeIndex];
  if (!active || active.teamIndex === undefined) return players;
  return players.map((p, idx) =>
    idx !== activeIndex && p.teamIndex === active.teamIndex
      ? { ...p, score: active.score, hasDoubledIn: active.hasDoubledIn }
      : p
  );
}

export function createInitialX01State(
  profiles: SpielerProfil[],
  config: X01Config,
  startingPlayerIndex: number = 0
): X01EngineState {
  const safeStarter =
    profiles.length > 0
      ? ((startingPlayerIndex % profiles.length) + profiles.length) % profiles.length
      : 0;
  const teamMode = isX01TeamMode(config, profiles.length);
  const [teamNameA, teamNameB] = resolveTeamNames(config.teamNames);
  const players: X01PlayerState[] = profiles.map((p, idx) => {
    const teamIndex = teamMode ? ((idx % 2) as 0 | 1) : undefined;
    const teamName = teamMode ? (teamIndex === 0 ? teamNameA : teamNameB) : undefined;
    const startScore = sanitizeX01StartingScore(
      config.playerStartingScores?.[p.id],
      config.mode
    );
    return {
      id: p.id,
      name: p.name,
      nickname: p.nickname,
      avatarIcon: p.avatarIcon,
      accentColor: p.accentColor,
      isBot: p.isBot,
      botTargetAverage: p.botTargetAverage,
      ...(teamIndex !== undefined ? { teamIndex, teamName } : {}),
      startingScore: startScore,
      score: startScore,
      hasDoubledIn: config.inMode === 'straight',
      legsWon: 0,
      setsWon: 0,
      totalLegsWon: 0,
      legDartsThrown: 0,
      legPointsScored: 0,
      matchDartsThrown: 0,
      matchPointsScored: 0,
      first9Darts: 0,
      first9Points: 0,
      bestLegDarts: null,
      count180: 0,
      count140Plus: 0,
      count100Plus: 0,
      checkoutAttempts: 0,
      checkoutHits: 0,
      highestVisit: 0,
      highestCheckout: 0,
      lastVisitDisplay: [],
      lastVisitTotal: null,
      segmentHits: {},
      doubleStats: {},
    };
  });

  const starterScore = players[safeStarter]
    ? getPlayerStartingScore(players[safeStarter], config.mode)
    : config.mode;

  return {
    config,
    players,
    currentPlayerIndex: safeStarter,
    legStarterIndex: safeStarter,
    setStarterIndex: safeStarter,
    currentLegNumber: 1,
    currentSetNumber: 1,
    currentThrows: [],
    turnStartScore: starterScore,
    turnStartDoubledIn: config.inMode === 'straight',
    turnCheckoutAttempts: 0,
    lastEvent: null,
    matchWinnerId: null,
    history: [],
    redoStack: [],
  };
}

function addFirst9ForThrows(
  player: X01PlayerState,
  throws: readonly DartThrow[]
): { first9Darts: number; first9Points: number } {
  const room = Math.max(0, 9 - player.legDartsThrown);
  if (room === 0) {
    return { first9Darts: player.first9Darts, first9Points: player.first9Points };
  }
  const counted = throws.slice(0, room);
  return {
    first9Darts: player.first9Darts + counted.length,
    first9Points: player.first9Points + counted.reduce((sum, t) => sum + t.points, 0),
  };
}

function addFirst9ForVisit(
  player: X01PlayerState,
  dartsCount: number,
  points: number
): { first9Darts: number; first9Points: number } {
  const room = Math.max(0, 9 - player.legDartsThrown);
  if (room === 0) {
    return { first9Darts: player.first9Darts, first9Points: player.first9Points };
  }
  const addedDarts = Math.min(dartsCount, room);
  return {
    first9Darts: player.first9Darts + addedDarts,
    first9Points: player.first9Points + points,
  };
}

function recordVisitMilestones(player: X01PlayerState, visitPoints: number): X01PlayerState {
  return {
    ...player,
    count180: player.count180 + (visitPoints === 180 ? 1 : 0),
    count140Plus: player.count140Plus + (visitPoints >= 140 ? 1 : 0),
    count100Plus: player.count100Plus + (visitPoints >= 100 ? 1 : 0),
    highestVisit: Math.max(player.highestVisit, visitPoints),
  };
}

function pushHistory(history: X01Snapshot[], snapshot: X01Snapshot): X01Snapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

function advanceToNextPlayer(
  state: X01EngineState,
  updatedPlayers: X01PlayerState[],
  lastEvent: X01Event | null,
  snapshot: X01Snapshot
): X01EngineState {
  const nextIndex = (state.currentPlayerIndex + 1) % updatedPlayers.length;
  const syncedPlayers = syncTeamScore(
    updatedPlayers,
    state.currentPlayerIndex,
    isX01TeamMode(state.config, updatedPlayers.length)
  );
  const nextPlayer = syncedPlayers[nextIndex];
  return {
    ...state,
    players: syncedPlayers,
    currentPlayerIndex: nextIndex,
    currentThrows: [],
    turnStartScore: nextPlayer.score,
    turnStartDoubledIn: nextPlayer.hasDoubledIn,
    turnCheckoutAttempts: 0,
    lastEvent,
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

function handleLegWon(
  state: X01EngineState,
  updatedPlayers: X01PlayerState[],
  winnerIndex: number,
  checkoutScore: number,
  legDarts: number,
  snapshot: X01Snapshot
): X01EngineState {
  const winner = updatedPlayers[winnerIndex];
  const teamMode = isX01TeamMode(state.config, updatedPlayers.length);
  const newLegsWon = winner.legsWon + 1;
  const newTotalLegsWon = (winner.totalLegsWon ?? winner.legsWon) + 1;
  const setsToWin = state.config.setsToWin && state.config.setsToWin > 1 ? state.config.setsToWin : 1;
  const isSetPlay = setsToWin > 1;

  const playersWithLegWin = updatedPlayers.map((p, idx) => {
    const isSameTeam = teamMode && winner.teamIndex !== undefined && p.teamIndex === winner.teamIndex;
    if (idx === winnerIndex) {
      return {
        ...p,
        score: 0,
        legsWon: newLegsWon,
        totalLegsWon: newTotalLegsWon,
        bestLegDarts: p.bestLegDarts === null ? legDarts : Math.min(p.bestLegDarts, legDarts),
        checkoutHits: p.checkoutHits + 1,
        highestCheckout: Math.max(p.highestCheckout, checkoutScore),
      };
    }
    if (isSameTeam) {
      return {
        ...p,
        score: 0,
        legsWon: newLegsWon,
        totalLegsWon: newTotalLegsWon,
      };
    }
    return p;
  });

  // Set-Play mode: check if the winner also won the current set
  if (isSetPlay && newLegsWon >= state.config.legsToWin) {
    const newSetsWon = (winner.setsWon ?? 0) + 1;
    const playersWithSetWin = playersWithLegWin.map((p, idx) =>
      idx === winnerIndex ||
      (teamMode && winner.teamIndex !== undefined && p.teamIndex === winner.teamIndex)
        ? { ...p, setsWon: newSetsWon }
        : p
    );

    if (newSetsWon >= setsToWin) {
      return {
        ...state,
        players: playersWithSetWin,
        currentThrows: [],
        matchWinnerId: winner.id,
        lastEvent: {
          type: 'match_won',
          playerName: winner.name,
          darts: legDarts,
          checkout: checkoutScore,
        },
        history: pushHistory(state.history, snapshot),
        redoStack: [],
      };
    }

    // PDC throw-off rotation: next set ALWAYS starts with the next player after current set's starter
    const prevSetStarter = state.setStarterIndex ?? state.legStarterIndex;
    const nextSetStarterIndex = (prevSetStarter + 1) % playersWithSetWin.length;
    const completedSetNumber = state.currentSetNumber ?? 1;
    const resetForNextSet = playersWithSetWin.map((p) => ({
      ...p,
      score: getPlayerStartingScore(p, state.config.mode),
      hasDoubledIn: state.config.inMode === 'straight',
      legsWon: 0,
      legDartsThrown: 0,
      legPointsScored: 0,
      lastVisitDisplay: [],
      lastVisitTotal: null,
    }));

    return {
      ...state,
      players: resetForNextSet,
      currentPlayerIndex: nextSetStarterIndex,
      setStarterIndex: nextSetStarterIndex,
      legStarterIndex: nextSetStarterIndex,
      currentSetNumber: completedSetNumber + 1,
      currentLegNumber: 1,
      currentThrows: [],
      turnStartScore: getPlayerStartingScore(resetForNextSet[nextSetStarterIndex], state.config.mode),
      turnStartDoubledIn: state.config.inMode === 'straight',
      turnCheckoutAttempts: 0,
      lastEvent: {
        type: 'set_won',
        playerName: winner.name,
        darts: legDarts,
        checkout: checkoutScore,
        setNumber: completedSetNumber,
      },
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  // Legs-only mode: match ends when legsToWin is reached
  if (!isSetPlay && newLegsWon >= state.config.legsToWin) {
    return {
      ...state,
      players: playersWithLegWin,
      currentThrows: [],
      matchWinnerId: winner.id,
      lastEvent: {
        type: 'match_won',
        playerName: winner.name,
        darts: legDarts,
        checkout: checkoutScore,
      },
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  // Start next leg within the current set (or legs-only match) with rotated leg starter
  const nextStarterIndex = (state.legStarterIndex + 1) % playersWithLegWin.length;
  const resetForNextLeg = playersWithLegWin.map((p) => ({
    ...p,
    score: getPlayerStartingScore(p, state.config.mode),
    hasDoubledIn: state.config.inMode === 'straight',
    legDartsThrown: 0,
    legPointsScored: 0,
    lastVisitDisplay: [],
    lastVisitTotal: null,
  }));

  return {
    ...state,
    players: resetForNextLeg,
    currentPlayerIndex: nextStarterIndex,
    legStarterIndex: nextStarterIndex,
    currentLegNumber: state.currentLegNumber + 1,
    currentThrows: [],
    turnStartScore: getPlayerStartingScore(resetForNextLeg[nextStarterIndex], state.config.mode),
    turnStartDoubledIn: state.config.inMode === 'straight',
    turnCheckoutAttempts: 0,
    lastEvent: {
      type: 'leg_won',
      playerName: winner.name,
      darts: legDarts,
      checkout: checkoutScore,
    },
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

function applyDartBust(
  state: X01EngineState,
  currentPlayer: X01PlayerState,
  newThrows: DartThrow[],
  turnCheckoutAttempts: number,
  snapshot: X01Snapshot
): X01EngineState {
  // PDC standard: a busted visit always counts as a full 3-dart turn for averages
  const updatedPlayers = state.players.map((p, idx) =>
    idx === state.currentPlayerIndex
      ? {
          ...p,
          score: state.turnStartScore,
          hasDoubledIn: state.turnStartDoubledIn,
          legDartsThrown: p.legDartsThrown + MAX_THROWS_PER_TURN,
          matchDartsThrown: p.matchDartsThrown + MAX_THROWS_PER_TURN,
          ...addFirst9ForVisit(p, MAX_THROWS_PER_TURN, 0),
          checkoutAttempts: p.checkoutAttempts + turnCheckoutAttempts,
          lastVisitDisplay: [...newThrows.map((t) => t.display), 'BUST'],
          lastVisitTotal: 0,
        }
      : p
  );
  return advanceToNextPlayer(
    state,
    updatedPlayers,
    { type: 'bust', playerName: currentPlayer.name },
    snapshot
  );
}

/**
 * Applies a single dart throw. Handles Double-In, immediate Bust, immediate Checkout/Leg Win,
 * and optional auto-advance after the 3rd dart.
 */
export function applyDartThrow(
  state: X01EngineState,
  value: number,
  multiplier: Multiplier,
  autoAdvance: boolean
): X01EngineState {
  if (state.matchWinnerId !== null) return state;
  if (state.currentThrows.length >= MAX_THROWS_PER_TURN) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer) return state;

  const snapshot = cloneSnapshot(state);

  const rawPoints = getDartPoints(value, multiplier);
  const display = formatDartDisplay(value, multiplier);

  // Double-In check: if not yet doubled in, only a Double counts
  const isDoubledInBeforeDart =
    state.turnStartDoubledIn ||
    state.currentThrows.some((t) => t.multiplier === 'D');
  const doubledInNow = isDoubledInBeforeDart || multiplier === 'D';
  const effectivePoints = doubledInNow ? rawPoints : 0;

  const pointsBeforeDart = state.currentThrows.reduce((sum, t) => sum + t.points, 0);
  const scoreBeforeDart = state.turnStartScore - pointsBeforeDart;

  // Was the player on a 1-dart finish before throwing this dart?
  const requiresDoubleInForDart = state.config.inMode === 'double' && !isDoubledInBeforeDart;
  const wasOnFinishDart = isCheckoutPossible(
    scoreBeforeDart,
    1,
    state.config.outMode,
    requiresDoubleInForDart
  );

  const dart: DartThrow = {
    value,
    multiplier,
    display: doubledInNow ? display : `${display} (No In)`,
    points: effectivePoints,
  };

  const newThrows = [...state.currentThrows, dart];
  const visitTotal = pointsBeforeDart + effectivePoints;
  const remaining = state.turnStartScore - visitTotal;
  const turnCheckoutAttempts = state.turnCheckoutAttempts + (wasOnFinishDart ? 1 : 0);

  // Determine if this dart was an attempt at a specific Double field (D1-D20 or DBull)
  const targetDoubleValue =
    wasOnFinishDart &&
    !requiresDoubleInForDart &&
    (state.config.outMode === 'double' || state.config.outMode === 'master') &&
    scoreBeforeDart % 2 === 0 &&
    (scoreBeforeDart <= 40 || scoreBeforeDart === 50)
      ? scoreBeforeDart / 2
      : null;
  const targetDoubleKey = targetDoubleValue !== null ? getDoubleKey(targetDoubleValue) : null;
  const isCheckoutHit = remaining === 0 && isFinishingDartValid(multiplier, state.config.outMode);

  // Case 1: Exact 0 reached
  if (remaining === 0) {
    if (isCheckoutHit) {
      const dartsInTurn = newThrows.length;
      const newLegDarts = currentPlayer.legDartsThrown + dartsInTurn;
      const updatedPlayers = state.players.map((p, idx) => {
        if (idx !== state.currentPlayerIndex) return p;
        const telemetry = recordDartTelemetry(p, value, multiplier, targetDoubleKey, true);
        const base: X01PlayerState = {
          ...p,
          score: 0,
          hasDoubledIn: true,
          legDartsThrown: newLegDarts,
          legPointsScored: p.legPointsScored + visitTotal,
          matchDartsThrown: p.matchDartsThrown + dartsInTurn,
          matchPointsScored: p.matchPointsScored + visitTotal,
          ...addFirst9ForThrows(p, newThrows),
          checkoutAttempts: p.checkoutAttempts + turnCheckoutAttempts,
          lastVisitDisplay: newThrows.map((t) => t.display),
          lastVisitTotal: visitTotal,
          ...telemetry,
        };
        return recordVisitMilestones(base, visitTotal);
      });
      return handleLegWon(
        state,
        updatedPlayers,
        state.currentPlayerIndex,
        state.turnStartScore,
        newLegDarts,
        snapshot
      );
    }
    // Reached 0 without valid finishing multiplier (e.g. Single on Double-Out) -> BUST!
    const bustState = applyDartBust(state, currentPlayer, newThrows, turnCheckoutAttempts, snapshot);
    const updatedBustPlayers = bustState.players.map((p, idx) => {
      if (idx !== state.currentPlayerIndex) return p;
      const telemetry = recordDartTelemetry(p, value, multiplier, targetDoubleKey, false);
      return { ...p, ...telemetry };
    });
    return { ...bustState, players: updatedBustPlayers };
  }

  // Case 2: Bust (remaining < 0 or remaining === 1 on Double/Master-Out)
  if (isRemainingScoreBust(remaining, state.config.outMode)) {
    const bustState = applyDartBust(state, currentPlayer, newThrows, turnCheckoutAttempts, snapshot);
    const updatedBustPlayers = bustState.players.map((p, idx) => {
      if (idx !== state.currentPlayerIndex) return p;
      const telemetry = recordDartTelemetry(p, value, multiplier, targetDoubleKey, false);
      return { ...p, ...telemetry };
    });
    return { ...bustState, players: updatedBustPlayers };
  }

  // Case 3: Normal dart (not bust, not checkout)
  if (newThrows.length === MAX_THROWS_PER_TURN && autoAdvance) {
    const updatedPlayers = state.players.map((p, idx) => {
      if (idx !== state.currentPlayerIndex) return p;
      const telemetry = recordDartTelemetry(p, value, multiplier, targetDoubleKey, false);
      const base: X01PlayerState = {
        ...p,
        score: remaining,
        hasDoubledIn: doubledInNow,
        legDartsThrown: p.legDartsThrown + MAX_THROWS_PER_TURN,
        legPointsScored: p.legPointsScored + visitTotal,
        matchDartsThrown: p.matchDartsThrown + MAX_THROWS_PER_TURN,
        matchPointsScored: p.matchPointsScored + visitTotal,
        ...addFirst9ForThrows(p, newThrows),
        checkoutAttempts: p.checkoutAttempts + turnCheckoutAttempts,
        lastVisitDisplay: newThrows.map((t) => t.display),
        lastVisitTotal: visitTotal,
        ...telemetry,
      };
      return recordVisitMilestones(base, visitTotal);
    });
    const event: X01Event | null =
      visitTotal === 180 ? { type: 'ton_180', playerName: currentPlayer.name } : null;
    return advanceToNextPlayer(state, updatedPlayers, event, snapshot);
  }

  // Stay in current turn
  const playersWithTelemetry = state.players.map((p, idx) => {
    if (idx !== state.currentPlayerIndex) return p;
    const telemetry = recordDartTelemetry(p, value, multiplier, targetDoubleKey, false);
    return { ...p, ...telemetry };
  });
  return {
    ...state,
    players: playersWithTelemetry,
    currentThrows: newThrows,
    turnCheckoutAttempts,
    lastEvent: null,
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

/**
 * Manually commits the current partial/full turn (e.g. when autoAdvance is false or player presses OK).
 * Requires at least 1 dart thrown (prevents accidental empty-turn skips).
 */
export function commitCurrentTurn(state: X01EngineState): X01EngineState {
  if (state.matchWinnerId !== null) return state;
  if (state.currentThrows.length === 0) return state;

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer) return state;

  const snapshot = cloneSnapshot(state);
  const visitTotal = state.currentThrows.reduce((sum, t) => sum + t.points, 0);
  const remaining = state.turnStartScore - visitTotal;
  const dartsInTurn = state.currentThrows.length;
  const doubledInNow =
    state.turnStartDoubledIn || state.currentThrows.some((t) => t.multiplier === 'D');

  const updatedPlayers = state.players.map((p, idx) => {
    if (idx !== state.currentPlayerIndex) return p;
    const base: X01PlayerState = {
      ...p,
      score: remaining,
      hasDoubledIn: doubledInNow,
      legDartsThrown: p.legDartsThrown + dartsInTurn,
      legPointsScored: p.legPointsScored + visitTotal,
      matchDartsThrown: p.matchDartsThrown + dartsInTurn,
      matchPointsScored: p.matchPointsScored + visitTotal,
      ...addFirst9ForThrows(p, state.currentThrows),
      checkoutAttempts: p.checkoutAttempts + state.turnCheckoutAttempts,
      lastVisitDisplay: state.currentThrows.map((t) => t.display),
      lastVisitTotal: visitTotal,
    };
    return recordVisitMilestones(base, visitTotal);
  });

  const event: X01Event | null =
    visitTotal === 180 ? { type: 'ton_180', playerName: currentPlayer.name } : null;
  return advanceToNextPlayer(state, updatedPlayers, event, snapshot);
}

/**
 * Applies a fast 3-dart visit total (0..180) with full validation of impossible scores,
 * Double-In constraints, checkout rules, and exact darts used on checkout (1..3).
 */
export function applyVisitScore(
  state: X01EngineState,
  visitScore: number,
  options?: { dartsUsed?: 1 | 2 | 3; hadCheckoutAttempt?: boolean; isBust?: boolean }
): { state: X01EngineState; error?: string } {
  if (state.matchWinnerId !== null) {
    return { state, error: 'Das Match ist bereits beendet.' };
  }
  if (state.currentThrows.length > 0) {
    return {
      state,
      error: 'Bitte erst die laufenden Einzeldarts abschließen oder rückgängig machen.',
    };
  }

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer) return { state };

  if (options?.isBust === true) {
    const snapshot = cloneSnapshot(state);
    const updatedPlayers = state.players.map((p, idx) =>
      idx === state.currentPlayerIndex
        ? {
            ...p,
            legDartsThrown: p.legDartsThrown + MAX_THROWS_PER_TURN,
            matchDartsThrown: p.matchDartsThrown + MAX_THROWS_PER_TURN,
            ...addFirst9ForVisit(p, MAX_THROWS_PER_TURN, 0),
            checkoutAttempts: p.checkoutAttempts + (options.hadCheckoutAttempt ? 1 : 0),
            lastVisitDisplay: ['BUST'],
            lastVisitTotal: 0,
          }
        : p
    );
    return {
      state: advanceToNextPlayer(
        state,
        updatedPlayers,
        { type: 'bust', playerName: currentPlayer.name },
        snapshot
      ),
    };
  }

  const requiresDoubleIn = state.config.inMode === 'double' && !currentPlayer.hasDoubledIn;

  const validation = isValidVisitScore(visitScore, requiresDoubleIn);
  if (!validation.valid) {
    return { state, error: validation.reason };
  }

  const remaining = currentPlayer.score - visitScore;

  // Check checkout validity if remaining === 0
  if (remaining === 0) {
    const dartsUsed = options?.dartsUsed ?? 3;
    if (!isCheckoutPossible(currentPlayer.score, dartsUsed, state.config.outMode, requiresDoubleIn)) {
      return {
        state,
        error: `${currentPlayer.score} kann im Modus "${state.config.outMode}"${requiresDoubleIn ? ' mit Double-In' : ''} nicht mit ${dartsUsed} Dart(s) gecheckt werden.`,
      };
    }

    const snapshot = cloneSnapshot(state);
    const newLegDarts = currentPlayer.legDartsThrown + dartsUsed;
    const updatedPlayers = state.players.map((p, idx) => {
      if (idx !== state.currentPlayerIndex) return p;
      const base: X01PlayerState = {
        ...p,
        score: 0,
        hasDoubledIn: true,
        legDartsThrown: newLegDarts,
        legPointsScored: p.legPointsScored + visitScore,
        matchDartsThrown: p.matchDartsThrown + dartsUsed,
        matchPointsScored: p.matchPointsScored + visitScore,
        ...addFirst9ForVisit(p, dartsUsed, visitScore),
        checkoutAttempts: p.checkoutAttempts + 1,
        lastVisitDisplay: [`${visitScore} (${dartsUsed}D)`],
        lastVisitTotal: visitScore,
      };
      return recordVisitMilestones(base, visitScore);
    });

    return {
      state: handleLegWon(
        state,
        updatedPlayers,
        state.currentPlayerIndex,
        currentPlayer.score,
        newLegDarts,
        snapshot
      ),
    };
  }

  const snapshot = cloneSnapshot(state);
  const wasOnOneDartFinish =
    !requiresDoubleIn && isCheckoutPossible(currentPlayer.score, 1, state.config.outMode);
  const checkoutAttempt = options?.hadCheckoutAttempt ?? wasOnOneDartFinish;

  // Bust check
  if (isRemainingScoreBust(remaining, state.config.outMode)) {
    const updatedPlayers = state.players.map((p, idx) =>
      idx === state.currentPlayerIndex
        ? {
            ...p,
            legDartsThrown: p.legDartsThrown + MAX_THROWS_PER_TURN,
            matchDartsThrown: p.matchDartsThrown + MAX_THROWS_PER_TURN,
            ...addFirst9ForVisit(p, MAX_THROWS_PER_TURN, 0),
            checkoutAttempts: p.checkoutAttempts + (checkoutAttempt ? 1 : 0),
            lastVisitDisplay: ['BUST'],
            lastVisitTotal: 0,
          }
        : p
    );
    return {
      state: advanceToNextPlayer(
        state,
        updatedPlayers,
        { type: 'bust', playerName: currentPlayer.name },
        snapshot
      ),
    };
  }

  // Normal visit
  const updatedPlayers = state.players.map((p, idx) => {
    if (idx !== state.currentPlayerIndex) return p;
    const base: X01PlayerState = {
      ...p,
      score: remaining,
      hasDoubledIn: p.hasDoubledIn || visitScore > 0,
      legDartsThrown: p.legDartsThrown + MAX_THROWS_PER_TURN,
      legPointsScored: p.legPointsScored + visitScore,
      matchDartsThrown: p.matchDartsThrown + MAX_THROWS_PER_TURN,
      matchPointsScored: p.matchPointsScored + visitScore,
      ...addFirst9ForVisit(p, MAX_THROWS_PER_TURN, visitScore),
      checkoutAttempts: p.checkoutAttempts + (checkoutAttempt ? 1 : 0),
      lastVisitDisplay: [`${visitScore}`],
      lastVisitTotal: visitScore,
    };
    return recordVisitMilestones(base, visitScore);
  });

  const event: X01Event | null =
    visitScore === 180 ? { type: 'ton_180', playerName: currentPlayer.name } : null;

  return {
    state: advanceToNextPlayer(state, updatedPlayers, event, snapshot),
  };
}

/**
 * Multi-step Undo: restores the exact snapshot before the last dart, visit, bust, or leg win.
 * Automatically recalculates all live & match stats accurately.
 */
export function undoLastX01Action(state: X01EngineState): X01EngineState {
  if (state.history.length === 0) return state;
  const currentSnapshot = cloneSnapshot(state);
  const previous = state.history[state.history.length - 1];
  return {
    ...previous,
    config: state.config,
    history: state.history.slice(0, -1),
    redoStack: pushHistory(state.redoStack ?? [], currentSnapshot),
  };
}

/**
 * Multi-step Redo: restores the last undone snapshot from redoStack,
 * including all live & match statistics.
 */
export function redoLastX01Action(state: X01EngineState): X01EngineState {
  const redoStack = state.redoStack ?? [];
  if (redoStack.length === 0) return state;
  const currentSnapshot = cloneSnapshot(state);
  const next = redoStack[redoStack.length - 1];
  return {
    ...next,
    config: state.config,
    history: pushHistory(state.history, currentSnapshot),
    redoStack: redoStack.slice(0, -1),
  };
}

/**
 * Undo helper for interactive play against a Bot:
 * skips back over Bot turns within the same leg, but never crosses a leg boundary
 * when doing so would undo a human player's already-won previous leg.
 */
export function undoLastHumanX01Action(state: X01EngineState): X01EngineState {
  let next = undoLastX01Action(state);
  while (next.history.length > 0 && next.players[next.currentPlayerIndex]?.isBot) {
    const candidate = undoLastX01Action(next);
    if (
      candidate.currentLegNumber !== next.currentLegNumber ||
      (candidate.currentSetNumber ?? 1) !== (next.currentSetNumber ?? 1)
    ) {
      return state;
    }
    next = candidate;
  }
  return next;
}

/**
 * Redo helper for interactive play against a Bot:
 * replays past any intermediate Bot turns within the same leg so control
 * returns cleanly to the human player.
 */
export function redoLastHumanX01Action(state: X01EngineState): X01EngineState {
  const redoStack = state.redoStack ?? [];
  if (redoStack.length === 0) return state;
  let next = redoLastX01Action(state);
  while ((next.redoStack ?? []).length > 0 && next.players[next.currentPlayerIndex]?.isBot) {
    const candidate = redoLastX01Action(next);
    if (
      candidate.currentLegNumber !== next.currentLegNumber ||
      (candidate.currentSetNumber ?? 1) !== (next.currentSetNumber ?? 1)
    ) {
      return next;
    }
    next = candidate;
  }
  return next;
}

export function getLivePlayerStats(state: X01EngineState): {
  legAverage: number;
  matchAverage: number;
  dartsThrownThisLeg: number;
  remainingScore: number;
} {
  const player = state.players[state.currentPlayerIndex];
  if (!player) {
    return { legAverage: 0, matchAverage: 0, dartsThrownThisLeg: 0, remainingScore: 0 };
  }

  const currentTurnPoints = state.currentThrows.reduce((sum, t) => sum + t.points, 0);
  const currentTurnDarts = state.currentThrows.length;
  const remainingScore = state.turnStartScore - currentTurnPoints;

  const legDarts = player.legDartsThrown + currentTurnDarts;
  const legPoints = player.legPointsScored + currentTurnPoints;
  const matchDarts = player.matchDartsThrown + currentTurnDarts;
  const matchPoints = player.matchPointsScored + currentTurnPoints;

  return {
    legAverage: legDarts > 0 ? (legPoints / legDarts) * 3 : 0,
    matchAverage: matchDarts > 0 ? (matchPoints / matchDarts) * 3 : 0,
    dartsThrownThisLeg: legDarts,
    remainingScore,
  };
}

export function buildMatchSummary(state: X01EngineState): X01MatchPlayerSummary[] {
  return state.players.map((p) => ({
    id: p.id,
    name: p.name,
    isBot: p.isBot,
    ...(p.teamIndex !== undefined ? { teamIndex: p.teamIndex } : {}),
    ...(p.teamName ? { teamName: p.teamName } : {}),
    startingScore: getPlayerStartingScore(p, state.config.mode),
    legsWon: p.legsWon,
    setsWon: p.setsWon ?? 0,
    totalLegsWon: p.totalLegsWon ?? p.legsWon,
    matchPointsScored: p.matchPointsScored,
    matchDartsThrown: p.matchDartsThrown,
    matchAverage: p.matchDartsThrown > 0 ? (p.matchPointsScored / p.matchDartsThrown) * 3 : 0,
    first9Darts: p.first9Darts,
    first9Points: p.first9Points,
    first9Average: p.first9Darts > 0 ? (p.first9Points / p.first9Darts) * 3 : 0,
    bestLegDarts: p.bestLegDarts,
    count180: p.count180,
    count140Plus: p.count140Plus,
    count100Plus: p.count100Plus,
    checkoutAttempts: p.checkoutAttempts,
    checkoutHits: p.checkoutHits,
    highestVisit: p.highestVisit,
    highestCheckout: p.highestCheckout,
    ...(p.segmentHits && Object.keys(p.segmentHits).length > 0
      ? { segmentHits: p.segmentHits }
      : {}),
    ...(p.doubleStats && Object.keys(p.doubleStats).length > 0
      ? { doubleStats: p.doubleStats }
      : {}),
  }));
}

export function getInModeLabel(inMode: InMode): string {
  return inMode === 'double' ? 'Double-In' : 'Straight-In';
}

export function getOutModeLabel(outMode: OutMode): string {
  if (outMode === 'double') return 'Double-Out';
  if (outMode === 'master') return 'Master-Out';
  return 'Straight-Out';
}
