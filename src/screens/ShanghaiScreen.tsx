import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Multiplier, ShanghaiConfig, SpielerProfil } from '../types';
import { PLAYER_ACCENT_COLORS } from '../lib/constants';
import {
  ShanghaiEngineState,
  applyShanghaiDart,
  createInitialShanghaiState,
  getShanghaiCurrentTarget,
  getShanghaiTargets,
  redoShanghaiAction,
  undoShanghaiAction,
} from '../lib/shanghaiEngine';
import { buildShanghaiScoreboardState } from '../lib/scoreboard';
import { buildMatchCardFromParty } from '../lib/matchCard';
import { getPlatformBridge } from '../platform';
import { useSettings } from '../hooks/useSettings';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useWakeLock } from '../hooks/useWakeLock';
import { useI18n } from '../hooks/useI18n';
import Keypad from '../components/Keypad';
import DartSlotBar from '../components/ui/DartSlotBar';
import WakeLockIcon from '../components/ui/WakeLockIcon';
import ConfirmationModal from '../components/ConfirmationModal';
import WinnerModal from '../components/WinnerModal';

interface ShanghaiScreenProps {
  players: SpielerProfil[];
  config: ShanghaiConfig;
  initialEngineState?: ShanghaiEngineState | null;
  onEngineChange?: (state: ShanghaiEngineState) => void;
  onBack: () => void;
}

const ShanghaiScreen: React.FC<ShanghaiScreenProps> = ({
  players,
  config,
  initialEngineState,
  onEngineChange,
  onBack,
}) => {
  const { settings, playSound } = useSettings();
  const { language, t } = useI18n();
  const [engine, setEngine] = useState<ShanghaiEngineState>(() =>
    initialEngineState ? initialEngineState : createInitialShanghaiState(players, config)
  );
  const [showCancelModal, setShowCancelModal] = useState(false);
  const lastWinPlayedRef = useRef<string | null>(null);

  useEffect(() => {
    onEngineChange?.(engine);
  }, [engine, onEngineChange]);

  const currentPlayer = engine.players[engine.currentPlayerIndex];
  const targets = useMemo(() => getShanghaiTargets(config.range), [config.range]);
  const currentTarget = getShanghaiCurrentTarget(engine);

  const winner = useMemo(
    () =>
      engine.winnerId !== null
        ? engine.players.find((p) => p.id === engine.winnerId) ?? null
        : null,
    [engine.winnerId, engine.players]
  );

  const tiedNames = useMemo(() => {
    if (engine.winReason !== 'draw') return '';
    return engine.players
      .filter((p) => engine.tiedWinnerIds.includes(p.id))
      .map((p) => p.name)
      .join(' & ');
  }, [engine.players, engine.tiedWinnerIds, engine.winReason]);

  const isFinished = engine.status === 'finished';
  const wakeLock = useWakeLock(settings.keepScreenAwake && !isFinished);
  const isModalOpen = showCancelModal || isFinished;

  useEffect(() => {
    if (!isFinished) {
      lastWinPlayedRef.current = null;
      return;
    }
    const key = `${engine.winReason}-${engine.winnerId ?? 'draw'}-${engine.history.length}`;
    if (lastWinPlayedRef.current === key) return;
    lastWinPlayedRef.current = key;
    playSound('win', 'sfx');
  }, [engine.history.length, engine.winReason, engine.winnerId, isFinished, playSound]);

  // Sync live state to optional TV Scoreboard via PlatformBridge
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    void bridge.emitGameState(buildShanghaiScoreboardState(engine));
  }, [engine]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      playSound('hit', 'sfx');
      setEngine((prev) => applyShanghaiDart(prev, value, multiplier));
    },
    [playSound]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleUndo = useCallback(() => {
    setEngine((prev) => undoShanghaiAction(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setEngine((prev) => redoShanghaiAction(prev));
  }, []);

  const handleRematch = useCallback(() => {
    lastWinPlayedRef.current = null;
    setEngine(createInitialShanghaiState(players, config));
  }, [config, players]);

  useUndoShortcut(
    !showCancelModal && engine.history.length > 0,
    handleUndo,
    handleRedo,
    !showCancelModal && (engine.redoStack?.length ?? 0) > 0
  );

  if (!currentPlayer) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-ink-muted">
        {t('shanghai.loading')}
      </div>
    );
  }

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col bg-canvas text-ink p-3 lg:p-4 gap-3 lg:gap-4 safe-area">
      {/* Compact Header */}
      <header className="flex-none flex items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="h-9 w-9 terminal-surface hover:bg-surface-hover rounded-md flex items-center justify-center text-ink shrink-0 transition-colors"
            aria-label={t('shanghai.abortTitle')}
            title={t('shanghai.abortTitle')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted truncate">
            <span className="text-ink font-black">{t('shanghai.title')}</span>
            <span>·</span>
            <span className="tabular-nums">
              {t('shanghai.round')} {engine.roundIndex + 1}/{targets.length}
            </span>
            <span>·</span>
            <span className="text-accent font-black tabular-nums">
              {t('shanghai.target')} {currentTarget}
            </span>
          </div>
        </div>
        <WakeLockIcon active={wakeLock.isActive} />
      </header>

      {/* Main Split Workspace */}
      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2">
        <section className="flex-none lg:col-span-5 flex flex-col gap-2 min-h-0">
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2 overflow-y-auto">
            {engine.players.map((p, idx) => {
              const isActive = idx === engine.currentPlayerIndex;
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                    isActive
                      ? 'bg-panel border-line-strong border-l-4 shadow-md'
                      : 'bg-panel/60 border-line opacity-75'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="min-w-0">
                    <p className={`font-black text-base truncate ${isActive ? 'text-ink' : 'text-ink-muted'}`}>
                      {p.name}
                    </p>
                    {p.lastVisitDisplay.length > 0 && (
                      <p className="text-[11px] text-ink-muted tabular-nums mt-0.5 truncate">
                        {p.lastVisitDisplay.join(' ')}
                      </p>
                    )}
                  </div>
                  <span className="text-4xl font-black text-accent tabular-nums leading-none">
                    {p.score}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="flex-grow min-h-0 lg:col-span-7 flex flex-col gap-2">
          <div className="flex-none terminal-panel rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {t('shanghai.target')} · {currentPlayer.name}
              </p>
              <p className="text-3xl sm:text-4xl font-black text-accent tabular-nums leading-none">
                {currentTarget}
              </p>
            </div>
            <DartSlotBar throws={engine.currentThrows} />
          </div>

          <div className="flex-grow min-h-0 overflow-y-auto">
            <Keypad
              onThrow={handleThrow}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onMiss={handleMiss}
              onEndTurn={() => {}}
              throwsMade={engine.currentThrows.length}
              canUndo={engine.history.length > 0}
              canRedo={(engine.redoStack?.length ?? 0) > 0}
              disabled={isModalOpen}
              showEndTurnButton={false}
            />
          </div>
        </section>
      </div>

      {/* SHANGHAI Instant Win / Final Result Overlay */}
      {isFinished && (
        <WinnerModal
          winnerName={
            engine.winReason === 'draw'
              ? t('shanghai.draw')
              : engine.winReason === 'shanghai'
                ? `${t('shanghai.banner')} ${winner?.name ?? ''}`
                : winner?.name ?? '—'
          }
          winnerText={
            engine.winReason === 'draw'
              ? t('shanghai.drawDesc', { names: tiedNames })
              : engine.winReason === 'shanghai'
                ? t('shanghai.winsShanghai', { score: winner?.score ?? 0 })
                : t('shanghai.winsPoints', { score: winner?.score ?? 0 })
          }
          matchCardData={buildMatchCardFromParty({
            modeLabel: `Shanghai · ${config.range === 'high' ? 'High' : 'Classic'}`,
            winnerName:
              engine.winReason === 'draw' ? t('shanghai.draw') : winner?.name ?? '—',
            scoreline: String(winner?.score ?? 0),
            playedAtIso: new Date().toISOString(),
            accentColor: settings.accentColor,
            language,
            participants: [...engine.players]
              .sort((a, b) => b.score - a.score)
              .map((p) => ({
                id: p.id,
                name: p.name,
                isWinner: engine.winReason !== 'draw' && p.id === winner?.id,
                primaryScore: String(p.score),
                stats: [{ key: 'score', value: String(p.score) }],
              })),
          })}
          showRotateStarterToggle={false}
          onRematch={handleRematch}
          onClose={onBack}
        />
      )}

      {showCancelModal && (
        <ConfirmationModal
          isOpen={true}
          title={t('shanghai.abortTitle')}
          message={t('shanghai.abortMessage')}
          onConfirm={() => {
            setShowCancelModal(false);
            onBack();
          }}
          onCancel={() => setShowCancelModal(false)}
          confirmText={t('game.abortConfirm')}
          cancelText={t('game.abortCancel')}
          confirmVariant="danger"
        />
      )}
    </div>
  );
};

export default ShanghaiScreen;
