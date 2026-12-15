import { useState, useEffect, useMemo, useCallback } from 'react';
import { CricketConfig, Multiplier, SpielerProfil } from '../types';
import {
  CricketEngineState,
  applyCricketDart,
  commitCricketTurn,
  createInitialCricketState,
  undoLastCricketAction,
} from '../lib/cricketEngine';
import { useSettings } from './useSettings';

export const useCricketGame = (players: SpielerProfil[], config: CricketConfig) => {
  const { settings, playSound } = useSettings();
  const [engine, setEngine] = useState<CricketEngineState>(() =>
    createInitialCricketState(players, config)
  );

  const currentPlayer = engine.players[engine.currentPlayerIndex];

  const winner = useMemo(
    () =>
      engine.winnerId !== null
        ? engine.players.find((p) => p.id === engine.winnerId) ?? null
        : null,
    [engine.winnerId, engine.players]
  );

  useEffect(() => {
    if (winner) {
      playSound('win', 'announcer');
    }
  }, [winner, playSound]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      playSound('hit', 'sfx');
      setEngine((prev) => applyCricketDart(prev, value, multiplier, settings.autoAdvanceTurn));
    },
    [playSound, settings.autoAdvanceTurn]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleEndTurn = useCallback(() => {
    setEngine((prev) => commitCricketTurn(prev));
  }, []);

  const handleUndo = useCallback(() => {
    setEngine((prev) => undoLastCricketAction(prev));
  }, []);

  const handleRematch = useCallback(() => {
    setEngine(createInitialCricketState(players, config));
  }, [players, config]);

  return {
    playerStates: engine.players,
    currentPlayer,
    currentThrows: engine.currentThrows,
    winner,
    canUndo: engine.history.length > 0,
    handleThrow,
    handleMiss,
    handleEndTurn,
    handleUndo,
    handleRematch,
  };
};
