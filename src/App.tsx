import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ActiveMatchSnapshot,
  AppSettings,
  CricketMatchPlayerSummary,
  GameConfig,
  SpielerProfil,
  X01MatchPlayerSummary,
} from './types';
import { getPlatformBridge } from './platform';
import { X01EngineState, getOutModeLabel } from './lib/x01Engine';
import { CricketEngineState } from './lib/cricketEngine';
import MainMenu from './screens/MainMenu';
import ProfileManager from './screens/ProfileManager';
import GameSetup from './screens/GameSetup';
import SettingsScreen from './screens/SettingsScreen';
import GameScreen from './screens/GameScreen';
import CricketScreen from './screens/CricketScreen';
import StatisticsScreen from './screens/StatisticsScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import ConfirmationModal from './components/ConfirmationModal';
import { useSettings } from './hooks/useSettings';
import { useProfiles } from './hooks/useProfiles';
import { useFullscreenToggle, useIsDesktop } from './hooks/usePlatform';

type Screen = 'welcome' | 'main' | 'profiles' | 'settings' | 'setup' | 'bot-setup' | 'game' | 'stats';

interface ActiveGameState {
  players: SpielerProfil[];
  config: GameConfig;
  initialEngineState?: unknown;
}

function formatResumeLabel(snapshot: ActiveMatchSnapshot): string {
  const names = snapshot.players.map((p) => p.name).join(' vs. ');
  if (typeof snapshot.config.mode === 'number') {
    return `${snapshot.config.mode} (${getOutModeLabel(snapshot.config.outMode)}) — ${names}`;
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
  const [currentScreen, setCurrentScreen] = useState<Screen>(() =>
    players.length === 0 ? 'welcome' : 'main'
  );
  const [gameState, setGameState] = useState<ActiveGameState | null>(null);
  const [resumableMatch, setResumableMatch] = useState<ActiveMatchSnapshot | null>(null);
  const [viewingPlayerId, setViewingPlayerId] = useState<number | null>(null);
  const [playerToDelete, setPlayerToDelete] = useState<SpielerProfil | null>(null);
  const { replaceSettings } = useSettings();
  const gameStateRef = useRef<ActiveGameState | null>(gameState);
  const activeMatchEpochRef = useRef<number>(0);
  gameStateRef.current = gameState;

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
        if (currentScreen === 'stats') {
          e.preventDefault();
          setCurrentScreen('profiles');
        } else if (
          currentScreen === 'setup' ||
          currentScreen === 'bot-setup' ||
          currentScreen === 'profiles' ||
          currentScreen === 'settings'
        ) {
          e.preventDefault();
          setCurrentScreen('main');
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
    (engineState: X01EngineState | CricketEngineState) => {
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
        void bridge.saveMatch({
          mode: 'x01',
          playedAt: new Date().toISOString(),
          winnerId,
          summary: {
            variant: `${active.config.mode} · ${getOutModeLabel(active.config.outMode)}`,
            winnerName,
            participants: summary.map((s) => ({
              id: s.id,
              name: s.name,
              isBot: s.isBot,
              legsWon: s.legsWon,
              average: Number(s.matchAverage.toFixed(2)),
              count180: s.count180,
              highestCheckout: s.highestCheckout,
            })),
          },
        });
      }
      void bridge.clearActiveMatch();
    },
    [bridge, recordX01Match]
  );

  const handleGameEndX01 = (summary: X01MatchPlayerSummary[], winnerId: number) => {
    handleRecordX01Match(summary, winnerId);
    setGameState(null);
    setCurrentScreen('main');
  };

  const handleRecordCricketMatch = useCallback(
    (winnerId: number, summary: CricketMatchPlayerSummary[]) => {
      const active = gameStateRef.current;
      if (!active || typeof active.config.mode === 'number') return;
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
    handleRecordCricketMatch(winnerId, summary);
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
    activeMatchEpochRef.current += 1;
    setGameState(null);
    setResumableMatch(null);
    void bridge.clearActiveMatch();
    setCurrentScreen('main');
  };

  if (!isHydrated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-canvas text-ink-muted text-sm font-semibold">
        Lade Dart Scorer Pro...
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
      case 'setup':
      case 'bot-setup':
        return (
          <GameSetup
            allPlayers={players}
            initialBotEnabled={currentScreen === 'bot-setup'}
            onStartGame={handleStartGame}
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
                initialEngineState={(gameState.initialEngineState as X01EngineState) ?? null}
                onEngineChange={handleEngineChange}
                onRecordMatch={handleRecordX01Match}
                onGameEnd={handleGameEndX01}
                onBack={handleBackToMain}
              />
            );
          }
          return (
            <CricketScreen
              players={gameState.players}
              config={gameState.config}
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
          <span className="inline-flex items-center gap-1"><span className="kbd-badge">1–4</span> Menü</span>
          {resumableMatch && (
            <span className="inline-flex items-center gap-1"><span className="kbd-badge">↵</span> Fortsetzen</span>
          )}
          <span className="inline-flex items-center gap-1"><span className="kbd-badge">F11</span> Vollbild</span>
        </>
      );
    }
    return (
      <>
        <span className="inline-flex items-center gap-1"><span className="kbd-badge">Esc</span> Zurück</span>
        <span className="inline-flex items-center gap-1"><span className="kbd-badge">F11</span> Vollbild</span>
      </>
    );
  })();

  return (
    <div
      className={`min-h-screen flex flex-col bg-canvas text-ink ${
        isGameScreen ? '' : isDesktop ? 'h-[100dvh] overflow-hidden' : 'p-4 sm:p-6 safe-area'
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
            Schließen
          </button>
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
            {isDesktop && (
              <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-ink-muted border border-line bg-surface px-2 py-0.5 rounded">
                Desktop · SQLite
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isDesktop ? (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                title="Vollbild umschalten (F11)"
                className="h-7 px-2.5 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink flex items-center gap-1.5 transition-colors"
              >
                <span>Vollbild</span>
                <span className="kbd-badge">F11</span>
              </button>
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
        className={`flex-grow flex flex-col min-h-0 animate-panel-enter ${
          !isGameScreen && isDesktop ? 'overflow-y-auto p-5' : ''
        }`}
      >
        {renderScreen()}
      </main>

      {shortcutHint && (
        <footer className="flex-none w-full bg-panel border-t border-line px-5 h-8 flex items-center justify-between text-[11px] text-ink-muted">
          <div className="flex items-center gap-4">{shortcutHint}</div>
          <span className="tabular-nums font-semibold">
            {players.length} Profil{players.length === 1 ? '' : 'e'}
          </span>
        </footer>
      )}

      {playerToDelete && (
        <ConfirmationModal
          isOpen={true}
          title="Profil löschen?"
          message={`Möchtest du das Profil '${playerToDelete.name}' wirklich unwiderruflich löschen? Alle dazugehörigen Statistiken gehen verloren.`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setPlayerToDelete(null)}
          confirmText="Löschen"
          cancelText="Abbrechen"
          confirmVariant="danger"
        />
      )}
    </div>
  );
};

export default App;
