import { DartThrow, KillerConfig, Multiplier, SpielerProfil } from '../types';
import { MAX_THROWS_PER_TURN, MAX_UNDO_HISTORY } from './constants';
import { formatDartDisplay, isValidSingleDart } from './x01Engine';

export type KillerStatus = 'active' | 'finished';

export interface KillerPlayerState {
  id: number;
  name: string;
  number: number; // unique 1..20
  lives: number;
  isKiller: boolean;
  eliminated: boolean;
  lastVisitDisplay: string[];
}

export interface KillerSnapshot {
  status: KillerStatus;
  players: KillerPlayerState[];
  currentPlayerIndex: number;
  currentThrows: DartThrow[];
  winnerId: number | null;
}

export interface KillerEngineState extends KillerSnapshot {
  config: KillerConfig;
  history: KillerSnapshot[];
  redoStack?: KillerSnapshot[];
}

export function assignRandomKillerNumbers(
  playerCount: number,
  rng: () => number = Math.random
): number[] {
  const pool = Array.from({ length: 20 }, (_, i) => i + 1);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, Math.min(20, playerCount)));
}

export function hasUniqueKillerNumbers(numbers: readonly number[]): boolean {
  if (numbers.length === 0) return false;
  const seen = new Set<number>();
  for (const n of numbers) {
    if (!Number.isInteger(n) || n < 1 || n > 20 || seen.has(n)) return false;
    seen.add(n);
  }
  return true;
}

function multiplierHits(multiplier: Multiplier): number {
  if (multiplier === 'T') return 3;
  if (multiplier === 'D') return 2;
  return 1;
}

function cloneSnapshot(state: KillerSnapshot): KillerSnapshot {
  return {
    status: state.status,
    players: state.players.map((p) => ({
      ...p,
      lastVisitDisplay: [...p.lastVisitDisplay],
    })),
    currentPlayerIndex: state.currentPlayerIndex,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    winnerId: state.winnerId,
  };
}

function pushHistory(history: KillerSnapshot[], snapshot: KillerSnapshot): KillerSnapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

function findNextAlivePlayerIndex(players: readonly KillerPlayerState[], fromIndex: number): number {
  const len = players.length;
  for (let offset = 1; offset <= len; offset++) {
    const idx = (fromIndex + offset) % len;
    if (!players[idx].eliminated) return idx;
  }
  return fromIndex;
}

export function createInitialKillerState(
  profiles: SpielerProfil[],
  config: KillerConfig
): KillerEngineState {
  const fallbackNums = hasUniqueKillerNumbers(config.playerNumbers)
    ? config.playerNumbers
    : assignRandomKillerNumbers(profiles.length);

  return {
    config,
    status: 'active',
    players: profiles.map((p, idx) => ({
      id: p.id,
      name: p.name,
      number: fallbackNums[idx] ?? idx + 1,
      lives: 0,
      isKiller: false,
      eliminated: false,
      lastVisitDisplay: [],
    })),
    currentPlayerIndex: 0,
    currentThrows: [],
    winnerId: null,
    history: [],
    redoStack: [],
  };
}

export function applyKillerDart(
  state: KillerEngineState,
  value: number,
  multiplier: Multiplier
): KillerEngineState {
  if (state.status !== 'active') return state;
  if (state.currentThrows.length >= MAX_THROWS_PER_TURN) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const currentPlayer = state.players[state.currentPlayerIndex];
  if (!currentPlayer || currentPlayer.eliminated) return state;

  const snapshot = cloneSnapshot(state);
  const delta = multiplierHits(multiplier);
  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points: delta,
  };
  const newThrows = [...state.currentThrows, dart];

  const updatedPlayers = state.players.map((p, idx) => {
    if (idx === state.currentPlayerIndex) {
      // Phase 1 (Charging): hitting own number adds lives up to maxLives and activates KILLER
      if (!p.isKiller && value === p.number) {
        const nextLives = Math.min(state.config.maxLives, p.lives + delta);
        return {
          ...p,
          lives: nextLives,
          isKiller: nextLives >= state.config.maxLives,
          lastVisitDisplay: newThrows.map((t) => t.display),
        };
      }
      // Phase 2 (Self-damage): Killer hitting own number loses lives (eliminated at 0)
      if (p.isKiller && value === p.number) {
        const nextLives = Math.max(0, p.lives - delta);
        const eliminated = nextLives === 0;
        return {
          ...p,
          lives: nextLives,
          isKiller: eliminated ? false : p.isKiller,
          eliminated,
          lastVisitDisplay: newThrows.map((t) => t.display),
        };
      }
      return {
        ...p,
        lastVisitDisplay: newThrows.map((t) => t.display),
      };
    }

    // Phase 2 (Attacking): Killer hitting an active opponent's number removes lives
    if (currentPlayer.isKiller && !p.eliminated && value === p.number) {
      const nextLives = Math.max(0, p.lives - delta);
      const eliminated = nextLives === 0;
      return {
        ...p,
        lives: nextLives,
        isKiller: eliminated ? false : p.isKiller,
        eliminated,
      };
    }

    return p;
  });

  // Check for last survivor
  const alivePlayers = updatedPlayers.filter((p) => !p.eliminated);
  if (alivePlayers.length <= 1) {
    return {
      ...state,
      status: 'finished',
      players: updatedPlayers,
      currentThrows: newThrows,
      winnerId: alivePlayers[0]?.id ?? null,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  const currentEliminated = updatedPlayers[state.currentPlayerIndex]?.eliminated ?? false;
  if (currentEliminated || newThrows.length >= MAX_THROWS_PER_TURN) {
    return {
      ...state,
      players: updatedPlayers,
      currentPlayerIndex: findNextAlivePlayerIndex(updatedPlayers, state.currentPlayerIndex),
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

export function undoKillerAction(state: KillerEngineState): KillerEngineState {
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

export function redoKillerAction(state: KillerEngineState): KillerEngineState {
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
