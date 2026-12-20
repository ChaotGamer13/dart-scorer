import { DartThrow, Multiplier, OutMode } from '../types';
import { BOGEY_DOUBLE_OUT_SCORES } from './constants';
import { isCheckoutPossible } from './checkout';
import {
  formatDartDisplay,
  getDartPoints,
  isFinishingDartValid,
  isRemainingScoreBust,
  isValidSingleDart,
} from './x01Engine';

export type TrainerRange = 'easy' | 'medium' | 'pro' | 'custom';
export type TrainerDartsAllowed = 3 | 6;
export type TrainerHintMode = 'always' | 'after_miss' | 'off';
export type TrainerOutMode = Extract<OutMode, 'double' | 'master'>;
export type CheckoutTrainerAttemptStatus = 'active' | 'hit' | 'miss' | 'bust';

export interface CheckoutTrainerConfig {
  range: TrainerRange;
  customTarget: number;
  dartsAllowed: TrainerDartsAllowed;
  outMode: TrainerOutMode;
  hintMode: TrainerHintMode;
}

export interface CheckoutTrainerSnapshot {
  targetScore: number;
  remainingScore: number;
  currentThrows: DartThrow[];
  status: CheckoutTrainerAttemptStatus;
  attempts: number;
  hits: number;
  currentStreak: number;
  bestStreak: number;
  sessionBestQuote: number;
}

export interface CheckoutTrainerState extends CheckoutTrainerSnapshot {
  config: CheckoutTrainerConfig;
  history: CheckoutTrainerSnapshot[];
  redoStack?: CheckoutTrainerSnapshot[];
}

export function getRangeBounds(range: TrainerRange): [number, number] {
  switch (range) {
    case 'easy':
      return [41, 80];
    case 'medium':
      return [61, 120];
    case 'pro':
      return [101, 170];
    case 'custom':
    default:
      return [2, 170];
  }
}

export function isValidTrainerTarget(
  score: number,
  outMode: TrainerOutMode,
  dartsAllowed: TrainerDartsAllowed = 3
): boolean {
  if (!Number.isInteger(score) || score < 2 || score > 170) return false;
  if (outMode === 'double' && BOGEY_DOUBLE_OUT_SCORES.has(score)) return false;
  return isCheckoutPossible(score, Math.min(3, dartsAllowed), outMode);
}

export function getTrainerCandidateTargets(
  range: TrainerRange,
  outMode: TrainerOutMode,
  dartsAllowed: TrainerDartsAllowed = 3
): number[] {
  const [min, max] = getRangeBounds(range);
  const candidates: number[] = [];
  for (let s = min; s <= max; s++) {
    if (isValidTrainerTarget(s, outMode, dartsAllowed)) {
      candidates.push(s);
    }
  }
  return candidates;
}

export function pickTrainerTarget(
  config: CheckoutTrainerConfig,
  rng: () => number = Math.random,
  avoidScore?: number
): number {
  if (config.range === 'custom') {
    const clamped = Math.max(2, Math.min(170, Math.round(config.customTarget || 40)));
    if (isValidTrainerTarget(clamped, config.outMode, config.dartsAllowed)) {
      return clamped;
    }
    return 40;
  }

  const allCandidates = getTrainerCandidateTargets(
    config.range,
    config.outMode,
    config.dartsAllowed
  );
  if (allCandidates.length === 0) return 40;

  const pool =
    avoidScore !== undefined && allCandidates.length > 1
      ? allCandidates.filter((n) => n !== avoidScore)
      : allCandidates;
  const idx = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
  return pool[idx];
}

function cloneSnapshot(state: CheckoutTrainerSnapshot): CheckoutTrainerSnapshot {
  return {
    targetScore: state.targetScore,
    remainingScore: state.remainingScore,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    status: state.status,
    attempts: state.attempts,
    hits: state.hits,
    currentStreak: state.currentStreak,
    bestStreak: state.bestStreak,
    sessionBestQuote: state.sessionBestQuote,
  };
}

export function createInitialTrainerState(
  config: CheckoutTrainerConfig,
  rng: () => number = Math.random
): CheckoutTrainerState {
  const target = pickTrainerTarget(config, rng);
  return {
    config,
    targetScore: target,
    remainingScore: target,
    currentThrows: [],
    status: 'active',
    attempts: 0,
    hits: 0,
    currentStreak: 0,
    bestStreak: 0,
    sessionBestQuote: 0,
    history: [],
    redoStack: [],
  };
}

function computeNextBestQuote(prevBest: number, hits: number, attempts: number): number {
  if (attempts < 10) return prevBest;
  const quote = (hits / attempts) * 100;
  return Math.max(prevBest, quote);
}

export function applyTrainerDart(
  state: CheckoutTrainerState,
  value: number,
  multiplier: Multiplier
): CheckoutTrainerState {
  if (state.status !== 'active') return state;
  if (state.currentThrows.length >= state.config.dartsAllowed) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const snapshot = cloneSnapshot(state);
  const points = getDartPoints(value, multiplier);
  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points,
  };

  const newThrows = [...state.currentThrows, dart];
  const remaining = state.remainingScore - points;

  // Exact 0
  if (remaining === 0) {
    if (isFinishingDartValid(multiplier, state.config.outMode)) {
      const attempts = state.attempts + 1;
      const hits = state.hits + 1;
      const currentStreak = state.currentStreak + 1;
      const bestStreak = Math.max(state.bestStreak, currentStreak);
      return {
        ...state,
        remainingScore: 0,
        currentThrows: newThrows,
        status: 'hit',
        attempts,
        hits,
        currentStreak,
        bestStreak,
        sessionBestQuote: computeNextBestQuote(state.sessionBestQuote, hits, attempts),
        history: [...state.history, snapshot],
        redoStack: [],
      };
    }
    // Reached 0 without valid finishing multiplier -> Bust
    const attempts = state.attempts + 1;
    return {
      ...state,
      remainingScore: state.remainingScore,
      currentThrows: newThrows,
      status: 'bust',
      attempts,
      currentStreak: 0,
      sessionBestQuote: computeNextBestQuote(state.sessionBestQuote, state.hits, attempts),
      history: [...state.history, snapshot],
      redoStack: [],
    };
  }

  // Bust (remaining < 0 or remaining === 1)
  if (isRemainingScoreBust(remaining, state.config.outMode)) {
    const attempts = state.attempts + 1;
    return {
      ...state,
      remainingScore: state.remainingScore,
      currentThrows: newThrows,
      status: 'bust',
      attempts,
      currentStreak: 0,
      sessionBestQuote: computeNextBestQuote(state.sessionBestQuote, state.hits, attempts),
      history: [...state.history, snapshot],
      redoStack: [],
    };
  }

  // Out of darts without checking out -> Miss
  if (newThrows.length >= state.config.dartsAllowed) {
    const attempts = state.attempts + 1;
    return {
      ...state,
      remainingScore: remaining,
      currentThrows: newThrows,
      status: 'miss',
      attempts,
      currentStreak: 0,
      sessionBestQuote: computeNextBestQuote(state.sessionBestQuote, state.hits, attempts),
      history: [...state.history, snapshot],
      redoStack: [],
    };
  }

  return {
    ...state,
    remainingScore: remaining,
    currentThrows: newThrows,
    status: 'active',
    history: [...state.history, snapshot],
    redoStack: [],
  };
}

export function undoTrainerDart(state: CheckoutTrainerState): CheckoutTrainerState {
  if (state.history.length === 0) return state;
  const currentSnapshot = cloneSnapshot(state);
  const previous = state.history[state.history.length - 1];
  return {
    ...previous,
    config: state.config,
    history: state.history.slice(0, -1),
    redoStack: [...(state.redoStack ?? []), currentSnapshot],
  };
}

export function redoTrainerDart(state: CheckoutTrainerState): CheckoutTrainerState {
  const redoStack = state.redoStack ?? [];
  if (redoStack.length === 0) return state;
  const currentSnapshot = cloneSnapshot(state);
  const next = redoStack[redoStack.length - 1];
  return {
    ...next,
    config: state.config,
    history: [...state.history, currentSnapshot],
    redoStack: redoStack.slice(0, -1),
  };
}

export function nextTrainerTarget(
  state: CheckoutTrainerState,
  rng: () => number = Math.random
): CheckoutTrainerState {
  const nextTarget = pickTrainerTarget(state.config, rng, state.targetScore);
  return {
    ...state,
    targetScore: nextTarget,
    remainingScore: nextTarget,
    currentThrows: [],
    status: 'active',
    history: [],
    redoStack: [],
  };
}

export function shouldShowTrainerHint(state: CheckoutTrainerState): boolean {
  if (state.config.hintMode === 'always') return true;
  if (state.config.hintMode === 'off') return false;
  return state.currentThrows.length > 0;
}
