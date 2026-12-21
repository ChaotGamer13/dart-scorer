import React, { useState, useEffect, useRef } from 'react';
import { CricketConfig, CricketMatchPlayerSummary, SpielerProfil } from '../types';
import { CRICKET_TARGETS } from '../lib/constants';
import { CricketEngineState, getCricketTeams, isCricketTeamMode } from '../lib/cricketEngine';
import { buildMatchCardFromCricket } from '../lib/matchCard';
import { ScoreboardX01TournamentContext, buildCricketScoreboardState } from '../lib/scoreboard';
import { getPlatformBridge } from '../platform';
import { useCricketGame } from '../hooks/useCricketGame';
import { useSettings } from '../hooks/useSettings';
import { useWakeLock } from '../hooks/useWakeLock';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useI18n } from '../hooks/useI18n';
import Keypad from '../components/Keypad';
import InteractiveDartboard from '../components/InteractiveDartboard';
import WinnerModal from '../components/WinnerModal';
import CricketScoreboard from '../components/CricketScoreboard';
import ConfirmationModal from '../components/ConfirmationModal';
import VisitHistoryDrawer from '../components/VisitHistoryDrawer';
import DartSlotBar from '../components/ui/DartSlotBar';
import WakeLockIcon from '../components/ui/WakeLockIcon';
import PlayerAvatar from '../components/ui/PlayerAvatar';
import { getPlayerDisplayColor } from '../lib/playerProfileMeta';
import { getCricketVisitHistory } from '../lib/visitHistory';

interface CricketScreenProps {
  players: SpielerProfil[];
  config: CricketConfig;
  tournamentContext?: ScoreboardX01TournamentContext;
  initialEngineState?: CricketEngineState | null;
  onEngineChange?: (state: CricketEngineState) => void;
  onRecordMatch: (winnerId: number, summary: CricketMatchPlayerSummary[]) => void;
  onGameEnd: (winnerId: number, summary: CricketMatchPlayerSummary[]) => void;
  onBack: () => void;
}

const CricketScreen: React.FC<CricketScreenProps> = ({
  players,
  config,
  tournamentContext,
  initialEngineState,
  onEngineChange,
  onRecordMatch,
  onGameEnd,
  onBack,
}) => {
  const { settings } = useSettings();
  const { language, t } = useI18n();
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showHistoryDrawer, setShowHistoryDrawer] = useState(false);
  const [inputMode, setInputMode] = useState<'dart' | 'board'>(
    settings.defaultInputMode === 'board' ? 'board' : 'dart'
  );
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
    handleJumpToVisit,
    handleCorrectVisit,
    handleRematch,
  } = useCricketGame(players, config, initialEngineState, onEngineChange);

  const wakeLock = useWakeLock(settings.keepScreenAwake && winner === null);
  const isModalOpen = showCancelModal || showHistoryDrawer || winner !== null;
  const visitHistoryEntries = getCricketVisitHistory(engine);
  const isBotTurn = Boolean(currentPlayer?.isBot);
  const isTeamMode = isCricketTeamMode(config, playerStates.length);
  const cricketTeams = isTeamMode ? getCricketTeams(playerStates, config.teamNames) : [];
  const activeTeam = isTeamMode
    ? cricketTeams.find((tm) => tm.teamIndex === currentPlayer?.teamIndex) ?? cricketTeams[0]
    : null;

  useUndoShortcut(!isModalOpen && canUndo, handleUndo, handleRedo, !isModalOpen && canRedo);

  // Sync live Cricket state to optional TV scoreboard window via PlatformBridge
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    void bridge.emitGameState(buildCricketScoreboardState(engine, config, tournamentContext));
  }, [engine, config, tournamentContext]);

  if (!currentPlayer) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-ink-muted">
        {t('game.loadingCricket')}
      </div>
    );
  }

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col bg-canvas text-ink p-3 lg:p-4 gap-3 lg:gap-4 safe-area">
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
          <span className="text-xs font-bold uppercase tracking-wider text-ink-muted flex items-center gap-1.5">
            {tournamentContext && (
              <span className="text-accent font-black">
                {tournamentContext.tournamentName} · {tournamentContext.roundLabel} ·
              </span>
            )}
            <strong className="text-ink">CRICKET</strong> ·{' '}
            {config.variant === 'cutthroat' ? t('common.cutthroat') : t('common.standard')}
            {isTeamMode && (
              <span className="px-1.5 py-0.5 rounded bg-accent/15 border border-accent text-accent text-[10px] font-black tracking-wider">
                {t('game.teamBadge')}
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistoryDrawer(true)}
            className="h-8 px-2.5 rounded-md terminal-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink flex items-center gap-1.5 transition-colors tabular-nums"
          >
            <span>{t('history.button')}</span>
            <span className="px-1.5 py-0.2 rounded bg-accent/15 text-accent text-[10px] font-black">
              {visitHistoryEntries.length}
            </span>
          </button>
          <WakeLockIcon active={wakeLock.isActive} />
          <div className="flex terminal-surface rounded-md p-0.5">
            <button
              type="button"
              onClick={() => setInputMode('dart')}
              className={`px-2 py-1 rounded text-[11px] font-bold uppercase tracking-wider transition-colors ${
                inputMode === 'dart' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
              }`}
            >
              Dart
            </button>
            <button
              type="button"
              onClick={() => setInputMode('board')}
              className={`px-2 py-1 rounded text-[11px] font-bold uppercase tracking-wider transition-colors ${
                inputMode === 'board' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t('input.dartboard')}
            </button>
          </div>
          <span className="hidden sm:inline text-[11px] font-semibold text-ink-muted">
            {t('game.hintCricket')}
          </span>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2">
        {/* Left: Marks Matrix & Points */}
        <section className="flex-none lg:col-span-5 flex flex-col gap-2.5 min-h-0 overflow-y-auto">
          {isTeamMode && activeTeam ? (
            <>
              <CricketScoreboard players={cricketTeams} currentPlayerId={activeTeam.id} />
              <div className="grid grid-cols-2 lg:flex lg:flex-col lg:flex-1 gap-2">
                {cricketTeams.map((tm) => {
                  const isActiveTeam = tm.teamIndex === currentPlayer.teamIndex;
                  return (
                    <div
                      key={tm.id}
                      className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-2 lg:flex-1 ${
                        isActiveTeam
                          ? 'bg-panel border-accent border-l-4'
                          : 'bg-panel/60 border-line opacity-80'
                      }`}
                    >
                      <div className="min-w-0 flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent/15 border border-accent/60 text-accent shrink-0">
                            {t('game.teamBadge')}
                          </span>
                          <p className="font-black text-sm text-ink truncate">{tm.name}</p>
                        </div>
                        <p className="text-[11px] font-semibold text-ink-muted tabular-nums">
                          {t('game.teamMpr')} {tm.mpr.toFixed(2)}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {tm.members.map((m) => {
                            const isThrower = m.id === currentPlayer.id;
                            const mMpr =
                              m.dartsThrown > 0 ? ((m.totalMarks / m.dartsThrown) * 3).toFixed(2) : '0.00';
                            return (
                              <span
                                key={m.id}
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border tabular-nums ${
                                  isThrower
                                    ? 'bg-accent/20 border-accent text-ink'
                                    : 'bg-surface border-line text-ink-muted'
                                }`}
                              >
                                {m.name} · {mMpr}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                      <span
                        className={`font-black tabular-nums text-ink leading-none ${
                          isActiveTeam ? 'text-[clamp(2.5rem,4.5vw,4rem)]' : 'text-2xl sm:text-3xl'
                        }`}
                      >
                        {tm.score}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <>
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
            </>
          )}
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

          <div className="flex-grow min-h-0 overflow-hidden">
            {inputMode === 'board' ? (
              <InteractiveDartboard
                onThrow={handleThrow}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onMiss={handleMiss}
                onEndTurn={handleEndTurn}
                throws={currentThrows}
                canUndo={canUndo}
                canRedo={canRedo}
                disabled={isModalOpen || isBotTurn}
                showEndTurnButton={!settings.autoAdvanceTurn || currentThrows.length > 0}
              />
            ) : (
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
            )}
          </div>
        </section>
      </div>

      {winner && (
        <WinnerModal
          winnerName={isTeamMode && winner.teamName ? winner.teamName : winner.name}
          winnerText={t('game.winsCricket', {
            variant: `${config.variant === 'cutthroat' ? t('common.cutthroat') : t('common.standard')}${
              isTeamMode ? ' · 2v2' : ''
            }`,
            score: winner.score,
          })}
          matchCardData={buildMatchCardFromCricket({
            summary: matchSummary,
            winnerId: winner.id,
            variantLabel: `${
              config.variant === 'cutthroat' ? t('common.cutthroat') : t('common.standard')
            }${isTeamMode ? ' · 2v2' : ''}`,
            playedAtIso: new Date().toISOString(),
            accentColor: settings.accentColor,
            language,
            teamMode: isTeamMode,
            teamNames: config.teamNames,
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

      <VisitHistoryDrawer
        mode="cricket"
        isOpen={showHistoryDrawer}
        onClose={() => setShowHistoryDrawer(false)}
        entries={visitHistoryEntries}
        undoCount={engine.history.length}
        redoCount={engine.redoStack?.length ?? 0}
        onRedo={handleRedo}
        onJump={(visitIndex) => {
          handleJumpToVisit(visitIndex);
          setShowHistoryDrawer(false);
        }}
        onCorrect={handleCorrectVisit}
      />
    </div>
  );
};

export default CricketScreen;
