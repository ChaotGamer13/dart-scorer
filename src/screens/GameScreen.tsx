import React, { useState, useEffect } from 'react';
import { InputMode, SpielerProfil, X01Config, X01MatchPlayerSummary } from '../types';
import { PLAYER_ACCENT_COLORS } from '../lib/constants';
import { getInModeLabel, getOutModeLabel } from '../lib/x01Engine';
import { use501Game } from '../hooks/use501Game';
import { useSettings } from '../hooks/useSettings';
import { useWakeLock } from '../hooks/useWakeLock';
import Keypad from '../components/Keypad';
import VisitKeypad from '../components/VisitKeypad';
import WinnerModal from '../components/WinnerModal';
import LiveStats from '../components/LiveStats';
import ConfirmationModal from '../components/ConfirmationModal';

interface GameScreenProps {
  players: SpielerProfil[];
  config: X01Config;
  onGameEnd: (summary: X01MatchPlayerSummary[], winnerId: number) => void;
  onBack: () => void;
}

const DartSlot: React.FC<{ display: string; index: number }> = ({ display, index }) => (
  <div className="flex-1 min-w-[60px] h-11 sm:h-12 terminal-surface rounded-md flex items-center justify-center px-2">
    <span className="text-base sm:text-lg font-black tabular-nums text-ink">
      {display || <span className="text-ink-muted/40 font-normal text-xs">D{index + 1}</span>}
    </span>
  </div>
);

const GameScreen: React.FC<GameScreenProps> = ({ players, config, onGameEnd, onBack }) => {
  const { settings } = useSettings();
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>(settings.defaultInputMode);

  const {
    engine,
    players: gamePlayers,
    currentPlayer,
    currentThrows,
    winner,
    turnScore,
    checkoutSuggestion,
    liveStats,
    canUndo,
    visitError,
    clearVisitError,
    matchSummary,
    handleThrow,
    handleMiss,
    handleEndTurn,
    handleVisitSubmit,
    handleUndo,
    handleRematch,
  } = use501Game(players, config);

  const wakeLock = useWakeLock(settings.keepScreenAwake && winner === null);

  // Global Ctrl+Z / Cmd+Z shortcut for multi-step Undo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (canUndo && !winner) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [canUndo, handleUndo, winner]);

  if (!currentPlayer) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-ink-muted">
        Lade Match...
      </div>
    );
  }

  const displays = [
    ...currentThrows.map((t) => t.display),
    ...Array(Math.max(0, 3 - currentThrows.length)).fill(''),
  ];
  const isBotTurn = Boolean(currentPlayer.isBot);

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col bg-canvas text-ink p-2 sm:p-3 gap-2 safe-area">
      {/* Compact Hardware Header Bar */}
      <header className="flex-none flex items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="h-9 w-9 terminal-surface hover:bg-surface-hover rounded-md flex items-center justify-center text-ink shrink-0 transition-colors"
            aria-label="Spiel abbrechen"
            title="Match abbrechen"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted truncate">
            <span className="text-ink font-black tabular-nums">{config.mode}</span>
            <span>·</span>
            <span className="tabular-nums">Leg {engine.currentLegNumber}/{config.legsToWin * 2 - 1}</span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">{getOutModeLabel(config.outMode)}</span>
            {config.inMode === 'double' && (
              <>
                <span className="hidden md:inline">·</span>
                <span className="hidden md:inline">{getInModeLabel(config.inMode)}</span>
              </>
            )}
          </div>
        </div>

        {/* Status Pill (Bust / 180 / Leg Won) */}
        {engine.lastEvent && (
          <div
            className={`hidden md:flex items-center px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider border ${
              engine.lastEvent.type === 'bust'
                ? 'bg-board-red/15 border-board-red text-board-red'
                : 'bg-board-green/15 border-board-green text-board-green'
            }`}
          >
            {engine.lastEvent.type === 'bust' && `BUST · ${engine.lastEvent.playerName}`}
            {engine.lastEvent.type === 'ton_180' && `180 · ${engine.lastEvent.playerName}`}
            {engine.lastEvent.type === 'leg_won' &&
              `LEG · ${engine.lastEvent.playerName} (${engine.lastEvent.darts}D)`}
            {engine.lastEvent.type === 'match_won' && `MATCH · ${engine.lastEvent.playerName}`}
          </div>
        )}

        {/* Input Mode Toggle + Wake Lock Indicator */}
        <div className="flex items-center gap-2 shrink-0">
          {wakeLock.isActive && (
            <span
              title="Display bleibt aktiv (Screen Wake Lock)"
              className="hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded border border-line bg-panel text-[10px] font-bold uppercase tracking-wider text-ink-muted"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-board-green" />
              Wach
            </span>
          )}
          <div className="flex terminal-surface rounded-md p-0.5">
          <button
            type="button"
            onClick={() => {
              clearVisitError();
              setInputMode('dart');
            }}
            className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
              inputMode === 'dart' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Dart
          </button>
          <button
            type="button"
            disabled={currentThrows.length > 0}
            onClick={() => {
              clearVisitError();
              setInputMode('visit');
            }}
            className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-35 ${
              inputMode === 'visit' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            0–180
          </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace (Zero-Scroll Desktop Widescreen + Compact Mobile Portrait/Landscape) */}
      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2">
        {/* LEFT COLUMN (Desktop) / TOP STRIP (Mobile): Scoreboard + Live Stats */}
        <section className="flex-none lg:col-span-5 flex flex-col gap-2 min-h-0">
          {/* Mobile Compact Player Strip (always visible without scrolling) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1.5 lg:flex-grow lg:overflow-y-auto">
            {gamePlayers.map((p, idx) => {
              const isActive = p.id === currentPlayer.id;
              const displayScore = isActive ? liveStats.remainingScore : p.score;
              const playerAvg =
                p.matchDartsThrown > 0
                  ? ((p.matchPointsScored / p.matchDartsThrown) * 3).toFixed(1)
                  : '0.0';
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];

              return (
                <div
                  key={p.id}
                  className={`rounded-md border px-3 py-2 lg:py-3 flex items-center justify-between gap-2 transition-colors ${
                    isActive
                      ? 'bg-panel border-line-strong border-l-4'
                      : 'bg-panel/60 border-line opacity-75'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`font-bold text-sm lg:text-base truncate ${
                          isActive ? 'text-ink' : 'text-ink-muted'
                        }`}
                      >
                        {p.name}
                      </span>
                      {config.legsToWin > 1 && (
                        <span className="text-[11px] font-black px-1.5 py-0.5 rounded bg-surface border border-line tabular-nums text-accent">
                          {p.legsWon}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-ink-muted tabular-nums flex items-center gap-1.5 mt-0.5">
                      <span>Ø {playerAvg}</span>
                      <span className="hidden lg:inline">· {p.legDartsThrown}D</span>
                      {p.lastVisitDisplay.length > 0 && (
                        <span className="hidden sm:inline truncate max-w-[120px]">
                          · {p.lastVisitDisplay.join(' ')}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="font-black tracking-tight text-2xl sm:text-3xl lg:text-5xl tabular-nums text-ink leading-none">
                    {displayScore}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Desktop Live Stats Panel */}
          <div className="hidden lg:block flex-none">
            <LiveStats currentPlayer={currentPlayer} liveStats={liveStats} />
          </div>
        </section>

        {/* RIGHT COLUMN (Desktop) / MAIN AREA (Mobile): Active Oche Terminal + Keypad */}
        <section className="flex-grow min-h-0 lg:col-span-7 flex flex-col gap-2">
          {/* Active Oche Readout Strip */}
          <div className="flex-none terminal-panel rounded-lg px-3 py-2 sm:px-4 sm:py-2.5 flex items-center justify-between gap-3">
            {isBotTurn ? (
              <div className="w-full py-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-accent">
                  KI-Gegner am Oche
                </span>
                <span className="text-base font-bold text-ink">
                  {currentPlayer.name} wirft...
                </span>
              </div>
            ) : (
              <>
                {/* Remaining & Checkout */}
                <div className="flex items-baseline gap-3 min-w-0">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                      {inputMode === 'dart' ? 'Aufnahme' : 'Rest'}
                    </p>
                    <p className="text-3xl sm:text-4xl font-black tabular-nums text-ink leading-none">
                      {inputMode === 'dart' ? turnScore : liveStats.remainingScore}
                    </p>
                  </div>

                  {checkoutSuggestion && (
                    <div className="px-2.5 py-1 rounded bg-board-green/15 border border-board-green text-board-green font-black text-xs sm:text-sm tabular-nums whitespace-nowrap">
                      {checkoutSuggestion}
                    </div>
                  )}
                </div>

                {/* 3-Dart Slots (in single-dart mode) or Keyboard Hint (in visit mode) */}
                {inputMode === 'dart' ? (
                  <div className="flex gap-1.5 w-48 sm:w-64">
                    {displays.map((display, i) => (
                      <DartSlot key={i} display={display} index={i} />
                    ))}
                  </div>
                ) : (
                  <div className="hidden sm:flex items-center gap-2 text-[11px] font-semibold text-ink-muted">
                    <span>0–9 Eingabe</span>
                    <span>·</span>
                    <span>Enter OK</span>
                    <span>·</span>
                    <span>Strg+Z Undo</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Keypad Area (fills remaining viewport height cleanly) */}
          <div className="flex-grow min-h-0">
            {inputMode === 'dart' ? (
              <Keypad
                onThrow={handleThrow}
                onUndo={handleUndo}
                onMiss={handleMiss}
                onEndTurn={handleEndTurn}
                throwsMade={currentThrows.length}
                canUndo={canUndo}
                disabled={isBotTurn}
                showEndTurnButton={!settings.autoAdvanceTurn || currentThrows.length > 0}
              />
            ) : (
              <VisitKeypad
                remainingScore={liveStats.remainingScore}
                outMode={config.outMode}
                canUndo={canUndo}
                disabled={isBotTurn}
                externalError={visitError}
                onSubmitVisit={handleVisitSubmit}
                onUndo={handleUndo}
              />
            )}
          </div>
        </section>
      </div>

      {winner && (
        <WinnerModal
          winnerName={winner.name}
          winnerText={`gewinnt ${config.mode} (${winner.legsWon} ${winner.legsWon === 1 ? 'Leg' : 'Legs'})`}
          summary={matchSummary}
          onRematch={handleRematch}
          onClose={() => onGameEnd(matchSummary, winner.id)}
        />
      )}

      {showCancelModal && (
        <ConfirmationModal
          isOpen={true}
          title="Match abbrechen?"
          message="Möchtest du das laufende Match beenden? Der Fortschritt wird nicht gespeichert."
          onConfirm={() => {
            setShowCancelModal(false);
            onBack();
          }}
          onCancel={() => setShowCancelModal(false)}
          confirmText="Match beenden"
          cancelText="Weiter spielen"
          confirmVariant="danger"
        />
      )}
    </div>
  );
};

export default GameScreen;
