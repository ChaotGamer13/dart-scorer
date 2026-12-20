import { AroundTheClockConfig, AroundTheClockVariant, DartThrow, Multiplier, SpielerProfil } from '../types';
import { MAX_THROWS_PER_TURN, MAX_UNDO_HISTORY } from './constants';
import { formatDartDisplay, getDartPoints, isValidSingleDart } from './x01Engine';

/**
 * Official Around the Clock sequence: 1..20 followed by Bull (25/50).
 */
export const ATC_TARGETS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25,
] as const;

export const ATC_BULL_INDEX = ATC_TARGETS.length - 1; // 20

export interface AtcPlayerState {
  id: number;
  name: string;
  targetIndex: number; // 0..20 (20 = BULL)
  finished: boolean;
  dartsThrown: number;
  hits: number;
  lastVisitDisplay: string[];
}

export interface AtcSnapshot {
  players: AtcPlayerState[];
  currentPlayerIndex: number;
  currentThrows: DartThrow[];
  winnerId: number | null;
}

export interface AtcEngineState extends AtcSnapshot {
  config: AroundTheClockConfig;
  history: AtcSnapshot[];
  redoStack?: AtcSnapshot[];
}

export function getAtcTargetLabel(target: number): string {
  return target === 25 ? 'BULL' : `${target}`;
}

export function getAtcHitRate(player: Pick<AtcPlayerState, 'hits' | 'dartsThrown'>): number {
  return player.dartsThrown > 0 ? (player.hits / player.dartsThrown) * 100 : 0;
}

export function isAtcHit(
  value: number,
  multiplier: Multiplier,
  target: number,
  variant: AroundTheClockVariant
): boolean {
  if (value !== target) return false;
  if (target === 25) {
    // Triple Bull does not exist: in triples mode Double Bull (D25) counts as the finishing hit.
    if (variant === 'doubles' || variant === 'triples') return multiplier === 'D';
    if (variant === 'singles') return multiplier === 'S';
    return multiplier === 'S' || multiplier === 'D';
  }
  switch (variant) {
    case 'singles':
      return multiplier === 'S';
    case 'doubles':
      return multiplier === 'D';
    case 'triples':
      return multiplier === 'T';
    case 'all':
    default:
      return multiplier === 'S' || multiplier === 'D' || multiplier === 'T';
  }
}

export function getAtcAdvanceSteps(
  multiplier: Multiplier,
  fastTrack: boolean,
  variant: AroundTheClockVariant
): number {
  if (!fastTrack || variant !== 'all') return 1;
  if (multiplier === 'D') return 2;
  if (multiplier === 'T') return 3;
  return 1;
}

function cloneSnapshot(state: AtcSnapshot): AtcSnapshot {
  return {
    players: state.players.map((p) => ({
      ...p,
      lastVisitDisplay: [...p.lastVisitDisplay],
    })),
    currentPlayerIndex: state.currentPlayerIndex,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    winnerId: state.winnerId,
  };
}

function pushHistory(history: AtcSnapshot[], snapshot: AtcSnapshot): AtcSnapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

export function createInitialAtcState(
  profiles: SpielerProfil[],
  config: AroundTheClockConfig
): AtcEngineState {
  return {
    config,
    players: profiles.map((p) => ({
      id: p.id,
      name: p.name,
      targetIndex: 0,
      finished: false,
      dartsThrown: 0,
      hits: 0,
      lastVisitDisplay: [],
    })),
    currentPlayerIndex: 0,
    currentThrows: [],
    winnerId: null,
    history: [],
    redoStack: [],
  };
}

export function applyAtcDart(
  state: AtcEngineState,
  value: number,
  multiplier: Multiplier,
  autoAdvance: boolean
): AtcEngineState {
  if (state.winnerId !== null) return state;
  if (state.currentThrows.length >= MAX_THROWS_PER_TURN) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer) return state;

  const currentTarget = ATC_TARGETS[currentPlayer.targetIndex];
  if (currentTarget === undefined) return state;

  const snapshot = cloneSnapshot(state);
  const hit = isAtcHit(value, multiplier, currentTarget, state.config.variant);
  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points: getDartPoints(value, multiplier),
  };

  let nextTargetIndex = currentPlayer.targetIndex;
  let finished = false;
  if (hit) {
    if (currentPlayer.targetIndex === ATC_BULL_INDEX) {
      finished = true;
    } else {
      const steps = getAtcAdvanceSteps(multiplier, state.config.fastTrack, state.config.variant);
      // Fast-Track jumps are capped at BULL (index 20) — Bull must always be hit to win!
      nextTargetIndex = Math.min(ATC_BULL_INDEX, currentPlayer.targetIndex + steps);
    }
  }

  const newThrows = [...state.currentThrows, dart];
  const updatedPlayers = state.players.map((p, idx) =>
    idx === state.currentPlayerIndex
      ? {
          ...p,
          targetIndex: nextTargetIndex,
          finished,
          dartsThrown: p.dartsThrown + 1,
          hits: p.hits + (hit ? 1 : 0),
          lastVisitDisplay: newThrows.map((t) => t.display),
        }
      : p
  );

  if (finished) {
    return {
      ...state,
      players: updatedPlayers,
      currentThrows: newThrows,
      winnerId: currentPlayer.id,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  if (newThrows.length >= MAX_THROWS_PER_TURN && autoAdvance && updatedPlayers.length > 1) {
    return {
      ...state,
      players: updatedPlayers,
      currentPlayerIndex: (state.currentPlayerIndex + 1) % updatedPlayers.length,
      currentThrows: [],
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  if (newThrows.length >= MAX_THROWS_PER_TURN && autoAdvance && updatedPlayers.length === 1) {
    return {
      ...state,
      players: updatedPlayers,
      currentThrows: [],
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  return {
    ...state,
    players: updatedPlayers,
    currentThrows: newThrows,
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

export function commitAtcTurn(state: AtcEngineState): AtcEngineState {
  if (state.winnerId !== null) return state;
  if (state.currentThrows.length === 0) return state;
  if (state.players.length <= 1) {
    const snapshot = cloneSnapshot(state);
    return {
      ...state,
      currentThrows: [],
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }
  const snapshot = cloneSnapshot(state);
  return {
    ...state,
    currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
    currentThrows: [],
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

export function undoAtcAction(state: AtcEngineState): AtcEngineState {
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

export function redoAtcAction(state: AtcEngineState): AtcEngineState {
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
