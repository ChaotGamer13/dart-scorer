import { CricketVariant, Multiplier, SpielerProfil } from '../types';
import { CRICKET_TARGETS } from './constants';
import {
  CricketEngineState,
  CricketPlayerState,
  redoLastCricketAction,
  undoLastCricketAction,
} from './cricketEngine';
import { createEmptyStats } from './storage';

export const CRICKET_BOT_MIN_MPR = 1.0;
export const CRICKET_BOT_MAX_MPR = 4.5;
export const CRICKET_BOT_MPR_STEP = 0.5;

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

function clampMpr(raw: number): number {
  const clamped = Math.max(CRICKET_BOT_MIN_MPR, Math.min(CRICKET_BOT_MAX_MPR, raw));
  return Math.round(clamped / CRICKET_BOT_MPR_STEP) * CRICKET_BOT_MPR_STEP;
}

export function createCricketBotProfile(targetMpr: number): SpielerProfil {
  const mpr = clampMpr(targetMpr);
  return {
    id: -2000 - Math.round(mpr * 10),
    name: `Bot (MPR ${mpr.toFixed(1)})`,
    isBot: true,
    botTargetMpr: mpr,
    statistiken: createEmptyStats(),
  };
}

/**
 * Tactical target selection for Cricket Bot (Standard & Cut-Throat):
 * 1. If behind on points (Standard: score < any opponent; Cut-Throat: score > any opponent),
 *    prioritizes the highest target already closed by the bot but still open on an opponent.
 * 2. Otherwise targets the highest number (20 -> 19 -> ... -> 15 -> Bull) not yet closed by the bot.
 * 3. If all targets are closed by the bot, targets the highest number still open on an opponent.
 */
export function chooseCricketBotTarget(
  players: readonly CricketPlayerState[],
  botIndex: number,
  variant: CricketVariant
): number {
  const bot = players[botIndex];
  if (!bot) return 20;

  const opponents =
    bot.teamIndex !== undefined
      ? players.filter((p) => p.teamIndex !== bot.teamIndex)
      : players.filter((_, idx) => idx !== botIndex);
  const isBehind =
    opponents.length > 0 &&
    (variant === 'cutthroat'
      ? opponents.some((opp) => bot.score > opp.score)
      : opponents.some((opp) => bot.score < opp.score));

  const findHighestScoringTarget = (): number | null => {
    for (const target of CRICKET_TARGETS) {
      const botClosed = (bot.marks[target] ?? 0) >= 3;
      const opponentOpen = opponents.some((opp) => (opp.marks[target] ?? 0) < 3);
      if (botClosed && opponentOpen) return target;
    }
    return null;
  };

  if (isBehind) {
    const scoringTarget = findHighestScoringTarget();
    if (scoringTarget !== null) return scoringTarget;
  }

  for (const target of CRICKET_TARGETS) {
    if ((bot.marks[target] ?? 0) < 3) {
      return target;
    }
  }

  return findHighestScoringTarget() ?? 20;
}

/**
 * Simulates a single Cricket dart throw calibrated to `targetMpr` (1.0..4.5)
 * with realistic dispersion across Triples, Doubles, Singles, board neighbors, and misses.
 */
export function simulateCricketBotDart(
  target: number,
  targetMpr: number,
  rng: () => number = Math.random
): { value: number; multiplier: Multiplier } {
  const mpr = clampMpr(targetMpr);
  const desiredMarksPerDart = mpr / 3;
  const roll = rng();

  if (target === 25) {
    // Bull has no Triple: D25 = 2 marks, S25 = 1 mark
    const pD = Math.max(0.04, Math.min(0.45, desiredMarksPerDart * 0.22));
    const pS = Math.max(0.15, Math.min(0.88 - pD, desiredMarksPerDart - 2 * pD));
    if (roll < pD) return { value: 25, multiplier: 'D' };
    if (roll < pD + pS) return { value: 25, multiplier: 'S' };
    return { value: 1 + Math.floor(rng() * 20), multiplier: 'S' };
  }

  const pT = Math.max(0.02, Math.min(0.38, desiredMarksPerDart * 0.22 - 0.04));
  const pD = Math.max(0.03, Math.min(0.16, desiredMarksPerDart * 0.14));
  let pS = Math.max(0.15, Math.min(0.9, desiredMarksPerDart - 3 * pT - 2 * pD));
  if (pT + pD + pS > 0.96) {
    pS = Math.max(0.05, 0.96 - pT - pD);
  }

  if (roll < pT) return { value: target, multiplier: 'T' };
  if (roll < pT + pD) return { value: target, multiplier: 'D' };
  if (roll < pT + pD + pS) return { value: target, multiplier: 'S' };

  // Realistic dispersion: neighboring segment (80%) or complete miss (20%)
  const missRoll = rng();
  if (missRoll < 0.2) return { value: 0, multiplier: 'S' };
  const neighbors = BOARD_NEIGHBORS[target] ?? [20, 1];
  const neighborVal = missRoll < 0.6 ? neighbors[0] : neighbors[1];
  return { value: neighborVal, multiplier: 'S' };
}

/**
 * Multi-step Undo helper for Cricket vs. Bot:
 * skips back over all bot darts in the preceding bot turn so control returns
 * cleanly to the human player's last dart.
 */
export function undoLastHumanCricketAction(state: CricketEngineState): CricketEngineState {
  if (state.history.length === 0) return state;
  let next = undoLastCricketAction(state);
  while (next.history.length > 0 && next.players[next.currentPlayerIndex]?.isBot) {
    next = undoLastCricketAction(next);
  }
  return next;
}

/**
 * Multi-step Redo helper for Cricket vs. Bot:
 * replays through intermediate bot darts so control returns cleanly to the human player.
 */
export function redoLastHumanCricketAction(state: CricketEngineState): CricketEngineState {
  const redoStack = state.redoStack ?? [];
  if (redoStack.length === 0) return state;
  let next = redoLastCricketAction(state);
  while ((next.redoStack ?? []).length > 0 && next.players[next.currentPlayerIndex]?.isBot) {
    next = redoLastCricketAction(next);
  }
  return next;
}
