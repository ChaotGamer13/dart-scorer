import React, { useState, useEffect } from 'react';
import { CricketConfig, SpielerProfil } from '../types';
import { CRICKET_TARGETS } from '../lib/constants';
import { useCricketGame } from '../hooks/useCricketGame';
import { useSettings } from '../hooks/useSettings';
import { useWakeLock } from '../hooks/useWakeLock';
import Keypad from '../components/Keypad';
import WinnerModal from '../components/WinnerModal';
import CricketScoreboard from '../components/CricketScoreboard';
import ConfirmationModal from '../components/ConfirmationModal';

interface CricketScreenProps {
  players: SpielerProfil[];
  config: CricketConfig;
  onGameEnd: (winnerId: number) => void;
  onBack: () => void;
}

const DartSlot: React.FC<{ display: string; index: number }> = ({ display, index }) => (
  <div className="flex-1 min-w-[56px] h-10 sm:h-11 terminal-surface rounded-md flex items-center justify-center px-2">
    <span className="text-base font-black tabular-nums text-ink">
      {display || <span className="text-ink-muted/40 font-normal text-xs">D{index + 1}</span>}
    </span>
  </div>
);

const CricketScreen: React.FC<CricketScreenProps> = ({ players, config, onGameEnd, onBack }) => {
  const { settings } = useSettings();
  const [showCancelModal, setShowCancelModal] = useState(false);

  const {
    playerStates,
    currentPlayer,
    currentThrows,
    winner,
    canUndo,
    handleThrow,
    handleMiss,
    handleEndTurn,
    handleUndo,
    handleRematch,
  } = useCricketGame(players, config);

  const wakeLock = useWakeLock(settings.keepScreenAwake && winner === null);

  // Global Ctrl+Z / Cmd+Z shortcut for Undo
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
        Lade Cricket...
      </div>
    );
  }

  const displays = [
    ...currentThrows.map((t) => t.display),
    ...Array(Math.max(0, 3 - currentThrows.length)).fill(''),
  ];

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col bg-canvas text-ink p-2 sm:p-3 gap-2 safe-area">
      {/* Header Bar */}
      <header className="flex-none flex items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="h-9 w-9 terminal-surface hover:bg-surface-hover rounded-md flex items-center justify-center text-ink transition-colors"
            aria-label="Spiel abbrechen"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            <strong className="text-ink">CRICKET</strong> ·{' '}
            {config.variant === 'cutthroat' ? 'Cut-Throat' : 'Standard'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {wakeLock.isActive && (
            <span
              title="Display bleibt aktiv (Screen Wake Lock)"
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded border border-line bg-panel text-[10px] font-bold uppercase tracking-wider text-ink-muted"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-board-green" />
              Wach
            </span>
          )}
          <span className="hidden sm:inline text-[11px] font-semibold text-ink-muted">
            D Double · T Triple · B Bull · M Miss · Strg+Z Undo
          </span>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2">
        {/* Left: Marks Matrix & Points */}
        <section className="flex-none lg:col-span-5 flex flex-col gap-2 min-h-0 overflow-y-auto">
          <CricketScoreboard players={playerStates} currentPlayerId={currentPlayer.id} />

          <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5">
            {playerStates.map((p) => {
              const isActive = p.id === currentPlayer.id;
              const mpr =
                p.dartsThrown > 0 ? ((p.totalMarks / p.dartsThrown) * 3).toFixed(2) : '0.00';
              return (
                <div
                  key={p.id}
                  className={`rounded-md border px-3 py-2 flex items-center justify-between ${
                    isActive
                      ? 'bg-panel border-accent border-l-4'
                      : 'bg-panel/60 border-line opacity-75'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-ink truncate">{p.name}</p>
                    <p className="text-[11px] text-ink-muted tabular-nums">MPR {mpr}</p>
                  </div>
                  <span className="font-black text-2xl sm:text-3xl tabular-nums text-ink">
                    {p.score}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Active Turn & Keypad */}
        <section className="flex-grow min-h-0 lg:col-span-7 flex flex-col gap-2">
          <div className="flex-none terminal-panel rounded-lg px-3 py-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                Am Oche
              </p>
              <p className="text-lg sm:text-2xl font-black text-ink truncate">
                {currentPlayer.name}
              </p>
            </div>
            <div className="flex gap-1.5 w-48 sm:w-64">
              {displays.map((display, i) => (
                <DartSlot key={i} display={display} index={i} />
              ))}
            </div>
          </div>

          <div className="flex-grow min-h-0">
            <Keypad
              onThrow={handleThrow}
              onUndo={handleUndo}
              onMiss={handleMiss}
              onEndTurn={handleEndTurn}
              throwsMade={currentThrows.length}
              canUndo={canUndo}
              allowedNumbers={CRICKET_TARGETS}
              showEndTurnButton={!settings.autoAdvanceTurn || currentThrows.length > 0}
            />
          </div>
        </section>
      </div>

      {winner && (
        <WinnerModal
          winnerName={winner.name}
          winnerText={`gewinnt Cricket (${config.variant === 'cutthroat' ? 'Cut-Throat' : 'Standard'}) mit ${winner.score} Punkten`}
          onRematch={handleRematch}
          onClose={() => onGameEnd(winner.id)}
        />
      )}

      {showCancelModal && (
        <ConfirmationModal
          isOpen={true}
          title="Cricket abbrechen?"
          message="Möchtest du das laufende Match beenden? Der Fortschritt geht verloren."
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

export default CricketScreen;
