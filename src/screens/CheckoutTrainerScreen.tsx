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
  shouldShowTrainerHint,
  undoTrainerDart,
} from '../lib/checkoutTrainerEngine';
import { useSettings } from '../hooks/useSettings';
import { useUndoShortcut } from '../hooks/useUndoShortcut';
import { useIsDesktop } from '../hooks/usePlatform';
import Keypad from '../components/Keypad';
import ScreenHeader from '../components/ui/ScreenHeader';

interface CheckoutTrainerScreenProps {
  onBack: () => void;
}

const RANGE_OPTIONS: { id: TrainerRange; label: string; sub: string }[] = [
  { id: 'easy', label: 'Einfach', sub: '41–80' },
  { id: 'medium', label: 'Mittel', sub: '61–120' },
  { id: 'pro', label: 'Profi', sub: '101–170 (ohne Bogey)' },
  { id: 'custom', label: 'Frei', sub: '2–170' },
];

const HINT_OPTIONS: { id: TrainerHintMode; label: string }[] = [
  { id: 'always', label: 'Sofort' },
  { id: 'after_miss', label: 'Nach 1. Dart' },
  { id: 'off', label: 'Aus' },
];

const CheckoutTrainerScreen: React.FC<CheckoutTrainerScreenProps> = ({ onBack }) => {
  const { settings, updateSetting, playSound } = useSettings();
  const isDesktop = useIsDesktop();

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

  useUndoShortcut(session !== null && session.history.length > 0, handleUndo);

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
      <div className="terminal-panel rounded-lg p-4 sm:p-6 max-w-4xl mx-auto flex flex-col w-full gap-5">
        <ScreenHeader backLabel="Menü" onBack={onBack} title="Checkout-Trainer" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="terminal-surface rounded-md p-3.5 md:col-span-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              Restpunkte-Bereich
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {RANGE_OPTIONS.map((opt) => (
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
                  Startwert (2–170):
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
                    Kein gültiges {config.outMode === 'double' ? 'Double-Out' : 'Master-Out'}-Finish (Bogey-Zahl).
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="terminal-surface rounded-md p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              Darts pro Versuch
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {([3, 6] as TrainerDartsAllowed[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setConfig((prev) => ({ ...prev, dartsAllowed: d }))}
                  className={segBtn(config.dartsAllowed === d)}
                >
                  {d} Darts ({d === 3 ? '1 Aufn.' : '2 Aufn.'})
                </button>
              ))}
            </div>
          </div>

          <div className="terminal-surface rounded-md p-3.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
              Out-Regel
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
              Checkout-Weg anzeigen
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {HINT_OPTIONS.map((opt) => (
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
                Allzeit-Bestwerte
              </p>
              <p className="text-xs text-ink-muted mt-0.5">Quote ab 10 Versuchen</p>
            </div>
            <div className="flex gap-4 text-right tabular-nums">
              <div>
                <p className="text-[10px] font-bold uppercase text-ink-muted">Beste Quote</p>
                <p className="text-lg font-black text-accent">
                  {savedQuote > 0 ? `${savedQuote.toFixed(1)}%` : '—'}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase text-ink-muted">Beste Serie</p>
                <p className="text-lg font-black text-ink">{savedStreak}</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-line">
          <button
            type="button"
            disabled={!customValid}
            onClick={() => setSession(createInitialTrainerState(config))}
            className="w-full sm:w-auto min-h-[48px] px-8 bg-board-green hover:bg-board-green-hover text-sisal font-bold uppercase tracking-wider text-sm rounded-md transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
          >
            Training starten
          </button>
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
          backLabel="Setup"
          onBack={() => {
            clearAutoNext();
            setSession(null);
          }}
          title={
            <>
              Checkout-Trainer ·{' '}
              <span className="text-accent">
                {session.config.outMode === 'double' ? 'Double-Out' : 'Master-Out'}
              </span>
            </>
          }
          rightSlot={
            <span className="text-xs font-bold text-ink-muted tabular-nums">
              {session.config.dartsAllowed}D-Modus
            </span>
          }
        />
      </div>

      <div className="flex-grow min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-2.5">
        {/* Left: Target + Hint + Live Session Stats */}
        <section className="flex-none lg:col-span-5 flex flex-col gap-2.5">
          <div className="terminal-panel rounded-lg p-5 text-center">
            <p className="text-[11px] font-bold uppercase tracking-widest text-ink-muted">
              Ziel {session.targetScore} · Rest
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
                  {session.status === 'hit' && 'CHECKOUT GESCHAFFT!'}
                  {session.status === 'bust' && 'BUST — Versuch verfehlt'}
                  {session.status === 'miss' && 'Keine Darts mehr — verfehlt'}
                </span>
                <button
                  type="button"
                  onClick={handleNextTarget}
                  className="px-3 py-1 rounded bg-surface border border-line text-ink text-xs font-bold uppercase tracking-wider hover:bg-surface-hover flex items-center gap-1"
                >
                  <span>Weiter</span>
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
              <p className="text-[10px] font-bold uppercase text-ink-muted">Versuche</p>
              <p className="text-xl font-black text-ink">{session.attempts}</p>
            </div>
            <div className="terminal-surface rounded p-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">Treffer</p>
              <p className="text-xl font-black text-board-green">{session.hits}</p>
            </div>
            <div className="terminal-surface rounded p-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">Quote</p>
              <p className="text-xl font-black text-accent">{liveQuote}</p>
            </div>
            <div className="terminal-surface rounded p-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">Serie</p>
              <p className="text-xl font-black text-ink">{session.currentStreak}</p>
            </div>
            <div className="terminal-surface rounded p-2 col-span-2 lg:col-span-2">
              <p className="text-[10px] font-bold uppercase text-ink-muted">Beste Serie (Session)</p>
              <p className="text-xl font-black text-accent">{session.bestStreak}</p>
            </div>
          </div>
        </section>

        {/* Right: Existing Keypad with full keyboard support */}
        <section className="flex-grow min-h-0 overflow-y-auto lg:col-span-7">
          <Keypad
            onThrow={handleThrow}
            onUndo={handleUndo}
            onMiss={handleMiss}
            onEndTurn={handleNextTarget}
            throwsMade={attemptDone ? 3 : session.currentThrows.length % 3}
            canUndo={session.history.length > 0}
            disabled={attemptDone}
            showEndTurnButton={false}
          />
        </section>
      </div>
    </div>
  );
};

export default CheckoutTrainerScreen;
