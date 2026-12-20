import { DartThrow, Multiplier } from '../types';
import { MAX_THROWS_PER_TURN, MAX_UNDO_HISTORY } from './constants';
import { formatDartDisplay, getDartPoints, isValidSingleDart } from './x01Engine';

export const CUSTOM_SEGMENT_DART_PRESETS = [30, 50, 100] as const;
export const CUSTOM_SEGMENT_MIN_DARTS = 9;
export const CUSTOM_SEGMENT_MAX_DARTS = 300;
export const MAX_CUSTOM_SEGMENT_BEST_ENTRIES = 100;

export type CustomSegmentStatus = 'active' | 'completed';
export type CustomSegmentOutcome = 'hit' | 'neighbor' | 'miss';

export interface CustomSegmentTarget {
  number: number;
  multiplier: Multiplier;
}

export interface CustomSegmentConfig {
  target: CustomSegmentTarget;
  dartLimit: number;
  countNeighborSingles: boolean;
}

export interface CustomSegmentBestRecord {
  bestQuote: number;
  bestScore: number;
}

export type CustomSegmentBestMap = Record<string, CustomSegmentBestRecord>;

export interface CustomSegmentSnapshot {
  status: CustomSegmentStatus;
  dartsThrown: number;
  hits: number;
  neighbors: number;
  misses: number;
  totalScore: number;
  lastOutcome: CustomSegmentOutcome | null;
  currentThrows: DartThrow[];
}

export interface CustomSegmentEngineState extends CustomSegmentSnapshot {
  config: CustomSegmentConfig;
  history: CustomSegmentSnapshot[];
  redoStack?: CustomSegmentSnapshot[];
}

export interface CustomSegmentSummary {
  dartsThrown: number;
  dartsRemaining: number;
  hits: number;
  neighbors: number;
  misses: number;
  totalScore: number;
  hitRate: number;
  scatterRate: number;
}

const VALID_BEST_KEY_RE = /^(?:[SDT](?:[1-9]|1[0-9]|20)|25|DBull)_\d{1,3}$/;

export function isValidCustomSegmentTarget(target: CustomSegmentTarget): boolean {
  if (!Number.isInteger(target.number)) return false;
  if (target.number === 25) {
    return target.multiplier === 'S' || target.multiplier === 'D';
  }
  return (
    target.number >= 1 &&
    target.number <= 20 &&
    (target.multiplier === 'S' || target.multiplier === 'D' || target.multiplier === 'T')
  );
}

export function isValidCustomSegmentDartLimit(limit: number): boolean {
  return (
    typeof limit === 'number' &&
    Number.isFinite(limit) &&
    Number.isInteger(limit) &&
    limit >= CUSTOM_SEGMENT_MIN_DARTS &&
    limit <= CUSTOM_SEGMENT_MAX_DARTS
  );
}

export function formatCustomSegmentLabel(target: CustomSegmentTarget): string {
  if (target.number === 25) {
    return target.multiplier === 'D' ? 'DBull' : '25';
  }
  return `${target.multiplier}${target.number}`;
}

export function getCustomSegmentBestKey(target: CustomSegmentTarget, dartLimit: number): string {
  return `${formatCustomSegmentLabel(target)}_${Math.round(dartLimit)}`;
}

function cloneSnapshot(state: CustomSegmentSnapshot): CustomSegmentSnapshot {
  return {
    status: state.status,
    dartsThrown: state.dartsThrown,
    hits: state.hits,
    neighbors: state.neighbors,
    misses: state.misses,
    totalScore: state.totalScore,
    lastOutcome: state.lastOutcome,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
  };
}

function pushHistory(
  history: CustomSegmentSnapshot[],
  snapshot: CustomSegmentSnapshot
): CustomSegmentSnapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

export function createInitialCustomSegmentState(
  config: CustomSegmentConfig
): CustomSegmentEngineState {
  const safeLimit = isValidCustomSegmentDartLimit(config.dartLimit)
    ? config.dartLimit
    : 30;
  const safeTarget: CustomSegmentTarget = isValidCustomSegmentTarget(config.target)
    ? { ...config.target }
    : { number: 20, multiplier: 'T' };

  return {
    config: {
      target: safeTarget,
      dartLimit: safeLimit,
      countNeighborSingles: Boolean(config.countNeighborSingles),
    },
    status: 'active',
    dartsThrown: 0,
    hits: 0,
    neighbors: 0,
    misses: 0,
    totalScore: 0,
    lastOutcome: null,
    currentThrows: [],
    history: [],
    redoStack: [],
  };
}

export function applyCustomSegmentDart(
  state: CustomSegmentEngineState,
  value: number,
  multiplier: Multiplier
): CustomSegmentEngineState {
  if (state.status !== 'active') return state;
  if (state.dartsThrown >= state.config.dartLimit) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const snapshot = cloneSnapshot(state);
  const { target, countNeighborSingles, dartLimit } = state.config;

  const isExactHit = value === target.number && multiplier === target.multiplier;
  const isNeighborSingle =
    !isExactHit &&
    countNeighborSingles &&
    target.multiplier !== 'S' &&
    value === target.number &&
    multiplier === 'S';

  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points: getDartPoints(value, multiplier),
  };

  const nextDartsThrown = state.dartsThrown + 1;
  const isCompleted = nextDartsThrown >= dartLimit;

  let nextHits = state.hits;
  let nextNeighbors = state.neighbors;
  let nextMisses = state.misses;
  let nextScore = state.totalScore;
  let outcome: CustomSegmentOutcome = 'miss';

  if (isExactHit) {
    nextHits += 1;
    nextScore += dart.points;
    outcome = 'hit';
  } else if (isNeighborSingle) {
    nextNeighbors += 1;
    outcome = 'neighbor';
  } else {
    nextMisses += 1;
    outcome = 'miss';
  }

  const appendedThrows = [...state.currentThrows, dart];
  const nextThrows =
    !isCompleted && appendedThrows.length >= MAX_THROWS_PER_TURN ? [] : appendedThrows;

  return {
    ...state,
    status: isCompleted ? 'completed' : 'active',
    dartsThrown: nextDartsThrown,
    hits: nextHits,
    neighbors: nextNeighbors,
    misses: nextMisses,
    totalScore: nextScore,
    lastOutcome: outcome,
    currentThrows: nextThrows,
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

export function undoCustomSegmentAction(
  state: CustomSegmentEngineState
): CustomSegmentEngineState {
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

export function redoCustomSegmentAction(
  state: CustomSegmentEngineState
): CustomSegmentEngineState {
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

export function getCustomSegmentSummary(state: CustomSegmentEngineState): CustomSegmentSummary {
  const dartsRemaining = Math.max(0, state.config.dartLimit - state.dartsThrown);
  const hitRate = state.dartsThrown > 0 ? (state.hits / state.dartsThrown) * 100 : 0;
  const scatterRate =
    state.dartsThrown > 0 ? ((state.hits + state.neighbors) / state.dartsThrown) * 100 : 0;

  return {
    dartsThrown: state.dartsThrown,
    dartsRemaining,
    hits: state.hits,
    neighbors: state.neighbors,
    misses: state.misses,
    totalScore: state.totalScore,
    hitRate,
    scatterRate,
  };
}

export function sanitizeCustomSegmentBests(raw: unknown): CustomSegmentBestMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const obj = raw as Record<string, unknown>;
  const result: CustomSegmentBestMap = {};
  let count = 0;

  for (const key of Object.keys(obj)) {
    if (count >= MAX_CUSTOM_SEGMENT_BEST_ENTRIES) break;
    if (!VALID_BEST_KEY_RE.test(key)) continue;
    const entry = obj[key];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    if (
      typeof rec.bestQuote !== 'number' ||
      !Number.isFinite(rec.bestQuote) ||
      typeof rec.bestScore !== 'number' ||
      !Number.isFinite(rec.bestScore)
    ) {
      continue;
    }
    result[key] = {
      bestQuote: Math.max(0, Math.min(100, Number(rec.bestQuote.toFixed(1)))),
      bestScore: Math.max(0, Math.min(18000, Math.round(rec.bestScore))),
    };
    count += 1;
  }

  return result;
}
