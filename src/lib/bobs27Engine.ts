import { DartThrow, Multiplier } from '../types';
import { MAX_THROWS_PER_TURN, MAX_UNDO_HISTORY } from './constants';
import { formatDartDisplay, getDartPoints, isValidSingleDart } from './x01Engine';

export const BOBS27_START_SCORE = 27;

/**
 * Official Bob's 27 sequence: D1..D20 followed by Double Bull (25 -> 50 points).
 */
export const BOBS27_TARGETS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25,
] as const;

export type Bobs27Status = 'active' | 'completed' | 'game_over';

export interface Bobs27Config {
  continueBelowZero: boolean;
}

export interface Bobs27RoundRecord {
  target: number;
  label: string;
  doubleValue: number;
  hits: number;
  delta: number;
  scoreAfter: number;
}

export interface Bobs27Snapshot {
  status: Bobs27Status;
  score: number;
  roundIndex: number;
  reachedRound: number;
  currentThrows: DartThrow[];
  rounds: Bobs27RoundRecord[];
  totalHits: number;
  totalDarts: number;
  roundsHit: number;
}

export interface Bobs27EngineState extends Bobs27Snapshot {
  config: Bobs27Config;
  history: Bobs27Snapshot[];
  redoStack?: Bobs27Snapshot[];
}

export interface Bobs27Summary {
  score: number;
  reachedRound: number;
  totalRounds: number;
  roundsPlayed: number;
  roundsHit: number;
  totalHits: number;
  totalDarts: number;
  completionRate: number;
  hitRate: number;
}

export function getBobs27TargetLabel(target: number): string {
  return target === 25 ? 'BULL' : `D${target}`;
}

export function getBobs27DoubleValue(target: number): number {
  return target * 2;
}

function cloneSnapshot(state: Bobs27Snapshot): Bobs27Snapshot {
  return {
    status: state.status,
    score: state.score,
    roundIndex: state.roundIndex,
    reachedRound: state.reachedRound,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    rounds: state.rounds.map((r) => ({ ...r })),
    totalHits: state.totalHits,
    totalDarts: state.totalDarts,
    roundsHit: state.roundsHit,
  };
}

function pushHistory(history: Bobs27Snapshot[], snapshot: Bobs27Snapshot): Bobs27Snapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

export function createInitialBobs27State(config: Bobs27Config): Bobs27EngineState {
  return {
    config,
    status: 'active',
    score: BOBS27_START_SCORE,
    roundIndex: 0,
    reachedRound: 1,
    currentThrows: [],
    rounds: [],
    totalHits: 0,
    totalDarts: 0,
    roundsHit: 0,
    history: [],
    redoStack: [],
  };
}

function finalizeRound(
  state: Bobs27EngineState,
  hits: 0 | 1 | 2 | 3,
  snapshot: Bobs27Snapshot
): Bobs27EngineState {
  const target = BOBS27_TARGETS[state.roundIndex];
  if (target === undefined) return state;

  const doubleValue = getBobs27DoubleValue(target);
  const delta = hits > 0 ? hits * doubleValue : -doubleValue;
  const newScore = state.score + delta;
  const roundRecord: Bobs27RoundRecord = {
    target,
    label: getBobs27TargetLabel(target),
    doubleValue,
    hits,
    delta,
    scoreAfter: newScore,
  };

  const isGameOver = newScore < 0 && !state.config.continueBelowZero;
  const isFinalRound = state.roundIndex >= BOBS27_TARGETS.length - 1;
  const nextStatus: Bobs27Status = isGameOver
    ? 'game_over'
    : isFinalRound
      ? 'completed'
      : 'active';
  const nextRoundIndex =
    nextStatus === 'active' ? state.roundIndex + 1 : state.roundIndex;
  const nextReachedRound = Math.max(state.reachedRound, nextRoundIndex + 1);

  return {
    ...state,
    status: nextStatus,
    score: newScore,
    roundIndex: nextRoundIndex,
    reachedRound: nextReachedRound,
    currentThrows: [],
    rounds: [...state.rounds, roundRecord],
    totalHits: state.totalHits + hits,
    totalDarts: state.totalDarts + MAX_THROWS_PER_TURN,
    roundsHit: state.roundsHit + (hits > 0 ? 1 : 0),
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

/**
 * Quick-select input: applies a full 3-dart round with 0, 1, 2, or 3 hits on the current double.
 */
export function applyBobs27Hits(
  state: Bobs27EngineState,
  hits: 0 | 1 | 2 | 3
): Bobs27EngineState {
  if (state.status !== 'active') return state;
  if (hits < 0 || hits > 3 || !Number.isInteger(hits)) return state;
  const snapshot = cloneSnapshot(state);
  return finalizeRound(state, hits, snapshot);
}

/**
 * Single-dart keypad input: only an exact double hit on the current target counts.
 * Completing the 3rd dart automatically resolves the round.
 */
export function applyBobs27Dart(
  state: Bobs27EngineState,
  value: number,
  multiplier: Multiplier
): Bobs27EngineState {
  if (state.status !== 'active') return state;
  if (state.currentThrows.length >= MAX_THROWS_PER_TURN) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const target = BOBS27_TARGETS[state.roundIndex];
  if (target === undefined) return state;

  const snapshot = cloneSnapshot(state);
  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points: getDartPoints(value, multiplier),
  };

  const newThrows = [...state.currentThrows, dart];

  if (newThrows.length < MAX_THROWS_PER_TURN) {
    return {
      ...state,
      currentThrows: newThrows,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  const hitsCount = newThrows.filter(
    (t) => t.value === target && t.multiplier === 'D'
  ).length as 0 | 1 | 2 | 3;

  return finalizeRound(state, hitsCount, snapshot);
}

export function undoBobs27Action(state: Bobs27EngineState): Bobs27EngineState {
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

export function redoBobs27Action(state: Bobs27EngineState): Bobs27EngineState {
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

export function getBobs27Summary(state: Bobs27EngineState): Bobs27Summary {
  const totalRounds = BOBS27_TARGETS.length;
  const roundsPlayed = state.rounds.length;
  return {
    score: state.score,
    reachedRound: state.reachedRound,
    totalRounds,
    roundsPlayed,
    roundsHit: state.roundsHit,
    totalHits: state.totalHits,
    totalDarts: state.totalDarts,
    completionRate: roundsPlayed > 0 ? (state.roundsHit / roundsPlayed) * 100 : 0,
    hitRate: state.totalDarts > 0 ? (state.totalHits / state.totalDarts) * 100 : 0,
  };
}
