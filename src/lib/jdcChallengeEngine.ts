import { DartThrow, Multiplier } from '../types';
import { MAX_UNDO_HISTORY } from './constants';
import { formatDartDisplay, isValidSingleDart } from './x01Engine';

export const JDC_PHASE1_TARGETS = [10, 11, 12, 13, 14, 15] as const;
export const JDC_DOUBLES_TARGETS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 25,
] as const;
export const JDC_PHASE3_TARGETS = [15, 16, 17, 18, 19, 20] as const;

export const JDC_PHASE1_DARTS = JDC_PHASE1_TARGETS.length * 3; // 18
export const JDC_PHASE2_DARTS = JDC_DOUBLES_TARGETS.length; // 21
export const JDC_PHASE3_DARTS = JDC_PHASE3_TARGETS.length * 3; // 18
export const JDC_TOTAL_DARTS = JDC_PHASE1_DARTS + JDC_PHASE2_DARTS + JDC_PHASE3_DARTS; // 57

export const JDC_SHANGHAI_BONUS = 100;
export const JDC_DOUBLE_POINTS = 50;
export const JDC_BULL_DOUBLE_POINTS = 100;
export const JDC_MAX_HISTORY = 20;

export type JdcPhase = 1 | 2 | 3;
export type JdcStatus = 'active' | 'completed';
export type JdcGrade =
  | 'green'
  | 'purple'
  | 'yellow'
  | 'white'
  | 'red'
  | 'blue'
  | 'brown'
  | 'black';

export interface JdcCurrentTarget {
  phase: JdcPhase;
  target: number;
  label: string;
  dartsPerTarget: 1 | 3;
}

export interface JdcSnapshot {
  status: JdcStatus;
  phase: JdcPhase;
  targetIndex: number;
  currentThrows: DartThrow[];
  phase1Score: number;
  phase2Score: number;
  phase3Score: number;
  totalScore: number;
  totalDartsThrown: number;
  shanghaiCount: number;
  doublesHit: number;
  lastShanghai: boolean;
}

export interface JdcEngineState extends JdcSnapshot {
  history: JdcSnapshot[];
  redoStack?: JdcSnapshot[];
}

export function getJdcCurrentTarget(state: Pick<JdcSnapshot, 'phase' | 'targetIndex'>): JdcCurrentTarget | null {
  if (state.phase === 1) {
    const target = JDC_PHASE1_TARGETS[state.targetIndex];
    if (target === undefined) return null;
    return { phase: 1, target, label: `${target}`, dartsPerTarget: 3 };
  }
  if (state.phase === 2) {
    const target = JDC_DOUBLES_TARGETS[state.targetIndex];
    if (target === undefined) return null;
    return {
      phase: 2,
      target,
      label: target === 25 ? 'BULL' : `D${target}`,
      dartsPerTarget: 1,
    };
  }
  const target = JDC_PHASE3_TARGETS[state.targetIndex];
  if (target === undefined) return null;
  return { phase: 3, target, label: `${target}`, dartsPerTarget: 3 };
}

export function getJdcGrade(score: number): JdcGrade {
  if (score >= 1000) return 'black';
  if (score >= 850) return 'brown';
  if (score >= 700) return 'blue';
  if (score >= 550) return 'red';
  if (score >= 450) return 'white';
  if (score >= 350) return 'yellow';
  if (score >= 250) return 'purple';
  return 'green';
}

export function appendJdcHistory(history: number[], score: number): number[] {
  const safeScore = Math.max(0, Math.min(5000, Math.round(score)));
  return [...history.slice(-(JDC_MAX_HISTORY - 1)), safeScore];
}

function cloneSnapshot(state: JdcSnapshot): JdcSnapshot {
  return {
    status: state.status,
    phase: state.phase,
    targetIndex: state.targetIndex,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    phase1Score: state.phase1Score,
    phase2Score: state.phase2Score,
    phase3Score: state.phase3Score,
    totalScore: state.totalScore,
    totalDartsThrown: state.totalDartsThrown,
    shanghaiCount: state.shanghaiCount,
    doublesHit: state.doublesHit,
    lastShanghai: state.lastShanghai,
  };
}

function pushHistory(history: JdcSnapshot[], snapshot: JdcSnapshot): JdcSnapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

export function createInitialJdcState(): JdcEngineState {
  return {
    status: 'active',
    phase: 1,
    targetIndex: 0,
    currentThrows: [],
    phase1Score: 0,
    phase2Score: 0,
    phase3Score: 0,
    totalScore: 0,
    totalDartsThrown: 0,
    shanghaiCount: 0,
    doublesHit: 0,
    lastShanghai: false,
    history: [],
    redoStack: [],
  };
}

function isShanghaiVisit(throws: readonly DartThrow[], target: number): boolean {
  if (throws.length !== 3) return false;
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

export function applyJdcDart(
  state: JdcEngineState,
  value: number,
  multiplier: Multiplier
): JdcEngineState {
  if (state.status !== 'active') return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const current = getJdcCurrentTarget(state);
  if (!current) return state;

  const snapshot = cloneSnapshot(state);

  // Phase 2: Doubles Round (1 dart per target, +50 on D1..D20, +100 on Double Bull)
  if (current.phase === 2) {
    const isHit = value === current.target && multiplier === 'D';
    const points = isHit
      ? current.target === 25
        ? JDC_BULL_DOUBLE_POINTS
        : JDC_DOUBLE_POINTS
      : 0;
    const phase2Score = state.phase2Score + points;
    const totalScore = state.phase1Score + phase2Score + state.phase3Score;
    const isEndOfPhase2 = state.targetIndex >= JDC_DOUBLES_TARGETS.length - 1;

    return {
      ...state,
      phase: isEndOfPhase2 ? 3 : 2,
      targetIndex: isEndOfPhase2 ? 0 : state.targetIndex + 1,
      currentThrows: [],
      phase2Score,
      totalScore,
      totalDartsThrown: state.totalDartsThrown + 1,
      doublesHit: state.doublesHit + (isHit ? 1 : 0),
      lastShanghai: false,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  // Phase 1 & Phase 3: Shanghai (3 darts per target, +100 bonus for S+D+T)
  const hitPoints =
    value === current.target
      ? multiplier === 'T'
        ? value * 3
        : multiplier === 'D'
          ? value * 2
          : value
      : 0;
  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points: hitPoints,
  };
  const newThrows = [...state.currentThrows, dart];

  if (newThrows.length < 3) {
    return {
      ...state,
      currentThrows: newThrows,
      totalDartsThrown: state.totalDartsThrown + 1,
      lastShanghai: false,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  const visitRaw = newThrows.reduce((sum, t) => sum + t.points, 0);
  const shanghai = isShanghaiVisit(newThrows, current.target);
  const visitScore = visitRaw + (shanghai ? JDC_SHANGHAI_BONUS : 0);

  const phase1Score = current.phase === 1 ? state.phase1Score + visitScore : state.phase1Score;
  const phase3Score = current.phase === 3 ? state.phase3Score + visitScore : state.phase3Score;
  const totalScore = phase1Score + state.phase2Score + phase3Score;
  const targetList = current.phase === 1 ? JDC_PHASE1_TARGETS : JDC_PHASE3_TARGETS;
  const isEndOfPhase = state.targetIndex >= targetList.length - 1;

  if (current.phase === 1 && isEndOfPhase) {
    return {
      ...state,
      phase: 2,
      targetIndex: 0,
      currentThrows: [],
      phase1Score,
      totalScore,
      totalDartsThrown: state.totalDartsThrown + 1,
      shanghaiCount: state.shanghaiCount + (shanghai ? 1 : 0),
      lastShanghai: shanghai,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  if (current.phase === 3 && isEndOfPhase) {
    return {
      ...state,
      status: 'completed',
      currentThrows: [],
      phase3Score,
      totalScore,
      totalDartsThrown: state.totalDartsThrown + 1,
      shanghaiCount: state.shanghaiCount + (shanghai ? 1 : 0),
      lastShanghai: shanghai,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  return {
    ...state,
    targetIndex: state.targetIndex + 1,
    currentThrows: [],
    phase1Score,
    phase3Score,
    totalScore,
    totalDartsThrown: state.totalDartsThrown + 1,
    shanghaiCount: state.shanghaiCount + (shanghai ? 1 : 0),
    lastShanghai: shanghai,
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

export function undoJdcAction(state: JdcEngineState): JdcEngineState {
  if (state.history.length === 0) return state;
  const currentSnapshot = cloneSnapshot(state);
  const previous = state.history[state.history.length - 1];
  return {
    ...previous,
    history: state.history.slice(0, -1),
    redoStack: pushHistory(state.redoStack ?? [], currentSnapshot),
  };
}

export function redoJdcAction(state: JdcEngineState): JdcEngineState {
  const redoStack = state.redoStack ?? [];
  if (redoStack.length === 0) return state;
  const currentSnapshot = cloneSnapshot(state);
  const next = redoStack[redoStack.length - 1];
  return {
    ...next,
    history: pushHistory(state.history, currentSnapshot),
    redoStack: redoStack.slice(0, -1),
  };
}
