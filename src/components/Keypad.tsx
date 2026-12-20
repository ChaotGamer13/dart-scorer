import React, { useState, useEffect, useCallback } from 'react';
import { Multiplier } from '../types';
import { useSettings } from '../hooks/useSettings';
import { useIsDesktop } from '../hooks/usePlatform';
import { useI18n } from '../hooks/useI18n';
import {
  DEFAULT_KEYBINDINGS,
  formatKeyComboLabel,
  isEditableEventTarget,
  matchesKeybinding,
} from '../lib/keybindings';

interface KeypadProps {
  onThrow: (value: number, multiplier: Multiplier) => void;
  onUndo: () => void;
  onRedo?: () => void;
  onMiss: () => void;
  onEndTurn: () => void;
  throwsMade: number;
  canUndo: boolean;
  canRedo?: boolean;
  disabled?: boolean;
  allowedNumbers?: readonly number[];
  showEndTurnButton?: boolean;
}

const NUMBER_KEYS = Array.from({ length: 20 }, (_, i) => 20 - i);

const Keypad: React.FC<KeypadProps> = ({
  onThrow,
  onUndo,
  onRedo,
  onMiss,
  onEndTurn,
  throwsMade,
  canUndo,
  canRedo = false,
  disabled = false,
  allowedNumbers,
  showEndTurnButton = true,
}) => {
  const [multiplier, setMultiplier] = useState<Multiplier>('S');
  const [keyBuffer, setKeyBuffer] = useState<string>('');
  const { settings, playSound } = useSettings();
  const isDesktop = useIsDesktop();
  const { t } = useI18n();
  const bindings = settings.keybindings ?? DEFAULT_KEYBINDINGS;

  const handleNumberClick = useCallback(
    (value: number) => {
      if (disabled || throwsMade >= 3) return;
      if (value === 25 && multiplier === 'T') return;
      if (allowedNumbers !== undefined && !allowedNumbers.includes(value)) return;
      onThrow(value, multiplier);
      setMultiplier('S');
      setKeyBuffer('');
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
      setKeyBuffer('');
      action();
    },
    [playSound]
  );

  // Desktop keyboard shortcuts for single-dart mode:
  // S = Single, D = Double, T = Triple, B = Bull, M = Miss
  // 0-9 = segment number buffer (1..20, 25), Enter = throw buffered segment or End Turn
  // Backspace / Esc = edit/clear buffer
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (disabled) return;
      if (isEditableEventTarget(e.target)) return;

      const key = e.key.toLowerCase();
      if (matchesKeybinding(e, bindings.single)) {
        e.preventDefault();
        playSound('click', 'ui');
        setMultiplier('S');
        return;
      } else if (matchesKeybinding(e, bindings.double)) {
        e.preventDefault();
        handleMultiplierClick('D');
        return;
      } else if (matchesKeybinding(e, bindings.triple)) {
        e.preventDefault();
        handleMultiplierClick('T');
        return;
      } else if (matchesKeybinding(e, bindings.miss)) {
        e.preventDefault();
        if (throwsMade < 3) handleAction(onMiss);
        return;
      } else if (matchesKeybinding(e, bindings.bull)) {
        e.preventDefault();
        handleNumberClick(25);
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key >= '0' && e.key <= '9' && throwsMade < 3) {
        e.preventDefault();
        playSound('click', 'ui');
        setKeyBuffer((prev) => {
          const next = prev.length >= 2 ? e.key : prev + e.key;
          const num = parseInt(next, 10);
          if (num >= 1 && num <= 25) return next;
          return e.key === '0' ? '' : e.key;
        });
      } else if (e.key === 'backspace' || key === 'backspace') {
        if (keyBuffer.length > 0) {
          e.preventDefault();
          playSound('click', 'ui');
          setKeyBuffer((prev) => prev.slice(0, -1));
        }
      } else if (key === 'escape' && keyBuffer.length > 0) {
        e.preventDefault();
        setKeyBuffer('');
      } else if (key === 'enter') {
        if (keyBuffer.length > 0 && throwsMade < 3) {
          e.preventDefault();
          const num = parseInt(keyBuffer, 10);
          if ((num >= 1 && num <= 20) || num === 25) {
            handleNumberClick(num);
          } else {
            setKeyBuffer('');
          }
        } else if (throwsMade > 0) {
          e.preventDefault();
          handleAction(onEndTurn);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    bindings.bull,
    bindings.double,
    bindings.miss,
    bindings.single,
    bindings.triple,
    disabled,
    handleAction,
    handleMultiplierClick,
    handleNumberClick,
    keyBuffer,
    onEndTurn,
    onMiss,
    playSound,
    throwsMade,
  ]);

  const isBullDisabled =
    disabled ||
    throwsMade >= 3 ||
    multiplier === 'T' ||
    (allowedNumbers !== undefined && !allowedNumbers.includes(25));

  const baseKey =
    'min-h-[38px] lg:min-h-0 rounded-md border border-line bg-surface hover:bg-surface-hover active:scale-[0.97] active:bg-line text-ink font-bold tabular-nums flex items-center justify-center transition-all duration-100 disabled:opacity-30 disabled:cursor-not-allowed';

  const bufferedNum = keyBuffer ? parseInt(keyBuffer, 10) : null;

  return (
    <div className="flex flex-col h-full min-h-0 gap-1.5 select-none">
      {/* Desktop Keyboard Segment Input Bar (only shown when desktop user types a number) */}
      {isDesktop && keyBuffer && (
        <div className="flex-none flex items-center justify-between px-3 py-1.5 rounded-md border border-accent bg-accent/15 text-xs font-bold animate-panel-enter">
          <span className="text-ink-muted uppercase tracking-wider">
            {t('keypad.keyboardInput')}
          </span>
          <span className="font-mono text-sm font-black text-ink tabular-nums">
            {multiplier !== 'S' ? multiplier : ''}
            {keyBuffer}{' '}
            <span className="text-ink-muted font-normal text-[10px] ml-1">
              {t('keypad.enterConfirm')}
            </span>
          </span>
        </div>
      )}

      {/* Multiplier Bar (visually separated from number grid with distinct borders/backgrounds) */}
      <div className="grid grid-cols-3 gap-1.5 flex-none pb-1.5 border-b border-line">
        <button
          type="button"
          onClick={() => handleMultiplierClick('D')}
          disabled={disabled || throwsMade >= 3}
          className={`min-h-[42px] sm:min-h-[46px] rounded-md border-2 font-black tracking-wider uppercase text-sm flex items-center justify-center gap-2 transition-all duration-100 active:scale-[0.98] disabled:opacity-30 ${
            multiplier === 'D'
              ? 'bg-board-green border-board-green text-sisal shadow-sm'
              : 'bg-board-green/10 hover:bg-board-green/20 border-board-green/50 text-ink'
          }`}
        >
          <span>{t('common.double')}</span>
          {isDesktop && <span className="kbd-badge">{formatKeyComboLabel(bindings.double)}</span>}
        </button>
        <button
          type="button"
          onClick={() => handleMultiplierClick('T')}
          disabled={disabled || throwsMade >= 3}
          className={`min-h-[42px] sm:min-h-[46px] rounded-md border-2 font-black tracking-wider uppercase text-sm flex items-center justify-center gap-2 transition-all duration-100 active:scale-[0.98] disabled:opacity-30 ${
            multiplier === 'T'
              ? 'bg-board-red border-board-red text-sisal shadow-sm'
              : 'bg-board-red/10 hover:bg-board-red/20 border-board-red/50 text-ink'
          }`}
        >
          <span>{t('common.triple')}</span>
          {isDesktop && <span className="kbd-badge">{formatKeyComboLabel(bindings.triple)}</span>}
        </button>
        <button
          type="button"
          onClick={() => handleNumberClick(25)}
          disabled={isBullDisabled}
          title={multiplier === 'T' ? t('keypad.tripleBullInvalid') : `${t('common.bull25')} / ${t('common.bull50')}`}
          className={`min-h-[42px] sm:min-h-[46px] rounded-md border-2 font-black tracking-wider uppercase text-sm tabular-nums flex items-center justify-center gap-2 transition-all duration-100 active:scale-[0.98] disabled:opacity-30 disabled:cursor-not-allowed ${
            multiplier === 'D'
              ? 'bg-board-red border-board-red text-sisal shadow-sm'
              : 'bg-board-amber/10 hover:bg-board-amber/20 border-board-amber/50 text-ink'
          }`}
        >
          <span>{multiplier === 'D' ? t('common.bull50') : t('common.bull25')}</span>
          {isDesktop && <span className="kbd-badge">{formatKeyComboLabel(bindings.bull)}</span>}
        </button>
      </div>

      {/* 20-Number Hardware Grid (5x4 on all screens for compact zero-scroll fit) */}
      <div className="grid grid-cols-5 grid-rows-4 gap-1.5 flex-1 min-h-0">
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
            className={`${baseKey} text-2xl lg:text-3xl font-extrabold ${
              bufferedNum === num
                ? '!border-accent !bg-accent/20 ring-1 ring-accent'
                : multiplier === 'D'
                  ? 'border-board-green/70'
                  : multiplier === 'T'
                    ? 'border-board-red/70'
                    : ''
            }`}
          >
            {multiplier !== 'S' ? `${multiplier}${num}` : num}
          </button>
        ))}
      </div>

      {/* Action Footer (visually separated from number grid, always visible in 100vh) */}
      <div
        className={`grid gap-1.5 flex-none pt-1.5 border-t border-line ${
          onRedo
            ? showEndTurnButton
              ? 'grid-cols-5'
              : 'grid-cols-3'
            : showEndTurnButton
              ? 'grid-cols-4'
              : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          onClick={() => handleAction(onMiss)}
          disabled={disabled || throwsMade >= 3}
          className={`${baseKey} min-h-[42px] sm:min-h-[46px] text-sm uppercase tracking-wider text-ink-muted gap-1.5`}
        >
          <span>{t('common.miss')}</span>
          {isDesktop && <span className="kbd-badge">{formatKeyComboLabel(bindings.miss)}</span>}
        </button>
        <button
          type="button"
          onClick={() => handleAction(onUndo)}
          disabled={!canUndo}
          title={`${t('common.undo')} (${formatKeyComboLabel(bindings.undo)})`}
          className="min-h-[42px] sm:min-h-[46px] rounded-md border border-board-amber bg-board-amber/15 hover:bg-board-amber/25 active:scale-[0.98] text-board-amber font-black uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-1 transition-all duration-100 disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <span>{t('common.undo')}</span>
          {isDesktop && <span className="kbd-badge">{formatKeyComboLabel(bindings.undo)}</span>}
        </button>
        {onRedo && (
          <button
            type="button"
            onClick={() => handleAction(onRedo)}
            disabled={!canRedo}
            title={`${t('common.redo')} (${formatKeyComboLabel(bindings.redo)})`}
            className="min-h-[42px] sm:min-h-[46px] rounded-md border border-accent bg-accent/15 hover:bg-accent/25 active:scale-[0.98] text-accent font-black uppercase tracking-wider text-xs sm:text-sm flex items-center justify-center gap-1 transition-all duration-100 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <span className="truncate">{t('common.redo')}</span>
            {isDesktop && <span className="kbd-badge">{formatKeyComboLabel(bindings.redo)}</span>}
          </button>
        )}
        {showEndTurnButton && (
          <button
            type="button"
            onClick={() => handleAction(onEndTurn)}
            disabled={disabled || throwsMade === 0}
            className="col-span-2 min-h-[42px] sm:min-h-[46px] rounded-md border border-board-green bg-board-green hover:bg-board-green-hover active:scale-[0.98] text-sisal font-black uppercase tracking-wider text-sm sm:text-base flex items-center justify-center gap-2 transition-all duration-100 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <span>{t('common.endTurn')}</span>
            {isDesktop && <span className="kbd-badge">↵</span>}
          </button>
        )}
      </div>
    </div>
  );
};

export default Keypad;
