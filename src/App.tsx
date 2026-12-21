import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ActiveMatchSnapshot,
  AppSettings,
  CricketMatchPlayerSummary,
  GameConfig,
  SpielerProfil,
  X01MatchPlayerSummary,
} from './types';
import { UpdateInfo, getPlatformBridge } from './platform';
import { X01EngineState, getOutModeLabel } from './lib/x01Engine';
import { CricketEngineState } from './lib/cricketEngine';
import { AtcEngineState } from './lib/aroundTheClockEngine';
import { ShanghaiEngineState } from './lib/shanghaiEngine';
import { KillerEngineState } from './lib/killerEngine';
import { HalveItEngineState } from './lib/halveItEngine';
import { createEmptyStats } from './lib/storage';
import {
  TournamentMatch,
  TournamentState,
  buildTournamentMatchConfig,
  findTournamentMatch,
  formatTournamentDistanceLabel,
  getMatchRoundLabelKey,
  getTournamentMatchDistance,
  recordTournamentMatchWinner,
} from './lib/tournamentEngine';
import {
  LeagueMatch,
  LeagueState,
  recordLeagueMatchResult,
} from './lib/leagueEngine';
import {
  buildLeagueCompetitionRecord,
  buildTournamentCompetitionRecord,
} from './lib/competitions';
import { ScoreboardX01TournamentContext } from './lib/scoreboard';
import { getVersionDisplayInfo } from './lib/version';
import { AppScreen, getEscapeTargetScreen } from './lib/menuNavigation';
import MainMenu from './screens/MainMenu';
import TrainingMenu from './screens/TrainingMenu';
import ProfileManager from './screens/ProfileManager';
import GameSetup from './screens/GameSetup';
import SettingsScreen from './screens/SettingsScreen';
import GameScreen from './screens/GameScreen';
import CricketScreen from './screens/CricketScreen';
import StatisticsScreen from './screens/StatisticsScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import CheckoutTrainerScreen from './screens/CheckoutTrainerScreen';
import Bobs27Screen from './screens/Bobs27Screen';
import JdcChallengeScreen from './screens/JdcChallengeScreen';
import CustomSegmentScreen from './screens/CustomSegmentScreen';
import TournamentScreen from './screens/TournamentScreen';
import AroundTheClockScreen from './screens/AroundTheClockScreen';
import ShanghaiScreen from './screens/ShanghaiScreen';
import KillerScreen from './screens/KillerScreen';
import HalveItScreen from './screens/HalveItScreen';
import ConfirmationModal from './components/ConfirmationModal';
import { useSettings } from './hooks/useSettings';
import { useProfiles } from './hooks/useProfiles';
import { useFullscreenToggle, useIsDesktop } from './hooks/usePlatform';
import { useI18n } from './hooks/useI18n';

interface ActiveGameState {
  players: SpielerProfil[];
  config: GameConfig;
  initialEngineState?: unknown;
  tournamentContext?: ScoreboardX01TournamentContext;
  tournamentMatchId?: string;
  leagueMatchId?: string;
}

function formatResumeLabel(snapshot: ActiveMatchSnapshot): string {
  const names = snapshot.players.map((p) => p.name).join(' vs. ');
  if (typeof snapshot.config.mode === 'number') {
    return `${snapshot.config.mode} (${getOutModeLabel(snapshot.config.outMode)}) — ${names}`;
  }
  if (snapshot.config.mode === 'atc') {
    return `Around the Clock — ${names}`;
  }
  if (snapshot.config.mode === 'shanghai') {
    return `Shanghai — ${names}`;
  }
  if (snapshot.config.mode === 'killer') {
    return `Killer — ${names}`;
  }
  if (snapshot.config.mode === 'halveit') {
    return `Halve-It — ${names}`;
  }
  const variant = snapshot.config.variant === 'cutthroat' ? 'Cut-Throat' : 'Standard';
  return `Cricket (${variant}) — ${names}`;
}

const App: React.FC = () => {
  const {
    players,
    isHydrated,
    storageError,
    clearStorageError,
    addPlayer,
    updatePlayer,
    deletePlayer,
    importPlayers,
    recordX01Match,
    recordCricketMatch,
  } = useProfiles();

  const bridge = getPlatformBridge();
  const isDesktop = useIsDesktop();
  const toggleFullscreen = useFullscreenToggle();
  const [currentScreen, setCurrentScreen] = useState<AppScreen>(() =>
    players.length === 0 ? 'welcome' : 'main'
  );
  const [gameState, setGameState] = useState<ActiveGameState | null>(null);
  const [resumableMatch, setResumableMatch] = useState<ActiveMatchSnapshot | null>(null);
  const [viewingPlayerId, setViewingPlayerId] = useState<number | null>(null);
  const [playerToDelete, setPlayerToDelete] = useState<SpielerProfil | null>(null);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [availableUpdate, setAvailableUpdate] = useState<UpdateInfo | null>(null);
  const [updateProgress, setUpdateProgress] = useState<number | null>(null);
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const { settings, updateSetting, replaceSettings } = useSettings();
  const { language, setLanguage, t } = useI18n();
  const gameStateRef = useRef<ActiveGameState | null>(gameState);
  const activeMatchEpochRef = useRef<number>(0);
  gameStateRef.current = gameState;

  // Non-blocking background update check on Desktop startup (silent when offline)
  useEffect(() => {
    if (!bridge.supportsAutoUpdate || !bridge.checkForUpdates) return;
    let cancelled = false;
    void bridge
      .checkForUpdates()
      .then((info) => {
        if (!cancelled && info) {
          setAvailableUpdate(info);
        }
      })
      .catch(() => {
        // Offline / unreachable — never block or crash app startup
      });
    return () => {
      cancelled = true;
    };
  }, [bridge]);

  const handleInstallUpdate = async () => {
    if (!bridge.downloadAndInstallUpdate) return;
    setUpdating(true);
    setUpdateError(null);
    setUpdateProgress(0);
    const res = await bridge.downloadAndInstallUpdate((pct) => setUpdateProgress(pct));
    if (!res.ok) {
      setUpdating(false);
      setUpdateError(res.error ?? t('update.upToDate'));
    }
  };

  // Keep TV-Scoreboard button state synced when supported (Desktop only)
  useEffect(() => {
    if (!bridge.supportsScoreboard || !bridge.isScoreboardOpen) return;
    void bridge.isScoreboardOpen().then(setScoreboardOpen);
  }, [bridge, currentScreen]);

  const handleToggleScoreboard = async () => {
    if (!bridge.supportsScoreboard) return;
    const isOpen = (await bridge.isScoreboardOpen?.()) ?? false;
    if (isOpen) {
      await bridge.closeScoreboardWindow?.();
      setScoreboardOpen(false);
    } else {
      const res = await bridge.openScoreboardWindow?.();
      setScoreboardOpen(Boolean(res?.ok));
    }
  };

  // Global F11 fullscreen toggle & Esc back-navigation for non-game screens (desktop keyboard-first)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (
        isDesktop &&
        e.key === 'Escape' &&
        !playerToDelete &&
        !document.querySelector('[role="dialog"]') &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        const escapeTarget = getEscapeTargetScreen(currentScreen);
        if (escapeTarget) {
          e.preventDefault();
          setCurrentScreen(escapeTarget);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentScreen, isDesktop, playerToDelete, toggleFullscreen]);

  // Keep welcome screen synchronized with player count after hydration
  useEffect(() => {
    if (!isHydrated) return;
    if (players.length === 0 && currentScreen !== 'welcome') {
      setCurrentScreen('welcome');
    } else if (players.length > 0 && currentScreen === 'welcome') {
      setCurrentScreen('main');
    }
  }, [isHydrated, players.length, currentScreen]);

  // Check for saved active match once hydrated
  useEffect(() => {
    if (!isHydrated) return;
    let cancelled = false;
    void bridge.loadActiveMatch().then((saved) => {
      if (cancelled || !saved || !Array.isArray(saved.players) || saved.players.length === 0) return;
      setResumableMatch(saved);
    });
    return () => {
      cancelled = true;
    };
  }, [bridge, isHydrated]);

  const handleEngineChange = useCallback(
    (
      engineState:
        | X01EngineState
        | CricketEngineState
        | AtcEngineState
        | ShanghaiEngineState
        | KillerEngineState
        | HalveItEngineState
    ) => {
      const active = gameStateRef.current;
      if (!active) return;

      // Clear saved match when a winner has been decided
      const hasWinner =
        'matchWinnerId' in engineState
          ? engineState.matchWinnerId !== null
          : engineState.winnerId !== null;
      if (hasWinner) {
        activeMatchEpochRef.current += 1;
        void bridge.clearActiveMatch();
        setResumableMatch(null);
        return;
      }

      const epoch = activeMatchEpochRef.current;
      void bridge
        .saveActiveMatch({
          savedAt: new Date().toISOString(),
          players: active.players,
          config: active.config,
          engineState,
        })
        .then((res) => {
          // If the match ended/aborted while saving was in flight, ensure it is cleared
          if (epoch !== activeMatchEpochRef.current) {
            void bridge.clearActiveMatch();
            return;
          }
          if (!res.ok) {
            console.error('Auto-save failed:', res.error);
          }
        });
    },
    [bridge]
  );

  const handleDeletePlayer = (id: number) => {
    const player = players.find((p) => p.id === id);
    if (player) setPlayerToDelete(player);
  };

  const handleConfirmDelete = () => {
    if (!playerToDelete) return;
    deletePlayer(playerToDelete.id);
    setPlayerToDelete(null);
  };

  const handleStartGame = (selectedPlayers: SpielerProfil[], config: GameConfig) => {
    activeMatchEpochRef.current += 1;
    setResumableMatch(null);
    setGameState({ players: selectedPlayers, config });
    setCurrentScreen('game');
  };

  const handleResumeMatch = () => {
    if (!resumableMatch) return;
    activeMatchEpochRef.current += 1;
    setGameState({
      players: resumableMatch.players,
      config: resumableMatch.config,
      initialEngineState: resumableMatch.engineState,
    });
    setResumableMatch(null);
    setCurrentScreen('game');
  };

  const handleDiscardMatch = () => {
    activeMatchEpochRef.current += 1;
    setResumableMatch(null);
    void bridge.clearActiveMatch();
  };

  const handleRecordX01Match = useCallback(
    (summary: X01MatchPlayerSummary[], winnerId: number) => {
      recordX01Match(summary, winnerId);
      const active = gameStateRef.current;
      if (active && typeof active.config.mode === 'number') {
        const winnerName = summary.find((s) => s.id === winnerId)?.name ?? '—';
        const isSetPlay = Boolean(active.config.setsToWin && active.config.setsToWin > 1);
        const hasHandicap = summary.some(
          (s) => typeof s.startingScore === 'number' && s.startingScore !== active.config.mode
        );
        const isTeam = Boolean(active.config.teamMode && summary.length === 4);
        const variantParts = [
          `${active.config.mode}`,
          getOutModeLabel(active.config.outMode),
          ...(isSetPlay ? [`First to ${active.config.setsToWin} Sets`] : []),
          ...(hasHandicap ? ['Handicap'] : []),
          ...(isTeam ? ['2v2'] : []),
        ];
        void bridge.saveMatch({
          mode: 'x01',
          playedAt: new Date().toISOString(),
          winnerId,
          summary: {
            variant: variantParts.join(' · '),
            winnerName,
            participants: summary.map((s) => ({
              id: s.id,
              name: s.name,
              isBot: s.isBot,
              ...(isTeam && s.teamIndex !== undefined ? { teamIndex: s.teamIndex } : {}),
              ...(isTeam && s.teamName ? { teamName: s.teamName } : {}),
              ...(hasHandicap && typeof s.startingScore === 'number'
                ? { startingScore: s.startingScore }
                : {}),
              legsWon: s.legsWon,
              ...(isSetPlay ? { setsWon: s.setsWon ?? 0 } : {}),
              average: Number(s.matchAverage.toFixed(2)),
              first9Average: Number(s.first9Average.toFixed(2)),
              checkoutPercent:
                s.checkoutAttempts > 0
                  ? Number(((s.checkoutHits / s.checkoutAttempts) * 100).toFixed(1))
                  : 0,
              bestVisit: s.highestVisit,
              bestLegDarts: s.bestLegDarts ?? undefined,
              count180: s.count180,
              highestCheckout: s.highestCheckout,
              ...(s.segmentHits && Object.keys(s.segmentHits).length > 0
                ? { segmentHits: s.segmentHits }
                : {}),
              ...(s.doubleStats && Object.keys(s.doubleStats).length > 0
                ? { doubleStats: s.doubleStats }
                : {}),
            })),
          },
        });
      }
      void bridge.clearActiveMatch();
    },
    [bridge, recordX01Match]
  );

  const handleStartTournamentMatch = (match: TournamentMatch, tournament: TournamentState) => {
    if (!match.player1 || !match.player2) return;
    const toProfile = (tp: { id: number; name: string; isBot?: boolean }): SpielerProfil => {
      const existing = players.find((p) => p.id === tp.id);
      if (existing) return existing;
      return {
        id: tp.id,
        name: tp.name,
        ...(tp.isBot ? { isBot: true, botTargetAverage: 55, botTargetMpr: 2.0 } : {}),
        statistiken: createEmptyStats(),
      };
    };

    const matchPlayers: SpielerProfil[] =
      tournament.config.teamMode && match.player1.members && match.player2.members
        ? [
            toProfile(match.player1.members[0]),
            toProfile(match.player2.members[0]),
            toProfile(match.player1.members[1]),
            toProfile(match.player2.members[1]),
          ]
        : [toProfile(match.player1), toProfile(match.player2)];

    const matchConfig = buildTournamentMatchConfig(tournament, match);
    const roundLabelKey = getMatchRoundLabelKey(tournament, match);
    const distance = getTournamentMatchDistance(tournament, match);
    const distanceLabel =
      tournament.config.discipline === 'cricket'
        ? tournament.config.cricketVariant === 'cutthroat'
          ? 'Cut-Throat'
          : 'Standard'
        : formatTournamentDistanceLabel(distance.legsToWin, distance.setsToWin);

    activeMatchEpochRef.current += 1;
    setResumableMatch(null);
    updateSetting('activeTournament', { ...tournament, activeMatchId: match.id });
    setGameState({
      players: matchPlayers,
      config: matchConfig,
      tournamentMatchId: match.id,
      tournamentContext: {
        tournamentName: tournament.name,
        roundLabel: t(roundLabelKey),
        distanceLabel,
      },
    });
    setCurrentScreen('game');
  };

  const handleStartLeagueMatch = (match: LeagueMatch, league: LeagueState) => {
    const toProfile = (tp: { id: number; name: string; isBot?: boolean }): SpielerProfil => {
      const existing = players.find((p) => p.id === tp.id);
      if (existing) return existing;
      return {
        id: tp.id,
        name: tp.name,
        ...(tp.isBot ? { isBot: true, botTargetAverage: 55, botTargetMpr: 2.0 } : {}),
        statistiken: createEmptyStats(),
      };
    };

    const isCricket = league.config.discipline === 'cricket';
    const matchConfig: GameConfig = isCricket
      ? {
          mode: 'cricket',
          variant: league.config.cricketVariant === 'cutthroat' ? 'cutthroat' : 'standard',
        }
      : {
          mode: league.config.mode,
          legsToWin: league.config.legsToWin,
          ...(league.config.setsToWin && league.config.setsToWin > 1
            ? { setsToWin: league.config.setsToWin }
            : {}),
          outMode: league.config.outMode,
          inMode: league.config.inMode,
        };

    const legLabel = league.config.doubleRoundRobin
      ? ` · ${match.isReturnLeg ? t('league.returnLeg') : t('league.firstLeg')}`
      : '';
    const distanceLabel = isCricket
      ? league.config.cricketVariant === 'cutthroat'
        ? 'Cut-Throat'
        : 'Standard'
      : formatTournamentDistanceLabel(league.config.legsToWin, league.config.setsToWin ?? 1);

    activeMatchEpochRef.current += 1;
    setResumableMatch(null);
    updateSetting('activeLeague', { ...league, activeMatchId: match.id });
    setGameState({
      players: [toProfile(match.player1), toProfile(match.player2)],
      config: matchConfig,
      leagueMatchId: match.id,
      tournamentContext: {
        tournamentName: league.name,
        roundLabel: `${t('league.round', { n: match.roundNumber })}${legLabel}`,
        distanceLabel,
      },
    });
    setCurrentScreen('game');
  };

  const handleGameEndX01 = (summary: X01MatchPlayerSummary[], winnerId: number) => {
    const active = gameStateRef.current;
    handleRecordX01Match(summary, winnerId);

    if (active?.leagueMatchId && settings.activeLeague) {
      const winner = summary.find((s) => s.id === winnerId);
      const loser = summary.find((s) => s.id !== winnerId);
      const isSetPlay = Boolean(
        typeof active.config.mode === 'number' &&
          active.config.setsToWin &&
          active.config.setsToWin > 1
      );
      const nextLeague = recordLeagueMatchResult(
        settings.activeLeague,
        active.leagueMatchId,
        winnerId,
        isSetPlay ? (winner?.totalLegsWon ?? winner?.legsWon ?? 0) : (winner?.legsWon ?? 0),
        isSetPlay ? (loser?.totalLegsWon ?? loser?.legsWon ?? 0) : (loser?.legsWon ?? 0),
        {
          ...(isSetPlay ? { winnerSets: winner?.setsWon ?? 0, loserSets: loser?.setsWon ?? 0 } : {}),
          winnerAverage: winner?.matchAverage ?? 0,
          loserAverage: loser?.matchAverage ?? 0,
        }
      );
      updateSetting('activeLeague', nextLeague);
      void bridge.saveCompetition(buildLeagueCompetitionRecord(nextLeague));
      setGameState(null);
      setCurrentScreen('tournament');
      return;
    }

    if (active?.tournamentMatchId && settings.activeTournament) {
      const tournament = settings.activeTournament;
      const match = findTournamentMatch(tournament, active.tournamentMatchId);
      const isTeam = Boolean(tournament.config.teamMode && match?.player1 && match?.player2);

      let tournamentWinnerId = winnerId;
      let scoreLabel: string | undefined;

      if (isTeam && match?.player1 && match?.player2) {
        const winningSummary = summary.find((s) => s.id === winnerId);
        const losingSummary = summary.find((s) => s.teamIndex !== winningSummary?.teamIndex);
        tournamentWinnerId =
          winningSummary?.teamIndex === 1 ? match.player2.id : match.player1.id;
        if (winningSummary && losingSummary) {
          const isSetPlay = Boolean(
            typeof active.config.mode === 'number' &&
              active.config.setsToWin &&
              active.config.setsToWin > 1
          );
          scoreLabel = isSetPlay
            ? `${winningSummary.setsWon ?? 0}–${losingSummary.setsWon ?? 0} S`
            : `${winningSummary.legsWon}–${losingSummary.legsWon}`;
        }
      } else {
        const winner = summary.find((s) => s.id === winnerId);
        const loser = summary.find((s) => s.id !== winnerId);
        if (winner && loser) {
          const isSetPlay = Boolean(
            typeof active.config.mode === 'number' &&
              active.config.setsToWin &&
              active.config.setsToWin > 1
          );
          scoreLabel = isSetPlay
            ? `${winner.setsWon ?? 0}–${loser.setsWon ?? 0} S`
            : `${winner.legsWon}–${loser.legsWon}`;
        }
      }

      const nextTournament = recordTournamentMatchWinner(
        tournament,
        active.tournamentMatchId,
        tournamentWinnerId,
        scoreLabel
      );
      updateSetting('activeTournament', nextTournament);
      void bridge.saveCompetition(buildTournamentCompetitionRecord(nextTournament));
      setGameState(null);
      setCurrentScreen('tournament');
      return;
    }

    setGameState(null);
    setCurrentScreen('main');
  };

  const handleRecordCricketMatch = useCallback(
    (winnerId: number, summary: CricketMatchPlayerSummary[]) => {
      const active = gameStateRef.current;
      if (!active || active.config.mode !== 'cricket') return;
      const variant = active.config.variant;
      recordCricketMatch(
        active.players.map((p) => p.id),
        winnerId,
        { variant, summary }
      );
      const winnerName = summary.find((s) => s.id === winnerId)?.name ?? '—';
      void bridge.saveMatch({
        mode: 'cricket',
        playedAt: new Date().toISOString(),
        winnerId,
        summary: {
          variant: variant === 'cutthroat' ? 'Cut-Throat' : 'Standard',
          winnerName,
          participants: summary.map((s) => ({
            id: s.id,
            name: s.name,
            score: s.score,
            mpr: Number(s.mpr.toFixed(2)),
            totalMarks: s.totalMarks,
          })),
        },
      });
      void bridge.clearActiveMatch();
    },
    [bridge, recordCricketMatch]
  );

  const handleGameEndCricket = (winnerId: number, summary: CricketMatchPlayerSummary[]) => {
    const active = gameStateRef.current;
    handleRecordCricketMatch(winnerId, summary);

    if (active?.leagueMatchId && settings.activeLeague) {
      const winner = summary.find((s) => s.id === winnerId);
      const loser = summary.find((s) => s.id !== winnerId);
      const nextLeague = recordLeagueMatchResult(
        settings.activeLeague,
        active.leagueMatchId,
        winnerId,
        1,
        0,
        {
          winnerAverage: winner?.mpr ?? 0,
          loserAverage: loser?.mpr ?? 0,
        }
      );
      updateSetting('activeLeague', nextLeague);
      void bridge.saveCompetition(buildLeagueCompetitionRecord(nextLeague));
      setGameState(null);
      setCurrentScreen('tournament');
      return;
    }

    if (active?.tournamentMatchId && settings.activeTournament) {
      const tournament = settings.activeTournament;
      const match = findTournamentMatch(tournament, active.tournamentMatchId);
      const isTeam = Boolean(tournament.config.teamMode && match?.player1 && match?.player2);

      let tournamentWinnerId = winnerId;
      let scoreLabel: string | undefined;

      if (isTeam && match?.player1 && match?.player2) {
        const winningSummary = summary.find((s) => s.id === winnerId);
        const losingSummary = summary.find((s) => s.teamIndex !== winningSummary?.teamIndex);
        tournamentWinnerId =
          winningSummary?.teamIndex === 1 ? match.player2.id : match.player1.id;
        if (winningSummary && losingSummary) {
          scoreLabel = `${winningSummary.score}–${losingSummary.score}`;
        }
      } else {
        const winner = summary.find((s) => s.id === winnerId);
        const loser = summary.find((s) => s.id !== winnerId);
        if (winner && loser) {
          scoreLabel = `${winner.score}–${loser.score}`;
        }
      }

      const nextTournament = recordTournamentMatchWinner(
        tournament,
        active.tournamentMatchId,
        tournamentWinnerId,
        scoreLabel
      );
      updateSetting('activeTournament', nextTournament);
      void bridge.saveCompetition(buildTournamentCompetitionRecord(nextTournament));
      setGameState(null);
      setCurrentScreen('tournament');
      return;
    }

    setGameState(null);
    setCurrentScreen('main');
  };

  const handleImportBackup = (
    importedPlayers: SpielerProfil[],
    importedSettings?: Partial<AppSettings>
  ) => {
    importPlayers(importedPlayers);
    if (importedSettings) {
      replaceSettings(importedSettings);
    }
  };

  const handleViewStats = (player: SpielerProfil) => {
    setViewingPlayerId(player.id);
    setCurrentScreen('stats');
  };

  const handleBackToMain = () => {
    const wasTournament = Boolean(
      gameStateRef.current?.tournamentMatchId || gameStateRef.current?.leagueMatchId
    );
    activeMatchEpochRef.current += 1;
    setGameState(null);
    setResumableMatch(null);
    void bridge.clearActiveMatch();
    if (bridge.supportsScoreboard) {
      void bridge.emitGameState?.({ mode: 'idle' });
    }
    setCurrentScreen(wasTournament ? 'tournament' : 'main');
  };

  if (!isHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas text-ink-muted text-sm font-semibold">
        {t('common.loading')}
      </div>
    );
  }

  const viewingPlayer =
    viewingPlayerId !== null ? players.find((p) => p.id === viewingPlayerId) ?? null : null;

  const isGameScreen = currentScreen === 'game' && gameState !== null && players.length > 0;

  const mainMenuEl = (
    <MainMenu
      onNavigate={setCurrentScreen}
      resumableMatchLabel={resumableMatch ? formatResumeLabel(resumableMatch) : null}
      onResumeMatch={handleResumeMatch}
      onDiscardMatch={handleDiscardMatch}
    />
  );

  const renderScreen = () => {
    if (players.length === 0) {
      return <WelcomeScreen onProfileCreate={addPlayer} />;
    }

    switch (currentScreen) {
      case 'profiles':
        return (
          <ProfileManager
            players={players}
            onAddPlayer={addPlayer}
            onUpdatePlayer={updatePlayer}
            onDeletePlayer={handleDeletePlayer}
            onViewStats={handleViewStats}
            onBack={() => setCurrentScreen('main')}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            players={players}
            onImportBackup={handleImportBackup}
            onBack={() => setCurrentScreen('main')}
          />
        );
      case 'training':
        return (
          <TrainingMenu
            onNavigate={setCurrentScreen}
            onBack={() => setCurrentScreen('main')}
          />
        );
      case 'setup':
      case 'bot-setup':
        return (
          <GameSetup
            allPlayers={players}
            initialBotEnabled={currentScreen === 'bot-setup'}
            onStartGame={handleStartGame}
            onBack={() => setCurrentScreen(currentScreen === 'bot-setup' ? 'training' : 'main')}
          />
        );
      case 'checkout-trainer':
        return <CheckoutTrainerScreen onBack={() => setCurrentScreen('training')} />;
      case 'bobs27':
        return <Bobs27Screen onBack={() => setCurrentScreen('training')} />;
      case 'jdc':
        return <JdcChallengeScreen onBack={() => setCurrentScreen('training')} />;
      case 'custom-segment':
        return <CustomSegmentScreen onBack={() => setCurrentScreen('training')} />;
      case 'tournament':
        return (
          <TournamentScreen
            allPlayers={players}
            tournament={settings.activeTournament ?? null}
            league={settings.activeLeague ?? null}
            onUpdateTournament={(next) => {
              updateSetting('activeTournament', next);
              if (next) {
                void bridge.saveCompetition(buildTournamentCompetitionRecord(next));
              }
            }}
            onUpdateLeague={(next) => {
              updateSetting('activeLeague', next);
              if (next) {
                void bridge.saveCompetition(buildLeagueCompetitionRecord(next));
              }
            }}
            onStartMatch={handleStartTournamentMatch}
            onStartLeagueMatch={handleStartLeagueMatch}
            onBack={() => setCurrentScreen('main')}
          />
        );
      case 'game':
        if (gameState) {
          if (typeof gameState.config.mode === 'number') {
            return (
              <GameScreen
                players={gameState.players}
                config={gameState.config}
                tournamentContext={gameState.tournamentContext}
                initialEngineState={(gameState.initialEngineState as X01EngineState) ?? null}
                onEngineChange={handleEngineChange}
                onRecordMatch={handleRecordX01Match}
                onGameEnd={handleGameEndX01}
                onBack={handleBackToMain}
              />
            );
          }
          if (gameState.config.mode === 'atc') {
            return (
              <AroundTheClockScreen
                players={gameState.players}
                config={gameState.config}
                initialEngineState={(gameState.initialEngineState as AtcEngineState) ?? null}
                onEngineChange={handleEngineChange}
                onBack={handleBackToMain}
              />
            );
          }
          if (gameState.config.mode === 'shanghai') {
            return (
              <ShanghaiScreen
                players={gameState.players}
                config={gameState.config}
                initialEngineState={(gameState.initialEngineState as ShanghaiEngineState) ?? null}
                onEngineChange={handleEngineChange}
                onBack={handleBackToMain}
              />
            );
          }
          if (gameState.config.mode === 'killer') {
            return (
              <KillerScreen
                players={gameState.players}
                config={gameState.config}
                initialEngineState={(gameState.initialEngineState as KillerEngineState) ?? null}
                onEngineChange={handleEngineChange}
                onBack={handleBackToMain}
              />
            );
          }
          if (gameState.config.mode === 'halveit') {
            return (
              <HalveItScreen
                players={gameState.players}
                config={gameState.config}
                initialEngineState={(gameState.initialEngineState as HalveItEngineState) ?? null}
                onEngineChange={handleEngineChange}
                onBack={handleBackToMain}
              />
            );
          }
          return (
            <CricketScreen
              players={gameState.players}
              config={gameState.config}
              tournamentContext={gameState.tournamentContext}
              initialEngineState={(gameState.initialEngineState as CricketEngineState) ?? null}
              onEngineChange={handleEngineChange}
              onRecordMatch={handleRecordCricketMatch}
              onGameEnd={handleGameEndCricket}
              onBack={handleBackToMain}
            />
          );
        }
        return mainMenuEl;
      case 'stats':
        if (viewingPlayer) {
          return (
            <StatisticsScreen
              player={viewingPlayer}
              allPlayers={players}
              onBack={() => setCurrentScreen('profiles')}
            />
          );
        }
        return (
          <ProfileManager
            players={players}
            onAddPlayer={addPlayer}
            onUpdatePlayer={updatePlayer}
            onDeletePlayer={handleDeletePlayer}
            onViewStats={handleViewStats}
            onBack={() => setCurrentScreen('main')}
          />
        );
      case 'main':
      default:
        return mainMenuEl;
    }
  };

  const shortcutHint = (() => {
    if (!isDesktop || isGameScreen || players.length === 0) return null;
    if (currentScreen === 'main') {
      return (
        <>
          <span className="inline-flex items-center gap-1"><span className="kbd-badge">1–5</span> {t('footer.menu')}</span>
          {resumableMatch && (
            <span className="inline-flex items-center gap-1"><span className="kbd-badge">↵</span> {t('footer.resume')}</span>
          )}
          <span className="inline-flex items-center gap-1"><span className="kbd-badge">F11</span> {t('footer.fullscreen')}</span>
        </>
      );
    }
    if (currentScreen === 'training') {
      return (
        <>
          <span className="inline-flex items-center gap-1"><span className="kbd-badge">1–5</span> {t('footer.training')}</span>
          <span className="inline-flex items-center gap-1"><span className="kbd-badge">Esc</span> {t('footer.back')}</span>
          <span className="inline-flex items-center gap-1"><span className="kbd-badge">F11</span> {t('footer.fullscreen')}</span>
        </>
      );
    }
    return (
      <>
        <span className="inline-flex items-center gap-1"><span className="kbd-badge">Esc</span> {t('footer.back')}</span>
        <span className="inline-flex items-center gap-1"><span className="kbd-badge">F11</span> {t('footer.fullscreen')}</span>
      </>
    );
  })();

  return (
    <div
      className={`min-h-screen flex flex-col bg-canvas text-ink ${
        isGameScreen
          ? ''
          : isDesktop
            ? 'lg:h-dvh lg:flex lg:flex-col lg:overflow-hidden'
            : 'p-4 sm:p-6 safe-area lg:h-dvh lg:flex lg:flex-col lg:overflow-hidden'
      }`}
    >
      {storageError && (
        <div
          role="alert"
          className={`flex-none ${
            isDesktop ? 'mx-5 mt-3' : 'max-w-5xl w-full mx-auto mb-3'
          } px-3 py-2 rounded-md border border-board-red bg-board-red/15 text-board-red text-xs font-semibold flex items-center justify-between gap-2`}
        >
          <span>{storageError}</span>
          <button
            type="button"
            onClick={clearStorageError}
            className="text-board-red hover:underline font-bold shrink-0"
          >
            {t('common.close')}
          </button>
        </div>
      )}

      {availableUpdate && !isGameScreen && (
        <div
          role="status"
          className="flex-none mx-5 mt-3 px-4 py-2.5 rounded-md border border-accent bg-accent/15 text-ink text-xs flex flex-wrap items-center justify-between gap-3 animate-panel-enter"
        >
          <div className="min-w-0">
            <span className="font-black text-accent">
              {t('update.available', { version: availableUpdate.version })}
            </span>
            {updating && (
              <span className="ml-2 text-ink-muted tabular-nums">
                {updateProgress !== null
                  ? t('update.downloading', { percent: updateProgress })
                  : t('update.installing')}
              </span>
            )}
            {updateError && (
              <span className="ml-2 text-board-red font-semibold">{updateError}</span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={updating}
              onClick={() => void handleInstallUpdate()}
              className="min-h-[32px] px-3 rounded bg-board-green hover:bg-board-green-hover text-sisal font-bold uppercase tracking-wider text-[11px] transition-colors disabled:opacity-40"
            >
              {updating ? t('common.pleaseWait') : t('update.installNow')}
            </button>
            <button
              type="button"
              disabled={updating}
              onClick={() => setAvailableUpdate(null)}
              className="min-h-[32px] px-3 rounded border border-line bg-surface hover:bg-surface-hover text-ink-muted hover:text-ink font-bold uppercase tracking-wider text-[11px] transition-colors disabled:opacity-40"
            >
              {t('update.later')}
            </button>
          </div>
        </div>
      )}

      {!isGameScreen && players.length > 0 && (
        <header
          className={
            isDesktop
              ? 'flex-none w-full bg-panel border-b border-line px-5 h-12 flex items-center justify-between'
              : 'flex-none max-w-5xl w-full mx-auto flex items-center justify-between border-b border-line pb-3 mb-5'
          }
        >
          <div className="flex items-center gap-2.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-board-green" />
            <h1 className="text-base sm:text-lg font-black tracking-wider uppercase text-ink">
              DART SCORER <span className="text-accent">PRO</span>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            {/* Language quick toggle */}
            <div
              role="group"
              aria-label={t('settings.language')}
              className="h-7 rounded border border-line bg-surface p-0.5 flex items-center gap-0.5"
            >
              {(['en', 'de'] as const).map((lng) => (
                <button
                  key={lng}
                  type="button"
                  onClick={() => setLanguage(lng)}
                  aria-pressed={language === lng}
                  className={`h-full px-2 rounded-sm text-[10px] font-black uppercase tracking-wider transition-colors ${
                    language === lng
                      ? 'bg-accent text-canvas'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {lng.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Theme quick toggle */}
            <button
              type="button"
              onClick={() =>
                updateSetting('theme', settings.theme === 'dark' ? 'light' : 'dark')
              }
              title={
                settings.theme === 'dark'
                  ? t('common.themeLightFull')
                  : t('common.themeDarkFull')
              }
              aria-label={
                settings.theme === 'dark' ? t('common.themeLight') : t('common.themeDark')
              }
              className="h-7 px-2.5 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink flex items-center gap-1.5 transition-colors"
            >
              <span aria-hidden="true">{settings.theme === 'dark' ? '☀' : '☾'}</span>
              <span className="hidden sm:inline">
                {settings.theme === 'dark' ? t('common.themeLight') : t('common.themeDark')}
              </span>
            </button>

            {isDesktop ? (
              <>
                {bridge.supportsScoreboard && (
                  <button
                    type="button"
                    onClick={() => void handleToggleScoreboard()}
                    title={t('common.tvScoreboard')}
                    className={`h-7 px-2.5 rounded border text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors ${
                      scoreboardOpen
                        ? 'border-board-green bg-board-green/15 text-board-green'
                        : 'border-line bg-surface hover:bg-surface-hover text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        scoreboardOpen ? 'bg-board-green' : 'bg-ink-muted/50'
                      }`}
                    />
                    <span>{t('common.tvScoreboard')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  title={`${t('common.fullscreen')} (F11)`}
                  className="h-7 px-2.5 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink flex items-center gap-1.5 transition-colors"
                >
                  <span>{t('common.fullscreen')}</span>
                  <span className="kbd-badge">F11</span>
                </button>
              </>
            ) : (
              <span className="text-[11px] font-bold uppercase tracking-widest text-ink-muted hidden sm:inline">
                Tournament Terminal
              </span>
            )}
          </div>
        </header>
      )}

      <main
        key={currentScreen}
        className={`flex-1 flex flex-col min-h-0 animate-panel-enter ${
          !isGameScreen && isDesktop ? 'lg:overflow-y-auto px-5 py-4' : ''
        }`}
      >
        {renderScreen()}
      </main>

      {shortcutHint && (
        <footer className="flex-none w-full bg-panel border-t border-line px-5 h-8 flex items-center justify-between text-[11px] text-ink-muted">
          <div className="flex items-center gap-4">{shortcutHint}</div>
          <div className="flex items-center gap-3 tabular-nums font-semibold">
            <span>
              {t(players.length === 1 ? 'common.profileOne' : 'common.profileMany', {
                count: players.length,
              })}
            </span>
            <span className="text-line-strong">|</span>
            {(() => {
              const vInfo = getVersionDisplayInfo(__APP_VERSION__);
              return (
                <span className="inline-flex items-center gap-1.5">
                  <span className="text-ink font-bold">{vInfo.label}</span>
                  {vInfo.preReleaseTag && (
                    <span className="px-1.5 py-0.5 rounded bg-board-amber/20 border border-board-amber/60 text-board-amber text-[9px] font-black uppercase tracking-wider leading-none">
                      {vInfo.preReleaseTag}
                    </span>
                  )}
                </span>
              );
            })()}
          </div>
        </footer>
      )}

      {playerToDelete && (
        <ConfirmationModal
          isOpen={true}
          title={t('profiles.deleteTitle')}
          message={t('profiles.deleteMessage', { name: playerToDelete.name })}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPlayerToDelete(null)}
          confirmText={t('common.delete')}
          cancelText={t('common.cancel')}
          confirmVariant="danger"
        />
      )}
    </div>
  );
};

export default App;
