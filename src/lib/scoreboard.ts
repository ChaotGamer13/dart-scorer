import { AroundTheClockVariant, CricketConfig, DartThrow, ShanghaiRange, X01Config } from '../types';
import {
  X01EngineState,
  X01Event,
  getInModeLabel,
  getOutModeLabel,
  getPlayerStartingScore,
  hasX01Handicap,
  isValidX01StartingScore,
  isX01TeamMode,
  resolveTeamNames,
} from './x01Engine';
import { CricketEngineState, isCricketTeamMode } from './cricketEngine';
import {
  HALVE_IT_TARGETS,
  HalveItEngineState,
  HalveItStatus,
  HalveItWinReason,
  getHalveItCurrentTarget,
} from './halveItEngine';
import { KillerEngineState, KillerStatus } from './killerEngine';
import {
  ShanghaiEngineState,
  ShanghaiStatus,
  ShanghaiWinReason,
  getShanghaiCurrentTarget,
  getShanghaiTargets,
} from './shanghaiEngine';
import {
  ATC_BULL_INDEX,
  ATC_TARGETS,
  AtcEngineState,
  getAtcHitRate,
  getAtcTargetLabel,
} from './aroundTheClockEngine';
import {
  BOBS27_TARGETS,
  Bobs27EngineState,
  Bobs27Status,
  getBobs27DoubleValue,
  getBobs27Summary,
  getBobs27TargetLabel,
} from './bobs27Engine';
import {
  CheckoutTrainerAttemptStatus,
  CheckoutTrainerState,
  TrainerOutMode,
} from './checkoutTrainerEngine';
import {
  JDC_TOTAL_DARTS,
  JdcEngineState,
  JdcGrade,
  JdcPhase,
  JdcStatus,
  getJdcCurrentTarget,
  getJdcGrade,
} from './jdcChallengeEngine';
import {
  CUSTOM_SEGMENT_MAX_DARTS,
  CUSTOM_SEGMENT_MIN_DARTS,
  CustomSegmentEngineState,
  CustomSegmentOutcome,
  CustomSegmentStatus,
  formatCustomSegmentLabel,
  getCustomSegmentSummary,
} from './customSegmentEngine';
import {
  TournamentDiscipline,
  TournamentSeedingMode,
  TournamentState,
  formatTournamentDistanceLabel,
  getMatchRoundLabelKey,
  getMatchStatus,
  getRoundLabelKey,
  getTournamentMatchDistance,
  getTournamentPodium,
} from './tournamentEngine';
import {
  LeagueState,
  getLeagueStandings,
  getLeagueTotalRounds,
  isLeagueCompleted,
} from './leagueEngine';
import { CRICKET_TARGETS } from './constants';
import { PlayerAvatarIcon } from './playerProfileMeta';

export interface ScoreboardX01Player {
  id: number;
  name: string;
  nickname?: string;
  avatarIcon?: PlayerAvatarIcon;
  accentColor?: string;
  isBot?: boolean;
  teamIndex?: 0 | 1;
  startingScore?: number;
  score: number;
  legsWon: number;
  setsWon: number;
  matchAverage: number;
  legDartsThrown: number;
  lastVisitDisplay: string[];
}

export interface ScoreboardX01TournamentContext {
  tournamentName: string;
  roundLabel: string;
  distanceLabel?: string;
}

export interface ScoreboardX01State {
  mode: 'x01';
  setNumber: number;
  maxSets: number;
  setsToWin: number;
  legNumber: number;
  maxLegs: number;
  legsToWin: number;
  startMode: number;
  isHandicap?: boolean;
  teamMode?: boolean;
  teamNames?: [string, string];
  outLabel: string;
  inLabel: string;
  currentPlayerIndex: number;
  currentThrows: string[];
  turnScore: number;
  checkoutSuggestion: string;
  lastEvent: X01Event | null;
  players: ScoreboardX01Player[];
  tournamentContext?: ScoreboardX01TournamentContext;
}

export interface ScoreboardCricketPlayer {
  id: number;
  name: string;
  nickname?: string;
  avatarIcon?: PlayerAvatarIcon;
  accentColor?: string;
  isBot?: boolean;
  teamIndex?: 0 | 1;
  score: number;
  mpr: number;
  marks: Record<number, number>;
}

export interface ScoreboardCricketState {
  mode: 'cricket';
  variantLabel: string;
  teamMode?: boolean;
  teamNames?: [string, string];
  currentPlayerIndex: number;
  currentThrows: string[];
  winnerName: string | null;
  players: ScoreboardCricketPlayer[];
  tournamentContext?: ScoreboardX01TournamentContext;
}

export interface ScoreboardBobs27State {
  mode: 'bobs27';
  status: Bobs27Status;
  score: number;
  roundNumber: number;
  totalRounds: number;
  targetLabel: string;
  doubleValue: number;
  currentThrows: string[];
  hitsThisRound: number;
  lastDelta: number | null;
  totalHits: number;
  hitRate: number;
  continueBelowZero: boolean;
}

export interface ScoreboardAtcPlayer {
  id: number;
  name: string;
  targetIndex: number;
  targetLabel: string;
  finished: boolean;
  dartsThrown: number;
  hitRate: number;
  lastVisitDisplay: string[];
}

export interface ScoreboardAtcState {
  mode: 'atc';
  variant: AroundTheClockVariant;
  fastTrack: boolean;
  currentPlayerIndex: number;
  currentThrows: string[];
  winnerName: string | null;
  players: ScoreboardAtcPlayer[];
}

export interface ScoreboardShanghaiPlayer {
  id: number;
  name: string;
  score: number;
  lastVisitDisplay: string[];
}

export interface ScoreboardShanghaiState {
  mode: 'shanghai';
  status: ShanghaiStatus;
  range: ShanghaiRange;
  roundNumber: number;
  totalRounds: number;
  currentTarget: number;
  currentPlayerIndex: number;
  currentThrows: string[];
  winnerName: string | null;
  winReason: ShanghaiWinReason;
  players: ScoreboardShanghaiPlayer[];
}

export interface ScoreboardKillerPlayer {
  id: number;
  name: string;
  number: number;
  lives: number;
  isKiller: boolean;
  eliminated: boolean;
}

export interface ScoreboardKillerState {
  mode: 'killer';
  status: KillerStatus;
  maxLives: 3 | 5;
  currentPlayerIndex: number;
  currentThrows: string[];
  winnerName: string | null;
  players: ScoreboardKillerPlayer[];
}

export interface ScoreboardHalveItPlayer {
  id: number;
  name: string;
  score: number;
  lastHalved: boolean;
  lastVisitDisplay: string[];
}

export interface ScoreboardHalveItState {
  mode: 'halveit';
  status: HalveItStatus;
  roundNumber: number;
  totalRounds: number;
  targetLabel: string;
  currentPlayerIndex: number;
  currentThrows: string[];
  winnerName: string | null;
  winReason: HalveItWinReason;
  players: ScoreboardHalveItPlayer[];
}

export interface ScoreboardCheckoutTrainerState {
  mode: 'checkout_trainer';
  status: CheckoutTrainerAttemptStatus;
  targetScore: number;
  remainingScore: number;
  outMode: TrainerOutMode;
  dartsAllowed: 3 | 6;
  currentThrows: string[];
  hintText: string;
  attempts: number;
  hits: number;
  currentStreak: number;
  bestStreak: number;
}

export interface ScoreboardJdcState {
  mode: 'jdc';
  status: JdcStatus;
  phase: JdcPhase;
  targetLabel: string;
  totalDartsThrown: number;
  totalDarts: number;
  phase1Score: number;
  phase2Score: number;
  phase3Score: number;
  totalScore: number;
  grade: JdcGrade;
  currentThrows: string[];
  lastShanghai: boolean;
}

export interface ScoreboardCustomSegmentState {
  mode: 'custom_segment';
  status: CustomSegmentStatus;
  targetLabel: string;
  dartLimit: number;
  dartsThrown: number;
  dartsRemaining: number;
  hits: number;
  neighbors: number;
  misses: number;
  totalScore: number;
  hitRate: number;
  countNeighborSingles: boolean;
  lastOutcome: CustomSegmentOutcome | null;
  currentThrows: string[];
}

export interface ScoreboardTournamentMatchSummary {
  id: string;
  player1Name: string | null;
  player2Name: string | null;
  player1Seed?: number;
  player2Seed?: number;
  winnerName: string | null;
  isBye: boolean;
  isThirdPlace?: boolean;
  scoreLabel?: string;
  distanceLabel?: string;
}

export interface ScoreboardTournamentRoundSummary {
  roundLabelKey: string;
  matches: ScoreboardTournamentMatchSummary[];
}

export interface ScoreboardTournamentPodium {
  firstName: string | null;
  secondName: string | null;
  thirdName: string | null;
}

export interface ScoreboardNextUpMatch {
  id: string;
  roundLabelKey: string;
  player1Name: string;
  player2Name: string;
  player1Seed?: number;
  player2Seed?: number;
  roundNumber?: number;
  isReturnLeg?: boolean;
  distanceLabel?: string;
}

export interface ScoreboardTournamentState {
  mode: 'tournament';
  name: string;
  bracketSize: 4 | 8 | 16;
  completed?: boolean;
  championName: string | null;
  discipline?: TournamentDiscipline;
  teamMode?: boolean;
  seedingMode?: TournamentSeedingMode;
  formatLabel?: string;
  finalFormatLabel?: string;
  thirdPlaceMatch?: ScoreboardTournamentMatchSummary | null;
  nextUp?: ScoreboardNextUpMatch | null;
  podium?: ScoreboardTournamentPodium;
  rounds: ScoreboardTournamentRoundSummary[];
}

export interface ScoreboardLeagueStandingRow {
  rank: number;
  name: string;
  played: number;
  wins: number;
  losses: number;
  setsWon?: number;
  setsLost?: number;
  setDiff?: number;
  legsWon: number;
  legsLost: number;
  legDiff: number;
  points: number;
  average?: number;
}

export interface ScoreboardLeagueState {
  mode: 'league';
  name: string;
  completed: boolean;
  discipline?: TournamentDiscipline;
  formatLabel?: string;
  doubleRoundRobin?: boolean;
  totalRounds?: number;
  currentRoundNumber?: number;
  isReturnLeg?: boolean;
  nextUp?: ScoreboardNextUpMatch | null;
  standings: ScoreboardLeagueStandingRow[];
}

export interface ScoreboardIdleState {
  mode: 'idle';
}

export type ScoreboardStatePayload =
  | ScoreboardIdleState
  | ScoreboardX01State
  | ScoreboardCricketState
  | ScoreboardCheckoutTrainerState
  | ScoreboardBobs27State
  | ScoreboardAtcState
  | ScoreboardJdcState
  | ScoreboardCustomSegmentState
  | ScoreboardTournamentState
  | ScoreboardLeagueState
  | ScoreboardShanghaiState
  | ScoreboardKillerState
  | ScoreboardHalveItState;

export function buildX01ScoreboardState(
  engine: X01EngineState,
  config: X01Config,
  remainingScore: number,
  checkoutSuggestion: string,
  tournamentContext?: ScoreboardX01TournamentContext
): ScoreboardX01State {
  const active = engine.players[engine.currentPlayerIndex];
  const turnScore = engine.currentThrows.reduce((sum, t) => sum + t.points, 0);

  const setsToWin = config.setsToWin && config.setsToWin > 1 ? config.setsToWin : 1;
  const isHandicap = hasX01Handicap(engine.players, config.mode);
  const teamMode = isX01TeamMode(config, engine.players.length);
  const teamNames = teamMode ? resolveTeamNames(config.teamNames) : undefined;

  return {
    mode: 'x01',
    setNumber: engine.currentSetNumber ?? 1,
    maxSets: setsToWin * 2 - 1,
    setsToWin,
    legNumber: engine.currentLegNumber,
    maxLegs: config.legsToWin * 2 - 1,
    legsToWin: config.legsToWin,
    startMode: config.mode,
    isHandicap,
    ...(teamMode ? { teamMode: true, teamNames } : {}),
    outLabel: getOutModeLabel(config.outMode),
    inLabel: getInModeLabel(config.inMode),
    currentPlayerIndex: engine.currentPlayerIndex,
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    turnScore,
    checkoutSuggestion,
    lastEvent: engine.lastEvent ? { ...engine.lastEvent } : null,
    players: engine.players.map((p, idx) => {
      const isCurrent = idx === engine.currentPlayerIndex;
      const liveDarts = p.matchDartsThrown + (isCurrent ? engine.currentThrows.length : 0);
      const livePoints = p.matchPointsScored + (isCurrent ? turnScore : 0);
      return {
        id: p.id,
        name: p.name,
        ...(p.nickname ? { nickname: p.nickname } : {}),
        ...(p.avatarIcon ? { avatarIcon: p.avatarIcon } : {}),
        ...(p.accentColor ? { accentColor: p.accentColor } : {}),
        isBot: p.isBot,
        ...(p.teamIndex !== undefined ? { teamIndex: p.teamIndex } : {}),
        startingScore: getPlayerStartingScore(p, config.mode),
        score: active && p.id === active.id ? remainingScore : p.score,
        legsWon: p.legsWon,
        setsWon: p.setsWon ?? 0,
        matchAverage: liveDarts > 0 ? Number(((livePoints / liveDarts) * 3).toFixed(1)) : 0,
        legDartsThrown: p.legDartsThrown + (isCurrent ? engine.currentThrows.length : 0),
        lastVisitDisplay: p.lastVisitDisplay.slice(0, 4),
      };
    }),
    ...(tournamentContext ? { tournamentContext } : {}),
  };
}

export function buildCricketScoreboardState(
  engine: CricketEngineState,
  config: CricketConfig,
  tournamentContext?: ScoreboardX01TournamentContext
): ScoreboardCricketState {
  const winner =
    engine.winnerId !== null ? engine.players.find((p) => p.id === engine.winnerId) ?? null : null;

  const teamMode = isCricketTeamMode(config, engine.players.length);
  const teamNames = teamMode ? resolveTeamNames(config.teamNames) : undefined;

  return {
    mode: 'cricket',
    variantLabel: config.variant === 'cutthroat' ? 'Cut-Throat' : 'Standard',
    ...(teamMode ? { teamMode: true, teamNames } : {}),
    currentPlayerIndex: engine.currentPlayerIndex,
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    winnerName: winner ? (teamMode && winner.teamName ? winner.teamName : winner.name) : null,
    players: engine.players.map((p) => {
      const marks: Record<number, number> = {};
      for (const target of CRICKET_TARGETS) {
        marks[target] = p.marks[target] ?? 0;
      }
      return {
        id: p.id,
        name: p.name,
        ...(p.nickname ? { nickname: p.nickname } : {}),
        ...(p.avatarIcon ? { avatarIcon: p.avatarIcon } : {}),
        ...(p.accentColor ? { accentColor: p.accentColor } : {}),
        isBot: p.isBot,
        ...(p.teamIndex !== undefined ? { teamIndex: p.teamIndex } : {}),
        score: p.score,
        mpr: p.dartsThrown > 0 ? Number(((p.totalMarks / p.dartsThrown) * 3).toFixed(2)) : 0,
        marks,
      };
    }),
    ...(tournamentContext ? { tournamentContext } : {}),
  };
}

export function buildCheckoutTrainerScoreboardState(
  engine: CheckoutTrainerState,
  hintText: string
): ScoreboardCheckoutTrainerState {
  return {
    mode: 'checkout_trainer',
    status: engine.status,
    targetScore: engine.targetScore,
    remainingScore: engine.remainingScore,
    outMode: engine.config.outMode,
    dartsAllowed: engine.config.dartsAllowed,
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    hintText,
    attempts: engine.attempts,
    hits: engine.hits,
    currentStreak: engine.currentStreak,
    bestStreak: engine.bestStreak,
  };
}

export function buildJdcScoreboardState(engine: JdcEngineState): ScoreboardJdcState {
  const current = getJdcCurrentTarget(engine);
  return {
    mode: 'jdc',
    status: engine.status,
    phase: engine.phase,
    targetLabel: current ? current.label : '—',
    totalDartsThrown: engine.totalDartsThrown,
    totalDarts: JDC_TOTAL_DARTS,
    phase1Score: engine.phase1Score,
    phase2Score: engine.phase2Score,
    phase3Score: engine.phase3Score,
    totalScore: engine.totalScore,
    grade: getJdcGrade(engine.totalScore),
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    lastShanghai: engine.lastShanghai,
  };
}

export function getNextTournamentMatchForBroadcast(
  state: TournamentState
): ScoreboardNextUpMatch | null {
  const toNextUp = (
    match: TournamentState['rounds'][number]['matches'][number]
  ): ScoreboardNextUpMatch | null => {
    if (!match.player1 || !match.player2) return null;
    const distance = getTournamentMatchDistance(state, match);
    const distanceLabel =
      state.config.discipline === 'cricket'
        ? state.config.cricketVariant === 'cutthroat'
          ? 'Cut-Throat'
          : 'Standard'
        : formatTournamentDistanceLabel(distance.legsToWin, distance.setsToWin);
    return {
      id: match.id.slice(0, 20),
      roundLabelKey: getMatchRoundLabelKey(state, match),
      player1Name: match.player1.name.slice(0, 30),
      player2Name: match.player2.name.slice(0, 30),
      ...(match.player1.seed ? { player1Seed: match.player1.seed } : {}),
      ...(match.player2.seed ? { player2Seed: match.player2.seed } : {}),
      distanceLabel: distanceLabel.slice(0, 36),
    };
  };

  // 1. All rounds before the Final (R16 -> QF -> SF)
  for (let r = 0; r < state.rounds.length - 1; r++) {
    const ready = state.rounds[r].matches.find((m) => getMatchStatus(m) === 'ready');
    if (ready) return toNextUp(ready);
  }

  // 2. 3rd Place Match before the Grand Final
  if (state.thirdPlaceMatch && getMatchStatus(state.thirdPlaceMatch) === 'ready') {
    return toNextUp(state.thirdPlaceMatch);
  }

  // 3. Grand Final
  const finalRound = state.rounds[state.rounds.length - 1];
  const readyFinal = finalRound?.matches.find((m) => getMatchStatus(m) === 'ready');
  if (readyFinal) return toNextUp(readyFinal);

  return null;
}

export function getNextLeagueMatchForBroadcast(
  state: LeagueState
): ScoreboardNextUpMatch | null {
  const nextOpen = [...state.matches]
    .filter((m) => m.winnerId === null && m.player1.id !== m.player2.id)
    .sort((a, b) => a.roundNumber - b.roundNumber)[0];

  if (!nextOpen) return null;

  const distanceLabel =
    state.config.discipline === 'cricket'
      ? state.config.cricketVariant === 'cutthroat'
        ? 'Cut-Throat'
        : 'Standard'
      : formatTournamentDistanceLabel(state.config.legsToWin, state.config.setsToWin ?? 1);

  return {
    id: nextOpen.id.slice(0, 20),
    roundLabelKey: 'league.round',
    player1Name: nextOpen.player1.name.slice(0, 30),
    player2Name: nextOpen.player2.name.slice(0, 30),
    roundNumber: nextOpen.roundNumber,
    isReturnLeg: nextOpen.isReturnLeg,
    distanceLabel: distanceLabel.slice(0, 36),
  };
}

export function buildLeagueScoreboardState(state: LeagueState): ScoreboardLeagueState {
  const standings = getLeagueStandings(state);
  const discipline: TournamentDiscipline = state.config.discipline === 'cricket' ? 'cricket' : 'x01';
  const formatLabel =
    discipline === 'cricket'
      ? `Cricket · ${state.config.cricketVariant === 'cutthroat' ? 'Cut-Throat' : 'Standard'}`
      : `${state.config.mode} · ${formatTournamentDistanceLabel(
          state.config.legsToWin,
          state.config.setsToWin ?? 1
        )}`;
  const useSets = Boolean(state.config.setsToWin && state.config.setsToWin > 1);
  const nextUp = getNextLeagueMatchForBroadcast(state);

  return {
    mode: 'league',
    name: state.name.slice(0, 40),
    completed: isLeagueCompleted(state),
    discipline,
    formatLabel: formatLabel.slice(0, 48),
    doubleRoundRobin: state.config.doubleRoundRobin,
    totalRounds: getLeagueTotalRounds(state),
    ...(nextUp
      ? {
          currentRoundNumber: nextUp.roundNumber,
          isReturnLeg: nextUp.isReturnLeg,
        }
      : {}),
    nextUp,
    standings: standings.map((row) => ({
      rank: row.rank,
      name: row.player.name.slice(0, 30),
      played: row.played,
      wins: row.wins,
      losses: row.losses,
      ...(useSets
        ? { setsWon: row.setsWon, setsLost: row.setsLost, setDiff: row.setDiff }
        : {}),
      legsWon: row.legsWon,
      legsLost: row.legsLost,
      legDiff: row.legDiff,
      points: row.points,
      ...(row.average > 0 ? { average: row.average } : {}),
    })),
  };
}

export function buildTournamentScoreboardState(
  state: TournamentState
): ScoreboardTournamentState {
  const champion =
    state.championId !== null
      ? state.participants.find((p) => p.id === state.championId)?.name ?? null
      : null;

  const discipline: TournamentDiscipline = state.config.discipline === 'cricket' ? 'cricket' : 'x01';
  const formatLabel =
    discipline === 'cricket'
      ? `Cricket · ${state.config.cricketVariant === 'cutthroat' ? 'Cut-Throat' : 'Standard'}`
      : `${state.config.mode} · ${formatTournamentDistanceLabel(
          state.config.legsToWin,
          state.config.setsToWin ?? 1
        )}`;
  const finalFormatLabel =
    discipline === 'x01' && state.config.useCustomFinalDistance
      ? formatTournamentDistanceLabel(
          state.config.finalLegsToWin ?? state.config.legsToWin,
          state.config.finalSetsToWin ?? state.config.setsToWin ?? 1
        )
      : undefined;

  const mapMatch = (m: TournamentState['rounds'][number]['matches'][number]): ScoreboardTournamentMatchSummary => {
    const winnerName =
      m.winnerId !== null
        ? m.player1?.id === m.winnerId
          ? m.player1.name
          : m.player2?.id === m.winnerId
            ? m.player2.name
            : null
        : null;
    return {
      id: m.id,
      player1Name: m.player1 ? m.player1.name.slice(0, 30) : null,
      player2Name: m.player2 ? m.player2.name.slice(0, 30) : null,
      ...(m.player1?.seed ? { player1Seed: m.player1.seed } : {}),
      ...(m.player2?.seed ? { player2Seed: m.player2.seed } : {}),
      winnerName: winnerName ? winnerName.slice(0, 30) : null,
      isBye: m.isBye,
      ...(m.isThirdPlace ? { isThirdPlace: true } : {}),
      ...(m.scoreLabel ? { scoreLabel: m.scoreLabel.slice(0, 16) } : {}),
    };
  };

  const podium = getTournamentPodium(state);
  const nextUp = getNextTournamentMatchForBroadcast(state);
  const completed =
    state.championId !== null &&
    (!state.thirdPlaceMatch || state.thirdPlaceMatch.winnerId !== null);

  return {
    mode: 'tournament',
    name: state.name.slice(0, 40),
    bracketSize: state.bracketSize,
    completed,
    championName: champion,
    discipline,
    ...(state.config.teamMode ? { teamMode: true } : {}),
    ...(state.config.seedingMode ? { seedingMode: state.config.seedingMode } : {}),
    formatLabel: formatLabel.slice(0, 48),
    ...(finalFormatLabel ? { finalFormatLabel: finalFormatLabel.slice(0, 48) } : {}),
    ...(state.thirdPlaceMatch ? { thirdPlaceMatch: mapMatch(state.thirdPlaceMatch) } : {}),
    nextUp,
    podium: {
      firstName: podium.first ? podium.first.name.slice(0, 30) : null,
      secondName: podium.second ? podium.second.name.slice(0, 30) : null,
      thirdName: podium.third ? podium.third.name.slice(0, 30) : null,
    },
    rounds: state.rounds.map((r) => ({
      roundLabelKey: getRoundLabelKey(r.index, state.rounds.length),
      matches: r.matches.map(mapMatch),
    })),
  };
}

export function buildCustomSegmentScoreboardState(
  engine: CustomSegmentEngineState
): ScoreboardCustomSegmentState {
  const summary = getCustomSegmentSummary(engine);
  return {
    mode: 'custom_segment',
    status: engine.status,
    targetLabel: formatCustomSegmentLabel(engine.config.target),
    dartLimit: engine.config.dartLimit,
    dartsThrown: summary.dartsThrown,
    dartsRemaining: summary.dartsRemaining,
    hits: summary.hits,
    neighbors: summary.neighbors,
    misses: summary.misses,
    totalScore: summary.totalScore,
    hitRate: Number(summary.hitRate.toFixed(1)),
    countNeighborSingles: engine.config.countNeighborSingles,
    lastOutcome: engine.lastOutcome,
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
  };
}

export function buildBobs27ScoreboardState(engine: Bobs27EngineState): ScoreboardBobs27State {
  const target = BOBS27_TARGETS[engine.roundIndex] ?? 25;
  const summary = getBobs27Summary(engine);
  const lastRound = engine.rounds.length > 0 ? engine.rounds[engine.rounds.length - 1] : null;
  const hitsThisRound = engine.currentThrows.filter(
    (t) => t.value === target && t.multiplier === 'D'
  ).length;

  return {
    mode: 'bobs27',
    status: engine.status,
    score: engine.score,
    roundNumber: engine.roundIndex + 1,
    totalRounds: BOBS27_TARGETS.length,
    targetLabel: getBobs27TargetLabel(target),
    doubleValue: getBobs27DoubleValue(target),
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    hitsThisRound,
    lastDelta: lastRound ? lastRound.delta : null,
    totalHits: engine.totalHits,
    hitRate: Number(summary.hitRate.toFixed(1)),
    continueBelowZero: engine.config.continueBelowZero,
  };
}

export function buildAtcScoreboardState(engine: AtcEngineState): ScoreboardAtcState {
  const winner =
    engine.winnerId !== null ? engine.players.find((p) => p.id === engine.winnerId) ?? null : null;

  return {
    mode: 'atc',
    variant: engine.config.variant,
    fastTrack: engine.config.fastTrack,
    currentPlayerIndex: engine.currentPlayerIndex,
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    winnerName: winner ? winner.name : null,
    players: engine.players.map((p) => ({
      id: p.id,
      name: p.name,
      targetIndex: p.targetIndex,
      targetLabel: p.finished ? 'DONE' : getAtcTargetLabel(ATC_TARGETS[p.targetIndex] ?? 25),
      finished: p.finished,
      dartsThrown: p.dartsThrown,
      hitRate: Number(getAtcHitRate(p).toFixed(1)),
      lastVisitDisplay: p.lastVisitDisplay.slice(0, 3),
    })),
  };
}

export function buildShanghaiScoreboardState(
  engine: ShanghaiEngineState
): ScoreboardShanghaiState {
  const targets = getShanghaiTargets(engine.config.range);
  const winner =
    engine.winnerId !== null ? engine.players.find((p) => p.id === engine.winnerId) ?? null : null;

  return {
    mode: 'shanghai',
    status: engine.status,
    range: engine.config.range,
    roundNumber: engine.roundIndex + 1,
    totalRounds: targets.length,
    currentTarget: getShanghaiCurrentTarget(engine),
    currentPlayerIndex: engine.currentPlayerIndex,
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    winnerName: winner ? winner.name : null,
    winReason: engine.winReason,
    players: engine.players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      lastVisitDisplay: p.lastVisitDisplay.slice(0, 3),
    })),
  };
}

export function buildKillerScoreboardState(engine: KillerEngineState): ScoreboardKillerState {
  const winner =
    engine.winnerId !== null ? engine.players.find((p) => p.id === engine.winnerId) ?? null : null;

  return {
    mode: 'killer',
    status: engine.status,
    maxLives: engine.config.maxLives,
    currentPlayerIndex: engine.currentPlayerIndex,
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    winnerName: winner ? winner.name : null,
    players: engine.players.map((p) => ({
      id: p.id,
      name: p.name,
      number: p.number,
      lives: p.lives,
      isKiller: p.isKiller,
      eliminated: p.eliminated,
    })),
  };
}

export function buildHalveItScoreboardState(
  engine: HalveItEngineState
): ScoreboardHalveItState {
  const target = getHalveItCurrentTarget(engine);
  const winner =
    engine.winnerId !== null ? engine.players.find((p) => p.id === engine.winnerId) ?? null : null;

  return {
    mode: 'halveit',
    status: engine.status,
    roundNumber: engine.roundIndex + 1,
    totalRounds: HALVE_IT_TARGETS.length,
    targetLabel: target.label,
    currentPlayerIndex: engine.currentPlayerIndex,
    currentThrows: engine.currentThrows.map((t: DartThrow) => t.display),
    winnerName: winner ? winner.name : null,
    winReason: engine.winReason,
    players: engine.players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      lastHalved: p.lastHalved,
      lastVisitDisplay: p.lastVisitDisplay.slice(0, 4),
    })),
  };
}

function validateNextUpMatch(raw: unknown): ScoreboardNextUpMatch | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (
    typeof obj.id !== 'string' ||
    typeof obj.roundLabelKey !== 'string' ||
    typeof obj.player1Name !== 'string' ||
    typeof obj.player2Name !== 'string'
  ) {
    return null;
  }
  return {
    id: obj.id.slice(0, 20),
    roundLabelKey: obj.roundLabelKey.slice(0, 30),
    player1Name: obj.player1Name.slice(0, 30),
    player2Name: obj.player2Name.slice(0, 30),
    ...(typeof obj.player1Seed === 'number' && Number.isFinite(obj.player1Seed) && obj.player1Seed >= 1
      ? { player1Seed: Math.round(obj.player1Seed) }
      : {}),
    ...(typeof obj.player2Seed === 'number' && Number.isFinite(obj.player2Seed) && obj.player2Seed >= 1
      ? { player2Seed: Math.round(obj.player2Seed) }
      : {}),
    ...(typeof obj.roundNumber === 'number' && Number.isFinite(obj.roundNumber) && obj.roundNumber >= 1
      ? { roundNumber: Math.round(obj.roundNumber) }
      : {}),
    ...(typeof obj.isReturnLeg === 'boolean' ? { isReturnLeg: obj.isReturnLeg } : {}),
    ...(typeof obj.distanceLabel === 'string' ? { distanceLabel: obj.distanceLabel.slice(0, 36) } : {}),
  };
}

export function validateScoreboardState(raw: unknown): ScoreboardStatePayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (obj.mode === 'idle') {
    return { mode: 'idle' };
  }

  if (obj.mode === 'x01') {
    if (!Array.isArray(obj.players) || obj.players.length === 0) return null;
    if (
      typeof obj.currentPlayerIndex !== 'number' ||
      !Number.isInteger(obj.currentPlayerIndex) ||
      obj.currentPlayerIndex < 0 ||
      obj.currentPlayerIndex >= obj.players.length
    ) {
      return null;
    }
    if (!Array.isArray(obj.currentThrows)) return null;

    const players: ScoreboardX01Player[] = [];
    for (const entry of obj.players.slice(0, 8)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const p = entry as Record<string, unknown>;
      if (
        typeof p.id !== 'number' ||
        typeof p.name !== 'string' ||
        typeof p.score !== 'number' ||
        typeof p.legsWon !== 'number'
      ) {
        return null;
      }
      players.push({
        id: p.id,
        name: p.name.slice(0, 50),
        isBot: typeof p.isBot === 'boolean' ? p.isBot : undefined,
        ...(p.teamIndex === 0 || p.teamIndex === 1 ? { teamIndex: p.teamIndex } : {}),
        ...(isValidX01StartingScore(p.startingScore) ? { startingScore: p.startingScore } : {}),
        score: p.score,
        legsWon: p.legsWon,
        setsWon:
          typeof p.setsWon === 'number' && Number.isFinite(p.setsWon)
            ? Math.max(0, Math.round(p.setsWon))
            : 0,
        matchAverage: typeof p.matchAverage === 'number' && Number.isFinite(p.matchAverage) ? p.matchAverage : 0,
        legDartsThrown:
          typeof p.legDartsThrown === 'number' && Number.isFinite(p.legDartsThrown)
            ? p.legDartsThrown
            : 0,
        lastVisitDisplay: Array.isArray(p.lastVisitDisplay)
          ? p.lastVisitDisplay.filter((v): v is string => typeof v === 'string').slice(0, 4)
          : [],
      });
    }

    return {
      mode: 'x01',
      setNumber:
        typeof obj.setNumber === 'number' && Number.isFinite(obj.setNumber) && obj.setNumber >= 1
          ? Math.round(obj.setNumber)
          : 1,
      maxSets:
        typeof obj.maxSets === 'number' && Number.isFinite(obj.maxSets) && obj.maxSets >= 1
          ? Math.round(obj.maxSets)
          : 1,
      setsToWin:
        typeof obj.setsToWin === 'number' && Number.isFinite(obj.setsToWin) && obj.setsToWin >= 1
          ? Math.round(obj.setsToWin)
          : 1,
      legNumber: typeof obj.legNumber === 'number' ? obj.legNumber : 1,
      maxLegs: typeof obj.maxLegs === 'number' ? obj.maxLegs : 1,
      legsToWin: typeof obj.legsToWin === 'number' ? obj.legsToWin : 1,
      startMode: typeof obj.startMode === 'number' ? obj.startMode : 501,
      isHandicap:
        typeof obj.isHandicap === 'boolean'
          ? obj.isHandicap
          : players.some(
              (p) =>
                p.startingScore !== undefined &&
                p.startingScore !== (typeof obj.startMode === 'number' ? obj.startMode : 501)
            ),
      ...(obj.teamMode === true &&
      players.length === 4 &&
      Array.isArray(obj.teamNames) &&
      obj.teamNames.length === 2
        ? {
            teamMode: true,
            teamNames: [
              String(obj.teamNames[0] ?? 'Team A').slice(0, 30),
              String(obj.teamNames[1] ?? 'Team B').slice(0, 30),
            ] as [string, string],
          }
        : {}),
      outLabel: typeof obj.outLabel === 'string' ? obj.outLabel.slice(0, 30) : 'Double-Out',
      inLabel: typeof obj.inLabel === 'string' ? obj.inLabel.slice(0, 30) : 'Straight-In',
      currentPlayerIndex: obj.currentPlayerIndex,
      currentThrows: obj.currentThrows
        .filter((t): t is string => typeof t === 'string')
        .slice(0, 3),
      turnScore: typeof obj.turnScore === 'number' && Number.isFinite(obj.turnScore) ? obj.turnScore : 0,
      checkoutSuggestion:
        typeof obj.checkoutSuggestion === 'string' ? obj.checkoutSuggestion.slice(0, 40) : '',
      lastEvent:
        obj.lastEvent && typeof obj.lastEvent === 'object' ? (obj.lastEvent as X01Event) : null,
      players,
      ...(obj.tournamentContext &&
      typeof obj.tournamentContext === 'object' &&
      !Array.isArray(obj.tournamentContext)
        ? {
            tournamentContext: {
              tournamentName:
                typeof (obj.tournamentContext as Record<string, unknown>).tournamentName === 'string'
                  ? ((obj.tournamentContext as Record<string, unknown>).tournamentName as string).slice(0, 40)
                  : '',
              roundLabel:
                typeof (obj.tournamentContext as Record<string, unknown>).roundLabel === 'string'
                  ? ((obj.tournamentContext as Record<string, unknown>).roundLabel as string).slice(0, 30)
                  : '',
              ...(typeof (obj.tournamentContext as Record<string, unknown>).distanceLabel === 'string'
                ? {
                    distanceLabel: (
                      (obj.tournamentContext as Record<string, unknown>).distanceLabel as string
                    ).slice(0, 36),
                  }
                : {}),
            },
          }
        : {}),
    };
  }

  if (obj.mode === 'cricket') {
    if (!Array.isArray(obj.players) || obj.players.length === 0) return null;
    if (
      typeof obj.currentPlayerIndex !== 'number' ||
      !Number.isInteger(obj.currentPlayerIndex) ||
      obj.currentPlayerIndex < 0 ||
      obj.currentPlayerIndex >= obj.players.length
    ) {
      return null;
    }

    const players: ScoreboardCricketPlayer[] = [];
    for (const entry of obj.players.slice(0, 8)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const p = entry as Record<string, unknown>;
      if (typeof p.id !== 'number' || typeof p.name !== 'string' || typeof p.score !== 'number') {
        return null;
      }
      const rawMarks =
        p.marks && typeof p.marks === 'object' && !Array.isArray(p.marks)
          ? (p.marks as Record<string, unknown>)
          : {};
      const marks: Record<number, number> = {};
      for (const target of CRICKET_TARGETS) {
        const val = rawMarks[String(target)];
        marks[target] = typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.min(3, val)) : 0;
      }
      players.push({
        id: p.id,
        name: p.name.slice(0, 50),
        isBot: typeof p.isBot === 'boolean' ? p.isBot : undefined,
        ...(p.teamIndex === 0 || p.teamIndex === 1 ? { teamIndex: p.teamIndex } : {}),
        score: p.score,
        mpr: typeof p.mpr === 'number' && Number.isFinite(p.mpr) ? p.mpr : 0,
        marks,
      });
    }

    return {
      mode: 'cricket',
      variantLabel: typeof obj.variantLabel === 'string' ? obj.variantLabel.slice(0, 30) : 'Standard',
      ...(obj.teamMode === true &&
      players.length === 4 &&
      Array.isArray(obj.teamNames) &&
      obj.teamNames.length === 2
        ? {
            teamMode: true,
            teamNames: [
              String(obj.teamNames[0] ?? 'Team A').slice(0, 30),
              String(obj.teamNames[1] ?? 'Team B').slice(0, 30),
            ] as [string, string],
          }
        : {}),
      currentPlayerIndex: obj.currentPlayerIndex,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, 3)
        : [],
      winnerName: typeof obj.winnerName === 'string' ? obj.winnerName.slice(0, 50) : null,
      players,
      ...(obj.tournamentContext &&
      typeof obj.tournamentContext === 'object' &&
      !Array.isArray(obj.tournamentContext)
        ? {
            tournamentContext: {
              tournamentName:
                typeof (obj.tournamentContext as Record<string, unknown>).tournamentName === 'string'
                  ? ((obj.tournamentContext as Record<string, unknown>).tournamentName as string).slice(0, 40)
                  : '',
              roundLabel:
                typeof (obj.tournamentContext as Record<string, unknown>).roundLabel === 'string'
                  ? ((obj.tournamentContext as Record<string, unknown>).roundLabel as string).slice(0, 30)
                  : '',
              ...(typeof (obj.tournamentContext as Record<string, unknown>).distanceLabel === 'string'
                ? {
                    distanceLabel: (
                      (obj.tournamentContext as Record<string, unknown>).distanceLabel as string
                    ).slice(0, 36),
                  }
                : {}),
            },
          }
        : {}),
    };
  }

  if (obj.mode === 'checkout_trainer') {
    if (
      typeof obj.targetScore !== 'number' ||
      !Number.isFinite(obj.targetScore) ||
      typeof obj.remainingScore !== 'number' ||
      !Number.isFinite(obj.remainingScore)
    ) {
      return null;
    }
    const status: CheckoutTrainerAttemptStatus =
      obj.status === 'hit' || obj.status === 'miss' || obj.status === 'bust'
        ? obj.status
        : 'active';
    const outMode: TrainerOutMode = obj.outMode === 'master' ? 'master' : 'double';
    const dartsAllowed: 3 | 6 = obj.dartsAllowed === 6 ? 6 : 3;
    return {
      mode: 'checkout_trainer',
      status,
      targetScore: Math.max(2, Math.min(170, Math.round(obj.targetScore))),
      remainingScore: Math.max(0, Math.min(170, Math.round(obj.remainingScore))),
      outMode,
      dartsAllowed,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, dartsAllowed)
        : [],
      hintText: typeof obj.hintText === 'string' ? obj.hintText.slice(0, 40) : '',
      attempts:
        typeof obj.attempts === 'number' && Number.isFinite(obj.attempts)
          ? Math.max(0, Math.round(obj.attempts))
          : 0,
      hits:
        typeof obj.hits === 'number' && Number.isFinite(obj.hits)
          ? Math.max(0, Math.round(obj.hits))
          : 0,
      currentStreak:
        typeof obj.currentStreak === 'number' && Number.isFinite(obj.currentStreak)
          ? Math.max(0, Math.round(obj.currentStreak))
          : 0,
      bestStreak:
        typeof obj.bestStreak === 'number' && Number.isFinite(obj.bestStreak)
          ? Math.max(0, Math.round(obj.bestStreak))
          : 0,
    };
  }

  if (obj.mode === 'jdc') {
    if (typeof obj.totalScore !== 'number' || !Number.isFinite(obj.totalScore)) return null;
    const status: JdcStatus = obj.status === 'completed' ? 'completed' : 'active';
    const phase: JdcPhase = obj.phase === 2 ? 2 : obj.phase === 3 ? 3 : 1;
    const totalScore = Math.max(0, Math.min(5000, Math.round(obj.totalScore)));
    const validGrades: ReadonlySet<string> = new Set([
      'green',
      'purple',
      'yellow',
      'white',
      'red',
      'blue',
      'brown',
      'black',
    ]);
    const grade: JdcGrade =
      typeof obj.grade === 'string' && validGrades.has(obj.grade)
        ? (obj.grade as JdcGrade)
        : getJdcGrade(totalScore);
    const safeScore = (val: unknown) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
    return {
      mode: 'jdc',
      status,
      phase,
      targetLabel: typeof obj.targetLabel === 'string' ? obj.targetLabel.slice(0, 10) : '10',
      totalDartsThrown: Math.min(JDC_TOTAL_DARTS, safeScore(obj.totalDartsThrown)),
      totalDarts: JDC_TOTAL_DARTS,
      phase1Score: safeScore(obj.phase1Score),
      phase2Score: safeScore(obj.phase2Score),
      phase3Score: safeScore(obj.phase3Score),
      totalScore,
      grade,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, 3)
        : [],
      lastShanghai: typeof obj.lastShanghai === 'boolean' ? obj.lastShanghai : false,
    };
  }

  if (obj.mode === 'league') {
    if (typeof obj.name !== 'string' || !Array.isArray(obj.standings) || obj.standings.length === 0) {
      return null;
    }
    const safeInt = (val: unknown) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : 0;
    const standings: ScoreboardLeagueStandingRow[] = [];
    for (const entry of obj.standings.slice(0, 16)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const r = entry as Record<string, unknown>;
      if (typeof r.name !== 'string') return null;
      standings.push({
        rank: Math.max(1, safeInt(r.rank)),
        name: r.name.slice(0, 30),
        played: Math.max(0, safeInt(r.played)),
        wins: Math.max(0, safeInt(r.wins)),
        losses: Math.max(0, safeInt(r.losses)),
        ...(typeof r.setsWon === 'number' && Number.isFinite(r.setsWon)
          ? { setsWon: Math.max(0, safeInt(r.setsWon)) }
          : {}),
        ...(typeof r.setsLost === 'number' && Number.isFinite(r.setsLost)
          ? { setsLost: Math.max(0, safeInt(r.setsLost)) }
          : {}),
        ...(typeof r.setDiff === 'number' && Number.isFinite(r.setDiff)
          ? { setDiff: safeInt(r.setDiff) }
          : {}),
        legsWon: Math.max(0, safeInt(r.legsWon)),
        legsLost: Math.max(0, safeInt(r.legsLost)),
        legDiff: safeInt(r.legDiff),
        points: Math.max(0, safeInt(r.points)),
        ...(typeof r.average === 'number' && Number.isFinite(r.average) && r.average >= 0
          ? { average: Number(r.average.toFixed(2)) }
          : {}),
      });
    }
    return {
      mode: 'league',
      name: obj.name.slice(0, 40),
      completed: obj.completed === true,
      ...(obj.discipline === 'x01' || obj.discipline === 'cricket'
        ? { discipline: obj.discipline }
        : {}),
      ...(typeof obj.formatLabel === 'string' ? { formatLabel: obj.formatLabel.slice(0, 48) } : {}),
      ...(typeof obj.doubleRoundRobin === 'boolean'
        ? { doubleRoundRobin: obj.doubleRoundRobin }
        : {}),
      ...(typeof obj.totalRounds === 'number' && Number.isFinite(obj.totalRounds) && obj.totalRounds >= 1
        ? { totalRounds: Math.round(obj.totalRounds) }
        : {}),
      ...(typeof obj.currentRoundNumber === 'number' &&
      Number.isFinite(obj.currentRoundNumber) &&
      obj.currentRoundNumber >= 1
        ? { currentRoundNumber: Math.round(obj.currentRoundNumber) }
        : {}),
      ...(typeof obj.isReturnLeg === 'boolean' ? { isReturnLeg: obj.isReturnLeg } : {}),
      nextUp: obj.nextUp === null ? null : validateNextUpMatch(obj.nextUp),
      standings,
    };
  }

  if (obj.mode === 'tournament') {
    if (
      typeof obj.name !== 'string' ||
      (obj.bracketSize !== 4 && obj.bracketSize !== 8 && obj.bracketSize !== 16) ||
      !Array.isArray(obj.rounds) ||
      obj.rounds.length === 0
    ) {
      return null;
    }
    const validateMatch = (m: unknown): ScoreboardTournamentMatchSummary | null => {
      if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
      const mm = m as Record<string, unknown>;
      if (typeof mm.id !== 'string') return null;
      return {
        id: mm.id.slice(0, 20),
        player1Name: typeof mm.player1Name === 'string' ? mm.player1Name.slice(0, 30) : null,
        player2Name: typeof mm.player2Name === 'string' ? mm.player2Name.slice(0, 30) : null,
        ...(typeof mm.player1Seed === 'number' && Number.isFinite(mm.player1Seed) && mm.player1Seed >= 1
          ? { player1Seed: Math.round(mm.player1Seed) }
          : {}),
        ...(typeof mm.player2Seed === 'number' && Number.isFinite(mm.player2Seed) && mm.player2Seed >= 1
          ? { player2Seed: Math.round(mm.player2Seed) }
          : {}),
        winnerName: typeof mm.winnerName === 'string' ? mm.winnerName.slice(0, 30) : null,
        isBye: mm.isBye === true,
        ...(mm.isThirdPlace === true ? { isThirdPlace: true } : {}),
        ...(typeof mm.scoreLabel === 'string' ? { scoreLabel: mm.scoreLabel.slice(0, 16) } : {}),
        ...(typeof mm.distanceLabel === 'string'
          ? { distanceLabel: mm.distanceLabel.slice(0, 36) }
          : {}),
      };
    };

    const rounds: ScoreboardTournamentRoundSummary[] = [];
    for (const r of obj.rounds.slice(0, 4)) {
      if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
      const rr = r as Record<string, unknown>;
      if (typeof rr.roundLabelKey !== 'string' || !Array.isArray(rr.matches)) return null;
      const matches: ScoreboardTournamentMatchSummary[] = [];
      for (const m of rr.matches.slice(0, 8)) {
        const vm = validateMatch(m);
        if (!vm) return null;
        matches.push(vm);
      }
      rounds.push({
        roundLabelKey: rr.roundLabelKey.slice(0, 30),
        matches,
      });
    }

    const thirdPlaceMatch = obj.thirdPlaceMatch ? validateMatch(obj.thirdPlaceMatch) : null;
    const rawPodium =
      obj.podium && typeof obj.podium === 'object' && !Array.isArray(obj.podium)
        ? (obj.podium as Record<string, unknown>)
        : null;

    return {
      mode: 'tournament',
      name: obj.name.slice(0, 40),
      bracketSize: obj.bracketSize,
      ...(typeof obj.completed === 'boolean' ? { completed: obj.completed } : {}),
      championName: typeof obj.championName === 'string' ? obj.championName.slice(0, 30) : null,
      ...(obj.discipline === 'x01' || obj.discipline === 'cricket'
        ? { discipline: obj.discipline }
        : {}),
      ...(obj.teamMode === true ? { teamMode: true } : {}),
      ...(obj.seedingMode === 'shuffle' ||
      obj.seedingMode === 'manual' ||
      obj.seedingMode === 'average'
        ? { seedingMode: obj.seedingMode }
        : {}),
      ...(typeof obj.formatLabel === 'string' ? { formatLabel: obj.formatLabel.slice(0, 48) } : {}),
      ...(typeof obj.finalFormatLabel === 'string'
        ? { finalFormatLabel: obj.finalFormatLabel.slice(0, 48) }
        : {}),
      ...(thirdPlaceMatch ? { thirdPlaceMatch } : {}),
      nextUp: obj.nextUp === null ? null : validateNextUpMatch(obj.nextUp),
      ...(rawPodium
        ? {
            podium: {
              firstName:
                typeof rawPodium.firstName === 'string' ? rawPodium.firstName.slice(0, 30) : null,
              secondName:
                typeof rawPodium.secondName === 'string' ? rawPodium.secondName.slice(0, 30) : null,
              thirdName:
                typeof rawPodium.thirdName === 'string' ? rawPodium.thirdName.slice(0, 30) : null,
            },
          }
        : {}),
      rounds,
    };
  }

  if (obj.mode === 'custom_segment') {
    if (
      typeof obj.targetLabel !== 'string' ||
      typeof obj.dartLimit !== 'number' ||
      !Number.isFinite(obj.dartLimit) ||
      typeof obj.dartsThrown !== 'number' ||
      !Number.isFinite(obj.dartsThrown)
    ) {
      return null;
    }
    const status: CustomSegmentStatus = obj.status === 'completed' ? 'completed' : 'active';
    const dartLimit = Math.max(
      CUSTOM_SEGMENT_MIN_DARTS,
      Math.min(CUSTOM_SEGMENT_MAX_DARTS, Math.round(obj.dartLimit))
    );
    const dartsThrown = Math.max(0, Math.min(dartLimit, Math.round(obj.dartsThrown)));
    const safeCount = (val: unknown) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(0, Math.round(val)) : 0;
    const lastOutcome: CustomSegmentOutcome | null =
      obj.lastOutcome === 'hit' || obj.lastOutcome === 'neighbor' || obj.lastOutcome === 'miss'
        ? obj.lastOutcome
        : null;
    return {
      mode: 'custom_segment',
      status,
      targetLabel: obj.targetLabel.slice(0, 10),
      dartLimit,
      dartsThrown,
      dartsRemaining: Math.max(0, dartLimit - dartsThrown),
      hits: Math.min(dartLimit, safeCount(obj.hits)),
      neighbors: Math.min(dartLimit, safeCount(obj.neighbors)),
      misses: Math.min(dartLimit, safeCount(obj.misses)),
      totalScore: safeCount(obj.totalScore),
      hitRate:
        typeof obj.hitRate === 'number' && Number.isFinite(obj.hitRate)
          ? Math.max(0, Math.min(100, Number(obj.hitRate.toFixed(1))))
          : 0,
      countNeighborSingles:
        typeof obj.countNeighborSingles === 'boolean' ? obj.countNeighborSingles : false,
      lastOutcome,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, 3)
        : [],
    };
  }

  if (obj.mode === 'bobs27') {
    if (typeof obj.score !== 'number' || !Number.isFinite(obj.score)) return null;
    const status: Bobs27Status =
      obj.status === 'completed' || obj.status === 'game_over' ? obj.status : 'active';
    return {
      mode: 'bobs27',
      status,
      score: Math.round(obj.score),
      roundNumber:
        typeof obj.roundNumber === 'number' && Number.isFinite(obj.roundNumber)
          ? Math.max(1, Math.min(BOBS27_TARGETS.length, Math.round(obj.roundNumber)))
          : 1,
      totalRounds:
        typeof obj.totalRounds === 'number' && Number.isFinite(obj.totalRounds)
          ? Math.max(1, Math.min(BOBS27_TARGETS.length, Math.round(obj.totalRounds)))
          : BOBS27_TARGETS.length,
      targetLabel: typeof obj.targetLabel === 'string' ? obj.targetLabel.slice(0, 12) : 'D1',
      doubleValue:
        typeof obj.doubleValue === 'number' && Number.isFinite(obj.doubleValue)
          ? Math.max(2, Math.min(50, Math.round(obj.doubleValue)))
          : 2,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, 3)
        : [],
      hitsThisRound:
        typeof obj.hitsThisRound === 'number' && Number.isFinite(obj.hitsThisRound)
          ? Math.max(0, Math.min(3, Math.round(obj.hitsThisRound)))
          : 0,
      lastDelta:
        typeof obj.lastDelta === 'number' && Number.isFinite(obj.lastDelta)
          ? Math.round(obj.lastDelta)
          : null,
      totalHits:
        typeof obj.totalHits === 'number' && Number.isFinite(obj.totalHits)
          ? Math.max(0, Math.round(obj.totalHits))
          : 0,
      hitRate:
        typeof obj.hitRate === 'number' && Number.isFinite(obj.hitRate)
          ? Math.max(0, Math.min(100, obj.hitRate))
          : 0,
      continueBelowZero: typeof obj.continueBelowZero === 'boolean' ? obj.continueBelowZero : false,
    };
  }

  if (obj.mode === 'atc') {
    if (!Array.isArray(obj.players) || obj.players.length === 0) return null;
    if (
      typeof obj.currentPlayerIndex !== 'number' ||
      !Number.isInteger(obj.currentPlayerIndex) ||
      obj.currentPlayerIndex < 0 ||
      obj.currentPlayerIndex >= obj.players.length
    ) {
      return null;
    }
    const variant: AroundTheClockVariant =
      obj.variant === 'singles' ||
      obj.variant === 'doubles' ||
      obj.variant === 'triples'
        ? obj.variant
        : 'all';
    const players: ScoreboardAtcPlayer[] = [];
    for (const entry of obj.players.slice(0, 8)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const p = entry as Record<string, unknown>;
      if (typeof p.id !== 'number' || typeof p.name !== 'string') return null;
      const targetIndex =
        typeof p.targetIndex === 'number' && Number.isFinite(p.targetIndex)
          ? Math.max(0, Math.min(ATC_BULL_INDEX, Math.round(p.targetIndex)))
          : 0;
      players.push({
        id: p.id,
        name: p.name.slice(0, 50),
        targetIndex,
        targetLabel:
          typeof p.targetLabel === 'string'
            ? p.targetLabel.slice(0, 10)
            : getAtcTargetLabel(ATC_TARGETS[targetIndex] ?? 1),
        finished: typeof p.finished === 'boolean' ? p.finished : false,
        dartsThrown:
          typeof p.dartsThrown === 'number' && Number.isFinite(p.dartsThrown)
            ? Math.max(0, Math.round(p.dartsThrown))
            : 0,
        hitRate:
          typeof p.hitRate === 'number' && Number.isFinite(p.hitRate)
            ? Math.max(0, Math.min(100, p.hitRate))
            : 0,
        lastVisitDisplay: Array.isArray(p.lastVisitDisplay)
          ? p.lastVisitDisplay.filter((v): v is string => typeof v === 'string').slice(0, 3)
          : [],
      });
    }
    return {
      mode: 'atc',
      variant,
      fastTrack: typeof obj.fastTrack === 'boolean' ? obj.fastTrack : false,
      currentPlayerIndex: obj.currentPlayerIndex,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, 3)
        : [],
      winnerName: typeof obj.winnerName === 'string' ? obj.winnerName.slice(0, 50) : null,
      players,
      ...(obj.tournamentContext &&
      typeof obj.tournamentContext === 'object' &&
      !Array.isArray(obj.tournamentContext)
        ? {
            tournamentContext: {
              tournamentName:
                typeof (obj.tournamentContext as Record<string, unknown>).tournamentName === 'string'
                  ? ((obj.tournamentContext as Record<string, unknown>).tournamentName as string).slice(0, 40)
                  : '',
              roundLabel:
                typeof (obj.tournamentContext as Record<string, unknown>).roundLabel === 'string'
                  ? ((obj.tournamentContext as Record<string, unknown>).roundLabel as string).slice(0, 30)
                  : '',
              ...(typeof (obj.tournamentContext as Record<string, unknown>).distanceLabel === 'string'
                ? {
                    distanceLabel: (
                      (obj.tournamentContext as Record<string, unknown>).distanceLabel as string
                    ).slice(0, 36),
                  }
                : {}),
            },
          }
        : {}),
    };
  }

  if (obj.mode === 'shanghai') {
    if (!Array.isArray(obj.players) || obj.players.length === 0) return null;
    if (
      typeof obj.currentPlayerIndex !== 'number' ||
      !Number.isInteger(obj.currentPlayerIndex) ||
      obj.currentPlayerIndex < 0 ||
      obj.currentPlayerIndex >= obj.players.length
    ) {
      return null;
    }
    const range: ShanghaiRange = obj.range === 'high' ? 'high' : 'classic';
    const status: ShanghaiStatus = obj.status === 'finished' ? 'finished' : 'active';
    const winReason: ShanghaiWinReason =
      obj.winReason === 'shanghai' || obj.winReason === 'points' || obj.winReason === 'draw'
        ? obj.winReason
        : null;
    const players: ScoreboardShanghaiPlayer[] = [];
    for (const entry of obj.players.slice(0, 8)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const p = entry as Record<string, unknown>;
      if (typeof p.id !== 'number' || typeof p.name !== 'string' || typeof p.score !== 'number') {
        return null;
      }
      players.push({
        id: p.id,
        name: p.name.slice(0, 50),
        score: Math.round(p.score),
        lastVisitDisplay: Array.isArray(p.lastVisitDisplay)
          ? p.lastVisitDisplay.filter((v): v is string => typeof v === 'string').slice(0, 3)
          : [],
      });
    }
    return {
      mode: 'shanghai',
      status,
      range,
      roundNumber:
        typeof obj.roundNumber === 'number' && Number.isFinite(obj.roundNumber)
          ? Math.max(1, Math.min(7, Math.round(obj.roundNumber)))
          : 1,
      totalRounds:
        typeof obj.totalRounds === 'number' && Number.isFinite(obj.totalRounds)
          ? Math.max(6, Math.min(7, Math.round(obj.totalRounds)))
          : range === 'high'
            ? 6
            : 7,
      currentTarget:
        typeof obj.currentTarget === 'number' && Number.isFinite(obj.currentTarget)
          ? Math.max(1, Math.min(20, Math.round(obj.currentTarget)))
          : 1,
      currentPlayerIndex: obj.currentPlayerIndex,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, 3)
        : [],
      winnerName: typeof obj.winnerName === 'string' ? obj.winnerName.slice(0, 50) : null,
      winReason,
      players,
    };
  }

  if (obj.mode === 'killer') {
    if (!Array.isArray(obj.players) || obj.players.length === 0) return null;
    if (
      typeof obj.currentPlayerIndex !== 'number' ||
      !Number.isInteger(obj.currentPlayerIndex) ||
      obj.currentPlayerIndex < 0 ||
      obj.currentPlayerIndex >= obj.players.length
    ) {
      return null;
    }
    const status: KillerStatus = obj.status === 'finished' ? 'finished' : 'active';
    const maxLives: 3 | 5 = obj.maxLives === 5 ? 5 : 3;
    const players: ScoreboardKillerPlayer[] = [];
    for (const entry of obj.players.slice(0, 8)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const p = entry as Record<string, unknown>;
      if (
        typeof p.id !== 'number' ||
        typeof p.name !== 'string' ||
        typeof p.number !== 'number' ||
        typeof p.lives !== 'number'
      ) {
        return null;
      }
      players.push({
        id: p.id,
        name: p.name.slice(0, 50),
        number: Math.max(1, Math.min(20, Math.round(p.number))),
        lives: Math.max(0, Math.min(maxLives, Math.round(p.lives))),
        isKiller: typeof p.isKiller === 'boolean' ? p.isKiller : false,
        eliminated: typeof p.eliminated === 'boolean' ? p.eliminated : false,
      });
    }
    return {
      mode: 'killer',
      status,
      maxLives,
      currentPlayerIndex: obj.currentPlayerIndex,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, 3)
        : [],
      winnerName: typeof obj.winnerName === 'string' ? obj.winnerName.slice(0, 50) : null,
      players,
      ...(obj.tournamentContext &&
      typeof obj.tournamentContext === 'object' &&
      !Array.isArray(obj.tournamentContext)
        ? {
            tournamentContext: {
              tournamentName:
                typeof (obj.tournamentContext as Record<string, unknown>).tournamentName === 'string'
                  ? ((obj.tournamentContext as Record<string, unknown>).tournamentName as string).slice(0, 40)
                  : '',
              roundLabel:
                typeof (obj.tournamentContext as Record<string, unknown>).roundLabel === 'string'
                  ? ((obj.tournamentContext as Record<string, unknown>).roundLabel as string).slice(0, 30)
                  : '',
              ...(typeof (obj.tournamentContext as Record<string, unknown>).distanceLabel === 'string'
                ? {
                    distanceLabel: (
                      (obj.tournamentContext as Record<string, unknown>).distanceLabel as string
                    ).slice(0, 36),
                  }
                : {}),
            },
          }
        : {}),
    };
  }

  if (obj.mode === 'halveit') {
    if (!Array.isArray(obj.players) || obj.players.length === 0) return null;
    if (
      typeof obj.currentPlayerIndex !== 'number' ||
      !Number.isInteger(obj.currentPlayerIndex) ||
      obj.currentPlayerIndex < 0 ||
      obj.currentPlayerIndex >= obj.players.length
    ) {
      return null;
    }
    const status: HalveItStatus = obj.status === 'finished' ? 'finished' : 'active';
    const winReason: HalveItWinReason =
      obj.winReason === 'points' || obj.winReason === 'draw' ? obj.winReason : null;
    const players: ScoreboardHalveItPlayer[] = [];
    for (const entry of obj.players.slice(0, 8)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return null;
      const p = entry as Record<string, unknown>;
      if (typeof p.id !== 'number' || typeof p.name !== 'string' || typeof p.score !== 'number') {
        return null;
      }
      players.push({
        id: p.id,
        name: p.name.slice(0, 50),
        score: Math.max(0, Math.round(p.score)),
        lastHalved: typeof p.lastHalved === 'boolean' ? p.lastHalved : false,
        lastVisitDisplay: Array.isArray(p.lastVisitDisplay)
          ? p.lastVisitDisplay.filter((v): v is string => typeof v === 'string').slice(0, 4)
          : [],
      });
    }
    return {
      mode: 'halveit',
      status,
      roundNumber:
        typeof obj.roundNumber === 'number' && Number.isFinite(obj.roundNumber)
          ? Math.max(1, Math.min(HALVE_IT_TARGETS.length, Math.round(obj.roundNumber)))
          : 1,
      totalRounds: HALVE_IT_TARGETS.length,
      targetLabel: typeof obj.targetLabel === 'string' ? obj.targetLabel.slice(0, 12) : '20',
      currentPlayerIndex: obj.currentPlayerIndex,
      currentThrows: Array.isArray(obj.currentThrows)
        ? obj.currentThrows.filter((t): t is string => typeof t === 'string').slice(0, 3)
        : [],
      winnerName: typeof obj.winnerName === 'string' ? obj.winnerName.slice(0, 50) : null,
      winReason,
      players,
    };
  }

  return null;
}
