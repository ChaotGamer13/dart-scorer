import {
  CricketMatchPlayerSummary,
  Language,
  MatchRecord,
  X01MatchPlayerSummary,
} from '../types';

export type MatchCardKind = 'x01' | 'cricket' | 'party';

export type MatchCardStatKey =
  | 'avg'
  | 'first9'
  | 'co'
  | '180'
  | 'bestCo'
  | 'mpr'
  | 'marks'
  | 'score'
  | 'darts'
  | 'hitRate'
  | 'lives'
  | 'target'
  | 'legs'
  | 'sets';

export interface MatchCardStat {
  key: MatchCardStatKey;
  value: string;
}

export interface MatchCardParticipant {
  id: number;
  name: string;
  fullName: string;
  isWinner: boolean;
  isBot?: boolean;
  teamName?: string;
  startingScore?: number;
  primaryScore: string;
  stats: MatchCardStat[];
}

export interface MatchCardData {
  kind: MatchCardKind;
  modeLabel: string;
  isHandicap?: boolean;
  isTeamMode?: boolean;
  playedAtIso: string;
  dateLabel: string;
  winnerName: string;
  scoreline: string;
  scorelineSub?: string;
  accentColor: string;
  participants: MatchCardParticipant[];
}

const DEFAULT_ACCENT = '#1f8a4c';
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeAccentColor(color: string | undefined, fallback = DEFAULT_ACCENT): string {
  if (typeof color === 'string' && HEX_COLOR_RE.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

export function truncatePlayerName(name: string, maxLength = 18): string {
  const clean = name.replace(/\s+/g, ' ').trim();
  if (!clean) return '—';
  const safeMax = Math.max(3, maxLength);
  if (clean.length <= safeMax) return clean;
  return `${clean.slice(0, safeMax - 1).trimEnd()}…`;
}

function extractIsoDatePart(playedAtIso?: string): string {
  if (playedAtIso) {
    const parsed = new Date(playedAtIso);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function sanitizeFileSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
}

export function buildMatchCardFileName(playedAtIso?: string, modeLabel?: string): string {
  const datePart = extractIsoDatePart(playedAtIso);
  if (modeLabel) {
    const slug = sanitizeFileSlug(modeLabel);
    if (slug) {
      return `dart-match-${slug}-${datePart}.png`;
    }
  }
  return `dart-match-${datePart}.png`;
}

function formatDateLabel(playedAtIso: string, language: Language): string {
  try {
    const date = new Date(playedAtIso);
    if (Number.isNaN(date.getTime())) return playedAtIso.slice(0, 10);
    const locale = language === 'de' ? 'de-DE' : 'en-US';
    return date.toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return playedAtIso.slice(0, 10);
  }
}

function safeFixed(val: number | undefined, digits: number): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return val.toFixed(digits);
}

function formatCheckoutPercent(hits: number, attempts: number): string {
  if (!Number.isFinite(attempts) || attempts <= 0) return '0.0%';
  const pct = (Math.max(0, hits) / attempts) * 100;
  return `${pct.toFixed(1)}%`;
}

export interface BuildX01CardParams {
  summary: X01MatchPlayerSummary[];
  winnerId: number | null;
  modeLabel: string;
  playedAtIso: string;
  accentColor?: string;
  language: Language;
  teamMode?: boolean;
  teamNames?: [string, string];
}

export function buildMatchCardFromX01(params: BuildX01CardParams): MatchCardData {
  const { summary, winnerId, modeLabel, playedAtIso, accentColor, language, teamMode, teamNames } =
    params;
  const hasSets = summary.some((p) => (p.setsWon ?? 0) > 0);
  const startScores = summary
    .map((p) => p.startingScore)
    .filter((s): s is number => typeof s === 'number' && Number.isFinite(s));
  const isHandicap = new Set(startScores).size > 1;
  const isTeam = Boolean(teamMode && summary.length === 4);
  const winnerEntry = summary.find((p) => p.id === winnerId);
  const winnerTeamIndex = isTeam ? winnerEntry?.teamIndex : undefined;
  const getTeamLabel = (teamIndex: 0 | 1 | undefined, fallback?: string): string | undefined => {
    if (teamIndex === undefined) return fallback;
    return teamNames?.[teamIndex]?.trim() || fallback || (teamIndex === 0 ? 'Team A' : 'Team B');
  };
  const sorted = [...summary].sort((a, b) => {
    if (winnerId !== null) {
      if (a.id === winnerId && b.id !== winnerId) return -1;
      if (b.id === winnerId && a.id !== winnerId) return 1;
    }
    if (hasSets && (b.setsWon ?? 0) !== (a.setsWon ?? 0)) {
      return (b.setsWon ?? 0) - (a.setsWon ?? 0);
    }
    return b.legsWon - a.legsWon || b.matchAverage - a.matchAverage;
  });

  const winner = sorted[0];
  const runnerUp = sorted[1];

  let scoreline = '—';
  let scorelineSub: string | undefined;
  if (winner) {
    if (runnerUp) {
      if (hasSets) {
        scoreline = `${winner.setsWon ?? 0} : ${runnerUp.setsWon ?? 0}`;
        scorelineSub = `${winner.legsWon} : ${runnerUp.legsWon}`;
      } else {
        scoreline = `${winner.legsWon} : ${runnerUp.legsWon}`;
      }
    } else {
      scoreline = hasSets ? `${winner.setsWon ?? 0}` : `${winner.legsWon}`;
    }
  }

  return {
    kind: 'x01',
    modeLabel: modeLabel.trim() || 'X01',
    ...(isHandicap ? { isHandicap: true } : {}),
    ...(isTeam ? { isTeamMode: true } : {}),
    playedAtIso,
    dateLabel: formatDateLabel(playedAtIso, language),
    winnerName: truncatePlayerName(
      isTeam && winnerTeamIndex !== undefined
        ? getTeamLabel(winnerTeamIndex, winner?.teamName) ?? winner?.name ?? '—'
        : winner?.name ?? '—',
      20
    ),
    scoreline,
    scorelineSub,
    accentColor: sanitizeAccentColor(accentColor),
    participants: sorted.map((p) => {
      const pTeamName = isTeam ? getTeamLabel(p.teamIndex, p.teamName) : undefined;
      return {
        id: p.id,
        name: truncatePlayerName(p.name, 16),
        fullName: p.name,
        isWinner:
          isTeam && winnerTeamIndex !== undefined
            ? p.teamIndex === winnerTeamIndex
            : winnerId !== null
              ? p.id === winnerId
              : p.id === winner?.id,
        isBot: p.isBot,
        ...(pTeamName ? { teamName: pTeamName } : {}),
        ...(typeof p.startingScore === 'number' ? { startingScore: p.startingScore } : {}),
        primaryScore: hasSets ? `${p.setsWon ?? 0}S · ${p.legsWon}L` : `${p.legsWon}L`,
        stats: [
          { key: 'avg', value: safeFixed(p.matchAverage, 2) },
          { key: 'first9', value: safeFixed(p.first9Average, 2) },
          { key: 'co', value: formatCheckoutPercent(p.checkoutHits, p.checkoutAttempts) },
          { key: '180', value: String(p.count180 ?? 0) },
          { key: 'bestCo', value: p.highestCheckout > 0 ? String(p.highestCheckout) : '—' },
        ],
      };
    }),
  };
}

export interface BuildCricketCardParams {
  summary: CricketMatchPlayerSummary[];
  winnerId: number | null;
  variantLabel: string;
  playedAtIso: string;
  accentColor?: string;
  language: Language;
  teamMode?: boolean;
  teamNames?: [string, string];
}

export function buildMatchCardFromCricket(params: BuildCricketCardParams): MatchCardData {
  const {
    summary,
    winnerId,
    variantLabel,
    playedAtIso,
    accentColor,
    language,
    teamMode,
    teamNames,
  } = params;
  const isTeam = Boolean(teamMode && summary.length === 4);
  const winnerEntry = summary.find((p) => p.id === winnerId);
  const winnerTeamIndex = isTeam ? winnerEntry?.teamIndex : undefined;
  const getTeamLabel = (teamIndex: 0 | 1 | undefined, fallback?: string): string | undefined => {
    if (teamIndex === undefined) return fallback;
    return teamNames?.[teamIndex]?.trim() || fallback || (teamIndex === 0 ? 'Team A' : 'Team B');
  };
  const sorted = [...summary].sort((a, b) => {
    if (winnerId !== null) {
      if (a.id === winnerId && b.id !== winnerId) return -1;
      if (b.id === winnerId && a.id !== winnerId) return 1;
    }
    return b.mpr - a.mpr || b.totalMarks - a.totalMarks;
  });

  const winner = sorted[0];
  const runnerUp = isTeam
    ? sorted.find((p) => p.teamIndex !== winner?.teamIndex)
    : sorted[1];
  const scoreline =
    winner && runnerUp
      ? `${winner.score} : ${runnerUp.score}`
      : winner
        ? String(winner.score)
        : '—';

  return {
    kind: 'cricket',
    modeLabel: variantLabel.trim() ? `Cricket · ${variantLabel.trim()}` : 'Cricket',
    ...(isTeam ? { isTeamMode: true } : {}),
    playedAtIso,
    dateLabel: formatDateLabel(playedAtIso, language),
    winnerName: truncatePlayerName(
      isTeam && winnerTeamIndex !== undefined
        ? getTeamLabel(winnerTeamIndex, winner?.teamName) ?? winner?.name ?? '—'
        : winner?.name ?? '—',
      20
    ),
    scoreline,
    accentColor: sanitizeAccentColor(accentColor),
    participants: sorted.map((p) => {
      const pTeamName = isTeam ? getTeamLabel(p.teamIndex, p.teamName) : undefined;
      return {
        id: p.id,
        name: truncatePlayerName(p.name, 16),
        fullName: p.name,
        isWinner:
          isTeam && winnerTeamIndex !== undefined
            ? p.teamIndex === winnerTeamIndex
            : winnerId !== null
              ? p.id === winnerId
              : p.id === winner?.id,
        isBot: p.isBot,
        ...(pTeamName ? { teamName: pTeamName } : {}),
        primaryScore: String(p.score),
        stats: [
          { key: 'mpr', value: safeFixed(p.mpr, 2) },
          { key: 'marks', value: String(p.totalMarks ?? 0) },
          { key: 'score', value: String(p.score ?? 0) },
          { key: 'darts', value: String(p.dartsThrown ?? 0) },
        ],
      };
    }),
  };
}

export interface PartyCardParticipantInput {
  id: number;
  name: string;
  isWinner: boolean;
  isBot?: boolean;
  primaryScore: string;
  stats: MatchCardStat[];
}

export interface BuildPartyCardParams {
  modeLabel: string;
  winnerName: string;
  scoreline: string;
  playedAtIso: string;
  accentColor?: string;
  language: Language;
  participants: PartyCardParticipantInput[];
}

export function buildMatchCardFromParty(params: BuildPartyCardParams): MatchCardData {
  const { modeLabel, winnerName, scoreline, playedAtIso, accentColor, language, participants } =
    params;
  return {
    kind: 'party',
    modeLabel: modeLabel.trim() || 'Match',
    playedAtIso,
    dateLabel: formatDateLabel(playedAtIso, language),
    winnerName: truncatePlayerName(winnerName, 20),
    scoreline,
    accentColor: sanitizeAccentColor(accentColor),
    participants: participants.map((p) => ({
      id: p.id,
      name: truncatePlayerName(p.name, 16),
      fullName: p.name,
      isWinner: p.isWinner,
      isBot: p.isBot,
      primaryScore: p.primaryScore,
      stats: p.stats.slice(0, 5),
    })),
  };
}

export function buildMatchCardFromRecord(
  record: MatchRecord,
  accentColor: string | undefined,
  language: Language
): MatchCardData {
  const isX01 = record.mode === 'x01';
  const rawParticipants = record.summary.participants ?? [];
  const hasSets = isX01 && rawParticipants.some((p) => (p.setsWon ?? 0) > 0);
  const startScores = isX01
    ? rawParticipants
        .map((p) => p.startingScore)
        .filter((s): s is number => typeof s === 'number' && Number.isFinite(s))
    : [];
  const isHandicap = isX01 && new Set(startScores).size > 1;

  const sorted = [...rawParticipants].sort((a, b) => {
    if (record.winnerId !== null) {
      if (a.id === record.winnerId && b.id !== record.winnerId) return -1;
      if (b.id === record.winnerId && a.id !== record.winnerId) return 1;
    }
    if (isX01) {
      if (hasSets && (b.setsWon ?? 0) !== (a.setsWon ?? 0)) {
        return (b.setsWon ?? 0) - (a.setsWon ?? 0);
      }
      return (b.legsWon ?? 0) - (a.legsWon ?? 0) || (b.average ?? 0) - (a.average ?? 0);
    }
    return (b.mpr ?? 0) - (a.mpr ?? 0);
  });

  const winner = sorted[0];
  const runnerUp = sorted[1];

  let scoreline = '—';
  let scorelineSub: string | undefined;
  if (isX01) {
    if (winner && runnerUp) {
      if (hasSets) {
        scoreline = `${winner.setsWon ?? 0} : ${runnerUp.setsWon ?? 0}`;
        scorelineSub = `${winner.legsWon ?? 0} : ${runnerUp.legsWon ?? 0}`;
      } else {
        scoreline = `${winner.legsWon ?? 0} : ${runnerUp.legsWon ?? 0}`;
      }
    } else if (winner) {
      scoreline = hasSets ? `${winner.setsWon ?? 0}` : `${winner.legsWon ?? 0}`;
    }
  } else if (winner && runnerUp) {
    scoreline = `${winner.score ?? 0} : ${runnerUp.score ?? 0}`;
  } else if (winner) {
    scoreline = String(winner.score ?? 0);
  }

  return {
    kind: isX01 ? 'x01' : 'cricket',
    modeLabel: isX01
      ? record.summary.variant || 'X01'
      : `Cricket · ${record.summary.variant || 'Standard'}`,
    ...(isHandicap ? { isHandicap: true } : {}),
    playedAtIso: record.playedAt,
    dateLabel: formatDateLabel(record.playedAt, language),
    winnerName: truncatePlayerName(record.summary.winnerName || winner?.name || '—', 20),
    scoreline,
    scorelineSub,
    accentColor: sanitizeAccentColor(accentColor),
    participants: sorted.map((p) => {
      const isWinner =
        record.winnerId !== null ? p.id === record.winnerId : p.id === winner?.id;
      if (isX01) {
        return {
          id: p.id,
          name: truncatePlayerName(p.name, 16),
          fullName: p.name,
          isWinner,
          isBot: p.isBot,
          ...(typeof p.startingScore === 'number' ? { startingScore: p.startingScore } : {}),
          primaryScore: hasSets ? `${p.setsWon ?? 0}S · ${p.legsWon ?? 0}L` : `${p.legsWon ?? 0}L`,
          stats: [
            { key: 'avg', value: safeFixed(p.average, 2) },
            { key: 'first9', value: safeFixed(p.first9Average, 2) },
            {
              key: 'co',
              value:
                typeof p.checkoutPercent === 'number' && Number.isFinite(p.checkoutPercent)
                  ? `${p.checkoutPercent.toFixed(1)}%`
                  : '—',
            },
            { key: '180', value: String(p.count180 ?? 0) },
            {
              key: 'bestCo',
              value: p.highestCheckout && p.highestCheckout > 0 ? String(p.highestCheckout) : '—',
            },
          ],
        };
      }
      return {
        id: p.id,
        name: truncatePlayerName(p.name, 16),
        fullName: p.name,
        isWinner,
        isBot: p.isBot,
        primaryScore: String(p.score ?? 0),
        stats: [
          { key: 'mpr', value: safeFixed(p.mpr, 2) },
          { key: 'marks', value: String(p.totalMarks ?? 0) },
          { key: 'score', value: String(p.score ?? 0) },
        ],
      };
    }),
  };
}
