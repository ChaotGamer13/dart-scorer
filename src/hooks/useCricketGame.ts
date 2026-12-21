import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { CricketConfig, CricketMatchPlayerSummary, Multiplier, SpielerProfil } from '../types';
import {
  CricketEngineState,
  applyCricketDart,
  commitCricketTurn,
  createInitialCricketState,
} from '../lib/cricketEngine';
import {
  chooseCricketBotTarget,
  redoLastHumanCricketAction,
  simulateCricketBotDart,
  undoLastHumanCricketAction,
} from '../lib/cricketBotEngine';
import { correctCricketVisit, jumpToCricketVisit } from '../lib/visitHistory';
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
  const botTimerRef = useRef<number | null>(null);
  const engineRef = useRef<CricketEngineState>(engine);
  engineRef.current = engine;

  const clearBotTimer = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  }, []);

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

  // Sequential step-by-step Cricket Bot throws with strict timer cleanup
  useEffect(() => {
    clearBotTimer();
    if (engine.winnerId !== null) return;
    if (!currentPlayer?.isBot) return;

    botTimerRef.current = window.setTimeout(() => {
      botTimerRef.current = null;
      const prev = engineRef.current;
      const active = prev.players[prev.currentPlayerIndex];
      if (!active?.isBot || prev.winnerId !== null) return;

      const target = chooseCricketBotTarget(
        prev.players,
        prev.currentPlayerIndex,
        prev.config.variant
      );
      const thrown = simulateCricketBotDart(target, active.botTargetMpr ?? 2.5);
      const next = applyCricketDart(prev, thrown.value, thrown.multiplier, true);
      engineRef.current = next;
      setEngine(next);
      playSound('hit', 'sfx');
    }, 500);

    return clearBotTimer;
  }, [
    clearBotTimer,
    currentPlayer?.id,
    currentPlayer?.isBot,
    engine.currentThrows.length,
    engine.history.length,
    engine.winnerId,
    playSound,
  ]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      const prev = engineRef.current;
      if (prev.players[prev.currentPlayerIndex]?.isBot) return;
      playSound('hit', 'sfx');
      const next = applyCricketDart(prev, value, multiplier, settings.autoAdvanceTurn);
      engineRef.current = next;
      setEngine(next);
    },
    [playSound, settings.autoAdvanceTurn]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleEndTurn = useCallback(() => {
    const prev = engineRef.current;
    if (prev.players[prev.currentPlayerIndex]?.isBot) return;
    const next = commitCricketTurn(prev);
    engineRef.current = next;
    setEngine(next);
  }, []);

  const handleUndo = useCallback(() => {
    clearBotTimer();
    const next = undoLastHumanCricketAction(engineRef.current);
    engineRef.current = next;
    setEngine(next);
  }, [clearBotTimer]);

  const handleRedo = useCallback(() => {
    clearBotTimer();
    const next = redoLastHumanCricketAction(engineRef.current);
    engineRef.current = next;
    setEngine(next);
  }, [clearBotTimer]);

  const handleJumpToVisit = useCallback(
    (visitIndex: number) => {
      clearBotTimer();
      const next = jumpToCricketVisit(engineRef.current, visitIndex);
      engineRef.current = next;
      setEngine(next);
    },
    [clearBotTimer]
  );

  const handleCorrectVisit = useCallback(
    (
      visitIndex: number,
      newDarts: ReadonlyArray<{ value: number; multiplier: Multiplier }>
    ): string | null => {
      clearBotTimer();
      const res = correctCricketVisit(engineRef.current, visitIndex, newDarts);
      if (res.error) return res.error;
      engineRef.current = res.state;
      setEngine(res.state);
      return null;
    },
    [clearBotTimer]
  );

  const handleRematch = useCallback(
    (rotateStarter: boolean = true) => {
      clearBotTimer();
      if (rotateStarter && players.length > 1) {
        matchStarterIndexRef.current = (matchStarterIndexRef.current + 1) % players.length;
      }
      const next = createInitialCricketState(players, config, matchStarterIndexRef.current);
      engineRef.current = next;
      setEngine(next);
    },
    [clearBotTimer, players, config]
  );

  const matchSummary: CricketMatchPlayerSummary[] = useMemo(
    () =>
      engine.players.map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        ...(p.teamIndex !== undefined ? { teamIndex: p.teamIndex } : {}),
        ...(p.teamName ? { teamName: p.teamName } : {}),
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
    canRedo: (engine.redoStack?.length ?? 0) > 0,
    matchSummary,
    handleThrow,
    handleMiss,
    handleEndTurn,
    handleUndo,
    handleRedo,
    handleJumpToVisit,
    handleCorrectVisit,
    handleRematch,
  };
};
