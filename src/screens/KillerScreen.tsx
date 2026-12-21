import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KillerConfig, Multiplier, SpielerProfil } from '../types';
import { PLAYER_ACCENT_COLORS } from '../lib/constants';
import {
  KillerEngineState,
  applyKillerDart,
  createInitialKillerState,
  redoKillerAction,
  undoKillerAction,
} from '../lib/killerEngine';
import { buildKillerScoreboardState } from '../lib/scoreboard';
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

interface KillerScreenProps {
  players: SpielerProfil[];
  config: KillerConfig;
  initialEngineState?: KillerEngineState | null;
  onEngineChange?: (state: KillerEngineState) => void;
  onBack: () => void;
}

const KillerScreen: React.FC<KillerScreenProps> = ({
  players,
  config,
  initialEngineState,
  onEngineChange,
  onBack,
}) => {
  const { settings, playSound } = useSettings();
  const { language, t } = useI18n();
  const [engine, setEngine] = useState<KillerEngineState>(() =>
    initialEngineState ? initialEngineState : createInitialKillerState(players, config)
  );
  const [showCancelModal, setShowCancelModal] = useState(false);
  const winPlayedRef = useRef(false);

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

  const isFinished = engine.status === 'finished';
  const wakeLock = useWakeLock(settings.keepScreenAwake && !isFinished);
  const isModalOpen = showCancelModal || isFinished;

  useEffect(() => {
    if (!isFinished) {
      winPlayedRef.current = false;
      return;
    }
    if (winPlayedRef.current) return;
    winPlayedRef.current = true;
    playSound('win', 'sfx');
  }, [isFinished, playSound]);

  // Sync live state to optional TV Scoreboard via PlatformBridge
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    void bridge.emitGameState(buildKillerScoreboardState(engine));
  }, [engine]);

  const handleThrow = useCallback(
    (value: number, multiplier: Multiplier) => {
      playSound('hit', 'sfx');
      setEngine((prev) => applyKillerDart(prev, value, multiplier));
    },
    [playSound]
  );

  const handleMiss = useCallback(() => {
    handleThrow(0, 'S');
  }, [handleThrow]);

  const handleUndo = useCallback(() => {
    setEngine((prev) => undoKillerAction(prev));
  }, []);

  const handleRedo = useCallback(() => {
    setEngine((prev) => redoKillerAction(prev));
  }, []);

  const handleRematch = useCallback(() => {
    winPlayedRef.current = false;
    setEngine(createInitialKillerState(players, config));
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
        {t('killer.loading')}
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
            aria-label={t('killer.abortTitle')}
            title={t('killer.abortTitle')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted truncate">
            <span className="text-ink font-black">{t('killer.title')}</span>
            <span>·</span>
            <span className="tabular-nums">
              {t('killer.maxLives')}: {config.maxLives}
            </span>
          </div>
        </div>
        <WakeLockIcon active={wakeLock.isActive} />
      </header>

      {/* Main Split Workspace */}
      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2">
        <section className="flex-none lg:col-span-5 flex flex-col gap-2 min-h-0">
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 overflow-y-auto">
            {engine.players.map((p, idx) => {
              const isActive = idx === engine.currentPlayerIndex && !p.eliminated;
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-2 transition-all ${
                    p.eliminated
                      ? 'bg-panel/30 border-line opacity-40 line-through'
                      : isActive
                        ? 'bg-panel border-line-strong border-l-4 shadow-md'
                        : 'bg-panel/60 border-line opacity-80'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-black text-sm text-ink truncate">{p.name}</span>
                      {p.isKiller && !p.eliminated && (
                        <span className="px-1.5 py-0.5 rounded bg-board-red/20 border border-board-red text-board-red text-[10px] font-black uppercase tracking-wider shrink-0">
                          ☠ {t('killer.badge')}
                        </span>
                      )}
                      {p.eliminated && (
                        <span className="px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted text-[10px] font-black uppercase tracking-wider shrink-0">
                          {t('killer.eliminated')}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted tabular-nums mt-0.5">
                      {t('killer.lives')}: {p.lives}/{config.maxLives}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[10px] font-bold uppercase text-ink-muted">
                      {t('killer.number')}
                    </p>
                    <p className="text-3xl font-black text-accent tabular-nums leading-none">
                      {p.number}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="flex-grow min-h-0 lg:col-span-7 flex flex-col gap-2">
          <div className="flex-none terminal-panel rounded-lg px-4 py-2.5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {currentPlayer.name} ·{' '}
                {currentPlayer.isKiller ? t('killer.attacking') : t('killer.charging')}
              </p>
              <p className="text-2xl sm:text-3xl font-black text-ink tabular-nums leading-none mt-0.5">
                <span className="text-accent">#{currentPlayer.number}</span> · {currentPlayer.lives}/
                {config.maxLives}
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

      {isFinished && winner && (
        <WinnerModal
          winnerName={winner.name}
          winnerText={t('killer.winsKiller')}
          matchCardData={buildMatchCardFromParty({
            modeLabel: 'Killer',
            winnerName: winner.name,
            scoreline: `${winner.lives} / ${config.maxLives}`,
            playedAtIso: new Date().toISOString(),
            accentColor: settings.accentColor,
            language,
            participants: [...engine.players]
              .sort((a, b) =>
                a.id === winner.id ? -1 : b.id === winner.id ? 1 : b.lives - a.lives
              )
              .map((p) => ({
                id: p.id,
                name: p.name,
                isWinner: p.id === winner.id,
                primaryScore: String(p.lives),
                stats: [
                  { key: 'target', value: String(p.number) },
                  { key: 'lives', value: `${p.lives}/${config.maxLives}` },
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
          title={t('killer.abortTitle')}
          message={t('killer.abortMessage')}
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

export default KillerScreen;
