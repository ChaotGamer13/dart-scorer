import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CricketConfig, CricketMatchPlayerSummary, Multiplier, SpielerProfil } from '../types';
import {
  CricketEngineState,
  applyCricketDart,
  commitCricketTurn,
  createInitialCricketState,
  undoLastCricketAction,
} from '../lib/cricketEngine';
import { useSettings } from './useSettings';

export const useCricketGame = (
  players: SpielerProfil[],
  config: CricketConfig,
  initialEngineState?: CricketEngineState | null,
  onEngineChange?: (state: CricketEngineState) => void
) => {
  const { settings, playSound } = useSettings();
  const [engine, setEngine] = useState<CricketEngineState>(() =>
    initialEngineState ? initialEngineState : createInitialCricketState(players, config)
  );
  const matchStarterIndexRef = useRef<number>(0);

  useEffect(() => {
    onEngineChange?.(engine);
  }, [engine, onEngineChange]);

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
      playSound('win', 'sfx');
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

  const handleRematch = useCallback(
    (rotateStarter: boolean = true) => {
      if (rotateStarter && players.length > 1) {
        matchStarterIndexRef.current = (matchStarterIndexRef.current + 1) % players.length;
      }
      setEngine(createInitialCricketState(players, config, matchStarterIndexRef.current));
    },
    [players, config]
  );

  const matchSummary: CricketMatchPlayerSummary[] = useMemo(
    () =>
      engine.players.map((p) => ({
        id: p.id,
        name: p.name,
        score: p.score,
        totalMarks: p.totalMarks,
        dartsThrown: p.dartsThrown,
        mpr: p.dartsThrown > 0 ? (p.totalMarks / p.dartsThrown) * 3 : 0,
      })),
    [engine.players]
  );

  return {
    engine,
    playerStates: engine.players,
    currentPlayer,
    currentThrows: engine.currentThrows,
    winner,
    canUndo: engine.history.length > 0,
    matchSummary,
    handleThrow,
    handleMiss,
    handleEndTurn,
    handleUndo,
    handleRematch,
  };
};
