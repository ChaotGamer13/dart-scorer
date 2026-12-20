import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Multiplier } from '../types';
import { getCheckoutSuggestion } from '../lib/checkout';
import {
  CheckoutTrainerConfig,
  CheckoutTrainerState,
  TrainerDartsAllowed,
  TrainerHintMode,
  TrainerOutMode,
  TrainerRange,
  applyTrainerDart,
  createInitialTrainerState,
  isValidTrainerTarget,
  nextTrainerTarget,
  redoTrainerDart,
  shouldShowTrainerHint,
  undoTrainerDart,
} from '../lib/checkoutTrainerEngine';
import { useSettings } from '../hooks/useSettings';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useIsDesktop } from '../hooks/usePlatform';
import { useI18n } from '../hooks/useI18n';
import { getPlatformBridge } from '../platform';
import { buildCheckoutTrainerScoreboardState } from '../lib/scoreboard';
import Keypad from '../components/Keypad';
import ScreenHeader from '../components/ui/ScreenHeader';

interface CheckoutTrainerScreenProps {
  onBack: () => void;
}

const CheckoutTrainerScreen: React.FC<CheckoutTrainerScreenProps> = ({ onBack }) => {
  const { settings, updateSetting, playSound } = useSettings();
  const isDesktop = useIsDesktop();
  const { t } = useI18n();

  const rangeOptions: { id: TrainerRange; label: string; sub: string }[] = [
    { id: 'easy', label: t('trainer.easy'), sub: '41–80' },
    { id: 'medium', label: t('trainer.medium'), sub: '61–120' },
    { id: 'pro', label: t('trainer.pro'), sub: t('trainer.proSub') },
    { id: 'custom', label: t('trainer.custom'), sub: '2–170' },
  ];

  const hintOptions: { id: TrainerHintMode; label: string }[] = [
    { id: 'always', label: t('trainer.hintAlways') },
    { id: 'after_miss', label: t('trainer.hintAfterMiss') },
    { id: 'off', label: t('trainer.hintOff') },
  ];

  const [config, setConfig] = useState<CheckoutTrainerConfig>({
    range: 'easy',
    customTarget: 64,
    dartsAllowed: 3,
    outMode: 'double',
    hintMode: 'always',
  });
  const [session, setSession] = useState<CheckoutTrainerState | null>(null);
  const autoNextTimerRef = useRef<number | null>(null);

  const clearAutoNext = useCallback(() => {
    if (autoNextTimerRef.current !== null) {
      window.clearTimeout(autoNextTimerRef.current);
      autoNextTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearAutoNext, [clearAutoNext]);

  // Sync live state to desktop TV scoreboard window (if open)
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    if (!session) {
      void bridge.emitGameState({ mode: 'idle' });
      return;
    }
    const dartsLeft = Math.max(1, Math.min(3, session.config.dartsAllowed - session.currentThrows.length));
    const hint = shouldShowTrainerHint(session)
      ? getCheckoutSuggestion(session.remainingScore, dartsLeft, session.config.outMode)
      : '';
    void bridge.emitGameState(buildCheckoutTrainerScoreboardState(session, hint));
  }, [session]);

  useEffect(() => {
    return () => {
      const bridge = getPlatformBridge();
      if (bridge.supportsScoreboard && bridge.emitGameState) {
        void bridge.emitGameState({ mode: 'idle' });
      }
    };
  }, []);

  // Persist new all-time bests cleanly via SettingsContext -> PlatformBridge
  useEffect(() => {
    if (!session) return;
    const prevBestStreak = settings.checkoutTrainerBestStreak ?? 0;
    const prevBestQuote = settings.checkoutTrainerBestQuote ?? 0;
    if (session.bestStreak > prevBestStreak) {
      updateSetting('checkoutTrainerBestStreak', session.bestStreak);
    }
    if (session.sessionBestQuote > prevBestQuote) {
      updateSetting('checkoutTrainerBestQuote', Number(session.sessionBestQuote.toFixed(1)));
    }
  }, [
    session,
    settings.checkoutTrainerBestQuote,
    settings.checkoutTrainerBestStreak,
    updateSetting,
  ]);

  // Play crisp SFX and auto-advance shortly after attempt finishes
  useEffect(() => {
    clearAutoNext();
    if (!session || session.status === 'active') return;

    if (session.status === 'hit') {
      playSound('win', 'sfx');
    } else {
      playSound('bust', 'sfx');
    }

    autoNextTimerRef.current = window.setTimeout(() => {
      autoNextTimerRef.current = null;
      setSession((prev) => (prev && prev.status !== 'active' ? nextTrainerTarget(prev) : prev));
    }, 1500);

    return clearAutoNext;
  }, [clearAutoNext, playSound, session?.status, session?.attempts]);

  const handleNextTarget = useCallback(() => {
    clearAutoNext();
    setSession((prev) => (prev ? nextTrainerTarget(prev) : prev));
  }, [clearAutoNext]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      playSound('hit', 'sfx');
      setSession((prev) => (prev ? applyTrainerDart(prev, value, multiplier) : prev));
    },
    [playSound]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleUndo = useCallback(() => {
    clearAutoNext();
    setSession((prev) => (prev ? undoTrainerDart(prev) : prev));
  }, [clearAutoNext]);

  const handleRedo = useCallback(() => {
    clearAutoNext();
    setSession((prev) => (prev ? redoTrainerDart(prev) : prev));
  }, [clearAutoNext]);

  useUndoShortcut(
    session !== null && session.history.length > 0,
    handleUndo,
    handleRedo,
    session !== null && (session.redoStack?.length ?? 0) > 0
  );

  // Enter / Space jumps immediately to the next target when an attempt just ended
  useEffect(() => {
    if (!session || session.status === 'active') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleNextTarget();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNextTarget, session]);

  const customValid =
    config.range !== 'custom' ||
    isValidTrainerTarget(config.customTarget, config.outMode, config.dartsAllowed);

  const segBtn = (active: boolean) =>
    `min-h-[40px] px-3 rounded border text-xs sm:text-sm font-bold transition-colors ${
      active
        ? 'bg-accent border-accent text-sisal'
        : 'bg-surface hover:bg-surface-hover border-line text-ink'
    }`;

  // Setup View
  if (!session) {
    const savedQuote = settings.checkoutTrainerBestQuote ?? 0;
    const savedStreak = settings.checkoutTrainerBestStreak ?? 0;

    return (
      <div className="flex-1 flex flex-col lg:justify-center w-full py-1 lg:py-2">
        <div className="terminal-panel rounded-xl p-4 sm:p-6 lg:p-7 lg:min-h-[540px] max-w-5xl mx-auto flex flex-col w-full gap-5 lg:gap-6">
          <ScreenHeader backLabel={t('common.menu')} onBack={onBack} title={t('trainer.title')} />

          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 content-center">
          <div className="terminal-surface rounded-md p-3.5 md:col-span-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              {t('trainer.range')}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {rangeOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, range: opt.id }))}
                  className={`${segBtn(config.range === opt.id)} flex flex-col items-center justify-center py-2`}
                >
                  <span>{opt.label}</span>
                  <span className="text-[10px] font-normal opacity-80 tabular-nums">{opt.sub}</span>
                </button>
              ))}
            </div>
            {config.range === 'custom' && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <label className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  {t('trainer.customLabel')}
                </label>
                <input
                  type="number"
                  min={2}
                  max={170}
                  value={config.customTarget}
                  onChange={(e) =>
                    setConfig((prev) => ({
                      ...prev,
                      customTarget: parseInt(e.target.value, 10) || 2,
                    }))
                  }
                  className="w-24 bg-canvas text-ink border border-line rounded-md px-3 py-1.5 font-black tabular-nums focus:outline-none focus:border-accent"
                />
                {!customValid && (
                  <span className="text-xs font-semibold text-board-red">
                    {t('trainer.customInvalid', {
                      mode: config.outMode === 'double' ? 'Double-Out' : 'Master-Out',
                    })}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="terminal-surface rounded-md p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              {t('trainer.dartsAllowed')}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {([3, 6] as TrainerDartsAllowed[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, dartsAllowed: d }))}
                  className={segBtn(config.dartsAllowed === d)}
                >
                  {t('trainer.dartsOption', {
                    d,
                    n: d === 3 ? 1 : 2,
                    word: d === 3 ? t('trainer.visitWord') : t('trainer.visitsWord'),
                  })}
                </button>
              ))}
            </div>
          </div>

          <div className="terminal-surface rounded-md p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              {t('trainer.outRule')}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'double', label: 'Double-Out' },
                  { id: 'master', label: 'Master-Out' },
                ] as { id: TrainerOutMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, outMode: opt.id }))}
                  className={segBtn(config.outMode === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="terminal-surface rounded-md p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              {t('trainer.hintMode')}
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {hintOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, hintMode: opt.id }))}
                  className={segBtn(config.hintMode === opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="terminal-surface rounded-md p-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {t('trainer.allTimeBest')}
              </p>
              <p className="text-xs text-ink-muted mt-0.5">{t('trainer.allTimeSub')}</p>
            </div>
            <div className="flex gap-4 text-right tabular-nums">
              <div>
                <p className="text-[10px] font-bold uppercase text-ink-muted">
                  {t('trainer.bestQuote')}
                </p>
                <p className="text-lg font-black text-accent">
                  {savedQuote > 0 ? `${savedQuote.toFixed(1)}%` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-ink-muted">
                  {t('trainer.bestStreak')}
                </p>
                <p className="text-lg font-black text-ink">{savedStreak}</p>
              </div>
            </div>
          </div>
        </div>

          <div className="flex justify-end pt-3 mt-auto border-t border-line">
            <button
              type="button"
              disabled={!customValid}
              onClick={() => setSession(createInitialTrainerState(config))}
              className="w-full sm:w-auto min-h-[52px] px-10 bg-board-green hover:bg-board-green-hover text-sisal font-black uppercase tracking-wider text-sm rounded-md transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
            >
              {t('trainer.start')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Active Training View
  const dartsLeftInTurn = Math.max(1, Math.min(3, session.config.dartsAllowed - session.currentThrows.length));
  const hintText = shouldShowTrainerHint(session)
    ? getCheckoutSuggestion(session.remainingScore, dartsLeftInTurn, session.config.outMode)
    : '';
  const liveQuote =
    session.attempts > 0 ? `${((session.hits / session.attempts) * 100).toFixed(1)}%` : '—';
  const attemptDone = session.status !== 'active';

  return (
    <div className="flex-grow min-h-0 flex flex-col gap-2 max-w-6xl w-full mx-auto">
      <div className="flex-none">
        <ScreenHeader
          backLabel={t('common.setup')}
          onBack={() => {
            clearAutoNext();
            setSession(null);
          }}
          title={
            <>
              {t('trainer.title')} ·{' '}
              <span className="text-accent">
                {session.config.outMode === 'double' ? 'Double-Out' : 'Master-Out'}
              </span>
            </>
          }
          rightSlot={
            <span className="text-xs font-bold text-ink-muted tabular-nums">
              {session.config.dartsAllowed}D
            </span>
          }
        />
      </div>

      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2.5">
        {/* Left: Target + Hint + Live Session Stats */}
        <section className="flex-none lg:col-span-5 flex flex-col gap-2.5 min-h-0">
          <div className="terminal-panel rounded-lg p-5 lg:flex-1 flex flex-col justify-center text-center">
            <p className="text-[11px] font-bold uppercase tracking-widest text-ink-muted">
              {t('trainer.targetRemaining', { target: session.targetScore })}
            </p>
            <p className="text-6xl sm:text-7xl font-black tabular-nums text-ink leading-none my-2">
              {session.remainingScore}
            </p>

            {hintText && session.status === 'active' && (
              <div className="inline-flex items-center px-3 py-1 rounded bg-board-green/15 border border-board-green text-board-green font-black text-sm tabular-nums mt-1">
                {hintText}
              </div>
            )}

            {attemptDone && (
              <div
                className={`mt-3 p-2.5 rounded-md border font-bold text-sm animate-event-pulse flex items-center justify-between gap-2 ${
                  session.status === 'hit'
                    ? 'bg-board-green/15 border-board-green text-board-green'
                    : 'bg-board-red/15 border-board-red text-board-red'
                }`}
              >
                <span>
                  {session.status === 'hit' && t('trainer.hitBanner')}
                  {session.status === 'bust' && t('trainer.bustBanner')}
                  {session.status === 'miss' && t('trainer.missBanner')}
                </span>
                <button
                  type="button"
                  onClick={handleNextTarget}
                  className="px-3 py-1 rounded bg-surface border border-line text-ink text-xs font-bold uppercase tracking-wider hover:bg-surface-hover flex items-center gap-1"
                >
                  <span>{t('common.next')}</span>
                  {isDesktop && <span className="kbd-badge">↵</span>}
                </button>
              </div>
            )}

            {/* Throws Strip (supports 3 or 6 darts) */}
            <div className="grid grid-cols-3 gap-1.5 mt-4">
              {Array.from({ length: session.config.dartsAllowed }, (_, i) => {
                const t = session.currentThrows[i];
                return (
                  <div
                    key={i}
                    className="h-10 terminal-surface rounded-md flex items-center justify-center px-1"
                  >
                    <span className="text-sm font-black tabular-nums text-ink">
                      {t ? (
                        t.display
                      ) : (
                        <span className="text-ink-muted/40 font-normal text-xs">D{i + 1}</span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="terminal-panel rounded-lg p-3 grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-3 gap-1.5 tabular-nums text-center">
            <div className="terminal-surface rounded p-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">{t('trainer.attempts')}</p>
              <p className="text-xl font-black text-ink">{session.attempts}</p>
            </div>
            <div className="terminal-surface rounded p-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">{t('trainer.hits')}</p>
              <p className="text-xl font-black text-board-green">{session.hits}</p>
            </div>
            <div className="terminal-surface rounded p-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">{t('trainer.quote')}</p>
              <p className="text-xl font-black text-accent">{liveQuote}</p>
            </div>
            <div className="terminal-surface rounded p-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">{t('trainer.streak')}</p>
              <p className="text-xl font-black text-ink">{session.currentStreak}</p>
            </div>
            <div className="terminal-surface rounded p-2 col-span-2 lg:col-span-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">{t('trainer.bestStreakSession')}</p>
              <p className="text-xl font-black text-accent">{session.bestStreak}</p>
            </div>
          </div>
        </section>

        {/* Right: Existing Keypad with full keyboard support */}
        <section className="flex-grow min-h-0 overflow-y-auto lg:col-span-7">
          <Keypad
            onThrow={handleThrow}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onMiss={handleMiss}
            onEndTurn={handleNextTarget}
            throwsMade={attemptDone ? 3 : session.currentThrows.length % 3}
            canUndo={session.history.length > 0}
            canRedo={(session.redoStack?.length ?? 0) > 0}
            disabled={attemptDone}
            showEndTurnButton={false}
          />
        </section>
      </div>
    </div>
  );
};

export default CheckoutTrainerScreen;
