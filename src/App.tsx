import React, { useState, useEffect } from 'react';
import { AppSettings, GameConfig, SpielerProfil, X01MatchPlayerSummary } from './types';
import {
  createEmptyStats,
  loadPlayersFromStorage,
  savePlayersToStorage,
} from './lib/storage';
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

type Screen = 'welcome' | 'main' | 'profiles' | 'settings' | 'setup' | 'bot-setup' | 'game' | 'stats';

interface ActiveGameState {
  players: SpielerProfil[];
  config: GameConfig;
}

const App: React.FC = () => {
  const [players, setPlayers] = useState<SpielerProfil[]>(() => loadPlayersFromStorage());
  const [currentScreen, setCurrentScreen] = useState<Screen>(() =>
    loadPlayersFromStorage().length === 0 ? 'welcome' : 'main'
  );
  const [gameState, setGameState] = useState<ActiveGameState | null>(null);
  const [viewingPlayerId, setViewingPlayerId] = useState<number | null>(null);
  const [playerToDelete, setPlayerToDelete] = useState<SpielerProfil | null>(null);
  const { replaceSettings } = useSettings();

  // Persist players whenever they change (safe under React StrictMode thanks to lazy initializer)
  useEffect(() => {
    savePlayersToStorage(players);
  }, [players]);

  // Keep welcome screen synchronized with player count
  useEffect(() => {
    if (players.length === 0 && currentScreen !== 'welcome') {
      setCurrentScreen('welcome');
    } else if (players.length > 0 && currentScreen === 'welcome') {
      setCurrentScreen('main');
    }
  }, [players.length, currentScreen]);

  const handleAddPlayer = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (players.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      window.alert('Ein Spieler mit diesem Namen existiert bereits.');
      return;
    }
    const newPlayer: SpielerProfil = {
      id: Date.now(),
      name: trimmed,
      statistiken: createEmptyStats(),
    };
    setPlayers((prev) => [...prev, newPlayer]);
  };

  const handleUpdatePlayer = (updatedPlayer: SpielerProfil) => {
    setPlayers((prev) => prev.map((p) => (p.id === updatedPlayer.id ? updatedPlayer : p)));
  };

  const handleDeletePlayer = (id: number) => {
    const player = players.find((p) => p.id === id);
    if (player) setPlayerToDelete(player);
  };

  const handleConfirmDelete = () => {
    if (!playerToDelete) return;
    setPlayers((prev) => prev.filter((p) => p.id !== playerToDelete.id));
    setPlayerToDelete(null);
  };

  const handleStartGame = (selectedPlayers: SpielerProfil[], config: GameConfig) => {
    setGameState({ players: selectedPlayers, config });
    setCurrentScreen('game');
  };

  const handleGameEndX01 = (summary: X01MatchPlayerSummary[], winnerId: number) => {
    setPlayers((prevPlayers) =>
      prevPlayers.map((profile) => {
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
      })
    );
    setGameState(null);
    setCurrentScreen('main');
  };

  const handleGameEndCricket = (winnerId: number) => {
    setPlayers((prevPlayers) =>
      prevPlayers.map((profile) => {
        const wasInGame = gameState?.players.some((p) => p.id === profile.id);
        if (!wasInGame) return profile;
        return {
          ...profile,
          statistiken: {
            ...profile.statistiken,
            gespielteSpiele: profile.statistiken.gespielteSpiele + 1,
            gewonneneSpiele:
              profile.statistiken.gewonneneSpiele + (winnerId === profile.id ? 1 : 0),
          },
        };
      })
    );
    setGameState(null);
    setCurrentScreen('main');
  };

  const handleImportBackup = (
    importedPlayers: SpielerProfil[],
    importedSettings?: Partial<AppSettings>
  ) => {
    setPlayers(importedPlayers);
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

  const viewingPlayer =
    viewingPlayerId !== null ? players.find((p) => p.id === viewingPlayerId) ?? null : null;

  const isGameScreen = currentScreen === 'game' && gameState !== null && players.length > 0;

  const renderScreen = () => {
    if (players.length === 0) {
      return <WelcomeScreen onProfileCreate={handleAddPlayer} />;
    }

    switch (currentScreen) {
      case 'profiles':
        return (
          <ProfileManager
            players={players}
            onAddPlayer={handleAddPlayer}
            onUpdatePlayer={handleUpdatePlayer}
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
                onGameEnd={handleGameEndX01}
                onBack={handleBackToMain}
              />
            );
          }
          return (
            <CricketScreen
              players={gameState.players}
              config={gameState.config}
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
            onAddPlayer={handleAddPlayer}
            onUpdatePlayer={handleUpdatePlayer}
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
