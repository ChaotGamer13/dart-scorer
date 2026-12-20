import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Multiplier } from '../types';
import {
  CUSTOM_SEGMENT_DART_PRESETS,
  CUSTOM_SEGMENT_MAX_DARTS,
  CUSTOM_SEGMENT_MIN_DARTS,
  CustomSegmentConfig,
  CustomSegmentEngineState,
  CustomSegmentTarget,
  applyCustomSegmentDart,
  createInitialCustomSegmentState,
  formatCustomSegmentLabel,
  getCustomSegmentBestKey,
  getCustomSegmentSummary,
  isValidCustomSegmentDartLimit,
  redoCustomSegmentAction,
  undoCustomSegmentAction,
} from '../lib/customSegmentEngine';
import { buildCustomSegmentScoreboardState } from '../lib/scoreboard';
import { getPlatformBridge } from '../platform';
import { useSettings } from '../hooks/useSettings';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useI18n } from '../hooks/useI18n';
import Keypad from '../components/Keypad';
import DartSlotBar from '../components/ui/DartSlotBar';
import ScreenHeader from '../components/ui/ScreenHeader';
import ToggleSwitch from '../components/ui/ToggleSwitch';

interface CustomSegmentScreenProps {
  onBack: () => void;
}

const NUMBER_BUTTONS = Array.from({ length: 20 }, (_, i) => i + 1);

const CustomSegmentScreen: React.FC<CustomSegmentScreenProps> = ({ onBack }) => {
  const { settings, updateSetting, playSound } = useSettings();
  const { t } = useI18n();

  const [target, setTarget] = useState<CustomSegmentTarget>({ number: 20, multiplier: 'T' });
  const [dartPreset, setDartPreset] = useState<number | 'custom'>(50);
  const [customDarts, setCustomDarts] = useState<string>('50');
  const [countNeighborSingles, setCountNeighborSingles] = useState<boolean>(true);
  const [session, setSession] = useState<CustomSegmentEngineState | null>(null);
  const [newRecord, setNewRecord] = useState<boolean>(false);

  const savedSessionRef = useRef(false);
  const prevStatusRef = useRef<string | null>(null);

  const effectiveDartLimit =
    dartPreset === 'custom' ? Number.parseInt(customDarts, 10) : dartPreset;
  const dartLimitValid = isValidCustomSegmentDartLimit(effectiveDartLimit);

  const currentTargetLabel = formatCustomSegmentLabel(target);
  const bestKey = getCustomSegmentBestKey(target, dartLimitValid ? effectiveDartLimit : 30);
  const savedBest = settings.customSegmentBests?.[bestKey];

  const summary = useMemo(() => (session ? getCustomSegmentSummary(session) : null), [session]);

  // Sync live state to desktop TV scoreboard window (if open)
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    if (!session) {
      void bridge.emitGameState({ mode: 'idle' });
      return;
    }
    void bridge.emitGameState(buildCustomSegmentScoreboardState(session));
  }, [session]);

  useEffect(() => {
    return () => {
      const bridge = getPlatformBridge();
      if (bridge.supportsScoreboard && bridge.emitGameState) {
        void bridge.emitGameState({ mode: 'idle' });
      }
    };
  }, []);

  // Persist personal best per target segment & dart limit via SettingsContext -> PlatformBridge
  useEffect(() => {
    if (!session || !summary) {
      prevStatusRef.current = null;
      return;
    }
    const prevStatus = prevStatusRef.current;
    prevStatusRef.current = session.status;

    if (session.status !== 'completed') {
      savedSessionRef.current = false;
      setNewRecord(false);
      return;
    }

    if (prevStatus === 'active') {
      playSound('win', 'sfx');
    }

    if (savedSessionRef.current) return;
    savedSessionRef.current = true;

    const key = getCustomSegmentBestKey(session.config.target, session.config.dartLimit);
    const existing = settings.customSegmentBests?.[key];
    const roundedQuote = Number(summary.hitRate.toFixed(1));
    const improvedQuote = !existing || roundedQuote > existing.bestQuote;
    const improvedScore = !existing || summary.totalScore > existing.bestScore;

    if (improvedQuote || improvedScore) {
      setNewRecord(Boolean(existing));
      updateSetting('customSegmentBests', {
        ...(settings.customSegmentBests ?? {}),
        [key]: {
          bestQuote: existing ? Math.max(existing.bestQuote, roundedQuote) : roundedQuote,
          bestScore: existing ? Math.max(existing.bestScore, summary.totalScore) : summary.totalScore,
        },
      });
    }
  }, [playSound, session, settings.customSegmentBests, summary, updateSetting]);

  const handleStart = useCallback(() => {
    if (!dartLimitValid) return;
    playSound('click', 'ui');
    savedSessionRef.current = false;
    setNewRecord(false);
    const config: CustomSegmentConfig = {
      target,
      dartLimit: effectiveDartLimit,
      countNeighborSingles: target.multiplier === 'S' && target.number !== 25 ? false : countNeighborSingles,
    };
    setSession(createInitialCustomSegmentState(config));
  }, [countNeighborSingles, dartLimitValid, effectiveDartLimit, playSound, target]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      playSound('hit', 'sfx');
      setSession((prev) => (prev ? applyCustomSegmentDart(prev, value, multiplier) : prev));
    },
    [playSound]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleUndo = useCallback(() => {
    setSession((prev) => (prev ? undoCustomSegmentAction(prev) : prev));
  }, []);

  const handleRedo = useCallback(() => {
    setSession((prev) => (prev ? redoCustomSegmentAction(prev) : prev));
  }, []);

  useUndoShortcut(
    session !== null && session.history.length > 0,
    handleUndo,
    handleRedo,
    session !== null && (session.redoStack?.length ?? 0) > 0
  );

  const handleExitToMenu = useCallback(() => {
    const bridge = getPlatformBridge();
    if (bridge.supportsScoreboard && bridge.emitGameState) {
      void bridge.emitGameState({ mode: 'idle' });
    }
    onBack();
  }, [onBack]);

  const segBtn = (active: boolean) =>
    `min-h-[40px] px-2.5 rounded border text-xs sm:text-sm font-bold transition-colors ${
      active
        ? 'bg-accent border-accent text-sisal'
        : 'bg-surface hover:bg-surface-hover border-line text-ink'
    }`;

  // Setup View
  if (!session || !summary) {
    const isBullTarget = target.number === 25;
    const isSingleNumber = !isBullTarget && target.multiplier === 'S';

    return (
      <div className="flex-1 flex flex-col lg:justify-center w-full py-1 lg:py-2">
        <div className="terminal-panel rounded-xl p-4 sm:p-6 lg:p-7 lg:min-h-[540px] max-w-6xl mx-auto flex flex-col w-full gap-5">
          <ScreenHeader
            backLabel={t('common.menu')}
            onBack={handleExitToMenu}
            title={t('customSegment.title')}
          />

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left: Target Segment Selector */}
            <div className="lg:col-span-7 terminal-surface rounded-lg p-4 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('customSegment.target')}
                </p>
                <span className="px-3 py-1 rounded-md bg-accent/15 border border-accent text-accent font-black text-base tabular-nums">
                  {currentTargetLabel}
                </span>
              </div>

              {/* Ring / Multiplier Selector */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                  {t('customSegment.multiplier')}
                </p>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setTarget((prev) => ({
                        number: prev.number === 25 ? 20 : prev.number,
                        multiplier: 'S',
                      }))
                    }
                    className={segBtn(!isBullTarget && target.multiplier === 'S')}
                  >
                    {t('customSegment.single')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTarget((prev) => ({
                        number: prev.number === 25 ? 20 : prev.number,
                        multiplier: 'D',
                      }))
                    }
                    className={segBtn(!isBullTarget && target.multiplier === 'D')}
                  >
                    {t('customSegment.double')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setTarget((prev) => ({
                        number: prev.number === 25 ? 20 : prev.number,
                        multiplier: 'T',
                      }))
                    }
                    className={segBtn(!isBullTarget && target.multiplier === 'T')}
                  >
                    {t('customSegment.triple')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTarget({ number: 25, multiplier: 'S' })}
                    className={segBtn(isBullTarget && target.multiplier === 'S')}
                  >
                    {t('customSegment.singleBull')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTarget({ number: 25, multiplier: 'D' })}
                    className={segBtn(isBullTarget && target.multiplier === 'D')}
                  >
                    {t('customSegment.doubleBull')}
                  </button>
                </div>
              </div>

              {/* Number Grid 1–20 */}
              <div className="flex-1 flex flex-col justify-center">
                <div className="grid grid-cols-5 gap-1.5">
                  {NUMBER_BUTTONS.map((num) => {
                    const active = !isBullTarget && target.number === num;
                    const prefix = isBullTarget ? 'T' : target.multiplier;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() =>
                          setTarget((prev) => ({
                            number: num,
                            multiplier: prev.number === 25 ? 'T' : prev.multiplier,
                          }))
                        }
                        className={`${segBtn(active)} min-h-[44px] tabular-nums font-extrabold`}
                      >
                        {prefix}
                        {num}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Dart Limit, Neighbor Toggle, Personal Best & Start */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className="terminal-surface rounded-lg p-4 flex flex-col gap-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('customSegment.dartLimit')}
                </p>
                <div className="grid grid-cols-4 gap-1.5">
                  {CUSTOM_SEGMENT_DART_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setDartPreset(preset);
                        setCustomDarts(String(preset));
                      }}
                      className={`${segBtn(dartPreset === preset)} tabular-nums`}
                    >
                      {preset}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setDartPreset('custom')}
                    className={segBtn(dartPreset === 'custom')}
                  >
                    {t('customSegment.customDarts')}
                  </button>
                </div>

                {dartPreset === 'custom' && (
                  <div className="flex flex-col gap-1.5 pt-1">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={CUSTOM_SEGMENT_MIN_DARTS}
                        max={CUSTOM_SEGMENT_MAX_DARTS}
                        value={customDarts}
                        onChange={(e) => setCustomDarts(e.target.value)}
                        className="w-28 bg-canvas text-ink border border-line rounded-md px-3 py-1.5 font-black tabular-nums focus:outline-none focus:border-accent"
                      />
                      <span className="text-xs text-ink-muted tabular-nums">
                        {CUSTOM_SEGMENT_MIN_DARTS}–{CUSTOM_SEGMENT_MAX_DARTS} Darts
                      </span>
                    </div>
                    {!dartLimitValid && (
                      <p className="text-xs font-semibold text-board-red">
                        {t('customSegment.customDartsInvalid', {
                          min: CUSTOM_SEGMENT_MIN_DARTS,
                          max: CUSTOM_SEGMENT_MAX_DARTS,
                        })}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="terminal-surface rounded-lg p-4 flex items-center justify-between gap-3">
                <div className={isSingleNumber ? 'opacity-50' : ''}>
                  <p className="text-xs font-bold uppercase tracking-wider text-ink">
                    {t('customSegment.neighborSingles')}
                  </p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    {t('customSegment.neighborSinglesDesc')}
                  </p>
                </div>
                <ToggleSwitch
                  checked={!isSingleNumber && countNeighborSingles}
                  onChange={setCountNeighborSingles}
                  disabled={isSingleNumber}
                  ariaLabel={t('customSegment.neighborSingles')}
                />
              </div>

              <div className="terminal-surface rounded-lg p-4 flex flex-col gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('customSegment.bestForSelection', {
                    target: currentTargetLabel,
                    limit: dartLimitValid ? effectiveDartLimit : '—',
                  })}
                </p>
                <div className="grid grid-cols-2 gap-2 tabular-nums">
                  <div className="rounded-md bg-panel border border-line p-3 text-center">
                    <p className="text-[10px] font-bold uppercase text-ink-muted">
                      {t('customSegment.bestQuote')}
                    </p>
                    <p className="text-2xl font-black text-accent mt-0.5">
                      {savedBest ? `${savedBest.bestQuote.toFixed(1)}%` : '—'}
                    </p>
                  </div>
                  <div className="rounded-md bg-panel border border-line p-3 text-center">
                    <p className="text-[10px] font-bold uppercase text-ink-muted">
                      {t('customSegment.bestScore')}
                    </p>
                    <p className="text-2xl font-black text-ink mt-0.5">
                      {savedBest ? savedBest.bestScore : '—'}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={!dartLimitValid}
                onClick={handleStart}
                className="w-full mt-auto min-h-[54px] bg-board-green hover:bg-board-green-hover text-sisal font-black uppercase tracking-wider text-sm rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
              >
                {t('customSegment.start')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active & Completed Session View
  const targetLabel = formatCustomSegmentLabel(session.config.target);
  const isCompleted = session.status === 'completed';
  const totalForBar = Math.max(1, session.dartsThrown);
  const hitPct = (session.hits / totalForBar) * 100;
  const neighborPct = (session.neighbors / totalForBar) * 100;
  const missPct = (session.misses / totalForBar) * 100;

  return (
    <div className="flex-1 flex flex-col lg:justify-center w-full py-1 lg:py-2">
      <div className="terminal-panel rounded-xl p-4 sm:p-5 lg:p-6 lg:min-h-[540px] max-w-6xl mx-auto flex flex-col w-full gap-4">
        <ScreenHeader
          backLabel={t('common.setup')}
          onBack={() => {
            savedSessionRef.current = false;
            setNewRecord(false);
            setSession(null);
          }}
          title={`${t('customSegment.title')} · ${targetLabel}`}
          rightSlot={
            <span className="px-2.5 py-1 rounded border border-line bg-surface text-xs font-black tabular-nums text-ink-muted whitespace-nowrap">
              {session.dartsThrown}/{session.config.dartLimit}D
            </span>
          }
        />

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Left: Target Hero, Live KPIs & Distribution */}
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="terminal-surface rounded-xl p-5 flex items-center justify-between gap-4 border-l-4 border-l-accent">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                  {t('customSegment.target')}
                </p>
                <p className="text-5xl sm:text-6xl font-black text-accent tabular-nums leading-none mt-1">
                  {targetLabel}
                </p>
                {session.lastOutcome && (
                  <span
                    className={`inline-block mt-2 px-2 py-0.5 rounded border text-[10px] font-black uppercase tracking-wider ${
                      session.lastOutcome === 'hit'
                        ? 'bg-board-green/15 border-board-green text-board-green'
                        : session.lastOutcome === 'neighbor'
                          ? 'bg-board-amber/15 border-board-amber text-board-amber'
                          : 'bg-board-red/15 border-board-red text-board-red'
                    }`}
                  >
                    {session.lastOutcome === 'hit' && t('customSegment.lastHit')}
                    {session.lastOutcome === 'neighbor' && t('customSegment.lastNeighbor')}
                    {session.lastOutcome === 'miss' && t('customSegment.lastMiss')}
                  </span>
                )}
              </div>
              <div className="text-right tabular-nums">
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                  {t('customSegment.dartsLeft')}
                </p>
                <p className="text-5xl sm:text-6xl font-black text-ink leading-none mt-1">
                  {summary.dartsRemaining}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 tabular-nums text-center">
              <div className="terminal-surface rounded-lg p-3">
                <p className="text-[10px] font-bold uppercase text-ink-muted">
                  {t('customSegment.hits')}
                </p>
                <p className="text-2xl font-black text-board-green mt-0.5">{session.hits}</p>
              </div>
              <div className="terminal-surface rounded-lg p-3">
                <p className="text-[10px] font-bold uppercase text-ink-muted">
                  {t('customSegment.hitRate')}
                </p>
                <p className="text-2xl font-black text-accent mt-0.5">
                  {summary.hitRate.toFixed(1)}%
                </p>
              </div>
              <div className="terminal-surface rounded-lg p-3">
                <p className="text-[10px] font-bold uppercase text-ink-muted">
                  {t('customSegment.totalScore')}
                </p>
                <p className="text-2xl font-black text-ink mt-0.5">{session.totalScore}</p>
              </div>
            </div>

            {/* Segment Distribution */}
            <div className="terminal-surface rounded-lg p-4 flex-1 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('customSegment.distribution')}
                </p>
                <span className="text-xs font-bold tabular-nums text-ink-muted">
                  {session.dartsThrown} / {session.config.dartLimit}
                </span>
              </div>

              <div className="w-full h-4 rounded-full bg-canvas border border-line overflow-hidden flex">
                {hitPct > 0 && (
                  <div
                    className="h-full bg-board-green transition-all duration-150"
                    style={{ width: `${hitPct}%` }}
                  />
                )}
                {neighborPct > 0 && (
                  <div
                    className="h-full bg-board-amber transition-all duration-150"
                    style={{ width: `${neighborPct}%` }}
                  />
                )}
                {missPct > 0 && (
                  <div
                    className="h-full bg-board-red/65 transition-all duration-150"
                    style={{ width: `${missPct}%` }}
                  />
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 tabular-nums text-center text-xs">
                <div className="rounded-md bg-panel border border-board-green/40 p-2">
                  <p className="text-[10px] font-bold uppercase text-board-green">
                    {t('customSegment.hits')}
                  </p>
                  <p className="text-lg font-black text-ink mt-0.5">{session.hits}</p>
                </div>
                <div className="rounded-md bg-panel border border-board-amber/40 p-2">
                  <p className="text-[10px] font-bold uppercase text-board-amber">
                    {t('customSegment.neighbors')}
                  </p>
                  <p className="text-lg font-black text-ink mt-0.5">{session.neighbors}</p>
                </div>
                <div className="rounded-md bg-panel border border-board-red/40 p-2">
                  <p className="text-[10px] font-bold uppercase text-board-red">
                    {t('customSegment.misses')}
                  </p>
                  <p className="text-lg font-black text-ink mt-0.5">{session.misses}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Keypad or Summary Banner */}
          <div className="lg:col-span-7 flex flex-col gap-2">
            {isCompleted ? (
              <div className="terminal-surface rounded-xl p-6 border-2 border-board-green bg-board-green/10 flex-1 flex flex-col items-center justify-center text-center gap-4">
                <p className="text-xs font-black uppercase tracking-[0.2em] text-board-green">
                  {t('customSegment.completed')}
                </p>
                {newRecord && (
                  <span className="px-3 py-1 rounded-full border border-accent bg-accent/20 text-accent text-xs font-black uppercase tracking-wider">
                    {t('customSegment.newRecord')}
                  </span>
                )}
                <p className="text-6xl font-black tabular-nums text-ink">
                  {summary.hitRate.toFixed(1)}%
                </p>
                <p className="text-sm text-ink-muted tabular-nums">
                  {t('customSegment.hits')}: {session.hits}/{session.config.dartLimit} ·{' '}
                  {t('customSegment.totalScore')}: {session.totalScore}
                  {session.config.countNeighborSingles
                    ? ` · ${t('customSegment.neighbors')}: ${session.neighbors}`
                    : ''}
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
                    {t('customSegment.playAgain')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      savedSessionRef.current = false;
                      setNewRecord(false);
                      setSession(null);
                    }}
                    className="min-h-[46px] px-5 rounded-md border border-line bg-panel hover:bg-surface-hover text-sm font-bold uppercase tracking-wider text-ink transition-colors"
                  >
                    {t('customSegment.changeSetup')}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="terminal-surface rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-muted truncate">
                    {t('customSegment.target')}:{' '}
                    <span className="text-accent font-black">{targetLabel}</span>
                  </span>
                  <DartSlotBar throws={session.currentThrows} />
                </div>
                <div className="flex-1 min-h-0">
                  <Keypad
                    onThrow={handleThrow}
                    onUndo={handleUndo}
                    onRedo={handleRedo}
                    onMiss={handleMiss}
                    onEndTurn={() => {}}
                    throwsMade={session.currentThrows.length}
                    canUndo={session.history.length > 0}
                    canRedo={(session.redoStack?.length ?? 0) > 0}
                    disabled={false}
                    showEndTurnButton={false}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CustomSegmentScreen;
