import React, { useState, useEffect, useRef } from 'react';
import { CricketConfig, CricketMatchPlayerSummary, SpielerProfil } from '../types';
import { CRICKET_TARGETS } from '../lib/constants';
import { CricketEngineState } from '../lib/cricketEngine';
import { buildMatchCardFromCricket } from '../lib/matchCard';
import { buildCricketScoreboardState } from '../lib/scoreboard';
import { getPlatformBridge } from '../platform';
import { useCricketGame } from '../hooks/useCricketGame';
import { useSettings } from '../hooks/useSettings';
import { useWakeLock } from '../hooks/useWakeLock';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useI18n } from '../hooks/useI18n';
import Keypad from '../components/Keypad';
import WinnerModal from '../components/WinnerModal';
import CricketScoreboard from '../components/CricketScoreboard';
import ConfirmationModal from '../components/ConfirmationModal';
import DartSlotBar from '../components/ui/DartSlotBar';
import WakeLockIcon from '../components/ui/WakeLockIcon';
import PlayerAvatar from '../components/ui/PlayerAvatar';
import { getPlayerDisplayColor } from '../lib/playerProfileMeta';

interface CricketScreenProps {
  players: SpielerProfil[];
  config: CricketConfig;
  initialEngineState?: CricketEngineState | null;
  onEngineChange?: (state: CricketEngineState) => void;
  onRecordMatch: (winnerId: number, summary: CricketMatchPlayerSummary[]) => void;
  onGameEnd: (winnerId: number, summary: CricketMatchPlayerSummary[]) => void;
  onBack: () => void;
}

const CricketScreen: React.FC<CricketScreenProps> = ({
  players,
  config,
  initialEngineState,
  onEngineChange,
  onRecordMatch,
  onGameEnd,
  onBack,
}) => {
  const { settings } = useSettings();
  const { language, t } = useI18n();
  const [showCancelModal, setShowCancelModal] = useState(false);
  const savedMatchRef = useRef(false);

  const {
    engine,
    playerStates,
    currentPlayer,
    currentThrows,
    winner,
    canUndo,
    canRedo,
    matchSummary,
    handleThrow,
    handleMiss,
    handleEndTurn,
    handleUndo,
    handleRedo,
    handleRematch,
  } = useCricketGame(players, config, initialEngineState, onEngineChange);

  const wakeLock = useWakeLock(settings.keepScreenAwake && winner === null);
  const isModalOpen = showCancelModal || winner !== null;
  const isBotTurn = Boolean(currentPlayer?.isBot);

  useUndoShortcut(!isModalOpen && canUndo, handleUndo, handleRedo, !isModalOpen && canRedo);

  // Sync live Cricket state to optional TV scoreboard window via PlatformBridge
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    void bridge.emitGameState(buildCricketScoreboardState(engine, config));
  }, [engine, config]);

  if (!currentPlayer) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-ink-muted">
        {t('game.loadingCricket')}
      </div>
    );
  }

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col bg-canvas text-ink p-2 sm:p-3 gap-2 safe-area">
      {/* Header Bar */}
      <header className="flex-none flex items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="h-9 w-9 terminal-surface hover:bg-surface-hover rounded-md flex items-center justify-center text-ink transition-colors"
            aria-label={t('game.abortCricketTitle')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            <strong className="text-ink">CRICKET</strong> ·{' '}
            {config.variant === 'cutthroat' ? t('common.cutthroat') : t('common.standard')}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <WakeLockIcon active={wakeLock.isActive} />
          <span className="hidden sm:inline text-[11px] font-semibold text-ink-muted">
            {t('game.hintCricket')}
          </span>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2">
        {/* Left: Marks Matrix & Points */}
        <section className="flex-none lg:col-span-5 flex flex-col gap-2.5 min-h-0 overflow-y-auto">
          <CricketScoreboard players={playerStates} currentPlayerId={currentPlayer.id} />

          <div className="grid grid-cols-2 lg:flex lg:flex-col lg:flex-1 gap-2">
            {playerStates.map((p) => {
              const isActive = p.id === currentPlayer.id;
              const mpr =
                p.dartsThrown > 0 ? ((p.totalMarks / p.dartsThrown) * 3).toFixed(2) : '0.00';
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between lg:flex-1 ${
                    isActive
                      ? 'bg-panel border-accent border-l-4'
                      : 'bg-panel/60 border-line opacity-75'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PlayerAvatar
                        icon={p.avatarIcon}
                        color={getPlayerDisplayColor(p, p.id)}
                        size="xs"
                      />
                      <p className="font-bold text-sm text-ink truncate">{p.name}</p>
                      {p.isBot && (
                        <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent/20 border border-accent text-accent shrink-0">
                          {t('game.botBadge')}
                        </span>
                      )}
                    </div>
                    {p.nickname && (
                      <p className="text-[11px] text-ink-muted italic truncate">
                        &ldquo;{p.nickname}&rdquo;
                      </p>
                    )}
                    <p className="text-[11px] text-ink-muted tabular-nums">MPR {mpr}</p>
                  </div>
                  <span
                    className={`font-black tabular-nums text-ink leading-none ${
                      isActive ? 'text-[clamp(2.5rem,4.5vw,4rem)]' : 'text-2xl sm:text-3xl'
                    }`}
                  >
                    {p.score}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Active Turn & Keypad */}
        <section className="flex-grow min-h-0 lg:col-span-7 flex flex-col gap-2">
          <div className="flex-none terminal-panel rounded-lg px-3 py-2 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                {isBotTurn ? t('game.botTurn') : t('game.atOche')}
              </p>
              <p className="text-lg sm:text-2xl font-black text-ink truncate">
                {isBotTurn ? t('game.botThrowing', { name: currentPlayer.name }) : currentPlayer.name}
              </p>
            </div>
            <DartSlotBar throws={currentThrows} compact />
          </div>

          <div className="flex-grow min-h-0 overflow-y-auto">
            <Keypad
              onThrow={handleThrow}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onMiss={handleMiss}
              onEndTurn={handleEndTurn}
              throwsMade={currentThrows.length}
              canUndo={canUndo}
              canRedo={canRedo}
              disabled={isModalOpen || isBotTurn}
              allowedNumbers={CRICKET_TARGETS}
              showEndTurnButton={!settings.autoAdvanceTurn || currentThrows.length > 0}
            />
          </div>
        </section>
      </div>

      {winner && (
        <WinnerModal
          winnerName={winner.name}
          winnerText={t('game.winsCricket', {
            variant: config.variant === 'cutthroat' ? t('common.cutthroat') : t('common.standard'),
            score: winner.score,
          })}
          matchCardData={buildMatchCardFromCricket({
            summary: matchSummary,
            winnerId: winner.id,
            variantLabel:
              config.variant === 'cutthroat' ? t('common.cutthroat') : t('common.standard'),
            playedAtIso: new Date().toISOString(),
            accentColor: settings.accentColor,
            language,
          })}
          showRotateStarterToggle={players.length > 1}
          onRematch={(rotateStarter) => {
            if (!savedMatchRef.current) {
              onRecordMatch(winner.id, matchSummary);
              savedMatchRef.current = true;
            }
            savedMatchRef.current = false;
            handleRematch(rotateStarter);
          }}
          onClose={() => {
            if (!savedMatchRef.current) {
              savedMatchRef.current = true;
              onGameEnd(winner.id, matchSummary);
            } else {
              onBack();
            }
          }}
        />
      )}

      {showCancelModal && (
        <ConfirmationModal
          isOpen={true}
          title={t('game.abortCricketTitle')}
          message={t('game.abortCricketMessage')}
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

export default CricketScreen;
