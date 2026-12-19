import React, { useState } from 'react';
import { CricketVariant, GameConfig, InMode, OutMode, SpielerProfil } from '../types';
import {
  CRICKET_MODE,
  DEFAULT_X01_MODE,
  GameMode,
  LEG_OPTIONS,
  X01_MODES,
} from '../lib/constants';
import { createBotProfile } from '../lib/botEngine';
import { movePlayerOrder, shufflePlayers } from '../lib/playerOrder';
import ScreenHeader from '../components/ui/ScreenHeader';
import ToggleSwitch from '../components/ui/ToggleSwitch';

interface GameSetupProps {
  allPlayers: SpielerProfil[];
  initialBotEnabled?: boolean;
  onStartGame: (selectedPlayers: SpielerProfil[], config: GameConfig) => void;
  onBack: () => void;
}

const GameSetup: React.FC<GameSetupProps> = ({
  allPlayers,
  initialBotEnabled = false,
  onStartGame,
  onBack,
}) => {
  const [selectedPlayers, setSelectedPlayers] = useState<SpielerProfil[]>(() =>
    allPlayers.length > 0 ? [allPlayers[0]] : []
  );
  const [gameMode, setGameMode] = useState<GameMode>(DEFAULT_X01_MODE);
  const [legsToWin, setLegsToWin] = useState<number>(1);
  const [outMode, setOutMode] = useState<OutMode>('double');
  const [inMode, setInMode] = useState<InMode>('straight');
  const [cricketVariant, setCricketVariant] = useState<CricketVariant>('standard');
  const [botEnabled, setBotEnabled] = useState<boolean>(initialBotEnabled);
  const [botAverage, setBotAverage] = useState<number>(50);

  const isX01 = typeof gameMode === 'number';
  const maxHumanPlayers = isX01 && botEnabled ? 3 : 4;

  const handleModeChange = (mode: GameMode) => {
    setGameMode(mode);
    if (typeof mode === 'number' && botEnabled) {
      setSelectedPlayers((prev) => prev.slice(0, 3));
    }
  };

  const handleBotToggle = (enabled: boolean) => {
    setBotEnabled(enabled);
    if (enabled && isX01) {
      setSelectedPlayers((prev) => prev.slice(0, 3));
    }
  };

  const handleSelectPlayer = (player: SpielerProfil) => {
    if (
      selectedPlayers.length < maxHumanPlayers &&
      !selectedPlayers.some((p) => p.id === player.id)
    ) {
      setSelectedPlayers((prev) => [...prev, player]);
    }
  };

  const handleDeselectPlayer = (playerId: number) => {
    setSelectedPlayers((prev) => prev.filter((p) => p.id !== playerId));
  };

  const handleMovePlayer = (index: number, direction: 'up' | 'down') => {
    setSelectedPlayers((prev) => movePlayerOrder(prev, index, direction));
  };

  const handleShufflePlayers = () => {
    setSelectedPlayers((prev) => shufflePlayers(prev));
  };

  const availablePlayers = allPlayers.filter(
    (p) => !selectedPlayers.some((sp) => sp.id === p.id)
  );

  const handleStart = () => {
    if (selectedPlayers.length === 0) return;

    if (isX01) {
      const participants = botEnabled
        ? [...selectedPlayers.slice(0, 3), createBotProfile(botAverage)]
        : selectedPlayers;
      onStartGame(participants, {
        mode: gameMode,
        legsToWin,
        outMode,
        inMode,
      });
    } else {
      onStartGame(selectedPlayers, {
        mode: CRICKET_MODE,
        variant: cricketVariant,
      });
    }
  };

  const segBtn = (active: boolean) =>
    `min-h-[40px] px-2.5 rounded border text-xs sm:text-sm font-bold transition-colors ${
      active
        ? 'bg-accent border-accent text-sisal'
        : 'bg-surface hover:bg-surface-hover border-line text-ink'
    }`;

  return (
    <div className="terminal-panel rounded-lg p-4 sm:p-6 max-w-5xl mx-auto flex flex-col w-full gap-5">
      <ScreenHeader backLabel="Menü" onBack={onBack} title="Match-Konfiguration" />

      {/* Mode Selector */}
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
          Spielmodus
        </p>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
          {X01_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => handleModeChange(mode)}
              className={`${segBtn(gameMode === mode)} tabular-nums`}
            >
              {mode}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleModeChange(CRICKET_MODE)}
            className={`col-span-2 sm:col-span-1 ${segBtn(gameMode === CRICKET_MODE)}`}
          >
            Cricket
          </button>
        </div>
      </div>

      {/* Rules Grid */}
      {isX01 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="terminal-surface rounded-md p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              Match-Format
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {LEG_OPTIONS.map((opt) => (
                <button
                  key={opt.legsToWin}
                  type="button"
                  onClick={() => setLegsToWin(opt.legsToWin)}
                  className={segBtn(legsToWin === opt.legsToWin)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="terminal-surface rounded-md p-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              Out- &amp; In-Regel
            </p>
            <div className="grid grid-cols-3 gap-1.5 mb-1.5">
              {(
                [
                  { id: 'double', label: 'Double' },
                  { id: 'straight', label: 'Straight' },
                  { id: 'master', label: 'Master' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setOutMode(opt.id)}
                  className={segBtn(outMode === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'straight', label: 'Straight-In' },
                  { id: 'double', label: 'Double-In' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setInMode(opt.id)}
                  className={segBtn(inMode === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="terminal-surface rounded-md p-3 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                Trainings-Bot
              </span>
              <ToggleSwitch
                checked={botEnabled}
                onChange={handleBotToggle}
                ariaLabel="Trainings-Bot aktivieren"
              />
            </div>
            {botEnabled ? (
              <div>
                <div className="flex justify-between text-xs text-ink-muted mb-1">
                  <span>Ziel-Average</span>
                  <span className="font-black tabular-nums text-accent">Ø {botAverage}</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={110}
                  step={5}
                  value={botAverage}
                  onChange={(e) => setBotAverage(parseInt(e.target.value, 10))}
                  className="w-full accent-accent cursor-pointer"
                />
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                Aktiviere den Bot als KI-Gegner mit konfigurierbarem Ziel-Average.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="terminal-surface rounded-md p-3 max-w-md">
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
            Cricket-Variante
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCricketVariant('standard')}
              className={segBtn(cricketVariant === 'standard')}
            >
              Standard
            </button>
            <button
              type="button"
              onClick={() => setCricketVariant('cutthroat')}
              className={segBtn(cricketVariant === 'cutthroat')}
            >
              Cut-Throat
            </button>
          </div>
        </div>
      )}

      {/* Player Selection */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted border-b border-line pb-1.5 mb-2">
            Verfügbare Spieler
          </p>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {availablePlayers.length > 0 ? (
              availablePlayers.map((player) => (
                <button
                  key={player.id}
                  type="button"
                  onClick={() => handleSelectPlayer(player)}
                  disabled={selectedPlayers.length >= maxHumanPlayers}
                  className="w-full min-h-[44px] text-left terminal-surface hover:border-accent px-3 py-2 rounded-md transition-colors flex justify-between items-center disabled:opacity-35"
                >
                  <span className="font-bold text-sm text-ink">{player.name}</span>
                  <span className="text-xs text-ink-muted tabular-nums">
                    Ø {player.statistiken.threeDartAverage.toFixed(1)}
                  </span>
                </button>
              ))
            ) : (
              <p className="text-xs text-ink-muted py-2">Keine weiteren Spieler verfügbar.</p>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between border-b border-line pb-1.5 mb-2 gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              Ausgewählt ({selectedPlayers.length + (isX01 && botEnabled ? 1 : 0)}/4)
            </p>
            {selectedPlayers.length >= 2 && (
              <button
                type="button"
                onClick={handleShufflePlayers}
                className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-line bg-surface hover:bg-surface-hover text-ink-muted hover:text-ink transition-colors"
                title="Startreihenfolge zufällig auslosen (Fisher-Yates)"
              >
                Zufällige Reihenfolge
              </button>
            )}
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {selectedPlayers.map((player, idx) => (
              <div
                key={player.id}
                className="w-full min-h-[44px] flex justify-between items-center gap-2 terminal-surface px-3 py-2 rounded-md"
              >
                <span className="font-bold text-sm text-ink tabular-nums truncate">
                  {idx + 1}. {player.name}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {selectedPlayers.length >= 2 && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleMovePlayer(idx, 'up')}
                        disabled={idx === 0}
                        aria-label={`${player.name} nach oben`}
                        title="Nach oben"
                        className="h-7 w-7 rounded border border-line bg-panel hover:bg-surface-hover text-ink text-xs font-bold disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                      >
                        ▲
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMovePlayer(idx, 'down')}
                        disabled={idx === selectedPlayers.length - 1}
                        aria-label={`${player.name} nach unten`}
                        title="Nach unten"
                        className="h-7 w-7 rounded border border-line bg-panel hover:bg-surface-hover text-ink text-xs font-bold disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                      >
                        ▼
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDeselectPlayer(player.id)}
                    className="ml-1 text-xs font-bold uppercase text-board-red hover:underline"
                  >
                    Entfernen
                  </button>
                </div>
              </div>
            ))}
            {isX01 && botEnabled && (
              <div className="w-full min-h-[44px] flex justify-between items-center bg-accent/15 border border-accent px-3 py-2 rounded-md">
                <span className="font-bold text-sm text-ink tabular-nums">
                  Bot (Ø {botAverage})
                </span>
                <span className="text-[11px] font-bold uppercase text-accent">KI</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-line">
        <button
          type="button"
          onClick={handleStart}
          disabled={selectedPlayers.length === 0}
          className="w-full sm:w-auto min-h-[48px] px-8 bg-board-green hover:bg-board-green-hover text-sisal font-bold uppercase tracking-wider text-sm rounded-md transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
        >
          Match starten
        </button>
      </div>
    </div>
  );
};

export default GameSetup;
