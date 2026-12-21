export const X01_MODES = [101, 201, 301, 401, 501, 701] as const;
export type X01GameMode = (typeof X01_MODES)[number];
export const X01_MIN_STARTING_SCORE = 101;
export const X01_MAX_STARTING_SCORE = 1001;

export const CRICKET_MODE = 'cricket' as const;
export type CricketGameMode = typeof CRICKET_MODE;

export const AROUND_THE_CLOCK_MODE = 'atc' as const;
export type AroundTheClockGameMode = typeof AROUND_THE_CLOCK_MODE;

export const SHANGHAI_MODE = 'shanghai' as const;
export type ShanghaiGameMode = typeof SHANGHAI_MODE;

export const KILLER_MODE = 'killer' as const;
export type KillerGameMode = typeof KILLER_MODE;

export const HALVE_IT_MODE = 'halveit' as const;
export type HalveItGameMode = typeof HALVE_IT_MODE;

export type GameMode =
  | X01GameMode
  | CricketGameMode
  | AroundTheClockGameMode
  | ShanghaiGameMode
  | KillerGameMode
  | HalveItGameMode;

export const DEFAULT_X01_MODE: X01GameMode = 501;

export const CRICKET_TARGETS = [20, 19, 18, 17, 16, 15, 25] as const;

export const MAX_THROWS_PER_TURN = 3;
export const MAX_UNDO_HISTORY = 150;

/**
 * 3-dart visit totals between 0 and 180 that are mathematically impossible
 * with standard dartboard segments (1-20 S/D/T, 25, 50).
 */
export const IMPOSSIBLE_3_DART_SCORES: ReadonlySet<number> = new Set([
  163, 166, 169, 172, 173, 175, 176, 178, 179,
]);

/**
 * Remaining scores <= 170 that cannot be checked out in 3 darts with Double-Out.
 */
export const BOGEY_DOUBLE_OUT_SCORES: ReadonlySet<number> = new Set([
  159, 162, 163, 165, 166, 168, 169,
]);

export const QUICK_VISIT_SCORES = [26, 41, 45, 60, 81, 85, 100, 140, 180] as const;

export const LEG_OPTIONS = [
  { label: 'Single Leg', legsToWin: 1 },
  { label: 'Best of 3', legsToWin: 2 },
  { label: 'Best of 5', legsToWin: 3 },
  { label: 'Best of 7', legsToWin: 4 },
] as const;

export const SET_OPTIONS = [2, 3, 4, 5] as const;

export const SET_LEG_OPTIONS = [
  { label: 'Best of 3', legsToWin: 2 },
  { label: 'Best of 5', legsToWin: 3 },
] as const;

export const PLAYER_ACCENT_COLORS = [
  '#1f8a4c', // dartboard green
  '#c83232', // dartboard red
  '#d4a359', // brass gold
  '#64748b', // steel slate
] as const;
