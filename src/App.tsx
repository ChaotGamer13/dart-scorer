import React, { useState, useEffect } from 'react';
import { AppSettings, GameConfig, SpielerProfil, X01MatchPlayerSummary } from './types';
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

type Screen = 'welcome' | 'main' | 'profiles' | 'settings' | 'setup' | 'bot-setup' | 'game' | 'stats';

interface ActiveGameState {
  players: SpielerProfil[];
  config: GameConfig;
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

  const [currentScreen, setCurrentScreen] = useState<Screen>(() =>
    players.length === 0 ? 'welcome' : 'main'
  );
  const [gameState, setGameState] = useState<ActiveGameState | null>(null);
  const [viewingPlayerId, setViewingPlayerId] = useState<number | null>(null);
  const [playerToDelete, setPlayerToDelete] = useState<SpielerProfil | null>(null);
  const { replaceSettings } = useSettings();

  // Keep welcome screen synchronized with player count after hydration
  useEffect(() => {
    if (!isHydrated) return;
    if (players.length === 0 && currentScreen !== 'welcome') {
      setCurrentScreen('welcome');
    } else if (players.length > 0 && currentScreen === 'welcome') {
      setCurrentScreen('main');
    }
  }, [isHydrated, players.length, currentScreen]);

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
    setGameState({ players: selectedPlayers, config });
    setCurrentScreen('game');
  };

  const handleGameEndX01 = (summary: X01MatchPlayerSummary[], winnerId: number) => {
    recordX01Match(summary, winnerId);
    setGameState(null);
    setCurrentScreen('main');
  };

  const handleRecordCricketMatch = (winnerId: number) => {
    if (!gameState) return;
    recordCricketMatch(
      gameState.players.map((p) => p.id),
      winnerId
    );
  };

  const handleGameEndCricket = (winnerId: number) => {
    handleRecordCricketMatch(winnerId);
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
    setGameState(null);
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
            onBack={handleBackToMain}
          />
        );
      case 'settings':
        return (
          <SettingsScreen
            players={players}
            onImportBackup={handleImportBackup}
            onBack={handleBackToMain}
          />
        );
      case 'setup':
      case 'bot-setup':
        return (
          <GameSetup
            allPlayers={players}
            initialBotEnabled={currentScreen === 'bot-setup'}
            onStartGame={handleStartGame}
            onBack={handleBackToMain}
          />
        );
      case 'game':
        if (gameState) {
          if (typeof gameState.config.mode === 'number') {
            return (
              <GameScreen
                players={gameState.players}
                config={gameState.config}
                onRecordMatch={recordX01Match}
                onGameEnd={handleGameEndX01}
                onBack={handleBackToMain}
              />
            );
          }
          return (
            <CricketScreen
              players={gameState.players}
              config={gameState.config}
              onRecordMatch={handleRecordCricketMatch}
              onGameEnd={handleGameEndCricket}
              onBack={handleBackToMain}
            />
          );
        }
        return <MainMenu onNavigate={setCurrentScreen} />;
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
            onBack={handleBackToMain}
          />
        );
      case 'main':
      default:
        return <MainMenu onNavigate={setCurrentScreen} />;
    }
  };

  return (
    <div
      className={`min-h-screen flex flex-col bg-canvas text-ink ${
        isGameScreen ? '' : 'p-4 sm:p-6 safe-area'
      }`}
    >
      {storageError && (
        <div
          role="alert"
          className="flex-none max-w-5xl w-full mx-auto mb-3 px-3 py-2 rounded-md border border-board-red bg-board-red/15 text-board-red text-xs font-semibold flex items-center justify-between gap-2"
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
        <header className="flex-none max-w-5xl w-full mx-auto flex items-center justify-between border-b border-line pb-3 mb-5">
          <div className="flex items-center gap-2.5">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-board-green" />
            <h1 className="text-lg sm:text-xl font-black tracking-wider uppercase text-ink">
              DART SCORER <span className="text-accent">PRO</span>
            </h1>
          </div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-ink-muted hidden sm:inline">
            Tournament Terminal
          </span>
        </header>
      )}

      <main className="flex-grow flex flex-col min-h-0">{renderScreen()}</main>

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
