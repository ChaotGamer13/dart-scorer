import { Multiplier, OutMode, SpielerProfil } from '../types';
import { IMPOSSIBLE_3_DART_SCORES } from './constants';
import { getCheckoutSuggestion, isCheckoutPossible } from './checkout';
import { createEmptyStats } from './storage';
import { isFinishingDartValid, isRemainingScoreBust } from './x01Engine';

export interface BotVisitResult {
  score: number;
  dartsUsed: 1 | 2 | 3;
  hadCheckoutAttempt: boolean;
  isBust: boolean;
}

export function createBotProfile(targetAverage: number): SpielerProfil {
  const clamped = Math.max(20, Math.min(120, Math.round(targetAverage)));
  return {
    id: -1000 - clamped,
    name: `Bot (Ø ${clamped})`,
    isBot: true,
    botTargetAverage: clamped,
    statistiken: createEmptyStats(),
  };
}

// Standard clock-face dartboard neighbor map for realistic miss dispersion
const BOARD_NEIGHBORS: Record<number, [number, number]> = {
  20: [5, 1],
  1: [20, 18],
  18: [1, 4],
  4: [18, 13],
  13: [4, 6],
  6: [13, 10],
  10: [6, 15],
  15: [10, 2],
  2: [15, 17],
  17: [2, 3],
  3: [17, 19],
  19: [3, 7],
  7: [19, 16],
  16: [7, 8],
  8: [16, 11],
  11: [8, 14],
  14: [11, 9],
  9: [14, 12],
  12: [9, 5],
  5: [12, 20],
};

function randomNormal(mean: number, stdDev: number, rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * stdDev;
}

function clampToValidVisit(raw: number): number {
  let score = Math.max(0, Math.min(180, Math.round(raw)));
  while (IMPOSSIBLE_3_DART_SCORES.has(score) && score > 0) {
    score -= 1;
  }
  return score;
}

interface ParsedTarget {
  value: number;
  multiplier: Multiplier;
}

function parseTargetLabel(label: string): ParsedTarget {
  const trimmed = label.trim();
  if (trimmed === 'Bull') return { value: 25, multiplier: 'D' };
  if (trimmed === '25') return { value: 25, multiplier: 'S' };
  if (trimmed.startsWith('D')) {
    return { value: parseInt(trimmed.slice(1), 10) || 20, multiplier: 'D' };
  }
  if (trimmed.startsWith('T')) {
    return { value: parseInt(trimmed.slice(1), 10) || 20, multiplier: 'T' };
  }
  return { value: parseInt(trimmed, 10) || 20, multiplier: 'S' };
}

function simulateDartAtTarget(
  target: ParsedTarget,
  skill: number,
  rng: () => number
): { points: number; multiplier: Multiplier } {
  const roll = rng();

  if (target.value === 25) {
    if (target.multiplier === 'D') {
      const hitProb = 0.1 + skill * 0.45;
      if (roll < hitProb) return { points: 50, multiplier: 'D' };
      if (roll < hitProb + 0.55) return { points: 25, multiplier: 'S' };
      return { points: 1 + Math.floor(rng() * 20), multiplier: 'S' };
    }
    const hitProb = 0.45 + skill * 0.4;
    if (roll < hitProb) return { points: 25, multiplier: 'S' };
    if (roll < hitProb + 0.1) return { points: 50, multiplier: 'D' };
    return { points: 1 + Math.floor(rng() * 20), multiplier: 'S' };
  }

  const pickNeighbor = () => {
    const neighbors = BOARD_NEIGHBORS[target.value] ?? [20, 1];
    return rng() < 0.5 ? neighbors[0] : neighbors[1];
  };

  if (target.multiplier === 'D') {
    const hitProb = 0.12 + skill * 0.5;
    if (roll < hitProb) return { points: target.value * 2, multiplier: 'D' };
    if (roll < hitProb + 0.28) return { points: target.value, multiplier: 'S' };
    if (roll < hitProb + 0.34) return { points: 0, multiplier: 'S' }; // Missed outside wire
    return { points: pickNeighbor(), multiplier: 'S' };
  }

  if (target.multiplier === 'T') {
    const hitProb = 0.1 + skill * 0.48;
    if (roll < hitProb) return { points: target.value * 3, multiplier: 'T' };
    if (roll < hitProb + 0.36) return { points: target.value, multiplier: 'S' };
    return { points: pickNeighbor(), multiplier: 'S' };
  }

  // Single target
  const hitProb = 0.55 + skill * 0.35;
  if (roll < hitProb) return { points: target.value, multiplier: 'S' };
  if (roll < hitProb + 0.08) return { points: target.value * 2, multiplier: 'D' };
  return { points: pickNeighbor(), multiplier: 'S' };
}

function chooseSetupTarget(rem: number, outMode: OutMode): string {
  if (outMode === 'straight') {
    if (rem > 60) return 'T20';
    if (rem > 20) return '20';
    return String(rem);
  }
  if (rem > 100) return 'T20';
  if (rem > 60) {
    const leave = rem - 40;
    return leave <= 20 ? String(leave) : '20';
  }
  if (rem > 40) return String(rem - 40);
  if (rem > 32) return String(rem - 32);
  if (rem > 16) return String(rem - 16);
  if (rem > 8) return String(rem - 8);
  if (rem > 4) return String(rem - 4);
  return '1';
}

/**
 * Generates a realistic 3-dart visit for a training bot calibrated to `targetAverage`.
 * In finish range (<= 170) or when Double-In is required, simulates dart-by-dart aiming
 * along optimal checkout routes, dynamically adjusting on odd/unexpected leaves and
 * triggering busts accurately.
 */
export function generateBotVisit(
  remainingScore: number,
  targetAverage: number,
  outMode: OutMode,
  rng: () => number = Math.random,
  options?: { requiresDoubleIn?: boolean }
): BotVisitResult {
  const skill = Math.max(0.08, Math.min(0.95, (targetAverage - 15) / 100));
  const requiresDoubleIn = options?.requiresDoubleIn === true;

  // Realistic dart-by-dart simulation in finish range (<= 170) or while not doubled in
  if (requiresDoubleIn || remainingScore <= 170) {
    let rem = remainingScore;
    let totalScored = 0;
    let hadCheckoutAttempt = false;
    let doubledIn = !requiresDoubleIn;

    for (let dartIdx = 0; dartIdx < 3; dartIdx++) {
      const dartsLeft = 3 - dartIdx;
      let nextLabel: string;

      if (!doubledIn) {
        nextLabel = 'D20';
      } else if (rem > 170) {
        nextLabel = 'T20';
      } else {
        const suggestion = getCheckoutSuggestion(rem, dartsLeft, outMode);
        nextLabel = suggestion ? suggestion.split(',')[0] : chooseSetupTarget(rem, outMode);
      }

      const target = parseTargetLabel(nextLabel);

      if (doubledIn && isCheckoutPossible(rem, 1, outMode)) {
        hadCheckoutAttempt = true;
      }

      const thrown = simulateDartAtTarget(target, skill, rng);

      if (!doubledIn) {
        if (thrown.multiplier !== 'D') {
          continue;
        }
        doubledIn = true;
      }

      const nextRem = rem - thrown.points;

      if (nextRem === 0) {
        if (isFinishingDartValid(thrown.multiplier, outMode)) {
          return {
            score: remainingScore,
            dartsUsed: (dartIdx + 1) as 1 | 2 | 3,
            hadCheckoutAttempt: true,
            isBust: false,
          };
        }
        // Finished on invalid multiplier -> Bust
        return {
          score: 0,
          dartsUsed: 3,
          hadCheckoutAttempt: true,
          isBust: true,
        };
      }

      if (isRemainingScoreBust(nextRem, outMode)) {
        return {
          score: 0,
          dartsUsed: 3,
          hadCheckoutAttempt: hadCheckoutAttempt || (doubledIn && isCheckoutPossible(rem, 1, outMode)),
          isBust: true,
        };
      }

      rem = nextRem;
      totalScored += thrown.points;
    }

    return {
      score: totalScored,
      dartsUsed: 3,
      hadCheckoutAttempt,
      isBust: false,
    };
  }

  // Standard scoring visit above 170
  const stdDev = Math.max(12, 26 - skill * 8);
  let score = clampToValidVisit(randomNormal(targetAverage, stdDev, rng));

  // Avoid accidental bust below 2 when close to 170
  if (remainingScore - score < 2 && outMode !== 'straight') {
    score = clampToValidVisit(Math.max(0, remainingScore - 32));
  }

  return {
    score,
    dartsUsed: 3,
    hadCheckoutAttempt: false,
    isBust: false,
  };
}
