import { DartThrow, HalveItConfig, Multiplier, SpielerProfil } from '../types';
import { MAX_THROWS_PER_TURN, MAX_UNDO_HISTORY } from './constants';
import { formatDartDisplay, getDartPoints, isValidSingleDart } from './x01Engine';

export const HALVE_IT_START_SCORE = 40;

export type HalveItTargetKind = 'number' | 'double' | 'triple' | 'bull';

export interface HalveItTarget {
  kind: HalveItTargetKind;
  value?: number;
  label: string;
}

export const HALVE_IT_TARGETS: readonly HalveItTarget[] = [
  { kind: 'number', value: 20, label: '20' },
  { kind: 'number', value: 16, label: '16' },
  { kind: 'double', label: 'DOUBLE' },
  { kind: 'number', value: 14, label: '14' },
  { kind: 'triple', label: 'TRIPLE' },
  { kind: 'number', value: 12, label: '12' },
  { kind: 'bull', value: 25, label: 'BULL' },
];

export type HalveItStatus = 'active' | 'finished';
export type HalveItWinReason = 'points' | 'draw' | null;

export interface HalveItPlayerState {
  id: number;
  name: string;
  score: number;
  lastHalved: boolean;
  lastVisitDisplay: string[];
}

export interface HalveItSnapshot {
  status: HalveItStatus;
  players: HalveItPlayerState[];
  currentPlayerIndex: number;
  roundIndex: number;
  currentThrows: DartThrow[];
  roundHits: number;
  winnerId: number | null;
  tiedWinnerIds: number[];
  winReason: HalveItWinReason;
}

export interface HalveItEngineState extends HalveItSnapshot {
  config: HalveItConfig;
  history: HalveItSnapshot[];
  redoStack?: HalveItSnapshot[];
}

export function getHalveItCurrentTarget(
  state: Pick<HalveItSnapshot, 'roundIndex'>
): HalveItTarget {
  return (
    HALVE_IT_TARGETS[Math.min(HALVE_IT_TARGETS.length - 1, Math.max(0, state.roundIndex))] ??
    HALVE_IT_TARGETS[0]
  );
}

export function isHalveItHit(
  value: number,
  multiplier: Multiplier,
  target: HalveItTarget
): boolean {
  if (value === 0) return false;
  switch (target.kind) {
    case 'number':
      return value === target.value;
    case 'double':
      return multiplier === 'D';
    case 'triple':
      return multiplier === 'T';
    case 'bull':
      return value === 25;
  }
}

function cloneSnapshot(state: HalveItSnapshot): HalveItSnapshot {
  return {
    status: state.status,
    players: state.players.map((p) => ({
      ...p,
      lastVisitDisplay: [...p.lastVisitDisplay],
    })),
    currentPlayerIndex: state.currentPlayerIndex,
    roundIndex: state.roundIndex,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    roundHits: state.roundHits,
    winnerId: state.winnerId,
    tiedWinnerIds: [...state.tiedWinnerIds],
    winReason: state.winReason,
  };
}

function pushHistory(history: HalveItSnapshot[], snapshot: HalveItSnapshot): HalveItSnapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

export function createInitialHalveItState(
  profiles: SpielerProfil[],
  config: HalveItConfig
): HalveItEngineState {
  return {
    config,
    status: 'active',
    players: profiles.map((p) => ({
      id: p.id,
      name: p.name,
      score: HALVE_IT_START_SCORE,
      lastHalved: false,
      lastVisitDisplay: [],
    })),
    currentPlayerIndex: 0,
    roundIndex: 0,
    currentThrows: [],
    roundHits: 0,
    winnerId: null,
    tiedWinnerIds: [],
    winReason: null,
    history: [],
    redoStack: [],
  };
}

export function applyHalveItDart(
  state: HalveItEngineState,
  value: number,
  multiplier: Multiplier
): HalveItEngineState {
  if (state.status !== 'active') return state;
  if (state.currentThrows.length >= MAX_THROWS_PER_TURN) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer) return state;

  const target = getHalveItCurrentTarget(state);
  const snapshot = cloneSnapshot(state);

  const hit = isHalveItHit(value, multiplier, target);
  const points = hit ? getDartPoints(value, multiplier) : 0;
  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points,
  };
  const newThrows = [...state.currentThrows, dart];
  const nextRoundHits = state.roundHits + (hit ? 1 : 0);

  if (newThrows.length < MAX_THROWS_PER_TURN) {
    const updatedPlayers = state.players.map((p, idx) =>
      idx === state.currentPlayerIndex
        ? {
            ...p,
            score: p.score + points,
            lastHalved: false,
            lastVisitDisplay: newThrows.map((t) => t.display),
          }
        : p
    );
    return {
      ...state,
      players: updatedPlayers,
      currentThrows: newThrows,
      roundHits: nextRoundHits,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  // End of 3-dart turn: if 0 hits on target, halve total score (Math.floor)
  const halved = nextRoundHits === 0;
  const updatedPlayers = state.players.map((p, idx) => {
    if (idx !== state.currentPlayerIndex) return p;
    const rawTotal = p.score + points;
    return {
      ...p,
      score: halved ? Math.floor(rawTotal / 2) : rawTotal,
      lastHalved: halved,
      lastVisitDisplay: halved
        ? [...newThrows.map((t) => t.display), '½']
        : newThrows.map((t) => t.display),
    };
  });

  const isLastPlayer = state.currentPlayerIndex >= updatedPlayers.length - 1;
  const isLastRound = state.roundIndex >= HALVE_IT_TARGETS.length - 1;

  if (isLastPlayer && isLastRound) {
    const maxScore = Math.max(...updatedPlayers.map((p) => p.score));
    const leaders = updatedPlayers.filter((p) => p.score === maxScore);
    if (leaders.length === 1) {
      return {
        ...state,
        status: 'finished',
        players: updatedPlayers,
        currentThrows: [],
        roundHits: 0,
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
      roundHits: 0,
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
    roundHits: 0,
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

export function undoHalveItAction(state: HalveItEngineState): HalveItEngineState {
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

export function redoHalveItAction(state: HalveItEngineState): HalveItEngineState {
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
