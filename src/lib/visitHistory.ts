import { DartThrow, Multiplier } from '../types';
import { MAX_UNDO_HISTORY } from './constants';
import {
  CricketEngineState,
  CricketSnapshot,
  applyCricketDart,
  commitCricketTurn,
} from './cricketEngine';
import {
  X01EngineState,
  X01Snapshot,
  applyVisitScore,
  isValidSingleDart,
  isValidVisitScore,
  redoLastX01Action,
  undoLastX01Action,
} from './x01Engine';

export interface X01VisitHistoryEntry {
  visitIndex: number;
  roundNumber: number;
  playerIndex: number;
  playerId: number;
  playerName: string;
  teamIndex?: 0 | 1;
  teamName?: string;
  display: string[];
  totalScore: number;
  dartsUsed: 1 | 2 | 3;
  isBust: boolean;
  is180: boolean;
  remainingAfter: number;
  snapshotIndex: number;
  canEdit: boolean;
}

export interface CricketVisitHistoryEntry {
  visitIndex: number;
  roundNumber: number;
  playerIndex: number;
  playerId: number;
  playerName: string;
  teamIndex?: 0 | 1;
  teamName?: string;
  darts: Array<{ value: number; multiplier: Multiplier; display: string }>;
  totalMarksAdded: number;
  scoreAfter: number;
  snapshotIndex: number;
  canEdit: boolean;
}

function toX01Snapshot(state: X01EngineState): X01Snapshot {
  return {
    players: state.players,
    currentPlayerIndex: state.currentPlayerIndex,
    legStarterIndex: state.legStarterIndex,
    setStarterIndex: state.setStarterIndex,
    currentLegNumber: state.currentLegNumber,
    currentSetNumber: state.currentSetNumber,
    currentThrows: state.currentThrows,
    turnStartScore: state.turnStartScore,
    turnStartDoubledIn: state.turnStartDoubledIn,
    turnCheckoutAttempts: state.turnCheckoutAttempts,
    lastEvent: state.lastEvent,
    matchWinnerId: state.matchWinnerId,
  };
}

function toCricketSnapshot(state: CricketEngineState): CricketSnapshot {
  return {
    players: state.players,
    currentPlayerIndex: state.currentPlayerIndex,
    currentThrows: state.currentThrows,
    lastDart: state.lastDart ?? null,
    winnerId: state.winnerId,
  };
}

/**
 * Reconstructs all completed visits of the **currently active leg** from `history`.
 * Marks only the last `players.length` visits (max 1 complete round) as editable/jumpable.
 */
export function getX01VisitHistory(state: X01EngineState): X01VisitHistoryEntry[] {
  const slotCount = Math.max(1, state.players.length);
  const currentLeg = state.currentLegNumber;
  const currentSet = state.currentSetNumber ?? 1;
  const timeline: X01Snapshot[] = [...state.history, toX01Snapshot(state)];
  const rawEntries: Omit<X01VisitHistoryEntry, 'visitIndex' | 'roundNumber' | 'canEdit'>[] = [];

  for (let i = 0; i < timeline.length - 1; i++) {
    const prev = timeline[i];
    const next = timeline[i + 1];

    // Only consider transitions that started inside the currently active leg/set
    if (prev.currentLegNumber !== currentLeg || (prev.currentSetNumber ?? 1) !== currentSet) {
      continue;
    }

    const turnFinished =
      next.currentPlayerIndex !== prev.currentPlayerIndex ||
      next.currentLegNumber !== prev.currentLegNumber ||
      (next.currentSetNumber ?? 1) !== (prev.currentSetNumber ?? 1) ||
      (next.matchWinnerId !== null && prev.matchWinnerId === null);

    if (!turnFinished) continue;

    // Skip transitions that crossed into a DIFFERENT leg (completed legs are locked)
    if (
      next.currentLegNumber !== currentLeg ||
      (next.currentSetNumber ?? 1) !== currentSet
    ) {
      continue;
    }

    // Walk back to the snapshot at the very start of this player's turn
    let turnStartIdx = i;
    while (
      turnStartIdx > 0 &&
      timeline[turnStartIdx - 1].currentLegNumber === currentLeg &&
      (timeline[turnStartIdx - 1].currentSetNumber ?? 1) === currentSet &&
      timeline[turnStartIdx - 1].currentPlayerIndex === prev.currentPlayerIndex &&
      timeline[turnStartIdx].currentThrows.length > 0
    ) {
      turnStartIdx -= 1;
    }

    const turnStartSnap = timeline[turnStartIdx];
    const playerIdx = prev.currentPlayerIndex;
    const beforePlayer = turnStartSnap.players[playerIdx];
    const afterPlayer = next.players[playerIdx];
    if (!beforePlayer || !afterPlayer) continue;

    const isBust = next.lastEvent?.type === 'bust';
    const rawTotal = afterPlayer.lastVisitTotal;
    const totalScore = isBust ? 0 : typeof rawTotal === 'number' && Number.isFinite(rawTotal) ? rawTotal : 0;
    const deltaDarts = Math.max(1, Math.min(3, afterPlayer.legDartsThrown - beforePlayer.legDartsThrown));
    const dartsUsed = (deltaDarts === 1 || deltaDarts === 2 ? deltaDarts : 3) as 1 | 2 | 3;

    rawEntries.push({
      playerIndex: playerIdx,
      playerId: afterPlayer.id,
      playerName: afterPlayer.name,
      ...(afterPlayer.teamIndex !== undefined ? { teamIndex: afterPlayer.teamIndex } : {}),
      ...(afterPlayer.teamName ? { teamName: afterPlayer.teamName } : {}),
      display: afterPlayer.lastVisitDisplay.length > 0 ? [...afterPlayer.lastVisitDisplay] : [String(totalScore)],
      totalScore,
      dartsUsed,
      isBust,
      is180: !isBust && totalScore === 180,
      remainingAfter: afterPlayer.score,
      snapshotIndex: turnStartIdx,
    });
  }

  const total = rawEntries.length;
  return rawEntries.map((entry, idx) => ({
    ...entry,
    visitIndex: idx,
    roundNumber: Math.floor(idx / slotCount) + 1,
    canEdit: idx >= total - slotCount,
  }));
}

/**
 * Time-travel jump to the start of a completed visit within the last 1 complete round
 * of the currently active leg. Uses `undoLastX01Action` so redoStack stays exact.
 */
export function jumpToX01Visit(state: X01EngineState, visitIndex: number): X01EngineState {
  const entries = getX01VisitHistory(state);
  const target = entries[visitIndex];
  if (!target || !target.canEdit) return state;

  const stepsBack = state.history.length - target.snapshotIndex;
  if (stepsBack <= 0) return state;

  let next = state;
  for (let s = 0; s < stepsBack; s++) {
    const candidate = undoLastX01Action(next);
    if (
      candidate.currentLegNumber !== state.currentLegNumber ||
      (candidate.currentSetNumber ?? 1) !== (state.currentSetNumber ?? 1)
    ) {
      return state;
    }
    next = candidate;
  }
  return next;
}

/**
 * Directly corrects a visit within the last 1 complete round of the active leg
 * and cleanly re-simulates all subsequent visits of that round.
 */
export function correctX01Visit(
  state: X01EngineState,
  visitIndex: number,
  newScore: number,
  options?: { dartsUsed?: 1 | 2 | 3 }
): { state: X01EngineState; error?: string } {
  const entries = getX01VisitHistory(state);
  const target = entries[visitIndex];
  if (!target || !target.canEdit) {
    return {
      state,
      error: 'Only visits from the last complete round of the current leg can be edited.',
    };
  }

  const baseSnapshot = state.history[target.snapshotIndex];
  if (!baseSnapshot) {
    return { state, error: 'Snapshot for selected visit not found.' };
  }

  const playerAtTurn = baseSnapshot.players[baseSnapshot.currentPlayerIndex];
  const requiresDoubleIn = state.config.inMode === 'double' && !playerAtTurn?.hasDoubledIn;
  const validation = isValidVisitScore(newScore, requiresDoubleIn);
  if (!validation.valid) {
    return { state, error: validation.reason };
  }

  // Reconstruct clean engine state immediately before the target visit
  let replayed: X01EngineState = {
    ...baseSnapshot,
    config: state.config,
    history: state.history.slice(0, target.snapshotIndex).slice(-MAX_UNDO_HISTORY),
    redoStack: [],
  };

  // Apply the corrected target visit
  const firstRes = applyVisitScore(replayed, newScore, {
    dartsUsed: options?.dartsUsed ?? target.dartsUsed,
  });
  if (firstRes.error) {
    return { state, error: firstRes.error };
  }
  replayed = firstRes.state;

  // Stop replaying if the corrected visit finished the leg/set/match
  const legChanged =
    replayed.currentLegNumber !== state.currentLegNumber ||
    (replayed.currentSetNumber ?? 1) !== (state.currentSetNumber ?? 1) ||
    replayed.matchWinnerId !== null;

  if (!legChanged) {
    for (let idx = visitIndex + 1; idx < entries.length; idx++) {
      const follow = entries[idx];
      const stepRes = applyVisitScore(replayed, follow.totalScore, {
        dartsUsed: follow.dartsUsed,
        isBust: follow.isBust,
      });
      if (stepRes.error) {
        // Fallback: if a follow-up visit is no longer valid under the new score, treat as bust
        const bustRes = applyVisitScore(replayed, 0, { isBust: true });
        replayed = bustRes.state;
      } else {
        replayed = stepRes.state;
      }

      if (
        replayed.currentLegNumber !== state.currentLegNumber ||
        (replayed.currentSetNumber ?? 1) !== (state.currentSetNumber ?? 1) ||
        replayed.matchWinnerId !== null
      ) {
        break;
      }
    }
  }

  return { state: replayed };
}

/**
 * Reconstructs completed visits in the current Cricket match.
 * Marks only the last `players.length` visits (max 1 complete round) as editable/jumpable.
 */
export function getCricketVisitHistory(state: CricketEngineState): CricketVisitHistoryEntry[] {
  const slotCount = Math.max(1, state.players.length);
  const timeline: CricketSnapshot[] = [...state.history, toCricketSnapshot(state)];
  const rawEntries: Omit<CricketVisitHistoryEntry, 'visitIndex' | 'roundNumber' | 'canEdit'>[] = [];

  for (let i = 0; i < timeline.length - 1; i++) {
    const prev = timeline[i];
    const next = timeline[i + 1];

    const turnFinished =
      next.currentPlayerIndex !== prev.currentPlayerIndex ||
      (next.winnerId !== null && prev.winnerId === null);
    if (!turnFinished) continue;

    // Walk back to start of this player's turn
    let turnStartIdx = i;
    while (
      turnStartIdx > 0 &&
      timeline[turnStartIdx - 1].currentPlayerIndex === prev.currentPlayerIndex &&
      timeline[turnStartIdx].currentThrows.length > 0
    ) {
      turnStartIdx -= 1;
    }

    const turnStartSnap = timeline[turnStartIdx];
    const playerIdx = prev.currentPlayerIndex;
    const beforePlayer = turnStartSnap.players[playerIdx];
    const afterPlayer = next.players[playerIdx];
    if (!beforePlayer || !afterPlayer) continue;

    let thrownDarts: DartThrow[];
    if (next.currentThrows.length > 0) {
      thrownDarts = next.currentThrows;
    } else if (next.lastDart && prev.currentThrows.length < 3) {
      thrownDarts = [...prev.currentThrows, next.lastDart];
    } else {
      thrownDarts = prev.currentThrows;
    }

    rawEntries.push({
      playerIndex: playerIdx,
      playerId: afterPlayer.id,
      playerName: afterPlayer.name,
      ...(afterPlayer.teamIndex !== undefined ? { teamIndex: afterPlayer.teamIndex } : {}),
      ...(afterPlayer.teamName ? { teamName: afterPlayer.teamName } : {}),
      darts: thrownDarts.map((d) => ({
        value: d.value,
        multiplier: d.multiplier,
        display: d.display,
      })),
      totalMarksAdded: Math.max(0, afterPlayer.totalMarks - beforePlayer.totalMarks),
      scoreAfter: afterPlayer.score,
      snapshotIndex: turnStartIdx,
    });
  }

  const total = rawEntries.length;
  return rawEntries.map((entry, idx) => ({
    ...entry,
    visitIndex: idx,
    roundNumber: Math.floor(idx / slotCount) + 1,
    canEdit: idx >= total - slotCount,
  }));
}

/**
 * Time-travel jump to the start of a completed Cricket visit within the last 1 complete round.
 */
export function jumpToCricketVisit(state: CricketEngineState, visitIndex: number): CricketEngineState {
  const entries = getCricketVisitHistory(state);
  const target = entries[visitIndex];
  if (!target || !target.canEdit) return state;

  const stepsBack = state.history.length - target.snapshotIndex;
  if (stepsBack <= 0) return state;

  let next = state;
  for (let s = 0; s < stepsBack; s++) {
    if (next.history.length === 0) break;
    const prev = next.history[next.history.length - 1];
    next = {
      ...prev,
      config: next.config,
      history: next.history.slice(0, -1),
      redoStack: [
        ...(next.redoStack ?? []).slice(-(MAX_UNDO_HISTORY - 1)),
        toCricketSnapshot(next),
      ],
    };
  }
  return next;
}

/**
 * Directly corrects a Cricket visit within the last 1 complete round
 * and cleanly re-simulates all subsequent visits of that round.
 */
export function correctCricketVisit(
  state: CricketEngineState,
  visitIndex: number,
  newDarts: ReadonlyArray<{ value: number; multiplier: Multiplier }>
): { state: CricketEngineState; error?: string } {
  const entries = getCricketVisitHistory(state);
  const target = entries[visitIndex];
  if (!target || !target.canEdit) {
    return {
      state,
      error: 'Only visits from the last complete round can be edited.',
    };
  }

  if (newDarts.length === 0 || newDarts.length > 3) {
    return { state, error: 'A visit must contain between 1 and 3 darts.' };
  }
  for (const d of newDarts) {
    if (!isValidSingleDart(d.value, d.multiplier)) {
      return { state, error: 'Invalid dart segment.' };
    }
  }

  const baseSnapshot = state.history[target.snapshotIndex];
  if (!baseSnapshot) {
    return { state, error: 'Snapshot for selected visit not found.' };
  }

  let replayed: CricketEngineState = {
    ...baseSnapshot,
    config: state.config,
    history: state.history.slice(0, target.snapshotIndex).slice(-MAX_UNDO_HISTORY),
    redoStack: [],
  };

  const replayTurn = (darts: ReadonlyArray<{ value: number; multiplier: Multiplier }>) => {
    const startIdx = replayed.currentPlayerIndex;
    for (const d of darts) {
      if (replayed.winnerId !== null) break;
      replayed = applyCricketDart(replayed, d.value, d.multiplier, true);
    }
    if (
      replayed.winnerId === null &&
      replayed.currentPlayerIndex === startIdx &&
      replayed.currentThrows.length > 0
    ) {
      replayed = commitCricketTurn(replayed);
    }
  };

  replayTurn(newDarts);

  for (let idx = visitIndex + 1; idx < entries.length && replayed.winnerId === null; idx++) {
    replayTurn(entries[idx].darts);
  }

  return { state: replayed };
}

export { redoLastX01Action };
