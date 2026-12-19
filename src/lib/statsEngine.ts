import {
  CricketMatchPlayerSummary,
  CricketVariant,
  MatchParticipantRecord,
  MatchRecord,
  SpielerProfil,
  X01MatchPlayerSummary,
} from '../types';
import { MAX_PLAYER_NAME_LENGTH, createEmptyStats } from './storage';

export function createNewPlayerProfile(
  existingPlayers: SpielerProfil[],
  rawName: string
): { ok: true; player: SpielerProfil } | { ok: false; error: string } {
  const trimmed = rawName.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!trimmed) {
    return { ok: false, error: 'Bitte gib einen gültigen Spielernamen ein.' };
  }
  if (existingPlayers.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
    return { ok: false, error: 'Ein Spieler mit diesem Namen existiert bereits.' };
  }
  const nextId = Math.max(Date.now(), ...existingPlayers.map((p) => p.id), 0) + 1;
  return {
    ok: true,
    player: {
      id: nextId,
      name: trimmed,
      statistiken: createEmptyStats(),
    },
  };
}

export function updatePlayerProfile(
  existingPlayers: SpielerProfil[],
  updatedPlayer: SpielerProfil
): { ok: true; players: SpielerProfil[] } | { ok: false; error: string } {
  const trimmed = updatedPlayer.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
  if (!trimmed) {
    return { ok: false, error: 'Bitte gib einen gültigen Spielernamen ein.' };
  }
  if (
    existingPlayers.some(
      (p) => p.id !== updatedPlayer.id && p.name.toLowerCase() === trimmed.toLowerCase()
    )
  ) {
    return { ok: false, error: 'Ein anderes Profil mit diesem Namen existiert bereits.' };
  }
  return {
    ok: true,
    players: existingPlayers.map((p) =>
      p.id === updatedPlayer.id ? { ...updatedPlayer, name: trimmed } : p
    ),
  };
}

export function applyX01MatchToProfiles(
  profiles: SpielerProfil[],
  summary: X01MatchPlayerSummary[],
  winnerId: number
): SpielerProfil[] {
  return profiles.map((profile) => {
    const matchData = summary.find((s) => s.id === profile.id && !s.isBot);
    if (!matchData) return profile;

    const prev = profile.statistiken;
    const totalPointsScored = prev.totalPointsScored + matchData.matchPointsScored;
    const totalDartsThrown = prev.totalDartsThrown + matchData.matchDartsThrown;
    const checkoutVersuche = prev.checkoutVersuche + matchData.checkoutAttempts;
    const checkoutTreffer = prev.checkoutTreffer + matchData.checkoutHits;

    const threeDartAverage =
      totalDartsThrown > 0 ? (totalPointsScored / totalDartsThrown) * 3 : prev.threeDartAverage;

    const checkoutQuote =
      checkoutVersuche > 0 ? (checkoutTreffer / checkoutVersuche) * 100 : prev.checkoutQuote;

    const first9Darts = prev.first9Darts + matchData.first9Darts;
    const first9Points = prev.first9Points + matchData.first9Points;
    const first9Average =
      first9Darts > 0 ? (first9Points / first9Darts) * 3 : prev.first9Average;

    const bestLegDarts =
      matchData.bestLegDarts !== null
        ? prev.bestLegDarts === null
          ? matchData.bestLegDarts
          : Math.min(prev.bestLegDarts, matchData.bestLegDarts)
        : prev.bestLegDarts;

    return {
      ...profile,
      statistiken: {
        ...prev,
        gespielteSpiele: prev.gespielteSpiele + 1,
        gewonneneSpiele: prev.gewonneneSpiele + (winnerId === profile.id ? 1 : 0),
        x01Spiele: prev.x01Spiele + 1,
        threeDartAverage,
        totalPointsScored,
        totalDartsThrown,
        checkoutVersuche,
        checkoutTreffer,
        checkoutQuote,
        anzahl180er: prev.anzahl180er + matchData.count180,
        anzahl140Plus: prev.anzahl140Plus + matchData.count140Plus,
        anzahl100Plus: prev.anzahl100Plus + matchData.count100Plus,
        highestScore: Math.max(prev.highestScore, matchData.highestVisit),
        highestCheckout: Math.max(prev.highestCheckout, matchData.highestCheckout),
        averageHistory: [...prev.averageHistory.slice(-19), matchData.matchAverage],
        first9Darts,
        first9Points,
        first9Average,
        bestLegDarts,
      },
    };
  });
}

export function applyCricketMatchToProfiles(
  profiles: SpielerProfil[],
  participantIds: number[],
  winnerId: number,
  options?: { variant?: CricketVariant; summary?: CricketMatchPlayerSummary[] }
): SpielerProfil[] {
  const idSet = new Set(participantIds);
  const variant = options?.variant;
  const summary = options?.summary;

  return profiles.map((profile) => {
    if (!idSet.has(profile.id)) return profile;
    const prev = profile.statistiken;
    const matchData = summary?.find((s) => s.id === profile.id);
    const cricketSpiele = prev.cricketSpiele + 1;
    const cricketSiege = prev.cricketSiege + (winnerId === profile.id ? 1 : 0);
    const cricketStandardSpiele =
      prev.cricketStandardSpiele + (variant === 'standard' ? 1 : 0);
    const cricketCutThroatSpiele =
      prev.cricketCutThroatSpiele + (variant === 'cutthroat' ? 1 : 0);
    const cricketTotalMarks = prev.cricketTotalMarks + (matchData?.totalMarks ?? 0);
    const cricketTotalDarts = prev.cricketTotalDarts + (matchData?.dartsThrown ?? 0);
    const cricketMprHistory = matchData
      ? [...prev.cricketMprHistory.slice(-19), matchData.mpr]
      : prev.cricketMprHistory;

    return {
      ...profile,
      statistiken: {
        ...prev,
        gespielteSpiele: prev.gespielteSpiele + 1,
        gewonneneSpiele: prev.gewonneneSpiele + (winnerId === profile.id ? 1 : 0),
        cricketSpiele,
        cricketSiege,
        cricketStandardSpiele,
        cricketCutThroatSpiele,
        cricketTotalMarks,
        cricketTotalDarts,
        cricketMprHistory,
      },
    };
  });
}

export type StatsTimeRange = 'all' | 'today' | '30d' | 'year';

export interface AggregatedPeriodStats {
  gespielteSpiele: number;
  gewonneneSpiele: number;
  winRate: number | null;
  x01Spiele: number;
  threeDartAverage: number | null;
  first9Average: number | null;
  checkoutPercent: number | null;
  bestLegDarts: number | null;
  anzahl180er: number;
  anzahl140Plus: number | null;
  anzahl100Plus: number | null;
  highestScore: number | null;
  highestCheckout: number | null;
  averageHistory: number[];
  cricketSpiele: number;
  cricketSiege: number;
  cricketWinRate: number | null;
  cricketStandardSpiele: number;
  cricketCutThroatSpiele: number;
  cricketMpr: number | null;
  cricketMprHistory: number[];
}

export interface HeadToHeadPlayerStats {
  id: number;
  wins: number;
  winRate: number | null;
  x01Matches: number;
  threeDartAverage: number | null;
  first9Average: number | null;
  bestVisit: number | null;
  bestCheckout: number | null;
  cricketMatches: number;
  cricketMpr: number | null;
}

export interface HeadToHeadSummary {
  totalMatches: number;
  draws: number;
  playerA: HeadToHeadPlayerStats;
  playerB: HeadToHeadPlayerStats;
  currentStreak: {
    playerId: number | null;
    count: number;
  };
  matches: MatchRecord[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);

const meanOf = (values: number[]): number | null =>
  values.length > 0 ? values.reduce((sum, v) => sum + v, 0) / values.length : null;

const getParticipant = (
  match: MatchRecord,
  playerId: number
): MatchParticipantRecord | undefined => {
  const participants = match.summary?.participants;
  if (!Array.isArray(participants)) return undefined;
  return participants.find((p) => p.id === playerId && !p.isBot);
};

const sortByPlayedAtDesc = (matches: MatchRecord[]): MatchRecord[] =>
  [...matches].sort((a, b) => {
    const ta = Date.parse(a.playedAt);
    const tb = Date.parse(b.playedAt);
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
    if (Number.isNaN(ta)) return 1;
    if (Number.isNaN(tb)) return -1;
    return tb - ta;
  });

export function filterMatchesByTimeRange(
  matches: MatchRecord[],
  range: StatsTimeRange,
  now: Date = new Date()
): MatchRecord[] {
  if (range === 'all') return matches;

  const nowMs = now.getTime();
  const cutoff30d = nowMs - 30 * MS_PER_DAY;
  const nowYear = now.getFullYear();
  const nowMonth = now.getMonth();
  const nowDate = now.getDate();

  return matches.filter((match) => {
    const ts = Date.parse(match.playedAt);
    if (Number.isNaN(ts)) return false;
    const d = new Date(ts);
    if (range === 'today') {
      return d.getFullYear() === nowYear && d.getMonth() === nowMonth && d.getDate() === nowDate;
    }
    if (range === '30d') {
      return ts >= cutoff30d && ts <= nowMs + MS_PER_DAY;
    }
    // range === 'year'
    return d.getFullYear() === nowYear;
  });
}

export function aggregatePlayerStatsFromMatches(
  matches: MatchRecord[],
  playerId: number
): AggregatedPeriodStats {
  const relevant = sortByPlayedAtDesc(matches).filter((m) => Boolean(getParticipant(m, playerId)));

  let gewonneneSpiele = 0;
  let x01Spiele = 0;
  let anzahl180er = 0;
  let bestLegDarts: number | null = null;
  let highestScore: number | null = null;
  let highestCheckout: number | null = null;

  let cricketSpiele = 0;
  let cricketSiege = 0;
  let cricketStandardSpiele = 0;
  let cricketCutThroatSpiele = 0;

  const x01Averages: number[] = [];
  const x01First9: number[] = [];
  const x01Checkouts: number[] = [];
  const cricketMprs: number[] = [];
  const x01ChronoAverages: number[] = [];
  const cricketChronoMprs: number[] = [];

  for (const match of relevant) {
    const p = getParticipant(match, playerId);
    if (!p) continue;
    const won = match.winnerId === playerId;
    if (won) gewonneneSpiele += 1;

    if (match.mode === 'x01') {
      x01Spiele += 1;
      if (isFiniteNumber(p.average)) {
        x01Averages.push(p.average);
        x01ChronoAverages.push(p.average);
      }
      if (isFiniteNumber(p.first9Average)) {
        x01First9.push(p.first9Average);
      }
      if (isFiniteNumber(p.checkoutPercent)) {
        x01Checkouts.push(p.checkoutPercent);
      }
      if (isFiniteNumber(p.bestLegDarts) && p.bestLegDarts > 0) {
        bestLegDarts = bestLegDarts === null ? p.bestLegDarts : Math.min(bestLegDarts, p.bestLegDarts);
      }
      if (isFiniteNumber(p.count180) && p.count180 > 0) {
        anzahl180er += p.count180;
      }
      if (isFiniteNumber(p.bestVisit)) {
        highestScore = highestScore === null ? p.bestVisit : Math.max(highestScore, p.bestVisit);
      }
      if (isFiniteNumber(p.highestCheckout) && p.highestCheckout > 0) {
        highestCheckout =
          highestCheckout === null ? p.highestCheckout : Math.max(highestCheckout, p.highestCheckout);
      }
    } else if (match.mode === 'cricket') {
      cricketSpiele += 1;
      if (won) cricketSiege += 1;
      const variant = (match.summary?.variant ?? '').toLowerCase();
      if (variant.includes('cut')) {
        cricketCutThroatSpiele += 1;
      } else {
        cricketStandardSpiele += 1;
      }
      if (isFiniteNumber(p.mpr)) {
        cricketMprs.push(p.mpr);
        cricketChronoMprs.push(p.mpr);
      }
    }
  }

  const gespielteSpiele = relevant.length;

  return {
    gespielteSpiele,
    gewonneneSpiele,
    winRate: gespielteSpiele > 0 ? (gewonneneSpiele / gespielteSpiele) * 100 : null,
    x01Spiele,
    threeDartAverage: meanOf(x01Averages),
    first9Average: meanOf(x01First9),
    checkoutPercent: meanOf(x01Checkouts),
    bestLegDarts,
    anzahl180er,
    anzahl140Plus: null,
    anzahl100Plus: null,
    highestScore,
    highestCheckout,
    averageHistory: x01ChronoAverages.reverse().slice(-20),
    cricketSpiele,
    cricketSiege,
    cricketWinRate: cricketSpiele > 0 ? (cricketSiege / cricketSpiele) * 100 : null,
    cricketStandardSpiele,
    cricketCutThroatSpiele,
    cricketMpr: meanOf(cricketMprs),
    cricketMprHistory: cricketChronoMprs.reverse().slice(-20),
  };
}

function createEmptyH2HPlayerStats(id: number): HeadToHeadPlayerStats {
  return {
    id,
    wins: 0,
    winRate: null,
    x01Matches: 0,
    threeDartAverage: null,
    first9Average: null,
    bestVisit: null,
    bestCheckout: null,
    cricketMatches: 0,
    cricketMpr: null,
  };
}

export function computeHeadToHeadStats(
  matches: MatchRecord[],
  playerAId: number,
  playerBId: number
): HeadToHeadSummary {
  if (playerAId === playerBId) {
    return {
      totalMatches: 0,
      draws: 0,
      playerA: createEmptyH2HPlayerStats(playerAId),
      playerB: createEmptyH2HPlayerStats(playerBId),
      currentStreak: { playerId: null, count: 0 },
      matches: [],
    };
  }

  const directDuels = sortByPlayedAtDesc(
    matches.filter((m) => Boolean(getParticipant(m, playerAId)) && Boolean(getParticipant(m, playerBId)))
  );

  const buildPlayerStats = (id: number): HeadToHeadPlayerStats => {
    let wins = 0;
    let x01Matches = 0;
    let cricketMatches = 0;
    let bestVisit: number | null = null;
    let bestCheckout: number | null = null;
    const x01Averages: number[] = [];
    const x01First9: number[] = [];
    const cricketMprs: number[] = [];

    for (const match of directDuels) {
      const p = getParticipant(match, id);
      if (!p) continue;
      if (match.winnerId === id) wins += 1;

      if (match.mode === 'x01') {
        x01Matches += 1;
        if (isFiniteNumber(p.average)) x01Averages.push(p.average);
        if (isFiniteNumber(p.first9Average)) x01First9.push(p.first9Average);
        if (isFiniteNumber(p.bestVisit)) {
          bestVisit = bestVisit === null ? p.bestVisit : Math.max(bestVisit, p.bestVisit);
        }
        if (isFiniteNumber(p.highestCheckout) && p.highestCheckout > 0) {
          bestCheckout =
            bestCheckout === null ? p.highestCheckout : Math.max(bestCheckout, p.highestCheckout);
        }
      } else if (match.mode === 'cricket') {
        cricketMatches += 1;
        if (isFiniteNumber(p.mpr)) cricketMprs.push(p.mpr);
      }
    }

    return {
      id,
      wins,
      winRate: directDuels.length > 0 ? (wins / directDuels.length) * 100 : null,
      x01Matches,
      threeDartAverage: meanOf(x01Averages),
      first9Average: meanOf(x01First9),
      bestVisit,
      bestCheckout,
      cricketMatches,
      cricketMpr: meanOf(cricketMprs),
    };
  };

  const playerA = buildPlayerStats(playerAId);
  const playerB = buildPlayerStats(playerBId);
  const draws = directDuels.length - playerA.wins - playerB.wins;

  let streakPlayerId: number | null = null;
  let streakCount = 0;
  for (const match of directDuels) {
    if (match.winnerId !== playerAId && match.winnerId !== playerBId) {
      break;
    }
    if (streakPlayerId === null) {
      streakPlayerId = match.winnerId;
      streakCount = 1;
    } else if (match.winnerId === streakPlayerId) {
      streakCount += 1;
    } else {
      break;
    }
  }

  return {
    totalMatches: directDuels.length,
    draws,
    playerA,
    playerB,
    currentStreak: { playerId: streakPlayerId, count: streakCount },
    matches: directDuels,
  };
}
