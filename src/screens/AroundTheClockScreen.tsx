import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AroundTheClockConfig, Multiplier, SpielerProfil } from '../types';
import { PLAYER_ACCENT_COLORS } from '../lib/constants';
import {
  ATC_TARGETS,
  AtcEngineState,
  applyAtcDart,
  commitAtcTurn,
  createInitialAtcState,
  getAtcHitRate,
  getAtcTargetLabel,
  redoAtcAction,
  undoAtcAction,
} from '../lib/aroundTheClockEngine';
import { buildAtcScoreboardState } from '../lib/scoreboard';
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

interface AroundTheClockScreenProps {
  players: SpielerProfil[];
  config: AroundTheClockConfig;
  initialEngineState?: AtcEngineState | null;
  onEngineChange?: (state: AtcEngineState) => void;
  onBack: () => void;
}

const AroundTheClockScreen: React.FC<AroundTheClockScreenProps> = ({
  players,
  config,
  initialEngineState,
  onEngineChange,
  onBack,
}) => {
  const { settings, updateSetting, playSound } = useSettings();
  const { language, t } = useI18n();
  const [engine, setEngine] = useState<AtcEngineState>(() =>
    initialEngineState ? initialEngineState : createInitialAtcState(players, config)
  );
  const [showCancelModal, setShowCancelModal] = useState(false);
  const savedBestRef = useRef(false);

  useEffect(() => {
    onEngineChange?.(engine);
  }, [engine, onEngineChange]);

  const currentPlayer = engine.players[engine.currentPlayerIndex];
  const winner = useMemo(
    () =>
      engine.winnerId !== null
        ? engine.players.find((p) => p.id === engine.winnerId) ?? null
        : null,
    [engine.winnerId, engine.players]
  );

  const wakeLock = useWakeLock(settings.keepScreenAwake && winner === null);
  const isModalOpen = showCancelModal || winner !== null;

  // Persist personal best (fewest darts) via SettingsContext -> PlatformBridge
  useEffect(() => {
    if (!winner) {
      savedBestRef.current = false;
      return;
    }
    if (savedBestRef.current) return;
    savedBestRef.current = true;
    playSound('win', 'sfx');

    const prevBest = settings.atcBestDarts ?? 0;
    if (winner.dartsThrown > 0 && (prevBest === 0 || winner.dartsThrown < prevBest)) {
      updateSetting('atcBestDarts', winner.dartsThrown);
    }
  }, [playSound, settings.atcBestDarts, updateSetting, winner]);

  // Sync live state to optional TV Scoreboard via PlatformBridge
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    void bridge.emitGameState(buildAtcScoreboardState(engine));
  }, [engine]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      playSound('hit', 'sfx');
      setEngine((prev) => applyAtcDart(prev, value, multiplier, settings.autoAdvanceTurn));
    },
    [playSound, settings.autoAdvanceTurn]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleEndTurn = useCallback(() => {
    setEngine((prev) => commitAtcTurn(prev));
  }, []);

  const handleUndo = useCallback(() => {
    setEngine((prev) => undoAtcAction(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setEngine((prev) => redoAtcAction(prev));
  }, []);

  const handleRematch = useCallback(() => {
    savedBestRef.current = false;
    setEngine(createInitialAtcState(players, config));
  }, [config, players]);

  useUndoShortcut(
    !isModalOpen && engine.history.length > 0,
    handleUndo,
    handleRedo,
    !isModalOpen && (engine.redoStack?.length ?? 0) > 0
  );

  if (!currentPlayer) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-ink-muted">
        {t('atc.loading')}
      </div>
    );
  }

  const currentTarget = ATC_TARGETS[currentPlayer.targetIndex] ?? 25;
  const currentTargetLabel = getAtcTargetLabel(currentTarget);
  const variantLabel =
    config.variant === 'singles'
      ? t('atc.variantSingles')
      : config.variant === 'doubles'
        ? t('atc.variantDoubles')
        : config.variant === 'triples'
          ? t('atc.variantTriples')
          : t('atc.variantAll');
  const savedBestDarts = settings.atcBestDarts ?? 0;

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col bg-canvas text-ink p-3 lg:p-4 gap-3 lg:gap-4 safe-area">
      {/* Compact Header */}
      <header className="flex-none flex items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="h-9 w-9 terminal-surface hover:bg-surface-hover rounded-md flex items-center justify-center text-ink shrink-0 transition-colors"
            aria-label={t('atc.abortTitle')}
            title={t('atc.abortTitle')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted truncate">
            <span className="text-ink font-black">{t('atc.title')}</span>
            <span>·</span>
            <span>{variantLabel}</span>
            {config.fastTrack && config.variant === 'all' && (
              <>
                <span>·</span>
                <span className="text-accent">{t('atc.fastTrack')}</span>
              </>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {savedBestDarts > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded border border-line bg-panel text-[10px] font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {t('atc.bestDarts')}: <span className="text-accent">{savedBestDarts}D</span>
            </span>
          )}
          <WakeLockIcon active={wakeLock.isActive} />
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2">
        {/* Left: Players & Progress */}
        <section className="flex-none lg:col-span-5 flex flex-col gap-2 min-h-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2 overflow-y-auto">
            {engine.players.map((p, idx) => {
              const isActive = idx === engine.currentPlayerIndex;
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];
              const targetLabel = p.finished
                ? 'DONE'
                : getAtcTargetLabel(ATC_TARGETS[p.targetIndex] ?? 25);
              const progressPct = p.finished
                ? 100
                : Math.round((p.targetIndex / ATC_TARGETS.length) * 100);
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border px-4 py-3 flex flex-col gap-2 transition-colors ${
                    isActive
                      ? 'bg-panel border-line-strong border-l-4 shadow-md'
                      : 'bg-panel/60 border-line opacity-75'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`font-black text-base truncate ${isActive ? 'text-ink' : 'text-ink-muted'}`}>
                        {p.name}
                      </p>
                      <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                        {p.dartsThrown} {t('atc.darts')} · {t('atc.hitRate')}{' '}
                        {getAtcHitRate(p).toFixed(1)}%
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                        {t('atc.target')}
                      </p>
                      <p className="text-3xl font-black text-accent tabular-nums leading-none">
                        {targetLabel}
                      </p>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-surface overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all duration-200"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Active Target Readout + Single-Dart Keypad */}
        <section className="flex-grow min-h-0 lg:col-span-7 flex flex-col gap-2">
          <div className="flex-none terminal-panel rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-baseline gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('atc.target')} · {currentPlayer.name}
                </p>
                <p className="text-3xl sm:text-4xl font-black text-accent tabular-nums leading-none">
                  {currentTargetLabel}
                </p>
              </div>
              <span className="text-xs font-bold text-ink-muted tabular-nums">
                {currentPlayer.targetIndex + 1}/{ATC_TARGETS.length}
              </span>
            </div>
            <DartSlotBar throws={engine.currentThrows} />
          </div>

          <div className="flex-grow min-h-0 overflow-y-auto">
            <Keypad
              onThrow={handleThrow}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onMiss={handleMiss}
              onEndTurn={handleEndTurn}
              throwsMade={engine.currentThrows.length}
              canUndo={engine.history.length > 0}
              canRedo={(engine.redoStack?.length ?? 0) > 0}
              disabled={isModalOpen}
              showEndTurnButton={!settings.autoAdvanceTurn || engine.currentThrows.length > 0}
            />
          </div>
        </section>
      </div>

      {winner && (
        <WinnerModal
          winnerName={winner.name}
          winnerText={t('atc.winsAtc', {
            darts: winner.dartsThrown,
            rate: getAtcHitRate(winner).toFixed(1),
          })}
          matchCardData={buildMatchCardFromParty({
            modeLabel: `Around The Clock · ${config.variant.toUpperCase()}`,
            winnerName: winner.name,
            scoreline: `${winner.dartsThrown} D`,
            playedAtIso: new Date().toISOString(),
            accentColor: settings.accentColor,
            language,
            participants: [...engine.players]
              .sort((a, b) =>
                a.id === winner.id ? -1 : b.id === winner.id ? 1 : a.dartsThrown - b.dartsThrown
              )
              .map((p) => ({
                id: p.id,
                name: p.name,
                isWinner: p.id === winner.id,
                primaryScore: `${p.dartsThrown} D`,
                stats: [
                  { key: 'darts', value: String(p.dartsThrown) },
                  { key: 'hitRate', value: `${getAtcHitRate(p).toFixed(1)}%` },
                ],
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
          title={t('atc.abortTitle')}
          message={t('atc.abortMessage')}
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

export default AroundTheClockScreen;
