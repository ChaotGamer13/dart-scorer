import { DartThrow, Multiplier, ShanghaiConfig, ShanghaiRange, SpielerProfil } from '../types';
import { MAX_THROWS_PER_TURN, MAX_UNDO_HISTORY } from './constants';
import { formatDartDisplay, isValidSingleDart } from './x01Engine';

export const SHANGHAI_CLASSIC_TARGETS = [1, 2, 3, 4, 5, 6, 7] as const;
export const SHANGHAI_HIGH_TARGETS = [15, 16, 17, 18, 19, 20] as const;

export type ShanghaiStatus = 'active' | 'finished';
export type ShanghaiWinReason = 'shanghai' | 'points' | 'draw' | null;

export interface ShanghaiPlayerState {
  id: number;
  name: string;
  score: number;
  lastVisitDisplay: string[];
}

export interface ShanghaiSnapshot {
  status: ShanghaiStatus;
  players: ShanghaiPlayerState[];
  currentPlayerIndex: number;
  roundIndex: number;
  currentThrows: DartThrow[];
  winnerId: number | null;
  tiedWinnerIds: number[];
  winReason: ShanghaiWinReason;
}

export interface ShanghaiEngineState extends ShanghaiSnapshot {
  config: ShanghaiConfig;
  history: ShanghaiSnapshot[];
  redoStack?: ShanghaiSnapshot[];
}

export function getShanghaiTargets(range: ShanghaiRange): readonly number[] {
  return range === 'high' ? SHANGHAI_HIGH_TARGETS : SHANGHAI_CLASSIC_TARGETS;
}

export function getShanghaiCurrentTarget(
  state: Pick<ShanghaiEngineState, 'config' | 'roundIndex'>
): number {
  const targets = getShanghaiTargets(state.config.range);
  return targets[Math.min(targets.length - 1, Math.max(0, state.roundIndex))] ?? targets[0];
}

function isShanghaiCombo(throws: readonly DartThrow[], target: number): boolean {
  if (throws.length !== MAX_THROWS_PER_TURN) return false;
  let hasS = false;
  let hasD = false;
  let hasT = false;
  for (const t of throws) {
    if (t.value !== target) return false;
    if (t.multiplier === 'S') hasS = true;
    else if (t.multiplier === 'D') hasD = true;
    else if (t.multiplier === 'T') hasT = true;
  }
  return hasS && hasD && hasT;
}

function cloneSnapshot(state: ShanghaiSnapshot): ShanghaiSnapshot {
  return {
    status: state.status,
    players: state.players.map((p) => ({
      ...p,
      lastVisitDisplay: [...p.lastVisitDisplay],
    })),
    currentPlayerIndex: state.currentPlayerIndex,
    roundIndex: state.roundIndex,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    winnerId: state.winnerId,
    tiedWinnerIds: [...state.tiedWinnerIds],
    winReason: state.winReason,
  };
}

function pushHistory(history: ShanghaiSnapshot[], snapshot: ShanghaiSnapshot): ShanghaiSnapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

export function createInitialShanghaiState(
  profiles: SpielerProfil[],
  config: ShanghaiConfig
): ShanghaiEngineState {
  return {
    config,
    status: 'active',
    players: profiles.map((p) => ({
      id: p.id,
      name: p.name,
      score: 0,
      lastVisitDisplay: [],
    })),
    currentPlayerIndex: 0,
    roundIndex: 0,
    currentThrows: [],
    winnerId: null,
    tiedWinnerIds: [],
    winReason: null,
    history: [],
    redoStack: [],
  };
}

export function applyShanghaiDart(
  state: ShanghaiEngineState,
  value: number,
  multiplier: Multiplier
): ShanghaiEngineState {
  if (state.status !== 'active') return state;
  if (state.currentThrows.length >= MAX_THROWS_PER_TURN) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer) return state;

  const targets = getShanghaiTargets(state.config.range);
  const target = getShanghaiCurrentTarget(state);
  const snapshot = cloneSnapshot(state);

  const hitPoints =
    value === target
      ? multiplier === 'T'
        ? target * 3
        : multiplier === 'D'
          ? target * 2
          : target
      : 0;

  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points: hitPoints,
  };
  const newThrows = [...state.currentThrows, dart];

  const updatedPlayers = state.players.map((p, idx) =>
    idx === state.currentPlayerIndex
      ? {
          ...p,
          score: p.score + hitPoints,
          lastVisitDisplay: newThrows.map((t) => t.display),
        }
      : p
  );

  // Instant SHANGHAI win (S + D + T of current target in any order)
  if (isShanghaiCombo(newThrows, target)) {
    return {
      ...state,
      status: 'finished',
      players: updatedPlayers,
      currentThrows: newThrows,
      winnerId: currentPlayer.id,
      tiedWinnerIds: [],
      winReason: 'shanghai',
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  // Still darts left in current turn
  if (newThrows.length < MAX_THROWS_PER_TURN) {
    return {
      ...state,
      players: updatedPlayers,
      currentThrows: newThrows,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  // End of 3-dart turn: advance player or round
  const isLastPlayer = state.currentPlayerIndex >= updatedPlayers.length - 1;
  const isLastRound = state.roundIndex >= targets.length - 1;

  if (isLastPlayer && isLastRound) {
    const maxScore = Math.max(...updatedPlayers.map((p) => p.score));
    const leaders = updatedPlayers.filter((p) => p.score === maxScore);
    if (leaders.length === 1) {
      return {
        ...state,
        status: 'finished',
        players: updatedPlayers,
        currentThrows: [],
        winnerId: leaders[0].id,
        tiedWinnerIds: [],
        winReason: 'points',
        history: pushHistory(state.history, snapshot),
        redoStack: [],
      };
    }
    return {
      ...state,
      status: 'finished',
      players: updatedPlayers,
      currentThrows: [],
      winnerId: null,
      tiedWinnerIds: leaders.map((p) => p.id),
      winReason: 'draw',
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  return {
    ...state,
    players: updatedPlayers,
    currentPlayerIndex: isLastPlayer ? 0 : state.currentPlayerIndex + 1,
    roundIndex: isLastPlayer ? state.roundIndex + 1 : state.roundIndex,
    currentThrows: [],
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

export function undoShanghaiAction(state: ShanghaiEngineState): ShanghaiEngineState {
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

export function redoShanghaiAction(state: ShanghaiEngineState): ShanghaiEngineState {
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
