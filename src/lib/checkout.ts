import { OutMode } from '../types';
import { BOGEY_DOUBLE_OUT_SCORES } from './constants';

interface TargetOption {
  label: string;
  points: number;
  isDouble: boolean;
  isTriple: boolean;
}

// Preferred Pro Double-Out routes for 2- and 3-dart checkouts (2..170)
const PRO_DOUBLE_OUT: Record<number, string> = {
  170: 'T20, T20, Bull',
  167: 'T20, T19, Bull',
  164: 'T20, T18, Bull',
  161: 'T20, T17, Bull',
  160: 'T20, T20, D20',
  158: 'T20, T20, D19',
  157: 'T20, T19, D20',
  156: 'T20, T20, D18',
  155: 'T20, T19, D19',
  154: 'T20, T18, D20',
  153: 'T20, T19, D18',
  152: 'T20, T20, D16',
  151: 'T20, T17, D20',
  150: 'T20, T18, D18',
  149: 'T20, T19, D16',
  148: 'T20, T16, D20',
  147: 'T20, T17, D18',
  146: 'T20, T18, D16',
  145: 'T20, T15, D20',
  144: 'T20, T20, D12',
  143: 'T20, T17, D16',
  142: 'T20, T14, D20',
  141: 'T20, T19, D12',
  140: 'T20, T20, D10',
  139: 'T19, T14, D20',
  138: 'T20, T18, D12',
  137: 'T19, T16, D16',
  136: 'T20, T20, D8',
  135: '25, T20, Bull',
  134: 'T20, T14, D16',
  133: 'T20, T19, D8',
  132: 'Bull, Bull, D16',
  131: 'T20, T13, D16',
  130: 'T20, T20, D5',
  129: 'T19, T16, D12',
  128: 'T18, T14, D16',
  127: 'T20, T17, D8',
  126: 'T19, T19, D6',
  125: '25, T20, D20',
  124: 'T20, T16, D8',
  123: 'T19, T16, D9',
  122: 'T18, T20, D4',
  121: 'T20, T11, D14',
  120: 'T20, 20, D20',
  119: 'T19, T12, D13',
  118: 'T20, 18, D20',
  117: 'T20, 17, D20',
  116: 'T20, 16, D20',
  115: 'T20, 15, D20',
  114: 'T20, 14, D20',
  113: 'T20, 13, D20',
  112: 'T20, 12, D20',
  111: 'T20, 19, D16',
  110: 'T20, 18, D16',
  109: 'T20, 17, D16',
  108: 'T20, 16, D16',
  107: 'T19, 18, D16',
  106: 'T20, 14, D16',
  105: 'T20, 13, D16',
  104: 'T18, 18, D16',
  103: 'T19, 14, D16',
  102: 'T20, 10, D16',
  101: 'T17, 18, D16',
  100: 'T20, D20',
  99: 'T20, 7, D16',
  98: 'T20, D19',
  97: 'T19, D20',
  96: 'T20, D18',
  95: 'T19, D19',
  94: 'T18, D20',
  93: 'T19, D18',
  92: 'T20, D16',
  91: 'T17, D20',
  90: 'T18, D18',
  89: 'T19, D16',
  88: 'T16, D20',
  87: 'T17, D18',
  86: 'T18, D16',
  85: 'T15, D20',
  84: 'T20, D12',
  83: 'T17, D16',
  82: 'Bull, D16',
  81: 'T19, D12',
  80: 'T20, D10',
  79: 'T19, D11',
  78: 'T18, D12',
  77: 'T19, D10',
  76: 'T20, D8',
  75: 'T17, D12',
  74: 'T14, D16',
  73: 'T19, D8',
  72: 'T16, D12',
  71: 'T13, D16',
  70: 'T18, D8',
  69: 'T19, D6',
  68: 'T20, D4',
  67: 'T17, D8',
  66: 'T10, D18',
  65: '25, D20',
  64: 'T16, D8',
  63: 'T13, D12',
  62: 'T10, D16',
  61: '25, D18',
  60: '20, D20',
  59: '19, D20',
  58: '18, D20',
  57: '17, D20',
  56: '16, D20',
  55: '15, D20',
  54: '14, D20',
  53: '13, D20',
  52: '20, D16',
  51: '19, D16',
  50: 'Bull',
  49: '17, D16',
  48: '16, D16',
  47: '15, D16',
  46: '14, D16',
  45: '13, D16',
  44: '12, D16',
  43: '11, D16',
  42: '10, D16',
  41: '9, D16',
  40: 'D20',
  39: '7, D16',
  38: 'D19',
  37: '5, D16',
  36: 'D18',
  35: '3, D16',
  34: 'D17',
  33: '1, D16',
  32: 'D16',
  31: '15, D8',
  30: 'D15',
  29: '13, D8',
  28: 'D14',
  27: '11, D8',
  26: 'D13',
  25: '9, D8',
  24: 'D12',
  23: '7, D8',
  22: 'D11',
  21: '5, D8',
  20: 'D10',
  19: '3, D8',
  18: 'D9',
  17: '1, D8',
  16: 'D8',
  15: '7, D4',
  14: 'D7',
  13: '5, D4',
  12: 'D6',
  11: '3, D4',
  10: 'D5',
  9: '1, D4',
  8: 'D4',
  7: '3, D2',
  6: 'D3',
  5: '1, D2',
  4: 'D2',
  3: '1, D1',
  2: 'D1',
};

const DOUBLE_TARGETS: TargetOption[] = (() => {
  const list: TargetOption[] = [];
  for (let n = 20; n >= 1; n--) {
    list.push({ label: `D${n}`, points: n * 2, isDouble: true, isTriple: false });
  }
  list.push({ label: 'Bull', points: 50, isDouble: true, isTriple: false });
  return list;
})();

const SINGLE_TARGETS: TargetOption[] = (() => {
  const list: TargetOption[] = [];
  for (let n = 20; n >= 1; n--) {
    list.push({ label: `${n}`, points: n, isDouble: false, isTriple: false });
  }
  list.push({ label: '25', points: 25, isDouble: false, isTriple: false });
  return list;
})();

const TRIPLE_TARGETS: TargetOption[] = (() => {
  const list: TargetOption[] = [];
  for (let n = 20; n >= 1; n--) {
    list.push({ label: `T${n}`, points: n * 3, isDouble: false, isTriple: true });
  }
  return list;
})();

const ALL_TARGETS: TargetOption[] = [
  ...TRIPLE_TARGETS,
  ...DOUBLE_TARGETS,
  ...SINGLE_TARGETS,
];

const FINISH_TARGETS_BY_MODE: Record<OutMode, TargetOption[]> = {
  double: DOUBLE_TARGETS,
  master: [...DOUBLE_TARGETS, ...TRIPLE_TARGETS],
  straight: [...SINGLE_TARGETS, ...DOUBLE_TARGETS, ...TRIPLE_TARGETS],
};

/**
 * Checks whether a given remaining score can be finished in `dartsLeft` darts
 * under the specified OutMode (and optional Double-In requirement).
 */
export const isCheckoutPossible = (
  score: number,
  dartsLeft: number = 3,
  outMode: OutMode = 'double',
  requiresDoubleIn: boolean = false
): boolean => {
  if (score <= 0 || dartsLeft <= 0) return false;
  if (requiresDoubleIn) {
    return getCheckoutSuggestion(score, dartsLeft, outMode, true) !== '';
  }
  if (outMode === 'double') {
    if (score < 2 || score > 170) return false;
    if (dartsLeft >= 3) return !BOGEY_DOUBLE_OUT_SCORES.has(score);
    if (dartsLeft === 1) return score === 50 || (score <= 40 && score % 2 === 0);
    return getCheckoutSuggestion(score, 2, 'double') !== '';
  }
  return getCheckoutSuggestion(score, dartsLeft, outMode) !== '';
};

/**
 * Returns which dart counts (1, 2, or 3) can mathematically finish `score` under `outMode`.
 */
export const getPossibleCheckoutDartCounts = (
  score: number,
  outMode: OutMode = 'double',
  requiresDoubleIn: boolean = false
): (1 | 2 | 3)[] => {
  const counts: (1 | 2 | 3)[] = [];
  if (isCheckoutPossible(score, 1, outMode, requiresDoubleIn)) counts.push(1);
  if (isCheckoutPossible(score, 2, outMode, requiresDoubleIn)) counts.push(2);
  if (isCheckoutPossible(score, 3, outMode, requiresDoubleIn)) counts.push(3);
  return counts;
};

/**
 * Returns a checkout suggestion respecting `dartsLeft` (1..3), `outMode`,
 * and optional `requiresDoubleIn`.
 * Returns an empty string if no finish is possible with the remaining darts.
 */
export const getCheckoutSuggestion = (
  score: number,
  dartsLeft: number = 3,
  outMode: OutMode = 'double',
  requiresDoubleIn: boolean = false
): string => {
  if (score <= 0 || dartsLeft <= 0) return '';
  if (outMode === 'double' && (score < 2 || score > 170 || BOGEY_DOUBLE_OUT_SCORES.has(score))) {
    return '';
  }
  if (requiresDoubleIn && (score < 2 || score > 170 || BOGEY_DOUBLE_OUT_SCORES.has(score))) {
    return '';
  }
  if (score > 180) return '';

  // Fast path: 1-dart finish
  const finishTargets = FINISH_TARGETS_BY_MODE[outMode];
  const oneDartTargets = requiresDoubleIn ? DOUBLE_TARGETS : finishTargets;
  const oneDart = oneDartTargets.find((t) => t.points === score);
  if (oneDart) return oneDart.label;
  if (dartsLeft === 1) return '';

  // For Double-Out with 2 or 3 darts (when already doubled in), prefer curated pro routes
  if (outMode === 'double' && !requiresDoubleIn) {
    const proRoute = PRO_DOUBLE_OUT[score];
    if (proRoute) {
      const steps = proRoute.split(',').length;
      if (steps <= dartsLeft) {
        return proRoute;
      }
    }
  }

  const firstDartTargets = requiresDoubleIn ? DOUBLE_TARGETS : ALL_TARGETS;

  // 2-dart search
  for (const first of firstDartTargets) {
    const rem = score - first.points;
    if (rem <= 0) continue;
    const second = finishTargets.find((t) => t.points === rem);
    if (second) {
      return `${first.label}, ${second.label}`;
    }
  }
  if (dartsLeft === 2) return '';

  // 3-dart search
  for (const first of firstDartTargets) {
    const rem1 = score - first.points;
    if (rem1 <= 0) continue;
    for (const second of ALL_TARGETS) {
      const rem2 = rem1 - second.points;
      if (rem2 <= 0) continue;
      const third = finishTargets.find((t) => t.points === rem2);
      if (third) {
        return `${first.label}, ${second.label}, ${third.label}`;
      }
    }
  }

  return '';
};
