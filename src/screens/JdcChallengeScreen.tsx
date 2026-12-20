import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Multiplier } from '../types';
import {
  JDC_TOTAL_DARTS,
  JdcEngineState,
  JdcGrade,
  appendJdcHistory,
  applyJdcDart,
  createInitialJdcState,
  getJdcCurrentTarget,
  getJdcGrade,
  redoJdcAction,
  undoJdcAction,
} from '../lib/jdcChallengeEngine';
import { useSettings } from '../hooks/useSettings';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useI18n } from '../hooks/useI18n';
import { getPlatformBridge } from '../platform';
import { buildJdcScoreboardState } from '../lib/scoreboard';
import Keypad from '../components/Keypad';
import DartSlotBar from '../components/ui/DartSlotBar';
import ScreenHeader from '../components/ui/ScreenHeader';

interface JdcChallengeScreenProps {
  onBack: () => void;
}

const GRADE_STYLE: Record<JdcGrade, string> = {
  green: 'bg-board-green/20 border-board-green text-board-green',
  purple: 'bg-purple-500/20 border-purple-500 text-purple-400',
  yellow: 'bg-yellow-500/20 border-yellow-500 text-yellow-500',
  white: 'bg-surface border-line-strong text-ink',
  red: 'bg-board-red/20 border-board-red text-board-red',
  blue: 'bg-blue-500/20 border-blue-500 text-blue-400',
  brown: 'bg-amber-800/20 border-amber-700 text-amber-500',
  black: 'bg-ink border-ink text-canvas',
};

const JdcHistoryChart: React.FC<{ data: number[]; emptyLabel: string; title: string }> = ({
  data,
  emptyLabel,
  title,
}) => {
  if (data.length === 0) {
    return (
      <div className="terminal-surface rounded-lg p-4">
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
          {title}
        </p>
        <p className="text-xs text-ink-muted">{emptyLabel}</p>
      </div>
    );
  }

  const maxVal = Math.max(...data, 100);
  const width = 400;
  const height = 100;
  const pad = 10;

  return (
    <div className="terminal-surface rounded-lg p-4">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">{title}</p>
        <span className="text-xs font-bold tabular-nums text-accent">
          Max: {Math.max(...data)}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-24 overflow-visible"
        role="img"
        aria-label={title}
      >
        {data.map((val, idx) => {
          const slotW = (width - pad * 2) / Math.max(data.length, 1);
          const barW = Math.max(4, slotW * 0.65);
          const barH = Math.max(3, (val / maxVal) * (height - pad * 2));
          const x = pad + idx * slotW + (slotW - barW) / 2;
          const y = height - pad - barH;
          return (
            <rect
              key={`${idx}-${val}`}
              x={x}
              y={y}
              width={barW}
              height={barH}
              rx={2}
              className="fill-accent/80"
            />
          );
        })}
      </svg>
    </div>
  );
};

const JdcChallengeScreen: React.FC<JdcChallengeScreenProps> = ({ onBack }) => {
  const { settings, updateSetting, playSound } = useSettings();
  const { t } = useI18n();

  const [session, setSession] = useState<JdcEngineState>(() => createInitialJdcState());
  const savedCompletionRef = useRef(false);

  // Sync live state to desktop TV scoreboard window (if open)
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    void bridge.emitGameState(buildJdcScoreboardState(session));
  }, [session]);

  useEffect(() => {
    return () => {
      const bridge = getPlatformBridge();
      if (bridge.supportsScoreboard && bridge.emitGameState) {
        void bridge.emitGameState({ mode: 'idle' });
      }
    };
  }, []);

  // Persist completed score to history (last 20) & best score via PlatformBridge
  useEffect(() => {
    if (session.status !== 'completed') {
      savedCompletionRef.current = false;
      return;
    }
    if (savedCompletionRef.current) return;
    savedCompletionRef.current = true;
    playSound('win', 'sfx');

    const prevHistory = settings.jdcHistory ?? [];
    const nextHistory = appendJdcHistory(prevHistory, session.totalScore);
    updateSetting('jdcHistory', nextHistory);

    const prevBest = settings.jdcBestScore ?? 0;
    if (session.totalScore > prevBest) {
      updateSetting('jdcBestScore', session.totalScore);
    }
  }, [playSound, session.status, session.totalScore, settings.jdcBestScore, settings.jdcHistory, updateSetting]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      playSound('hit', 'sfx');
      setSession((prev) => applyJdcDart(prev, value, multiplier));
    },
    [playSound]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleUndo = useCallback(() => {
    setSession((prev) => undoJdcAction(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setSession((prev) => redoJdcAction(prev));
  }, []);

  const handleRestart = useCallback(() => {
    savedCompletionRef.current = false;
    setSession(createInitialJdcState());
  }, []);

  useUndoShortcut(
    session.history.length > 0,
    handleUndo,
    handleRedo,
    (session.redoStack?.length ?? 0) > 0
  );

  const current = getJdcCurrentTarget(session);
  const grade = getJdcGrade(session.totalScore);
  const gradeLabel = t(`jdc.grade.${grade}` as Parameters<typeof t>[0]);
  const phaseLabel =
    session.phase === 1 ? t('jdc.phase1') : session.phase === 2 ? t('jdc.phase2') : t('jdc.phase3');
  const history = settings.jdcHistory ?? [];

  return (
    <div className="flex-1 flex flex-col lg:justify-center w-full py-1 lg:py-2">
      <div className="terminal-panel rounded-xl p-4 sm:p-5 lg:p-6 lg:min-h-[540px] max-w-6xl mx-auto flex flex-col w-full gap-4">
        <ScreenHeader
          backLabel={t('common.menu')}
          onBack={onBack}
          title={`${t('jdc.title')} · ${session.totalDartsThrown}/${JDC_TOTAL_DARTS}D`}
          rightSlot={
            <span
              className={`px-3 py-1 rounded border text-xs font-black uppercase tracking-wider whitespace-nowrap ${GRADE_STYLE[grade]}`}
            >
              {t('jdc.grade')}: {gradeLabel}
            </span>
          }
        />

      {/* Phase Progress Strip */}
      <div className="grid grid-cols-3 gap-2 text-center tabular-nums">
        {(
          [
            { p: 1, label: t('jdc.phase1'), score: session.phase1Score },
            { p: 2, label: t('jdc.phase2'), score: session.phase2Score },
            { p: 3, label: t('jdc.phase3'), score: session.phase3Score },
          ] as const
        ).map((item) => (
          <div
            key={item.p}
            className={`rounded-lg border px-3 py-2 transition-colors ${
              session.status === 'active' && session.phase === item.p
                ? 'bg-accent/15 border-accent text-ink'
                : 'bg-surface border-line text-ink-muted'
            }`}
          >
            <p className="text-[10px] font-bold uppercase tracking-wider truncate">{item.label}</p>
            <p className="text-lg font-black tabular-nums text-ink mt-0.5">{item.score}</p>
          </div>
        ))}
      </div>

      {session.status === 'completed' ? (
        <div className="flex flex-col gap-4">
          <div className="terminal-surface rounded-xl p-6 border-2 border-board-green bg-board-green/10 flex flex-col items-center text-center gap-3">
            <p className="text-xs font-black uppercase tracking-[0.2em] text-board-green">
              {t('jdc.completed')}
            </p>
            <p className="text-6xl font-black tabular-nums text-ink">{session.totalScore}</p>
            <span
              className={`px-4 py-1.5 rounded-md border text-sm font-black uppercase tracking-wider ${GRADE_STYLE[grade]}`}
            >
              {t('jdc.grade')}: {gradeLabel}
            </span>
            <p className="text-xs text-ink-muted tabular-nums">
              {t('jdc.phase1')}: {session.phase1Score} · {t('jdc.phase2')}: {session.phase2Score} ·{' '}
              {t('jdc.phase3')}: {session.phase3Score}
            </p>
            <div className="flex flex-wrap gap-2 justify-center mt-2">
              <button
                type="button"
                onClick={handleRestart}
                className="min-h-[46px] px-6 rounded-md bg-board-green hover:bg-board-green-hover text-sisal text-sm font-black uppercase tracking-wider transition-colors"
              >
                {t('jdc.playAgain')}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[46px] px-5 rounded-md border border-line bg-panel hover:bg-surface-hover text-sm font-bold uppercase tracking-wider text-ink transition-colors"
              >
                {t('common.menu')}
              </button>
            </div>
          </div>

          <JdcHistoryChart
            data={history}
            title={t('jdc.historyTitle', { count: history.length })}
            emptyLabel={t('jdc.historyEmpty')}
          />
        </div>
      ) : (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-5 flex flex-col gap-3">
            <div className="terminal-surface rounded-xl p-5 flex items-center justify-between gap-4 border-l-4 border-l-accent">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                  {phaseLabel}
                </p>
                <p className="text-6xl font-black text-accent tabular-nums leading-none mt-1">
                  {current?.label ?? '—'}
                </p>
                <p className="text-xs font-bold text-ink-muted mt-1.5 tabular-nums">
                  {current?.dartsPerTarget === 1 ? '1 Dart (+50 / +100 Bull)' : '3 Darts (Shanghai +100)'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                  {t('jdc.totalScore')}
                </p>
                <p className="text-5xl font-black text-ink tabular-nums leading-none mt-1">
                  {session.totalScore}
                </p>
              </div>
            </div>

            {session.lastShanghai && (
              <div className="px-4 py-2 rounded-lg bg-board-green/15 border border-board-green text-board-green text-xs font-black uppercase tracking-widest text-center animate-event-pulse">
                {t('jdc.shanghaiBonus')}
              </div>
            )}

            <JdcHistoryChart
              data={history}
              title={t('jdc.historyTitle', { count: history.length })}
              emptyLabel={t('jdc.historyEmpty')}
            />
          </div>

          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="terminal-surface rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted tabular-nums">
                {phaseLabel} · Target <span className="text-accent font-black">{current?.label}</span>
              </span>
              {current?.dartsPerTarget === 3 && <DartSlotBar throws={session.currentThrows} />}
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
                disabled={false}
                showEndTurnButton={false}
              />
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
};

export default JdcChallengeScreen;
