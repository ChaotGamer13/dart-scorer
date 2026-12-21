import { CricketConfig, DartThrow, Multiplier, SpielerProfil } from '../types';
import { CRICKET_TARGETS, MAX_THROWS_PER_TURN, MAX_UNDO_HISTORY } from './constants';
import { formatDartDisplay, getDartPoints, isValidSingleDart } from './x01Engine';
import { PlayerAvatarIcon } from './playerProfileMeta';

export interface CricketPlayerState {
  id: number;
  name: string;
  nickname?: string;
  avatarIcon?: PlayerAvatarIcon;
  accentColor?: string;
  isBot?: boolean;
  botTargetMpr?: number;
  teamIndex?: 0 | 1;
  teamName?: string;
  score: number;
  marks: Record<number, number>;
  dartsThrown: number;
  totalMarks: number;
}

export interface CricketTeamView {
  id: number;
  teamIndex: 0 | 1;
  name: string;
  score: number;
  marks: Record<number, number>;
  dartsThrown: number;
  totalMarks: number;
  mpr: number;
  members: CricketPlayerState[];
}

export function isCricketTeamMode(config: CricketConfig, playerCount: number): boolean {
  return Boolean(config.teamMode && playerCount === 4);
}

function resolveCricketTeamNames(teamNames?: [string, string]): [string, string] {
  const a = typeof teamNames?.[0] === 'string' && teamNames[0].trim() ? teamNames[0].trim().slice(0, 30) : 'Team A';
  const b = typeof teamNames?.[1] === 'string' && teamNames[1].trim() ? teamNames[1].trim().slice(0, 30) : 'Team B';
  return [a, b];
}

export function getCricketTeams(
  players: readonly CricketPlayerState[],
  teamNames?: [string, string]
): CricketTeamView[] {
  const [nameA, nameB] = resolveCricketTeamNames(teamNames);
  return ([0, 1] as const).map((teamIndex) => {
    const members = players.filter((p) => p.teamIndex === teamIndex);
    const lead = members[0];
    const dartsThrown = members.reduce((sum, m) => sum + m.dartsThrown, 0);
    const totalMarks = members.reduce((sum, m) => sum + m.totalMarks, 0);
    const marks: Record<number, number> = {};
    for (const target of CRICKET_TARGETS) {
      marks[target] = lead ? (lead.marks[target] ?? 0) : 0;
    }
    return {
      id: -100 - teamIndex,
      teamIndex,
      name: teamIndex === 0 ? nameA : nameB,
      score: lead ? lead.score : 0,
      marks,
      dartsThrown,
      totalMarks,
      mpr: dartsThrown > 0 ? (totalMarks / dartsThrown) * 3 : 0,
      members,
    };
  });
}

export interface CricketSnapshot {
  players: CricketPlayerState[];
  currentPlayerIndex: number;
  currentThrows: DartThrow[];
  lastDart?: DartThrow | null;
  winnerId: number | null;
}

export interface CricketEngineState extends CricketSnapshot {
  config: CricketConfig;
  history: CricketSnapshot[];
  redoStack?: CricketSnapshot[];
}

const CRICKET_TARGET_SET: ReadonlySet<number> = new Set(CRICKET_TARGETS);

function pushHistory(history: CricketSnapshot[], snapshot: CricketSnapshot): CricketSnapshot[] {
  return [...history.slice(-(MAX_UNDO_HISTORY - 1)), snapshot];
}

function cloneSnapshot(state: CricketSnapshot): CricketSnapshot {
  return {
    players: state.players.map((p) => ({
      ...p,
      marks: { ...p.marks },
    })),
    currentPlayerIndex: state.currentPlayerIndex,
    currentThrows: state.currentThrows.map((t) => ({ ...t })),
    lastDart: state.lastDart ? { ...state.lastDart } : null,
    winnerId: state.winnerId,
  };
}

export function createInitialCricketState(
  profiles: SpielerProfil[],
  config: CricketConfig,
  startingPlayerIndex: number = 0
): CricketEngineState {
  const safeStarter =
    profiles.length > 0
      ? ((startingPlayerIndex % profiles.length) + profiles.length) % profiles.length
      : 0;
  const initialMarks = (): Record<number, number> =>
    CRICKET_TARGETS.reduce<Record<number, number>>((acc, target) => {
      acc[target] = 0;
      return acc;
    }, {});
  const teamMode = isCricketTeamMode(config, profiles.length);
  const [teamNameA, teamNameB] = resolveCricketTeamNames(config.teamNames);

  return {
    config,
    players: profiles.map((p, idx) => {
      const teamIndex = teamMode ? ((idx % 2) as 0 | 1) : undefined;
      const teamName = teamMode ? (teamIndex === 0 ? teamNameA : teamNameB) : undefined;
      return {
        id: p.id,
        name: p.name,
        nickname: p.nickname,
        avatarIcon: p.avatarIcon,
        accentColor: p.accentColor,
        isBot: p.isBot,
        botTargetMpr: p.botTargetMpr,
        ...(teamIndex !== undefined ? { teamIndex, teamName } : {}),
        score: 0,
        marks: initialMarks(),
        dartsThrown: 0,
        totalMarks: 0,
      };
    }),
    currentPlayerIndex: safeStarter,
    currentThrows: [],
    lastDart: null,
    winnerId: null,
    history: [],
    redoStack: [],
  };
}

function checkCricketWinner(
  players: CricketPlayerState[],
  activeIndex: number,
  variant: CricketConfig['variant'],
  teamMode: boolean = false
): number | null {
  const active = players[activeIndex];
  const allClosed = CRICKET_TARGETS.every((t) => (active.marks[t] ?? 0) >= 3);
  if (!allClosed) return null;

  if (players.length === 1) {
    return active.id;
  }

  const comparePlayers = teamMode
    ? players.filter((p) => p.teamIndex !== active.teamIndex)
    : players.filter((_, idx) => idx !== activeIndex);

  if (variant === 'cutthroat') {
    const lowestOtherScore = Math.min(...comparePlayers.map((p) => p.score));
    return active.score <= lowestOtherScore ? active.id : null;
  }

  const highestOtherScore = Math.max(...comparePlayers.map((p) => p.score));
  return active.score >= highestOtherScore ? active.id : null;
}

/**
 * Applies a single dart immediately to the Cricket scoreboard so marks, points,
 * and win conditions update live on every dart (and can be undone step-by-step).
 */
export function applyCricketDart(
  state: CricketEngineState,
  value: number,
  multiplier: Multiplier,
  autoAdvance: boolean
): CricketEngineState {
  if (state.winnerId !== null) return state;
  if (state.currentThrows.length >= MAX_THROWS_PER_TURN) return state;
  if (!isValidSingleDart(value, multiplier)) return state;

  const snapshot = cloneSnapshot(state);
  const dart: DartThrow = {
    value,
    multiplier,
    display: formatDartDisplay(value, multiplier),
    points: getDartPoints(value, multiplier),
  };

  const nextPlayers = state.players.map((p) => ({ ...p, marks: { ...p.marks } }));
  const active = nextPlayers[state.currentPlayerIndex];
  const teamMode = isCricketTeamMode(state.config, nextPlayers.length);
  active.dartsThrown += 1;

  if (CRICKET_TARGET_SET.has(value)) {
    const hits = multiplier === 'T' ? 3 : multiplier === 'D' ? 2 : 1;
    const prevMarks = active.marks[value] ?? 0;
    const marksToClose = Math.max(0, 3 - prevMarks);
    const addedMarks = Math.min(hits, marksToClose);
    const overflowHits = hits - addedMarks;

    const newMarks = prevMarks + addedMarks;
    active.marks[value] = newMarks;
    if (teamMode && active.teamIndex !== undefined) {
      for (const mate of nextPlayers) {
        if (mate.teamIndex === active.teamIndex) {
          mate.marks[value] = newMarks;
        }
      }
    }
    let effectiveMarks = addedMarks;

    if (overflowHits > 0 && nextPlayers.length > 1) {
      const openOpponents = nextPlayers.filter((p, idx) =>
        teamMode
          ? p.teamIndex !== active.teamIndex && (p.marks[value] ?? 0) < 3
          : idx !== state.currentPlayerIndex && (p.marks[value] ?? 0) < 3
      );
      if (openOpponents.length > 0) {
        effectiveMarks += overflowHits;
        const points = value * overflowHits;
        if (state.config.variant === 'cutthroat') {
          for (const opp of openOpponents) {
            opp.score += points;
          }
        } else {
          active.score += points;
          if (teamMode && active.teamIndex !== undefined) {
            for (const mate of nextPlayers) {
              if (mate !== active && mate.teamIndex === active.teamIndex) {
                mate.score += points;
              }
            }
          }
        }
      }
    }

    active.totalMarks += effectiveMarks;
  }

  const newThrows = [...state.currentThrows, dart];
  const winnerId = checkCricketWinner(
    nextPlayers,
    state.currentPlayerIndex,
    state.config.variant,
    teamMode
  );

  if (winnerId !== null) {
    return {
      ...state,
      players: nextPlayers,
      currentThrows: newThrows,
      lastDart: dart,
      winnerId,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  if (newThrows.length === MAX_THROWS_PER_TURN && autoAdvance) {
    return {
      ...state,
      players: nextPlayers,
      currentPlayerIndex: (state.currentPlayerIndex + 1) % nextPlayers.length,
      currentThrows: [],
      lastDart: dart,
      history: pushHistory(state.history, snapshot),
      redoStack: [],
    };
  }

  return {
    ...state,
    players: nextPlayers,
    currentThrows: newThrows,
    lastDart: dart,
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

export function commitCricketTurn(state: CricketEngineState): CricketEngineState {
  if (state.winnerId !== null) return state;
  if (state.currentThrows.length === 0) return state;

  const snapshot = cloneSnapshot(state);
  return {
    ...state,
    currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
    currentThrows: [],
    history: pushHistory(state.history, snapshot),
    redoStack: [],
  };
}

export function undoLastCricketAction(state: CricketEngineState): CricketEngineState {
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

export function redoLastCricketAction(state: CricketEngineState): CricketEngineState {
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
