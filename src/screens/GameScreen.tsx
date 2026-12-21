import React, { useState, useEffect, useRef } from 'react';
import { InputMode, SpielerProfil, X01Config, X01MatchPlayerSummary } from '../types';
import { PLAYER_ACCENT_COLORS } from '../lib/constants';
import { getPlayerDisplayColor } from '../lib/playerProfileMeta';
import PlayerAvatar from '../components/ui/PlayerAvatar';
import {
  getInModeLabel,
  getOutModeLabel,
  getPlayerStartingScore,
  getTeamX01Stats,
  hasX01Handicap,
  isX01TeamMode,
  X01EngineState,
} from '../lib/x01Engine';
import { buildMatchCardFromX01 } from '../lib/matchCard';
import { ScoreboardX01TournamentContext, buildX01ScoreboardState } from '../lib/scoreboard';
import { getPlatformBridge } from '../platform';
import { useX01Game } from '../hooks/useX01Game';
import { useSettings } from '../hooks/useSettings';
import { useWakeLock } from '../hooks/useWakeLock';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useI18n } from '../hooks/useI18n';
import Keypad from '../components/Keypad';
import VisitKeypad from '../components/VisitKeypad';
import InteractiveDartboard from '../components/InteractiveDartboard';
import WinnerModal from '../components/WinnerModal';
import LiveStats from '../components/LiveStats';
import ConfirmationModal from '../components/ConfirmationModal';
import VisitHistoryDrawer from '../components/VisitHistoryDrawer';
import DartSlotBar from '../components/ui/DartSlotBar';
import WakeLockIcon from '../components/ui/WakeLockIcon';
import { getX01VisitHistory } from '../lib/visitHistory';
import { formatLastTurnSummary, splitCheckoutPills } from '../lib/visitSummary';

interface GameScreenProps {
  players: SpielerProfil[];
  config: X01Config;
  tournamentContext?: ScoreboardX01TournamentContext;
  initialEngineState?: X01EngineState | null;
  onEngineChange?: (state: X01EngineState) => void;
  onRecordMatch: (summary: X01MatchPlayerSummary[], winnerId: number) => void;
  onGameEnd: (summary: X01MatchPlayerSummary[], winnerId: number) => void;
  onBack: () => void;
}

const GameScreen: React.FC<GameScreenProps> = ({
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
  const [inputMode, setInputMode] = useState<InputMode>(settings.defaultInputMode);
  const savedMatchRef = useRef(false);

  const {
    engine,
    players: gamePlayers,
    currentPlayer,
    currentThrows,
    winner,
    turnScore,
    checkoutSuggestion,
    liveStats,
    canUndo,
    canRedo,
    visitError,
    clearVisitError,
    matchSummary,
    handleThrow,
    handleMiss,
    handleEndTurn,
    handleVisitSubmit,
    handleUndo,
    handleRedo,
    handleJumpToVisit,
    handleCorrectVisit,
    handleRematch,
  } = useX01Game(players, config, initialEngineState, onEngineChange);

  const wakeLock = useWakeLock(settings.keepScreenAwake && winner === null);
  const isModalOpen = showCancelModal || showHistoryDrawer || winner !== null;
  const visitHistoryEntries = getX01VisitHistory(engine);

  useUndoShortcut(!isModalOpen && canUndo, handleUndo, handleRedo, !isModalOpen && canRedo);

  // Sync live X01 state to optional TV scoreboard window via PlatformBridge
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    void bridge.emitGameState(
      buildX01ScoreboardState(
        engine,
        config,
        liveStats.remainingScore,
        checkoutSuggestion,
        tournamentContext
      )
    );
  }, [engine, config, liveStats.remainingScore, checkoutSuggestion, tournamentContext]);

  if (!currentPlayer) {
    return (
      <div className="h-[100dvh] flex items-center justify-center text-ink-muted">
        {t('game.loading')}
      </div>
    );
  }

  const setsToWin = config.setsToWin && config.setsToWin > 1 ? config.setsToWin : 1;
  const isSetPlay = setsToWin > 1;
  const isHandicapMatch = hasX01Handicap(gamePlayers, config.mode);
  const isTeamMode = isX01TeamMode(config, gamePlayers.length);
  const activeTeamStats = isTeamMode
    ? getTeamX01Stats(gamePlayers, currentPlayer.teamIndex ?? 0, config.mode, config.teamNames)
    : null;
  const otherTeamStats = isTeamMode
    ? getTeamX01Stats(
        gamePlayers,
        ((currentPlayer.teamIndex ?? 0) === 0 ? 1 : 0) as 0 | 1,
        config.mode,
        config.teamNames
      )
    : null;
  const isBotTurn = Boolean(currentPlayer.isBot);
  const currentPlayerIdx = gamePlayers.findIndex((p) => p.id === currentPlayer.id);
  const currentAccentHex = currentPlayer.accentColor
    ? getPlayerDisplayColor(currentPlayer, currentPlayerIdx >= 0 ? currentPlayerIdx : 0)
    : PLAYER_ACCENT_COLORS[(currentPlayerIdx >= 0 ? currentPlayerIdx : 0) % PLAYER_ACCENT_COLORS.length];
  const currentAvg =
    currentPlayer.matchDartsThrown > 0
      ? ((currentPlayer.matchPointsScored / currentPlayer.matchDartsThrown) * 3).toFixed(1)
      : '0.0';
  const otherPlayers = gamePlayers.filter((p) => p.id !== currentPlayer.id);
  const currentLastTurn = formatLastTurnSummary(
    currentPlayer.lastVisitDisplay,
    currentPlayer.lastVisitTotal
  );
  const checkoutPills = checkoutSuggestion ? splitCheckoutPills(checkoutSuggestion) : [];
  const compactRecentVisits = visitHistoryEntries.slice(-3).reverse();

  return (
    <div className="h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col bg-canvas text-ink p-3 lg:p-4 gap-3 lg:gap-4 safe-area">
      {/* Compact Hardware Header Bar */}
      <header className="flex-none flex items-center justify-between gap-2 border-b border-line pb-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setShowCancelModal(true)}
            className="h-9 w-9 terminal-surface hover:bg-surface-hover rounded-md flex items-center justify-center text-ink shrink-0 transition-colors"
            aria-label={t('game.abortTitle')}
            title={t('game.abortTitle')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-muted truncate">
            {tournamentContext && (
              <>
                <span className="text-accent font-black truncate max-w-[160px]">
                  {tournamentContext.tournamentName} · {tournamentContext.roundLabel}
                </span>
                <span>·</span>
              </>
            )}
            <span className="text-ink font-black tabular-nums">{config.mode}</span>
            {isTeamMode && (
              <span className="px-1.5 py-0.5 rounded bg-accent/15 border border-accent text-accent text-[10px] font-black tracking-wider">
                {t('game.teamBadge')}
              </span>
            )}
            {isHandicapMatch && (
              <span className="px-1.5 py-0.5 rounded bg-accent/15 border border-accent text-accent text-[10px] font-black tracking-wider">
                {t('game.handicapBadge')}
              </span>
            )}
            {isSetPlay && (
              <>
                <span>·</span>
                <span className="tabular-nums">
                  {t('game.set')} {engine.currentSetNumber ?? 1}/{setsToWin * 2 - 1}
                </span>
              </>
            )}
            <span>·</span>
            <span className="tabular-nums">
              {t('game.leg')} {engine.currentLegNumber}/{config.legsToWin * 2 - 1}
            </span>
            <span className="hidden sm:inline">·</span>
            <span className="hidden sm:inline">{getOutModeLabel(config.outMode)}</span>
            {config.inMode === 'double' && (
              <>
                <span className="hidden md:inline">·</span>
                <span className="hidden md:inline">{getInModeLabel(config.inMode)}</span>
              </>
            )}
          </div>
        </div>

        {/* Status Pill (Bust / 180 / Leg Won) */}
        {engine.lastEvent && (
          <div
            key={`${engine.history.length}-${engine.lastEvent.type}`}
            className={`hidden md:flex items-center px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider border animate-event-pulse ${
              engine.lastEvent.type === 'bust'
                ? 'bg-board-red/15 border-board-red text-board-red'
                : 'bg-board-green/15 border-board-green text-board-green'
            }`}
          >
            {engine.lastEvent.type === 'bust' && `BUST · ${engine.lastEvent.playerName}`}
            {engine.lastEvent.type === 'ton_180' && `180 · ${engine.lastEvent.playerName}`}
            {engine.lastEvent.type === 'leg_won' &&
              `LEG · ${engine.lastEvent.playerName} (${engine.lastEvent.darts}D)`}
            {engine.lastEvent.type === 'set_won' &&
              `SET ${engine.lastEvent.setNumber} · ${engine.lastEvent.playerName} (${engine.lastEvent.darts}D)`}
            {engine.lastEvent.type === 'match_won' && `MATCH · ${engine.lastEvent.playerName}`}
          </div>
        )}

        {/* History Button + Input Mode Toggle + Wake Lock Icon */}
        <div className="flex items-center gap-2 shrink-0">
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
            onClick={() => {
              clearVisitError();
              setInputMode('dart');
            }}
            className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
              inputMode === 'dart' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            Dart
          </button>
          <button
            type="button"
            disabled={currentThrows.length > 0}
            onClick={() => {
              clearVisitError();
              setInputMode('visit');
            }}
            className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-35 ${
              inputMode === 'visit' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            0–180
          </button>
          <button
            type="button"
            onClick={() => {
              clearVisitError();
              setInputMode('board');
            }}
            className={`px-2.5 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
              inputMode === 'board' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t('input.dartboard')}
          </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace (Zero-Scroll Desktop Widescreen + Compact Mobile Portrait/Landscape) */}
      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-3 lg:gap-4">
        {/* LEFT COLUMN (Desktop) / TOP STRIP (Mobile): Hero Score + Opponents + Compact Recent Visits + Live Stats */}
        <section className="flex-none lg:col-span-5 flex flex-col gap-3 min-h-0">
          {/* Mobile Compact Player Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 lg:hidden">
            {gamePlayers.map((p, idx) => {
              const isActive = p.id === currentPlayer.id;
              const displayScore = isActive ? liveStats.remainingScore : p.score;
              const playerAvg =
                p.matchDartsThrown > 0
                  ? ((p.matchPointsScored / p.matchDartsThrown) * 3).toFixed(1)
                  : '0.0';
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];

              return (
                <div
                  key={p.id}
                  className={`rounded-md border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                    isActive
                      ? 'bg-panel border-line-strong border-l-4'
                      : 'bg-panel/60 border-line opacity-75'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <PlayerAvatar
                        icon={p.avatarIcon}
                        color={getPlayerDisplayColor(p, currentPlayerIdx >= 0 ? currentPlayerIdx : 0)}
                        size="xs"
                      />
                      <span
                        className={`font-bold text-sm truncate ${
                          isActive ? 'text-ink' : 'text-ink-muted'
                        }`}
                      >
                        {p.name}
                      </span>
                      {isSetPlay ? (
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-surface border border-line tabular-nums text-accent shrink-0">
                          S{p.setsWon ?? 0}·L{p.legsWon}
                        </span>
                      ) : (
                        config.legsToWin > 1 && (
                          <span className="text-[11px] font-black px-1.5 py-0.5 rounded bg-surface border border-line tabular-nums text-accent">
                            {p.legsWon}
                          </span>
                        )
                      )}
                    </div>
                    <div className="text-[11px] text-ink-muted tabular-nums flex items-center gap-1.5 mt-0.5">
                      <span>Ø {playerAvg}</span>
                      {isHandicapMatch && (
                        <span className="text-[10px] font-black text-accent">
                          · {getPlayerStartingScore(p, config.mode)}
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="font-black tracking-tight text-2xl sm:text-3xl tabular-nums text-ink leading-none">
                    {displayScore}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Desktop Left Column: Active Player Hero (compact) -> Enlarged Opponents (flex-1) -> Compact Recent Visits */}
          <div className="hidden lg:flex lg:flex-col gap-3 flex-1 min-h-0 overflow-hidden">
            {/* Active Player Hero Card */}
            <div
              className="terminal-panel rounded-xl p-4 xl:p-5 border-l-4 flex flex-col gap-3 flex-none"
              style={{ borderLeftColor: currentAccentHex }}
            >
              {/* 1. Oben: Spielername, AT OCHE, Average & Legs/Sets */}
              <div className="flex-none flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-accent">
                    {isTeamMode && activeTeamStats
                      ? `${activeTeamStats.teamName} · ${t('game.atOche')}`
                      : t('game.atOche')}
                  </p>
                  <div className="flex items-center gap-2.5 mt-0.5 min-w-0">
                    <PlayerAvatar
                      icon={currentPlayer.avatarIcon}
                      color={currentAccentHex}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h2 className="text-2xl xl:text-3xl font-black text-ink truncate leading-tight">
                        {currentPlayer.name}
                      </h2>
                      {currentPlayer.nickname && (
                        <p className="text-xs font-semibold text-ink-muted italic truncate">
                          &ldquo;{currentPlayer.nickname}&rdquo;
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-ink-muted tabular-nums mt-1 flex flex-wrap items-center gap-2">
                    <span>Ø {currentAvg} · {currentPlayer.legDartsThrown}D</span>
                    {isTeamMode && activeTeamStats && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted">
                        {t('game.teamAvg')} {activeTeamStats.matchAverage.toFixed(1)}
                      </span>
                    )}
                    {isHandicapMatch && (
                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-accent/15 border border-accent/60 text-accent">
                        {t('game.startScore', {
                          score: getPlayerStartingScore(currentPlayer, config.mode),
                        })}
                      </span>
                    )}
                  </p>
                </div>
                {isSetPlay ? (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-black px-2.5 py-1 rounded-md bg-accent/15 border border-accent tabular-nums text-accent">
                      {t('game.sets')}: {currentPlayer.setsWon ?? 0}/{setsToWin}
                    </span>
                    <span className="text-xs font-black px-2.5 py-1 rounded-md bg-surface border border-line tabular-nums text-ink">
                      {t('game.legs')}: {currentPlayer.legsWon}/{config.legsToWin}
                    </span>
                  </div>
                ) : (
                  config.legsToWin > 1 && (
                    <span className="text-xs font-black px-2.5 py-1 rounded-md bg-surface border border-line tabular-nums text-accent shrink-0">
                      {t('game.legs')}: {currentPlayer.legsWon}/{config.legsToWin}
                    </span>
                  )
                )}
              </div>

              {/* 2. Mitte: Restpunktzahl (prominent) + kontrastreiche Checkout-Pills */}
              <div className="flex-none flex flex-col gap-2.5 border-t border-line pt-3">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-ink-muted">
                      {t('game.remaining')}
                    </p>
                    <p className="text-[clamp(4.2rem,7.2vw,7.25rem)] font-black tracking-tight tabular-nums text-ink leading-none mt-0.5">
                      {liveStats.remainingScore}
                    </p>
                  </div>

                  {/* Prominent Last Turn Total Badge */}
                  {currentLastTurn && (
                    <div
                      className={`shrink-0 rounded-xl border px-3.5 py-2 text-right tabular-nums ${
                        currentLastTurn.isBust
                          ? 'bg-board-red/15 border-board-red text-board-red'
                          : currentLastTurn.isTon180
                            ? 'bg-board-amber/20 border-board-amber text-board-amber'
                            : 'bg-surface border-line-strong text-ink'
                      }`}
                    >
                      <p className="text-[10px] font-extrabold uppercase tracking-wider opacity-85">
                        {t('game.lastTurn')}
                      </p>
                      <p className="text-2xl xl:text-3xl font-black leading-none mt-0.5">
                        {currentLastTurn.totalLabel}
                      </p>
                      {currentLastTurn.darts.length > 0 && (
                        <p className="text-[11px] font-mono font-bold text-ink-muted mt-1">
                          {currentLastTurn.darts.join(' · ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {checkoutPills.length > 0 && (
                  <div className="w-full px-3.5 py-2.5 rounded-xl bg-board-green/15 border-2 border-board-green flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-black uppercase tracking-widest text-board-green shrink-0">
                      {t('game.checkoutRoute')}
                    </span>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {checkoutPills.map((dart, idx) => (
                        <React.Fragment key={`${idx}-${dart}`}>
                          {idx > 0 && (
                            <span className="text-board-green font-black text-base" aria-hidden="true">
                              ·
                            </span>
                          )}
                          <span className="px-3 py-1 rounded-lg bg-board-green text-sisal font-black text-lg xl:text-xl tabular-nums tracking-wide shadow-sm">
                            {dart}
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 3. Unten: Kompakte letzte Aufnahmen (2–3 Einträge + Verlaufs-Link) */}
              <div className="flex-none border-t border-line pt-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-ink-muted shrink-0 mr-1">
                    {t('game.recentVisits')}
                  </span>
                  {compactRecentVisits.length > 0 ? (
                    compactRecentVisits.map((entry) => (
                      <span
                        key={entry.visitIndex}
                        className={`px-2 py-0.5 rounded border font-mono text-[11px] font-black tabular-nums whitespace-nowrap ${
                          entry.isBust
                            ? 'bg-board-red/15 border-board-red/60 text-board-red'
                            : entry.is180
                              ? 'bg-board-amber/20 border-board-amber/60 text-board-amber'
                              : 'bg-surface border-line text-ink'
                        }`}
                        title={`${entry.playerName}: ${entry.display.join(' · ')}`}
                      >
                        {entry.isBust ? 'BUST' : entry.totalScore}
                      </span>
                    ))
                  ) : (
                    <span className="text-[11px] text-ink-muted/70 truncate">
                      {t('game.noVisitsYet')}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowHistoryDrawer(true)}
                  className="text-[10px] font-extrabold uppercase tracking-wider text-accent hover:underline shrink-0 cursor-pointer"
                >
                  {t('history.button')} ({visitHistoryEntries.length})
                </button>
              </div>
            </div>

            {/* Other Players Enlarged Cards (gets remaining vertical space for 2–3m readability) */}
            {isTeamMode && otherTeamStats ? (
              <div className="flex-1 min-h-0 flex flex-col justify-center">
                <div className="rounded-xl border border-line-strong/80 bg-panel border-l-4 border-l-accent px-4 xl:px-5 py-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-black uppercase px-2 py-0.5 rounded bg-surface border border-line text-ink-muted">
                        {t('game.teamBadge')}
                      </span>
                      <span className="font-black text-lg xl:text-xl text-ink truncate">
                        {otherTeamStats.teamName}
                      </span>
                      {isSetPlay ? (
                        <span className="text-xs font-black px-2 py-0.5 rounded bg-surface border border-line tabular-nums text-accent shrink-0">
                          S{otherTeamStats.setsWon} · L{otherTeamStats.legsWon}
                        </span>
                      ) : (
                        config.legsToWin > 1 && (
                          <span className="text-xs font-black px-2 py-0.5 rounded bg-surface border border-line tabular-nums text-accent">
                            {otherTeamStats.legsWon}
                          </span>
                        )
                      )}
                    </div>
                    <p className="text-xs xl:text-sm font-semibold text-ink-muted tabular-nums mt-1 truncate">
                      {otherTeamStats.members.map((m) => m.name).join(' & ')} · {t('game.teamAvg')}{' '}
                      {otherTeamStats.matchAverage.toFixed(1)}
                      {isHandicapMatch ? ` · ${otherTeamStats.startingScore}` : ''}
                    </p>
                  </div>
                  <span className="font-black text-4xl xl:text-5xl tabular-nums text-ink leading-none">
                    {otherTeamStats.score}
                  </span>
                </div>
              </div>
            ) : otherPlayers.length > 0 ? (
              <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-y-auto">
                {otherPlayers.map((p) => {
                  const origIdx = gamePlayers.findIndex((gp) => gp.id === p.id);
                  const accentHex = getPlayerDisplayColor(p, origIdx >= 0 ? origIdx : p.id);
                  const playerAvg =
                    p.matchDartsThrown > 0
                      ? ((p.matchPointsScored / p.matchDartsThrown) * 3).toFixed(1)
                      : '0.0';
                  const lastTurn = formatLastTurnSummary(p.lastVisitDisplay, p.lastVisitTotal);

                  return (
                    <div
                      key={p.id}
                      className="flex-1 min-h-[76px] max-h-[140px] rounded-xl border border-line-strong/80 bg-panel border-l-4 px-4 xl:px-5 py-3 flex items-center justify-between gap-3"
                      style={{ borderLeftColor: accentHex }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <PlayerAvatar
                            icon={p.avatarIcon}
                            color={accentHex}
                            size="sm"
                          />
                          <span className="font-black text-lg xl:text-xl text-ink truncate leading-tight">
                            {p.name}
                          </span>
                          {isSetPlay ? (
                            <span className="text-xs font-black px-2 py-0.5 rounded bg-surface border border-line tabular-nums text-accent shrink-0">
                              S{p.setsWon ?? 0} · L{p.legsWon}
                            </span>
                          ) : (
                            config.legsToWin > 1 && (
                              <span className="text-xs font-black px-2 py-0.5 rounded bg-surface border border-line tabular-nums text-accent">
                                {t('game.legs')}: {p.legsWon}/{config.legsToWin}
                              </span>
                            )
                          )}
                        </div>
                        <div className="text-xs xl:text-sm font-semibold text-ink-muted tabular-nums flex flex-wrap items-center gap-2 mt-1">
                          <span>Ø {playerAvg}</span>
                          <span>· {p.legDartsThrown}D</span>
                          {isHandicapMatch && (
                            <span className="text-xs font-black text-accent">
                              · {getPlayerStartingScore(p, config.mode)}
                            </span>
                          )}
                          {lastTurn && (
                            <span
                              className={`px-2 py-0.5 rounded font-black text-xs border ${
                                lastTurn.isBust
                                  ? 'bg-board-red/15 border-board-red/60 text-board-red'
                                  : lastTurn.isTon180
                                    ? 'bg-board-amber/20 border-board-amber/60 text-board-amber'
                                    : 'bg-surface border-line text-ink'
                              }`}
                            >
                              {lastTurn.totalLabel}
                              {lastTurn.darts.length > 0 ? ` (${lastTurn.darts.join('·')})` : ''}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="font-black text-4xl xl:text-5xl tabular-nums text-ink leading-none shrink-0">
                        {p.score}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>

          {/* Desktop Live Stats Panel */}
          <div className="hidden lg:block flex-none">
            <LiveStats currentPlayer={currentPlayer} liveStats={liveStats} />
          </div>
        </section>

        {/* RIGHT COLUMN (Desktop) / MAIN AREA (Mobile): Active Oche Terminal + Keypad */}
        <section className="flex-grow min-h-0 lg:col-span-7 flex flex-col gap-3">
          {/* Active Oche Readout Strip */}
          <div className="flex-none terminal-panel rounded-xl px-4 py-2.5 sm:px-5 sm:py-3 flex items-center justify-between gap-3">
            {isBotTurn ? (
              <div className="w-full py-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-accent">
                  {t('game.botTurn')}
                </span>
                <span className="text-base font-bold text-ink">
                  {t('game.botThrowing', { name: currentPlayer.name })}
                </span>
              </div>
            ) : (
              <>
                {/* Remaining & Checkout */}
                <div className="flex items-baseline gap-3 min-w-0">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                      {inputMode === 'visit' ? t('game.remaining') : t('game.visit')}
                    </p>
                    <p className="text-3xl sm:text-4xl font-black tabular-nums text-ink leading-none">
                      {inputMode === 'visit' ? liveStats.remainingScore : turnScore}
                    </p>
                  </div>

                  {checkoutPills.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      {checkoutPills.map((dart, idx) => (
                        <span
                          key={`strip-${idx}-${dart}`}
                          className="px-2.5 py-1 rounded-md bg-board-green text-sisal font-black text-sm sm:text-base tabular-nums whitespace-nowrap shadow-sm"
                        >
                          {dart}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* 3-Dart Slots (in single-dart / board mode) or Keyboard Hint (in visit mode) */}
                {inputMode !== 'visit' ? (
                  <DartSlotBar throws={currentThrows} />
                ) : (
                  <div className="hidden sm:flex items-center gap-2 text-[11px] font-semibold text-ink-muted">
                    <span>{t('game.hintVisit')}</span>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Keypad / Dartboard Area (fills remaining viewport height cleanly with safe overflow) */}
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
                disabled={isBotTurn || isModalOpen}
                showEndTurnButton={!settings.autoAdvanceTurn || currentThrows.length > 0}
              />
            ) : inputMode === 'dart' ? (
              <Keypad
                onThrow={handleThrow}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onMiss={handleMiss}
                onEndTurn={handleEndTurn}
                throwsMade={currentThrows.length}
                canUndo={canUndo}
                canRedo={canRedo}
                disabled={isBotTurn || isModalOpen}
                showEndTurnButton={!settings.autoAdvanceTurn || currentThrows.length > 0}
              />
            ) : (
              <VisitKeypad
                remainingScore={liveStats.remainingScore}
                outMode={config.outMode}
                requiresDoubleIn={config.inMode === 'double' && !currentPlayer.hasDoubledIn}
                canUndo={canUndo}
                canRedo={canRedo}
                disabled={isBotTurn || isModalOpen}
                externalError={visitError}
                onSubmitVisit={handleVisitSubmit}
                onUndo={handleUndo}
                onRedo={handleRedo}
              />
            )}
          </div>
        </section>
      </div>

      {winner && (
        <WinnerModal
          winnerName={isTeamMode && winner.teamName ? winner.teamName : winner.name}
          winnerText={
            isSetPlay
              ? t('game.winsX01Sets', {
                  mode: config.mode,
                  sets: winner.setsWon ?? 0,
                  setWord: (winner.setsWon ?? 0) === 1 ? t('game.set') : t('game.sets'),
                })
              : t('game.winsX01', {
                  mode: config.mode,
                  legs: winner.legsWon,
                  legWord: winner.legsWon === 1 ? t('game.leg') : t('game.legs'),
                })
          }
          summary={matchSummary}
          matchCardData={buildMatchCardFromX01({
            summary: matchSummary,
            winnerId: winner.id,
            modeLabel: `${config.mode} ${getOutModeLabel(config.outMode)}${
              isSetPlay ? ` · Bo${setsToWin * 2 - 1}S` : ''
            }${isHandicapMatch ? ' · Handicap' : ''}${isTeamMode ? ' · 2v2' : ''}`,
            playedAtIso: new Date().toISOString(),
            accentColor: settings.accentColor,
            language,
            teamMode: isTeamMode,
            teamNames: config.teamNames,
          })}
          showRotateStarterToggle={players.length > 1}
          onRematch={(rotateStarter) => {
            if (!savedMatchRef.current) {
              onRecordMatch(matchSummary, winner.id);
              savedMatchRef.current = true;
            }
            savedMatchRef.current = false;
            handleRematch(rotateStarter);
          }}
          onClose={() => {
            if (!savedMatchRef.current) {
              savedMatchRef.current = true;
              onGameEnd(matchSummary, winner.id);
            } else {
              onBack();
            }
          }}
        />
      )}

      {showCancelModal && (
        <ConfirmationModal
          isOpen={true}
          title={t('game.abortTitle')}
          message={t('game.abortMessage')}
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
        mode="x01"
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

export default GameScreen;
