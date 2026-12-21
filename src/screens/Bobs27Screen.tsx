import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InputMode, Multiplier } from '../types';
import {
  BOBS27_TARGETS,
  Bobs27EngineState,
  applyBobs27Dart,
  applyBobs27Hits,
  createInitialBobs27State,
  getBobs27DoubleValue,
  getBobs27Summary,
  getBobs27TargetLabel,
  redoBobs27Action,
  undoBobs27Action,
} from '../lib/bobs27Engine';
import { buildBobs27ScoreboardState } from '../lib/scoreboard';
import { getPlatformBridge } from '../platform';
import { useSettings } from '../hooks/useSettings';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useI18n } from '../hooks/useI18n';
import Keypad from '../components/Keypad';
import DartSlotBar from '../components/ui/DartSlotBar';
import ScreenHeader from '../components/ui/ScreenHeader';
import ToggleSwitch from '../components/ui/ToggleSwitch';

interface Bobs27ScreenProps {
  onBack: () => void;
}

const Bobs27Screen: React.FC<Bobs27ScreenProps> = ({ onBack }) => {
  const { settings, updateSetting, playSound } = useSettings();
  const { t } = useI18n();

  const [continueBelowZero, setContinueBelowZero] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode>('visit');
  const [session, setSession] = useState<Bobs27EngineState | null>(null);
  const savedFinishedRoundRef = useRef<number | null>(null);
  const prevStatusRef = useRef<string | null>(null);

  const summary = useMemo(() => (session ? getBobs27Summary(session) : null), [session]);

  // Sync live Bob's 27 state to optional TV Scoreboard via PlatformBridge
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    if (!session) {
      void bridge.emitGameState({ mode: 'idle' });
      return;
    }
    void bridge.emitGameState(buildBobs27ScoreboardState(session));
  }, [session]);

  // Audio cue & persistence when a run finishes (Game Over or Completed)
  useEffect(() => {
    if (!session || !summary) {
      prevStatusRef.current = null;
      return;
    }
    const prevStatus = prevStatusRef.current;
    prevStatusRef.current = session.status;

    if (session.status === 'active') {
      savedFinishedRoundRef.current = null;
      return;
    }

    if (prevStatus === 'active') {
      playSound(session.status === 'completed' ? 'win' : 'bust', 'sfx');
    }

    if (savedFinishedRoundRef.current === session.rounds.length) return;
    savedFinishedRoundRef.current = session.rounds.length;

    const hasPlayedBefore = (settings.bobs27BestRound ?? 0) > 0;
    const prevBestScore = settings.bobs27BestScore ?? 0;
    const prevBestRound = settings.bobs27BestRound ?? 0;
    const prevBestRate = settings.bobs27BestCompletionRate ?? 0;

    if (!hasPlayedBefore || summary.score > prevBestScore) {
      updateSetting('bobs27BestScore', summary.score);
    }
    if (summary.reachedRound > prevBestRound) {
      updateSetting('bobs27BestRound', summary.reachedRound);
    }
    const roundedRate = Number(summary.completionRate.toFixed(1));
    if (roundedRate > prevBestRate) {
      updateSetting('bobs27BestCompletionRate', roundedRate);
    }
  }, [
    playSound,
    session,
    settings.bobs27BestCompletionRate,
    settings.bobs27BestRound,
    settings.bobs27BestScore,
    summary,
    updateSetting,
  ]);

  const handleStart = useCallback(() => {
    playSound('click', 'ui');
    savedFinishedRoundRef.current = null;
    setSession(createInitialBobs27State({ continueBelowZero }));
  }, [continueBelowZero, playSound]);

  const handleQuickHits = useCallback(
    (hits: 0 | 1 | 2 | 3) => {
      playSound(hits > 0 ? 'hit' : 'click', 'sfx');
      setSession((prev) => (prev ? applyBobs27Hits(prev, hits) : prev));
    },
    [playSound]
  );

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      playSound('hit', 'sfx');
      setSession((prev) => (prev ? applyBobs27Dart(prev, value, multiplier) : prev));
    },
    [playSound]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleUndo = useCallback(() => {
    setSession((prev) => (prev ? undoBobs27Action(prev) : prev));
  }, []);

  const handleRedo = useCallback(() => {
    setSession((prev) => (prev ? redoBobs27Action(prev) : prev));
  }, []);

  useUndoShortcut(
    session !== null && session.history.length > 0,
    handleUndo,
    handleRedo,
    session !== null && (session.redoStack?.length ?? 0) > 0
  );

  // Number keys 0..3 trigger quick-select hits when in quick mode
  useEffect(() => {
    if (!session || session.status !== 'active' || inputMode !== 'visit') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '0' || e.key === '1' || e.key === '2' || e.key === '3') {
        e.preventDefault();
        handleQuickHits(parseInt(e.key, 10) as 0 | 1 | 2 | 3);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleQuickHits, inputMode, session]);

  const handleExit = useCallback(() => {
    const bridge = getPlatformBridge();
    if (bridge.supportsScoreboard && bridge.emitGameState) {
      void bridge.emitGameState({ mode: 'idle' });
    }
    onBack();
  }, [onBack]);

  // Setup View
  if (!session || !summary) {
    const savedScore = settings.bobs27BestScore ?? 0;
    const savedRound = settings.bobs27BestRound ?? 0;
    const savedRate = settings.bobs27BestCompletionRate ?? 0;

    return (
      <div className="flex-1 flex flex-col lg:justify-center w-full py-1">
        <div className="setup-shell terminal-panel rounded-2xl p-4 sm:p-6 lg:p-8 xl:p-9 lg:min-h-[540px] flex flex-col gap-5 lg:gap-6">
          <ScreenHeader backLabel={t('common.menu')} onBack={handleExit} title={t('bobs27.title')} />

          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4 xl:gap-6 content-center">
          <div className="setup-card rounded-xl p-5 xl:p-6 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm xl:text-base font-bold uppercase tracking-wider text-ink">
                  {t('bobs27.continueBelowZero')}
                </p>
                <p className="text-xs sm:text-sm text-ink-muted mt-1.5">{t('bobs27.continueBelowZeroDesc')}</p>
              </div>
              <ToggleSwitch
                checked={continueBelowZero}
                onChange={setContinueBelowZero}
                ariaLabel={t('bobs27.continueBelowZero')}
              />
            </div>
          </div>

          <div className="setup-card rounded-xl p-5 xl:p-6 flex flex-col gap-3">
            <p className="setup-section-label">
              {t('trainer.allTimeBest')}
            </p>
            <div className="grid grid-cols-3 gap-3 tabular-nums">
              <div className="rounded-lg bg-panel border border-line-strong/70 p-3 text-center">
                <p className="text-[11px] font-bold uppercase text-ink-muted">
                  {t('bobs27.bestScore')}
                </p>
                <p className="text-[clamp(1.25rem,1.2vw+0.6rem,1.875rem)] font-black text-accent mt-1">
                  {savedRound > 0 ? savedScore : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-panel border border-line-strong/70 p-3 text-center">
                <p className="text-[11px] font-bold uppercase text-ink-muted">
                  {t('bobs27.bestRound')}
                </p>
                <p className="text-[clamp(1.25rem,1.2vw+0.6rem,1.875rem)] font-black text-ink mt-1">
                  {savedRound > 0 ? `${savedRound}/${BOBS27_TARGETS.length}` : '—'}
                </p>
              </div>
              <div className="rounded-lg bg-panel border border-line-strong/70 p-3 text-center">
                <p className="text-[11px] font-bold uppercase text-ink-muted">
                  {t('bobs27.completionRate')}
                </p>
                <p className="text-[clamp(1.25rem,1.2vw+0.6rem,1.875rem)] font-black text-ink mt-1">
                  {savedRound > 0 ? `${savedRate.toFixed(1)}%` : '—'}
                </p>
              </div>
            </div>
          </div>
        </div>

          <button
            type="button"
            onClick={handleStart}
            className="w-full mt-auto min-h-[54px] bg-board-green hover:bg-board-green-hover text-sisal font-black uppercase tracking-wider text-sm rounded-lg transition-colors"
          >
            {t('bobs27.start')}
          </button>
        </div>
      </div>
    );
  }

  const currentTarget = BOBS27_TARGETS[session.roundIndex] ?? 25;
  const targetLabel = getBobs27TargetLabel(currentTarget);
  const doubleValue = getBobs27DoubleValue(currentTarget);
  const isFinished = session.status !== 'active';

  return (
    <div className="flex-1 flex flex-col lg:justify-center w-full py-1">
      <div className="setup-shell terminal-panel rounded-2xl p-4 sm:p-5 lg:p-6 lg:min-h-[540px] flex flex-col gap-4">
        {/* Header */}
        <ScreenHeader
          backLabel={t('common.menu')}
          onBack={handleExit}
          title={`${t('bobs27.title')} · ${t('bobs27.round')} ${session.roundIndex + 1}/${BOBS27_TARGETS.length}`}
          rightSlot={
            <div className="flex terminal-surface rounded-md p-0.5 shrink-0">
              <button
                type="button"
                disabled={session.currentThrows.length > 0}
                onClick={() => setInputMode('visit')}
                className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-35 ${
                  inputMode === 'visit' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
                }`}
              >
                0–3
              </button>
              <button
                type="button"
                onClick={() => setInputMode('dart')}
                className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
                  inputMode === 'dart' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Dart
              </button>
            </div>
          }
        />

        {/* Main Split Layout */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Target, Score, Progress & History */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="terminal-surface rounded-xl p-5 flex items-center justify-between gap-4 border-l-4 border-l-accent">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                {t('bobs27.target')}
              </p>
              <p className="text-5xl sm:text-6xl font-black tracking-tight text-accent tabular-nums leading-none mt-1">
                {targetLabel}
              </p>
              <p className="text-xs font-bold text-ink-muted tabular-nums mt-1.5">
                +{doubleValue} / −{doubleValue}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                {t('bobs27.score')}
              </p>
              <p
                className={`text-5xl sm:text-6xl font-black tracking-tight tabular-nums leading-none mt-1 ${
                  session.score < 0 ? 'text-board-red' : 'text-ink'
                }`}
              >
                {session.score}
              </p>
            </div>
          </div>

          {/* Mini stats */}
          <div className="grid grid-cols-3 gap-2 tabular-nums">
            <div className="terminal-surface rounded-lg p-3 text-center">
              <p className="text-[10px] font-bold uppercase text-ink-muted">{t('bobs27.round')}</p>
              <p className="text-lg font-black text-ink mt-0.5">
                {session.reachedRound}/{BOBS27_TARGETS.length}
              </p>
            </div>
            <div className="terminal-surface rounded-lg p-3 text-center">
              <p className="text-[10px] font-bold uppercase text-ink-muted">
                {t('bobs27.completionRate')}
              </p>
              <p className="text-lg font-black text-ink mt-0.5">
                {summary.completionRate.toFixed(1)}%
              </p>
            </div>
            <div className="terminal-surface rounded-lg p-3 text-center">
              <p className="text-[10px] font-bold uppercase text-ink-muted">{t('bobs27.hitRate')}</p>
              <p className="text-lg font-black text-ink mt-0.5">
                {summary.hitRate.toFixed(1)}%
              </p>
            </div>
          </div>

          {/* Recent Rounds */}
          <div className="terminal-surface rounded-lg p-3.5 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              {t('bobs27.recentRounds')}
            </p>
            {session.rounds.length === 0 ? (
              <p className="text-xs text-ink-muted/70">{t('bobs27.noRoundsYet')}</p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto pr-1">
                {session.rounds.map((r, idx) => (
                  <span
                    key={`${idx}-${r.label}`}
                    className={`px-2 py-1 rounded border text-[11px] font-bold tabular-nums ${
                      r.hits > 0
                        ? 'bg-board-green/15 border-board-green text-board-green'
                        : 'bg-board-red/15 border-board-red text-board-red'
                    }`}
                  >
                    {r.label}: {r.delta > 0 ? `+${r.delta}` : r.delta}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Quick Select / Single-Dart Keypad / Finished Banner */}
        <div className="lg:col-span-7 flex flex-col gap-3">
          {isFinished ? (
            <div
              className={`terminal-surface rounded-xl p-6 border-2 flex flex-col items-center justify-center text-center gap-4 flex-1 ${
                session.status === 'completed'
                  ? 'border-board-green bg-board-green/10'
                  : 'border-board-red bg-board-red/10'
              }`}
            >
              <p
                className={`text-xs font-black uppercase tracking-[0.2em] ${
                  session.status === 'completed' ? 'text-board-green' : 'text-board-red'
                }`}
              >
                {session.status === 'completed' ? t('bobs27.completed') : t('bobs27.gameOver')}
              </p>
              <p className="text-6xl font-black tabular-nums text-ink">{session.score}</p>
              <p className="text-sm text-ink-muted tabular-nums">
                {t('bobs27.round')} {summary.reachedRound}/{summary.totalRounds} ·{' '}
                {t('bobs27.completionRate')}: {summary.completionRate.toFixed(1)}% ·{' '}
                {t('bobs27.hitRate')}: {summary.hitRate.toFixed(1)}%
              </p>
              <div className="flex flex-wrap gap-2 justify-center mt-2">
                {session.history.length > 0 && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    className="min-h-[46px] px-5 rounded-md border border-line bg-surface hover:bg-surface-hover text-sm font-bold uppercase tracking-wider text-ink transition-colors"
                  >
                    {t('common.undo')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleStart}
                  className="min-h-[46px] px-6 rounded-md bg-board-green hover:bg-board-green-hover text-sisal text-sm font-black uppercase tracking-wider transition-colors"
                >
                  {t('bobs27.playAgain')}
                </button>
                <button
                  type="button"
                  onClick={handleExit}
                  className="min-h-[46px] px-5 rounded-md border border-line bg-panel hover:bg-surface-hover text-sm font-bold uppercase tracking-wider text-ink transition-colors"
                >
                  {t('common.menu')}
                </button>
              </div>
            </div>
          ) : inputMode === 'visit' ? (
            <div className="terminal-surface rounded-xl p-5 flex flex-col justify-between gap-4 flex-1">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-3">
                  {t('bobs27.quickSelect')}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleQuickHits(0)}
                    className="min-h-[88px] rounded-lg border-2 border-board-red/60 bg-board-red/10 hover:bg-board-red/20 text-board-red flex flex-col items-center justify-center gap-1 transition-colors"
                  >
                    <span className="text-lg font-black">{t('bobs27.missOption')}</span>
                    <span className="text-sm font-bold tabular-nums">−{doubleValue}</span>
                  </button>
                  {([1, 2, 3] as const).map((hits) => (
                    <button
                      key={hits}
                      type="button"
                      onClick={() => handleQuickHits(hits)}
                      className="min-h-[88px] rounded-lg border-2 border-board-green/60 bg-board-green/10 hover:bg-board-green/20 text-board-green flex flex-col items-center justify-center gap-1 transition-colors"
                    >
                      <span className="text-lg font-black">
                        {t('bobs27.hitsOption', { count: hits })}
                      </span>
                      <span className="text-sm font-bold tabular-nums">+{hits * doubleValue}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-line">
                <span className="text-[11px] font-semibold text-ink-muted">
                  Keys: 0–3 · Ctrl+Z {t('common.undo')} · Ctrl+Y {t('common.redo')}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={session.history.length === 0}
                    onClick={handleUndo}
                    className="min-h-[42px] px-4 rounded-md border border-line bg-panel hover:bg-surface-hover text-xs font-bold uppercase tracking-wider text-ink disabled:opacity-35 transition-colors"
                  >
                    {t('common.undo')}
                  </button>
                  <button
                    type="button"
                    disabled={(session.redoStack?.length ?? 0) === 0}
                    onClick={handleRedo}
                    className="min-h-[42px] px-4 rounded-md border border-accent bg-accent/15 hover:bg-accent/25 text-xs font-bold uppercase tracking-wider text-accent disabled:opacity-35 transition-colors"
                  >
                    {t('common.redo')}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2 flex-1">
              <div className="terminal-surface rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  {t('bobs27.target')}: <span className="text-accent font-black">{targetLabel}</span>
                </span>
                <DartSlotBar throws={session.currentThrows} />
              </div>
              <div className="flex-1">
                <Keypad
                  onThrow={handleThrow}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onMiss={handleMiss}
                  onEndTurn={() => {}}
                  throwsMade={session.currentThrows.length}
                  canUndo={session.history.length > 0}
                  canRedo={(session.redoStack?.length ?? 0) > 0}
                  disabled={isFinished}
                  showEndTurnButton={false}
                />
              </div>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};

export default Bobs27Screen;
