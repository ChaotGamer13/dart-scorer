import React, { useState, useEffect, useCallback } from 'react';
import { Multiplier } from '../types';
import { useSettings } from '../hooks/useSettings';

interface KeypadProps {
  onThrow: (value: number, multiplier: Multiplier) => void;
  onUndo: () => void;
  onMiss: () => void;
  onEndTurn: () => void;
  throwsMade: number;
  canUndo: boolean;
  disabled?: boolean;
  allowedNumbers?: readonly number[];
  showEndTurnButton?: boolean;
}

const NUMBER_KEYS = Array.from({ length: 20 }, (_, i) => 20 - i);

const Keypad: React.FC<KeypadProps> = ({
  onThrow,
  onUndo,
  onMiss,
  onEndTurn,
  throwsMade,
  canUndo,
  disabled = false,
  allowedNumbers,
  showEndTurnButton = true,
}) => {
  const [multiplier, setMultiplier] = useState<Multiplier>('S');
  const { playSound } = useSettings();

  const handleNumberClick = useCallback(
    (value: number) => {
      if (disabled || throwsMade >= 3) return;
      if (value === 25 && multiplier === 'T') return;
      if (allowedNumbers !== undefined && !allowedNumbers.includes(value)) return;
      onThrow(value, multiplier);
      setMultiplier('S');
    },
    [allowedNumbers, disabled, multiplier, onThrow, throwsMade]
  );

  const handleMultiplierClick = useCallback(
    (m: Multiplier) => {
      if (disabled || throwsMade >= 3) return;
      playSound('click', 'ui');
      setMultiplier((prev) => (prev === m ? 'S' : m));
    },
    [disabled, playSound, throwsMade]
  );

  const handleAction = useCallback(
    (action: () => void) => {
      playSound('click', 'ui');
      action();
    },
    [playSound]
  );

  // Desktop keyboard shortcuts for single-dart mode:
  // D = Double, T = Triple, B = Bull, M = Miss, Enter = End Turn
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === 'd') {
        e.preventDefault();
        handleMultiplierClick('D');
      } else if (key === 't') {
        e.preventDefault();
        handleMultiplierClick('T');
      } else if (key === 'm') {
        e.preventDefault();
        if (throwsMade < 3) handleAction(onMiss);
      } else if (key === 'b') {
        e.preventDefault();
        handleNumberClick(25);
      } else if (key === 'enter' && throwsMade > 0) {
        e.preventDefault();
        handleAction(onEndTurn);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [disabled, handleAction, handleMultiplierClick, handleNumberClick, onEndTurn, onMiss, throwsMade]);

  const isBullDisabled =
    disabled ||
    throwsMade >= 3 ||
    multiplier === 'T' ||
    (allowedNumbers !== undefined && !allowedNumbers.includes(25));

  const baseKey =
    'min-h-[48px] rounded-md border border-line bg-surface hover:bg-surface-hover active:bg-line text-ink font-bold tabular-nums flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed';

  return (
    <div className="flex flex-col h-full gap-1.5 select-none">
      {/* Multiplier Bar */}
      <div className="grid grid-cols-3 gap-1.5 flex-none">
        <button
          type="button"
          onClick={() => handleMultiplierClick('D')}
          disabled={disabled || throwsMade >= 3}
          className={`min-h-[48px] rounded-md border font-bold tracking-wider uppercase text-sm transition-colors disabled:opacity-30 ${
            multiplier === 'D'
              ? 'bg-board-green border-board-green text-sisal'
              : 'bg-surface hover:bg-surface-hover border-line text-ink'
          }`}
        >
          Double
        </button>
        <button
          type="button"
          onClick={() => handleMultiplierClick('T')}
          disabled={disabled || throwsMade >= 3}
          className={`min-h-[48px] rounded-md border font-bold tracking-wider uppercase text-sm transition-colors disabled:opacity-30 ${
            multiplier === 'T'
              ? 'bg-board-red border-board-red text-sisal'
              : 'bg-surface hover:bg-surface-hover border-line text-ink'
          }`}
        >
          Triple
        </button>
        <button
          type="button"
          onClick={() => handleNumberClick(25)}
          disabled={isBullDisabled}
          title={multiplier === 'T' ? 'Triple Bull existiert nicht' : 'Outer Bull (25) / Bullseye (50)'}
          className={`min-h-[48px] rounded-md border font-bold tracking-wider uppercase text-sm tabular-nums transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
            multiplier === 'D'
              ? 'bg-board-red border-board-red text-sisal'
              : 'bg-surface hover:bg-surface-hover border-line text-ink'
          }`}
        >
          {multiplier === 'D' ? 'Bull 50' : 'Bull 25'}
        </button>
      </div>

      {/* 20-Number Hardware Grid (5x4 on all screens for compact zero-scroll fit) */}
      <div className="grid grid-cols-5 gap-1.5 flex-grow min-h-0">
        {NUMBER_KEYS.map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => handleNumberClick(num)}
            disabled={
              disabled ||
              throwsMade >= 3 ||
              (allowedNumbers !== undefined && !allowedNumbers.includes(num))
            }
            className={`${baseKey} text-base sm:text-lg ${
              multiplier === 'D'
                ? 'border-board-green/60'
                : multiplier === 'T'
                  ? 'border-board-red/60'
                  : ''
            }`}
          >
            {multiplier !== 'S' ? `${multiplier}${num}` : num}
          </button>
        ))}
      </div>

      {/* Action Footer */}
      <div className={`grid gap-1.5 flex-none ${showEndTurnButton ? 'grid-cols-4' : 'grid-cols-2'}`}>
        <button
          type="button"
          onClick={() => handleAction(onMiss)}
          disabled={disabled || throwsMade >= 3}
          className={`${baseKey} text-sm uppercase tracking-wider text-ink-muted`}
        >
          Miss (0)
        </button>
        <button
          type="button"
          onClick={() => handleAction(onUndo)}
          disabled={!canUndo}
          title="Rückgängig (Strg+Z)"
          className="min-h-[48px] rounded-md border border-board-amber bg-board-amber/15 hover:bg-board-amber/25 text-board-amber font-bold uppercase tracking-wider text-sm transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          Undo
        </button>
        {showEndTurnButton && (
          <button
            type="button"
            onClick={() => handleAction(onEndTurn)}
            disabled={disabled || throwsMade === 0}
            className="col-span-2 min-h-[48px] rounded-md border border-board-green bg-board-green hover:bg-board-green-hover text-sisal font-bold uppercase tracking-wider text-sm sm:text-base transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            Zug beenden
          </button>
        )}
      </div>
    </div>
  );
};

export default Keypad;
