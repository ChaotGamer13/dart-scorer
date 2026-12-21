import {
  LeagueState,
  getLeagueStandings,
  getLeagueTotalRounds,
  isLeagueCompleted,
  sanitizeLeagueState,
} from './leagueEngine';
import {
  TournamentRoundLabelKey,
  TournamentState,
  getRoundLabelKey,
  getTournamentPodium,
  sanitizeTournamentName,
  sanitizeTournamentState,
} from './tournamentEngine';

export const COMPETITIONS_STORAGE_KEY = 'dart-scorer-competitions-v1';
export const MAX_WEB_COMPETITIONS = 100;
export const MAX_COMPETITION_ID_LEN = 64;
export const MAX_COMPETITION_TIMESTAMP_LEN = 40;

export type CompetitionType = 'tournament' | 'league';
export type CompetitionStatus = 'active' | 'completed';

export interface CompetitionRecord {
  id: string;
  type: CompetitionType;
  title: string;
  status: CompetitionStatus;
  createdAt: string;
  updatedAt: string;
  payload: TournamentState | LeagueState;
}

export interface CompetitionMetadata {
  participantCount: number;
  discipline: 'x01' | 'cricket';
  teamMode: boolean;
  winnerName: string | null;
  podiumNames: [string | null, string | null, string | null];
  currentRoundLabelKey?: TournamentRoundLabelKey;
  currentMatchday?: number;
  totalMatchdays?: number;
  completedMatches: number;
  totalMatches: number;
}

export function isTournamentCompleted(state: TournamentState): boolean {
  if (state.championId === null) return false;
  if (state.thirdPlaceMatch && state.thirdPlaceMatch.winnerId === null) {
    return false;
  }
  return true;
}

export function buildTournamentCompetitionRecord(
  state: TournamentState,
  updatedAt = new Date().toISOString()
): CompetitionRecord {
  return {
    id: state.id.slice(0, MAX_COMPETITION_ID_LEN),
    type: 'tournament',
    title: sanitizeTournamentName(state.name) || 'Dart Tournament',
    status: isTournamentCompleted(state) ? 'completed' : 'active',
    createdAt: state.createdAt.slice(0, MAX_COMPETITION_TIMESTAMP_LEN),
    updatedAt: updatedAt.slice(0, MAX_COMPETITION_TIMESTAMP_LEN),
    payload: state,
  };
}

export function buildLeagueCompetitionRecord(
  state: LeagueState,
  updatedAt = new Date().toISOString()
): CompetitionRecord {
  return {
    id: state.id.slice(0, MAX_COMPETITION_ID_LEN),
    type: 'league',
    title: sanitizeTournamentName(state.name) || 'Dart League',
    status: isLeagueCompleted(state) ? 'completed' : 'active',
    createdAt: state.createdAt.slice(0, MAX_COMPETITION_TIMESTAMP_LEN),
    updatedAt: updatedAt.slice(0, MAX_COMPETITION_TIMESTAMP_LEN),
    payload: state,
  };
}

export function sanitizeCompetitionRecord(raw: unknown): CompetitionRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.id !== 'string' || !obj.id.trim() || obj.id.length > MAX_COMPETITION_ID_LEN) {
    return null;
  }
  if (obj.type !== 'tournament' && obj.type !== 'league') {
    return null;
  }
  if (obj.status !== 'active' && obj.status !== 'completed') {
    return null;
  }

  let parsedPayload: unknown = obj.payload;
  if (parsedPayload === undefined && typeof obj.payloadJson === 'string') {
    try {
      parsedPayload = JSON.parse(obj.payloadJson);
    } catch {
      return null;
    }
  }

  const sanitizedPayload =
    obj.type === 'tournament'
      ? sanitizeTournamentState(parsedPayload)
      : sanitizeLeagueState(parsedPayload);

  if (!sanitizedPayload) return null;

  const fallbackTitle = obj.type === 'tournament' ? 'Dart Tournament' : 'Dart League';
  const rawTitle = typeof obj.title === 'string' ? obj.title : sanitizedPayload.name;
  const nowIso = new Date().toISOString();

  return {
    id: obj.id.trim().slice(0, MAX_COMPETITION_ID_LEN),
    type: obj.type,
    title: sanitizeTournamentName(rawTitle) || fallbackTitle,
    status: obj.status,
    createdAt:
      typeof obj.createdAt === 'string' && obj.createdAt
        ? obj.createdAt.slice(0, MAX_COMPETITION_TIMESTAMP_LEN)
        : sanitizedPayload.createdAt.slice(0, MAX_COMPETITION_TIMESTAMP_LEN),
    updatedAt:
      typeof obj.updatedAt === 'string' && obj.updatedAt
        ? obj.updatedAt.slice(0, MAX_COMPETITION_TIMESTAMP_LEN)
        : nowIso,
    payload: sanitizedPayload,
  };
}

export function getCompetitionMetadata(record: CompetitionRecord): CompetitionMetadata {
  if (record.type === 'tournament') {
    const state = record.payload as TournamentState;
    const podium = getTournamentPodium(state);
    const nonByeMatches = state.rounds.flatMap((r) => r.matches).filter((m) => !m.isBye);
    const allMatches = state.thirdPlaceMatch
      ? [...nonByeMatches, state.thirdPlaceMatch]
      : nonByeMatches;
    const completedMatches = allMatches.filter((m) => m.winnerId !== null).length;

    let currentRoundLabelKey: TournamentRoundLabelKey = 'tournament.final';
    const firstOpenRound = state.rounds.find((r) =>
      r.matches.some((m) => !m.isBye && m.winnerId === null)
    );
    if (firstOpenRound) {
      currentRoundLabelKey = getRoundLabelKey(firstOpenRound.index, state.rounds.length);
    } else if (state.thirdPlaceMatch && state.thirdPlaceMatch.winnerId === null) {
      currentRoundLabelKey = 'tournament.thirdPlace';
    }

    return {
      participantCount: state.participants.length,
      discipline: state.config.discipline === 'cricket' ? 'cricket' : 'x01',
      teamMode: Boolean(state.config.teamMode),
      winnerName: podium.first?.name ?? null,
      podiumNames: [
        podium.first?.name ?? null,
        podium.second?.name ?? null,
        podium.third?.name ?? null,
      ],
      currentRoundLabelKey,
      completedMatches,
      totalMatches: allMatches.length,
    };
  }

  const state = record.payload as LeagueState;
  const standings = getLeagueStandings(state);
  const totalMatchdays = getLeagueTotalRounds(state);
  const completedMatches = state.matches.filter((m) => m.winnerId !== null).length;
  const nextOpen = state.matches.find((m) => m.winnerId === null);
  const finished = isLeagueCompleted(state);

  return {
    participantCount: state.participants.length,
    discipline: state.config.discipline === 'cricket' ? 'cricket' : 'x01',
    teamMode: false,
    winnerName: finished ? (standings[0]?.player.name ?? null) : null,
    podiumNames: finished
      ? [
          standings[0]?.player.name ?? null,
          standings[1]?.player.name ?? null,
          standings[2]?.player.name ?? null,
        ]
      : [null, null, null],
    currentMatchday: nextOpen?.roundNumber ?? totalMatchdays,
    totalMatchdays,
    completedMatches,
    totalMatches: state.matches.length,
  };
}
