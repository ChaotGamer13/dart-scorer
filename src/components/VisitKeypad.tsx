import React, { useState, useEffect, useCallback, useRef } from 'react';
import { OutMode } from '../types';
import { QUICK_VISIT_SCORES } from '../lib/constants';
import { isValidVisitScore } from '../lib/x01Engine';
import { isCheckoutPossible } from '../lib/checkout';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';

interface VisitKeypadProps {
  remainingScore: number;
  outMode: OutMode;
  requiresDoubleIn?: boolean;
  canUndo: boolean;
  canRedo?: boolean;
  disabled?: boolean;
  externalError?: string | null;
  onSubmitVisit: (score: number, dartsUsed?: 1 | 2 | 3) => boolean;
  onUndo: () => void;
  onRedo?: () => void;
}

const VisitKeypad: React.FC<VisitKeypadProps> = ({
  remainingScore,
  outMode,
  requiresDoubleIn = false,
  canUndo,
  canRedo = false,
  disabled = false,
  externalError,
  onSubmitVisit,
  onUndo,
  onRedo,
}) => {
  const [input, setInput] = useState('');
  const [pendingCheckoutScore, setPendingCheckoutScore] = useState<number | null>(null);
  const submittingRef = useRef(false);
  const submitTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
        submitTimerRef.current = null;
      }
    };
  }, []);
  const { playSound } = useSettings();
  const { t } = useI18n();

  // Release synchronous double-submit lock after each turn/state update
  useEffect(() => {
    submittingRef.current = false;
  }, [remainingScore, disabled]);

  const parsed = input === '' ? null : parseInt(input, 10);
  const validation =
    parsed !== null ? isValidVisitScore(parsed, requiresDoubleIn) : { valid: true };

  const attemptSubmit = useCallback(
    (score: number) => {
      if (disabled || submittingRef.current) return;
      const check = isValidVisitScore(score, requiresDoubleIn);
      if (!check.valid) {
        playSound('bust', 'sfx');
        return;
      }

      if (
        score === remainingScore &&
        isCheckoutPossible(remainingScore, 3, outMode, requiresDoubleIn)
      ) {
        setPendingCheckoutScore(score);
        return;
      }

      submittingRef.current = true;
      if (onSubmitVisit(score, 3)) {
        setInput('');
        setPendingCheckoutScore(null);
      }
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
      }
      submitTimerRef.current = window.setTimeout(() => {
        submitTimerRef.current = null;
        submittingRef.current = false;
      }, 0);
    },
    [disabled, onSubmitVisit, outMode, playSound, remainingScore, requiresDoubleIn]
  );

  const handleDigit = useCallback(
    (digit: string) => {
      if (disabled) return;
      playSound('click', 'ui');
      setPendingCheckoutScore(null);
      setInput((prev) => {
        if (prev.length >= 3) return prev;
        return prev === '0' ? digit : prev + digit;
      });
    },
    [disabled, playSound]
  );

  const handleBackspace = useCallback(() => {
    if (disabled) return;
    playSound('click', 'ui');
    setPendingCheckoutScore(null);
    setInput((prev) => prev.slice(0, -1));
  }, [disabled, playSound]);

  const handleClear = useCallback(() => {
    if (disabled) return;
    playSound('click', 'ui');
    setPendingCheckoutScore(null);
    setInput('');
  }, [disabled, playSound]);

  // Desktop keyboard support: 0-9, Backspace, Escape, Enter
  // When checkout darts prompt is open, 1/2/3 confirm checkout with that dart count and Escape cancels it.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (pendingCheckoutScore !== null) {
        if (e.key === '1' || e.key === '2' || e.key === '3') {
          const darts = parseInt(e.key, 10) as 1 | 2 | 3;
          if (isCheckoutPossible(remainingScore, darts, outMode, requiresDoubleIn)) {
            e.preventDefault();
            if (onSubmitVisit(pendingCheckoutScore, darts)) {
              setInput('');
              setPendingCheckoutScore(null);
            }
          }
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          setPendingCheckoutScore(null);
          return;
        }
      }

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      } else if (e.key === 'Enter' && parsed !== null) {
        e.preventDefault();
        attemptSubmit(parsed);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    attemptSubmit,
    disabled,
    handleBackspace,
    handleClear,
    handleDigit,
    onSubmitVisit,
    outMode,
    parsed,
    pendingCheckoutScore,
    remainingScore,
    requiresDoubleIn,
  ]);

  const errorMessage = !validation.valid ? validation.reason : externalError;

  return (
    <div className="flex flex-col h-full min-h-0 gap-1.5 select-none">
      {/* Numeric Readout Bar */}
      <div className="terminal-surface rounded-md px-3.5 py-2 flex items-center justify-between flex-none">
        <div className="flex flex-col">
          <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
            {t('visit.title')}
          </span>
          {errorMessage && (
            <span className="text-xs font-semibold text-board-red mt-0.5">{errorMessage}</span>
          )}
        </div>
        <span
          className={`text-3xl font-black tabular-nums tracking-tight ${
            !validation.valid ? 'text-board-red' : 'text-ink'
          }`}
        >
          {input === '' ? '—' : input}
        </span>
      </div>

      {/* Inline Checkout Darts Prompt */}
      {pendingCheckoutScore !== null && (
        <div className="bg-board-green/15 border border-board-green rounded-md p-2.5 flex items-center justify-between gap-2 flex-wrap flex-none">
          <span className="text-xs sm:text-sm font-bold text-ink tabular-nums">
            {t('visit.checkoutPrompt', { score: pendingCheckoutScore })}
          </span>
          <div className="flex gap-1.5">
            {([1, 2, 3] as const).map((darts) => {
              const possible = isCheckoutPossible(remainingScore, darts, outMode, requiresDoubleIn);
              return (
                <button
                  key={darts}
                  type="button"
                  disabled={!possible}
                  onClick={() => {
                    if (onSubmitVisit(pendingCheckoutScore, darts)) {
                      setInput('');
                      setPendingCheckoutScore(null);
                    }
                  }}
                  className="min-h-[40px] px-3 rounded border border-board-green bg-board-green hover:bg-board-green-hover text-sisal font-bold text-xs sm:text-sm tabular-nums disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  {darts}D
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Score Presets */}
      <div className="grid grid-cols-5 sm:grid-cols-9 gap-1 flex-none">
        {QUICK_VISIT_SCORES.map((quick) => (
          <button
            key={quick}
            type="button"
            disabled={disabled}
            onClick={() => attemptSubmit(quick)}
            className="min-h-[38px] rounded border border-line bg-panel hover:bg-surface-hover text-ink font-bold text-xs sm:text-sm tabular-nums transition-colors disabled:opacity-30"
          >
            {quick}
          </button>
        ))}
      </div>

      {/* Hardware Numpad */}
      <div className="grid grid-cols-3 grid-rows-4 gap-1.5 flex-1 min-h-0">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={disabled}
            onClick={() => handleDigit(digit)}
            className="min-h-[40px] lg:min-h-0 rounded-md border border-line bg-surface hover:bg-surface-hover active:bg-line text-ink text-xl sm:text-2xl font-bold tabular-nums transition-colors disabled:opacity-30"
          >
            {digit}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={handleClear}
          className="min-h-[40px] lg:min-h-0 rounded-md border-2 border-line-strong bg-panel hover:bg-surface-hover text-ink-muted font-black text-base uppercase transition-colors disabled:opacity-30"
        >
          C
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleDigit('0')}
          className="min-h-[40px] lg:min-h-0 rounded-md border border-line bg-surface hover:bg-surface-hover active:bg-line text-ink text-xl sm:text-2xl font-bold tabular-nums transition-colors disabled:opacity-30"
        >
          0
        </button>
        <button
          type="button"
          disabled={disabled || input.length === 0}
          onClick={handleBackspace}
          className="min-h-[40px] lg:min-h-0 rounded-md border-2 border-line-strong bg-panel hover:bg-surface-hover text-ink font-black text-xl transition-colors disabled:opacity-30"
        >
          ⌫
        </button>
      </div>

      {/* Bottom Action Row */}
      <div className={`grid gap-1.5 flex-none ${onRedo ? 'grid-cols-4' : 'grid-cols-3'}`}>
        <button
          type="button"
          disabled={!canUndo}
          title={`${t('common.undo')} (Ctrl+Z)`}
          onClick={() => {
            playSound('click', 'ui');
            setPendingCheckoutScore(null);
            setInput('');
            onUndo();
          }}
          className="min-h-[44px] sm:min-h-[46px] rounded-md border border-board-amber bg-board-amber/15 hover:bg-board-amber/25 text-board-amber font-bold uppercase tracking-wider text-xs sm:text-sm transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          {t('common.undo')}
        </button>
        {onRedo && (
          <button
            type="button"
            disabled={!canRedo}
            title={`${t('common.redo')} (Ctrl+Y / Ctrl+Shift+Z)`}
            onClick={() => {
              playSound('click', 'ui');
              setPendingCheckoutScore(null);
              setInput('');
              onRedo();
            }}
            className="min-h-[44px] sm:min-h-[46px] rounded-md border border-accent bg-accent/15 hover:bg-accent/25 text-accent font-bold uppercase tracking-wider text-xs sm:text-sm truncate px-1 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          >
            {t('common.redo')}
          </button>
        )}
        <button
          type="button"
          disabled={disabled || parsed === null || !validation.valid}
          onClick={() => parsed !== null && attemptSubmit(parsed)}
          className="col-span-2 min-h-[44px] sm:min-h-[46px] rounded-md border border-board-green bg-board-green hover:bg-board-green-hover text-sisal text-base sm:text-lg font-bold uppercase tracking-wider tabular-nums transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
        >
          {t('visit.submit', { score: parsed ?? 0 })}
        </button>
      </div>
    </div>
  );
};

export default VisitKeypad;
