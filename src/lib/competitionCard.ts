import { Language } from '../types';
import {
  LeagueStanding,
  LeagueState,
  getLeagueStandings,
  getLeagueTotalRounds,
  isLeagueCompleted,
} from './leagueEngine';
import {
  TournamentMatch,
  TournamentRoundLabelKey,
  TournamentState,
  formatTournamentDistanceLabel,
  getRoundLabelKey,
  getTournamentPodium,
} from './tournamentEngine';
import { isTournamentCompleted } from './competitions';

export interface CompetitionCardPodium {
  first: string | null;
  second: string | null;
  third: string | null;
}

export interface TournamentCardMatch {
  id: string;
  player1Name: string;
  player2Name: string;
  player1Seed?: number;
  player2Seed?: number;
  p1Won: boolean;
  p2Won: boolean;
  isBye: boolean;
  scoreLabel?: string;
}

export interface TournamentCardRound {
  roundLabelKey: TournamentRoundLabelKey;
  matches: TournamentCardMatch[];
}

export interface TournamentCardData {
  kind: 'tournament';
  title: string;
  dateLabel: string;
  disciplineLabel: string;
  formatLabel: string;
  status: 'live' | 'final';
  bracketSize: 4 | 8 | 16;
  teamMode: boolean;
  podium: CompetitionCardPodium;
  hasThirdPlace: boolean;
  thirdPlaceMatch: TournamentCardMatch | null;
  rounds: TournamentCardRound[];
}

export interface LeagueCardData {
  kind: 'league';
  title: string;
  dateLabel: string;
  disciplineLabel: string;
  formatLabel: string;
  modeLabel: 'firstLeg' | 'doubleRound';
  status: 'live' | 'final';
  completedMatches: number;
  totalMatches: number;
  totalMatchdays: number;
  useSets: boolean;
  isCricket: boolean;
  useTwoColumns: boolean;
  standings: LeagueStanding[];
  highlights: {
    leaderName: string | null;
    leaderPoints: number;
    bestAvgName: string | null;
    bestAvgValue: number;
  };
}

export function sanitizePngFileName(
  rawTitle: string,
  prefix: 'tournament' | 'league' | 'match',
  isoDate?: string
): string {
  const datePart = (() => {
    if (isoDate) {
      const parsed = new Date(isoDate);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString().slice(0, 10);
      }
    }
    return new Date().toISOString().slice(0, 10);
  })();

  const slug = rawTitle
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);

  if (!slug) {
    return `dart-scorer-${prefix}-${datePart}.png`;
  }
  return `dart-scorer-${prefix}-${slug}-${datePart}.png`;
}

function formatCardDate(iso: string, language: Language): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  const locale = language === 'de' ? 'de-DE' : 'en-US';
  return parsed.toLocaleDateString(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function mapMatch(m: TournamentMatch, tbdLabel: string, byeLabel: string): TournamentCardMatch {
  return {
    id: m.id,
    player1Name: m.player1?.name ?? tbdLabel,
    player2Name: m.isBye ? byeLabel : (m.player2?.name ?? tbdLabel),
    ...(m.player1?.seed ? { player1Seed: m.player1.seed } : {}),
    ...(!m.isBye && m.player2?.seed ? { player2Seed: m.player2.seed } : {}),
    p1Won: m.winnerId !== null && m.player1?.id === m.winnerId,
    p2Won: m.winnerId !== null && m.player2?.id === m.winnerId,
    isBye: m.isBye,
    ...(m.scoreLabel ? { scoreLabel: m.scoreLabel } : {}),
  };
}

export function buildTournamentCardData(
  state: TournamentState,
  language: Language,
  tbdLabel = 'TBD',
  byeLabel = 'BYE'
): TournamentCardData {
  const isCricket = state.config.discipline === 'cricket';
  const disciplineLabel = isCricket
    ? `Cricket · ${state.config.cricketVariant === 'cutthroat' ? 'Cut-Throat' : 'Standard'}`
    : `X01 · ${state.config.mode}`;
  const formatLabel = isCricket
    ? state.config.teamMode
      ? '2v2 Teams'
      : '1v1'
    : `${formatTournamentDistanceLabel(state.config.legsToWin, state.config.setsToWin ?? 1)}${
        state.config.teamMode ? ' · 2v2' : ''
      }`;
  const podium = getTournamentPodium(state);

  return {
    kind: 'tournament',
    title: state.name,
    dateLabel: formatCardDate(state.createdAt, language),
    disciplineLabel,
    formatLabel,
    status: isTournamentCompleted(state) ? 'final' : 'live',
    bracketSize: state.bracketSize,
    teamMode: Boolean(state.config.teamMode),
    podium: {
      first: podium.first?.name ?? null,
      second: podium.second?.name ?? null,
      third: podium.third?.name ?? null,
    },
    hasThirdPlace: Boolean(state.thirdPlaceMatch),
    thirdPlaceMatch: state.thirdPlaceMatch
      ? mapMatch(state.thirdPlaceMatch, tbdLabel, byeLabel)
      : null,
    rounds: state.rounds.map((r) => ({
      roundLabelKey: getRoundLabelKey(r.index, state.rounds.length),
      matches: r.matches.map((m) => mapMatch(m, tbdLabel, byeLabel)),
    })),
  };
}

export function buildLeagueCardData(
  state: LeagueState,
  language: Language
): LeagueCardData {
  const standings = getLeagueStandings(state);
  const isCricket = state.config.discipline === 'cricket';
  const useSets = Boolean(state.config.setsToWin && state.config.setsToWin > 1);
  const disciplineLabel = isCricket
    ? `Cricket · ${state.config.cricketVariant === 'cutthroat' ? 'Cut-Throat' : 'Standard'}`
    : `X01 · ${state.config.mode}`;
  const formatLabel = isCricket
    ? 'Cricket'
    : formatTournamentDistanceLabel(state.config.legsToWin, state.config.setsToWin ?? 1);
  const completedMatches = state.matches.filter((m) => m.winnerId !== null).length;
  const leader = standings[0] ?? null;

  let bestAvgName: string | null = null;
  let bestAvgValue = 0;
  for (const row of standings) {
    if (row.average > bestAvgValue) {
      bestAvgValue = row.average;
      bestAvgName = row.player.name;
    }
  }

  return {
    kind: 'league',
    title: state.name,
    dateLabel: formatCardDate(state.createdAt, language),
    disciplineLabel,
    formatLabel,
    modeLabel: state.config.doubleRoundRobin ? 'doubleRound' : 'firstLeg',
    status: isLeagueCompleted(state) ? 'final' : 'live',
    completedMatches,
    totalMatches: state.matches.length,
    totalMatchdays: getLeagueTotalRounds(state),
    useSets,
    isCricket,
    useTwoColumns: standings.length > 10,
    standings,
    highlights: {
      leaderName: leader?.player.name ?? null,
      leaderPoints: leader?.points ?? 0,
      bestAvgName,
      bestAvgValue,
    },
  };
}
