import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Multiplier, SpielerProfil, X01Config, X01MatchPlayerSummary } from '../types';
import { getCheckoutSuggestion } from '../lib/checkout';
import { MAX_THROWS_PER_TURN } from '../lib/constants';
import {
  X01EngineState,
  applyDartThrow,
  applyVisitScore,
  buildMatchSummary,
  commitCurrentTurn,
  createInitialX01State,
  getLivePlayerStats,
  undoLastX01Action,
} from '../lib/x01Engine';
import { generateBotVisit } from '../lib/botEngine';
import { useSettings } from './useSettings';

export const use501Game = (players: SpielerProfil[], config: X01Config) => {
  const { settings, playSound } = useSettings();
  const [engine, setEngine] = useState<X01EngineState>(() =>
    createInitialX01State(players, config)
  );
  const [visitError, setVisitError] = useState<string | null>(null);
  const botTimerRef = useRef<number | null>(null);

  const clearBotTimer = useCallback(() => {
    if (botTimerRef.current !== null) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  }, []);

  const currentPlayer = engine.players[engine.currentPlayerIndex];
  const winner = useMemo(
    () =>
      engine.matchWinnerId !== null
        ? engine.players.find((p) => p.id === engine.matchWinnerId) ?? null
        : null,
    [engine.matchWinnerId, engine.players]
  );

  // Play audio cues on significant engine events
  useEffect(() => {
    if (!engine.lastEvent) return;
    if (engine.lastEvent.type === 'bust') {
      playSound('bust', 'sfx');
    } else if (engine.lastEvent.type === 'match_won' || engine.lastEvent.type === 'leg_won') {
      playSound('win', 'announcer');
    } else if (engine.lastEvent.type === 'ton_180') {
      playSound('win', 'announcer');
    }
  }, [engine.lastEvent, playSound]);

  // Automatic Bot turn execution with strict timer cleanup
  useEffect(() => {
    clearBotTimer();
    if (engine.matchWinnerId !== null) return;
    if (!currentPlayer?.isBot) return;

    botTimerRef.current = window.setTimeout(() => {
      botTimerRef.current = null;
      setEngine((prev) => {
        const active = prev.players[prev.currentPlayerIndex];
        if (!active?.isBot || prev.matchWinnerId !== null) return prev;
        const botVisit = generateBotVisit(
          active.score,
          active.botTargetAverage ?? 50,
          prev.config.outMode
        );
        const result = applyVisitScore(prev, botVisit.score, {
          dartsUsed: botVisit.dartsUsed,
          hadCheckoutAttempt: botVisit.hadCheckoutAttempt,
        });
        return result.state;
      });
      playSound('hit', 'sfx');
    }, 850);

    return clearBotTimer;
  }, [
    clearBotTimer,
    currentPlayer?.id,
    currentPlayer?.isBot,
    engine.currentLegNumber,
    engine.matchWinnerId,
    engine.history.length,
    playSound,
  ]);

  const turnScore = useMemo(
    () => engine.currentThrows.reduce((sum, t) => sum + t.points, 0),
    [engine.currentThrows]
  );

  const liveStats = useMemo(() => getLivePlayerStats(engine), [engine]);

  const dartsLeft = MAX_THROWS_PER_TURN - engine.currentThrows.length;

  const checkoutSuggestion = useMemo(() => {
    if (!settings.showCheckoutSuggestion || !currentPlayer) return '';
    return getCheckoutSuggestion(liveStats.remainingScore, dartsLeft, config.outMode);
  }, [
    settings.showCheckoutSuggestion,
    currentPlayer,
    liveStats.remainingScore,
    dartsLeft,
    config.outMode,
  ]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      if (currentPlayer?.isBot) return;
      setVisitError(null);
      playSound('hit', 'sfx');
      setEngine((prev) => applyDartThrow(prev, value, multiplier, settings.autoAdvanceTurn));
    },
    [currentPlayer?.isBot, playSound, settings.autoAdvanceTurn]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleEndTurn = useCallback(() => {
    if (currentPlayer?.isBot) return;
    setVisitError(null);
    setEngine((prev) => commitCurrentTurn(prev));
  }, [currentPlayer?.isBot]);

  const handleVisitSubmit = useCallback(
    (score: number, dartsUsed?: 1 | 2 | 3): boolean => {
      if (currentPlayer?.isBot) return false;
      let succeeded = false;
      setEngine((prev) => {
        const result = applyVisitScore(prev, score, { dartsUsed });
        if (result.error) {
          setVisitError(result.error);
          succeeded = false;
          return prev;
        }
        setVisitError(null);
        succeeded = true;
        return result.state;
      });
      if (succeeded) {
        playSound('hit', 'sfx');
      }
      return succeeded;
    },
    [currentPlayer?.isBot, playSound]
  );

  const handleUndo = useCallback(() => {
    clearBotTimer();
    setVisitError(null);
    setEngine((prev) => {
      let next = undoLastX01Action(prev);
      // If we undid right onto a Bot's turn, step back one more so the human player gets their turn back
      while (
        next.history.length > 0 &&
        next.players[next.currentPlayerIndex]?.isBot
      ) {
        next = undoLastX01Action(next);
      }
      return next;
    });
  }, [clearBotTimer]);

  const handleRematch = useCallback(() => {
    clearBotTimer();
    setVisitError(null);
    setEngine(createInitialX01State(players, config));
  }, [clearBotTimer, players, config]);

  const matchSummary: X01MatchPlayerSummary[] = useMemo(
    () => buildMatchSummary(engine),
    [engine]
  );

  return {
    engine,
    players: engine.players,
    currentPlayer,
    currentThrows: engine.currentThrows,
    winner,
    turnScore,
    checkoutSuggestion,
    liveStats,
    canUndo: engine.history.length > 0,
    visitError,
    clearVisitError: () => setVisitError(null),
    matchSummary,
    handleThrow,
    handleMiss,
    handleEndTurn,
    handleVisitSubmit,
    handleUndo,
    handleRematch,
  };
};
