import {
  CricketMatchPlayerSummary,
  CricketVariant,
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
