import React, { useEffect, useState } from 'react';
import { CRICKET_TARGETS, PLAYER_ACCENT_COLORS } from '../lib/constants';
import { ScoreboardStatePayload } from '../lib/scoreboard';
import { getPlatformBridge } from '../platform';
import { useFullscreenToggle } from '../hooks/usePlatform';
import { useI18n } from '../hooks/useI18n';
import CricketMark from '../components/CricketMark';
import PlayerAvatar from '../components/ui/PlayerAvatar';
import { getPlayerDisplayColor } from '../lib/playerProfileMeta';

const ScoreboardScreen: React.FC = () => {
  const [state, setState] = useState<ScoreboardStatePayload>({ mode: 'idle' });
  const [overlayText, setOverlayText] = useState<{ label: string; sub?: string; tone: 'win' | 'bust' } | null>(null);
  const toggleFullscreen = useFullscreenToggle();
  const { t } = useI18n();

  // Subscribe to live state updates via PlatformBridge (no direct Tauri imports!)
  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | null = null;
    const bridge = getPlatformBridge();
    if (!bridge.subscribeGameState) return;

    void bridge.subscribeGameState((payload) => {
      if (!active) return;
      setState(payload);
    }).then((fn) => {
      if (!active) {
        fn();
      } else {
        unlisten = fn;
      }
    });

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  // F11 fullscreen support in the TV window
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleFullscreen]);

  // Brief animated overlay on significant X01 events
  useEffect(() => {
    if (state.mode !== 'x01' || !state.lastEvent) return;
    const ev = state.lastEvent;
    if (ev.type === 'ton_180') {
      setOverlayText({ label: '180!', sub: ev.playerName, tone: 'win' });
    } else if (ev.type === 'bust') {
      setOverlayText({ label: 'BUST', sub: ev.playerName, tone: 'bust' });
    } else if (ev.type === 'leg_won') {
      const high =
        ev.checkout >= 100 ? ` · ${t('tv.highFinish')} ${ev.checkout}` : ` · CO ${ev.checkout}`;
      setOverlayText({
        label: t('tv.legWon'),
        sub: `${ev.playerName} (${ev.darts}D${high})`,
        tone: 'win',
      });
    } else if (ev.type === 'set_won') {
      const high =
        ev.checkout >= 100 ? ` · ${t('tv.highFinish')} ${ev.checkout}` : ` · CO ${ev.checkout}`;
      setOverlayText({
        label: `${t('tv.setWon')} ${ev.setNumber}`,
        sub: `${ev.playerName} (${ev.darts}D${high})`,
        tone: 'win',
      });
    } else if (ev.type === 'match_won') {
      setOverlayText({
        label: t('tv.matchWon'),
        sub: `${ev.playerName} · CO ${ev.checkout}`,
        tone: 'win',
      });
    }

    const duration = ev.type === 'match_won' ? 6000 : 2200;
    const timer = window.setTimeout(() => setOverlayText(null), duration);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-canvas text-ink select-none p-6">
      {/* Minimal Header */}
      <header className="flex-none flex items-center justify-between border-b border-line pb-3 mb-5">
        <div className="flex items-center gap-3">
          <span className="inline-block w-3 h-3 rounded-full bg-board-green" />
          <span className="text-xl font-black uppercase tracking-widest text-ink">
            DART SCORER <span className="text-accent">PRO</span>
          </span>
          {state.mode === 'x01' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {state.tournamentContext ? (
                <span className="text-accent mr-2">
                  {state.tournamentContext.tournamentName} · {state.tournamentContext.roundLabel}
                  {state.tournamentContext.distanceLabel
                    ? ` (${state.tournamentContext.distanceLabel})`
                    : ''}{' '}
                  ·
                </span>
              ) : null}
              {state.startMode}
              {state.teamMode ? (
                <span className="ml-2 px-2 py-0.5 rounded bg-accent/20 border border-accent text-accent text-xs font-black tracking-wider align-middle">
                  {t('game.teamBadge')}
                </span>
              ) : null}
              {state.isHandicap ? (
                <span className="ml-2 px-2 py-0.5 rounded bg-accent/20 border border-accent text-accent text-xs font-black tracking-wider align-middle">
                  {t('game.handicapBadge')}
                </span>
              ) : null}
              {state.setsToWin > 1 ? ` · Set ${state.setNumber}/${state.maxSets}` : ''} · Leg{' '}
              {state.legNumber}/{state.maxLegs} · {state.outLabel}
              {state.inLabel === 'Double-In' ? ' · Double-In' : ''}
            </span>
          )}
          {state.mode === 'tournament' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {state.name} · {state.formatLabel ?? `${state.bracketSize}`}
              {state.teamMode ? (
                <span className="ml-2 px-2 py-0.5 rounded bg-accent/20 border border-accent text-accent text-xs font-black tracking-wider align-middle">
                  2v2
                </span>
              ) : null}
              {state.finalFormatLabel ? (
                <span className="ml-2 text-xs text-accent">
                  ({t('tournament.final')}: {state.finalFormatLabel})
                </span>
              ) : null}
            </span>
          )}
          {state.mode === 'league' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {state.name} · {state.formatLabel ?? t('league.standings')}
              {!state.completed && state.currentRoundNumber && (
                <span className="ml-2 text-accent">
                  · {t('league.round', { n: state.currentRoundNumber })}
                  {state.doubleRoundRobin
                    ? ` (${state.isReturnLeg ? t('league.returnLeg') : t('league.firstLeg')})`
                    : ''}
                </span>
              )}
            </span>
          )}
          {state.mode === 'cricket' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted">
              {state.tournamentContext ? (
                <span className="text-accent mr-2">
                  {state.tournamentContext.tournamentName} · {state.tournamentContext.roundLabel}
                  {state.tournamentContext.distanceLabel
                    ? ` (${state.tournamentContext.distanceLabel})`
                    : ''}{' '}
                  ·
                </span>
              ) : null}
              Cricket · {state.variantLabel}
              {state.teamMode ? (
                <span className="ml-2 px-2 py-0.5 rounded bg-accent/20 border border-accent text-accent text-xs font-black tracking-wider align-middle">
                  {t('game.teamBadge')}
                </span>
              ) : null}
            </span>
          )}
          {state.mode === 'checkout_trainer' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {t('trainer.title')} · {state.outMode === 'double' ? 'Double-Out' : 'Master-Out'} ·{' '}
              {state.dartsAllowed}D
            </span>
          )}
          {state.mode === 'jdc' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {t('jdc.title')} · {state.totalDartsThrown}/{state.totalDarts}D
            </span>
          )}
          {state.mode === 'custom_segment' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {t('customSegment.title')} · {state.targetLabel} · {state.dartsThrown}/{state.dartLimit}D
            </span>
          )}
          {state.mode === 'bobs27' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {t('tv.bobs27Title')} · {t('bobs27.round')} {state.roundNumber}/{state.totalRounds}
            </span>
          )}
          {state.mode === 'atc' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted">
              {t('atc.title')}
              {state.fastTrack ? ` · ${t('atc.fastTrack')}` : ''}
            </span>
          )}
          {state.mode === 'shanghai' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {t('shanghai.title')} · {t('shanghai.round')} {state.roundNumber}/{state.totalRounds} ·{' '}
              {t('shanghai.target')} {state.currentTarget}
            </span>
          )}
          {state.mode === 'killer' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {t('killer.title')} · {t('killer.maxLives')}: {state.maxLives}
            </span>
          )}
          {state.mode === 'halveit' && (
            <span className="ml-3 text-base font-bold uppercase tracking-wider text-ink-muted tabular-nums">
              {t('halveit.title')} · {t('halveit.round')} {state.roundNumber}/{state.totalRounds} ·{' '}
              {state.targetLabel}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => void toggleFullscreen()}
          className="px-3 py-1 rounded border border-line bg-panel text-xs font-bold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors"
        >
          {t('common.fullscreen')} <span className="kbd-badge ml-1">F11</span>
        </button>
      </header>

      {/* Idle State */}
      {state.mode === 'idle' && (
        <div className="flex-grow flex flex-col items-center justify-center text-center gap-4">
          <p className="text-sm font-bold uppercase tracking-[0.25em] text-accent">
            {t('tv.connected')}
          </p>
          <h1 className="text-5xl font-black text-ink">{t('tv.readyTitle')}</h1>
          <p className="text-lg text-ink-muted max-w-xl">{t('tv.readySubtitle')}</p>
        </div>
      )}

      {/* X01 TV View */}
      {state.mode === 'x01' && (
        <div className="flex-grow min-h-0 flex flex-col gap-5">
          {state.teamMode && state.teamNames ? (
            <div className="flex-grow min-h-0 grid grid-cols-1 md:grid-cols-2 gap-5">
              {([0, 1] as const).map((teamIdx) => {
                const members = state.players.filter((p) => p.teamIndex === teamIdx);
                const lead = members[0];
                const activePlayer = state.players[state.currentPlayerIndex];
                const isActiveTeam = activePlayer?.teamIndex === teamIdx;
                const accentHex = PLAYER_ACCENT_COLORS[teamIdx % PLAYER_ACCENT_COLORS.length];
                const teamName = state.teamNames?.[teamIdx] ?? (teamIdx === 0 ? 'Team A' : 'Team B');
                return (
                  <div
                    key={teamIdx}
                    className={`rounded-xl border-2 p-7 flex flex-col justify-between transition-all ${
                      isActiveTeam
                        ? 'bg-panel border-line-strong border-l-8 shadow-xl'
                        : 'bg-panel/50 border-line opacity-75'
                    }`}
                    style={{ borderLeftColor: isActiveTeam ? accentHex : undefined }}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2.5">
                          <span className="text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded bg-accent/15 border border-accent/60 text-accent">
                            {t('game.teamBadge')}
                          </span>
                          <p className="text-3xl lg:text-4xl font-black text-ink truncate">
                            {teamName}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2 mt-3">
                          {members.map((m) => {
                            const isThrower = m.id === activePlayer?.id;
                            return (
                              <div
                                key={m.id}
                                className={`px-3 py-1.5 rounded-lg border text-sm font-bold flex items-center gap-2 ${
                                  isThrower
                                    ? 'bg-accent/20 border-accent text-ink'
                                    : 'bg-surface border-line text-ink-muted'
                                }`}
                              >
                                <span>{m.name}</span>
                                <span className="tabular-nums opacity-80">Ø {m.matchAverage.toFixed(1)}</span>
                                {isThrower && (
                                  <span className="text-[10px] font-black uppercase text-accent">
                                    • {t('game.atOche')}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      {lead && (
                        state.setsToWin > 1 ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="px-4 py-2 rounded-lg bg-accent/15 border border-accent text-center">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                                {t('game.sets')}
                              </p>
                              <p className="text-3xl font-black tabular-nums text-accent leading-none mt-0.5">
                                {lead.setsWon}
                              </p>
                            </div>
                            <div className="px-4 py-2 rounded-lg bg-surface border border-line text-center">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                                {t('game.legs')}
                              </p>
                              <p className="text-3xl font-black tabular-nums text-ink leading-none mt-0.5">
                                {lead.legsWon}
                              </p>
                            </div>
                          </div>
                        ) : (
                          state.legsToWin > 1 && (
                            <div className="px-4 py-2 rounded-lg bg-surface border border-line text-center shrink-0">
                              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                                {t('game.legs')}
                              </p>
                              <p className="text-3xl font-black tabular-nums text-accent leading-none mt-0.5">
                                {lead.legsWon}
                              </p>
                            </div>
                          )
                        )
                      )}
                    </div>

                    <div className="flex items-baseline justify-between gap-4 mt-4">
                      <span className="text-8xl lg:text-[9rem] font-black tracking-tight tabular-nums leading-none text-ink">
                        {isActiveTeam ? activePlayer?.score ?? lead?.score ?? 0 : lead?.score ?? 0}
                      </span>
                      {isActiveTeam && state.checkoutSuggestion && (
                        <div className="px-5 py-3 rounded-lg bg-board-green/20 border-2 border-board-green text-board-green text-2xl lg:text-3xl font-black tabular-nums whitespace-nowrap">
                          {state.checkoutSuggestion}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className={`flex-grow min-h-0 grid gap-5 ${
                state.players.length <= 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-2'
              }`}
            >
            {state.players.map((p, idx) => {
              const isActive = idx === state.currentPlayerIndex;
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border-2 p-7 flex flex-col justify-between transition-all ${
                    isActive
                      ? 'bg-panel border-line-strong border-l-8 shadow-xl'
                      : 'bg-panel/50 border-line opacity-70'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          icon={p.avatarIcon}
                          color={getPlayerDisplayColor(p, idx)}
                          size="lg"
                        />
                        <div className="min-w-0">
                          <p
                            className={`text-3xl lg:text-4xl font-black truncate ${
                              isActive ? 'text-ink' : 'text-ink-muted'
                            }`}
                          >
                            {p.name}
                          </p>
                          {p.nickname && (
                            <p className="text-base font-semibold text-ink-muted italic truncate">
                              &ldquo;{p.nickname}&rdquo;
                            </p>
                          )}
                        </div>
                      </div>
                      <p className="text-lg font-bold text-ink-muted tabular-nums mt-1 flex flex-wrap items-center gap-x-2">
                        <span>Ø {p.matchAverage.toFixed(1)} · {p.legDartsThrown}D</span>
                        {state.isHandicap && typeof p.startingScore === 'number' && (
                          <span className="text-xs font-black uppercase px-2 py-0.5 rounded bg-accent/15 border border-accent/60 text-accent">
                            {t('game.startScore', { score: p.startingScore })}
                          </span>
                        )}
                        {p.lastVisitDisplay.length > 0 && (
                          <span className="text-ink/70">
                            {t('tv.last')}: {p.lastVisitDisplay.join(' ')}
                          </span>
                        )}
                      </p>
                    </div>
                    {state.setsToWin > 1 ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="px-4 py-2 rounded-lg bg-accent/15 border border-accent text-center">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                            {t('game.sets')}
                          </p>
                          <p className="text-3xl font-black tabular-nums text-accent leading-none mt-0.5">
                            {p.setsWon}
                          </p>
                        </div>
                        <div className="px-4 py-2 rounded-lg bg-surface border border-line text-center">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            {t('game.legs')}
                          </p>
                          <p className="text-3xl font-black tabular-nums text-ink leading-none mt-0.5">
                            {p.legsWon}
                          </p>
                        </div>
                      </div>
                    ) : (
                      state.legsToWin > 1 && (
                        <div className="px-4 py-2 rounded-lg bg-surface border border-line text-center shrink-0">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                            {t('game.legs')}
                          </p>
                          <p className="text-3xl font-black tabular-nums text-accent leading-none mt-0.5">
                            {p.legsWon}
                          </p>
                        </div>
                      )
                    )}
                  </div>

                  <div className="flex items-baseline justify-between gap-4 mt-4">
                    <span className="text-8xl lg:text-[9rem] font-black tracking-tight tabular-nums leading-none text-ink">
                      {p.score}
                    </span>
                    {isActive && state.checkoutSuggestion && (
                      <div className="px-5 py-3 rounded-lg bg-board-green/20 border-2 border-board-green text-board-green text-2xl lg:text-3xl font-black tabular-nums whitespace-nowrap">
                        {state.checkoutSuggestion}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          )}

          {/* Current Turn Bar */}
          <div className="flex-none terminal-panel rounded-xl px-7 py-4 flex items-center justify-between gap-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                {t('tv.currentVisit')}
              </p>
              <p className="text-4xl font-black tabular-nums text-accent leading-none mt-1">
                {state.turnScore}
              </p>
            </div>
            <div className="flex gap-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="w-28 h-16 terminal-surface rounded-lg flex items-center justify-center"
                >
                  <span className="text-3xl font-black tabular-nums text-ink">
                    {state.currentThrows[i] || (
                      <span className="text-ink-muted/35 text-lg font-normal">D{i + 1}</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Cricket TV View */}
      {state.mode === 'cricket' && (
        <div className="flex-grow min-h-0 flex flex-col gap-5">
          <div className="flex-grow min-h-0 terminal-panel rounded-xl overflow-hidden flex flex-col">
            {state.teamMode && state.teamNames ? (
              <table className="w-full h-full text-center border-collapse tabular-nums">
                <thead>
                  <tr className="border-b-2 border-line bg-surface">
                    <th className="py-4 px-5 text-xl font-black uppercase tracking-wider text-ink-muted w-32">
                      {t('stats.target')}
                    </th>
                    {([0, 1] as const).map((teamIdx) => {
                      const members = state.players.filter((p) => p.teamIndex === teamIdx);
                      const lead = members[0];
                      const activePlayer = state.players[state.currentPlayerIndex];
                      const isActiveTeam = activePlayer?.teamIndex === teamIdx;
                      const teamName =
                        state.teamNames?.[teamIdx] ?? (teamIdx === 0 ? 'Team A' : 'Team B');
                      return (
                        <th
                          key={teamIdx}
                          className={`py-4 px-4 border-l border-line ${
                            isActiveTeam ? 'bg-accent/15 text-ink' : 'text-ink-muted'
                          }`}
                        >
                          <p className="text-2xl lg:text-3xl font-black truncate">{teamName}</p>
                          <p className="text-sm font-bold text-ink-muted mt-0.5 truncate">
                            {members.map((m) => (
                              <span
                                key={m.id}
                                className={m.id === activePlayer?.id ? 'text-accent font-black mx-1' : 'mx-1'}
                              >
                                {m.name}
                              </span>
                            ))}
                          </p>
                          <p className="text-xl font-black text-accent mt-1">
                            {lead?.score ?? 0} Pkt.
                          </p>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {CRICKET_TARGETS.map((target) => {
                    const allClosed = ([0, 1] as const).every((teamIdx) => {
                      const lead = state.players.find((p) => p.teamIndex === teamIdx);
                      return (lead?.marks[target] ?? 0) >= 3;
                    });
                    return (
                      <tr
                        key={target}
                        className={`border-b border-line last:border-b-0 ${allClosed ? 'opacity-35' : ''}`}
                      >
                        <td className="py-2 px-5 text-3xl lg:text-4xl font-black text-ink bg-surface/50">
                          {target === 25 ? 'BULL' : target}
                        </td>
                        {([0, 1] as const).map((teamIdx) => {
                          const lead = state.players.find((p) => p.teamIndex === teamIdx);
                          const isActiveTeam =
                            state.players[state.currentPlayerIndex]?.teamIndex === teamIdx;
                          return (
                            <td
                              key={teamIdx}
                              className={`py-2 px-4 border-l border-line text-3xl ${
                                isActiveTeam ? 'bg-accent/10' : ''
                              }`}
                            >
                              <div className="scale-150 inline-block">
                                <CricketMark count={lead?.marks[target] ?? 0} />
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
            <table className="w-full h-full text-center border-collapse tabular-nums">
              <thead>
                <tr className="border-b-2 border-line bg-surface">
                  <th className="py-4 px-5 text-xl font-black uppercase tracking-wider text-ink-muted w-32">
                    {t('stats.target')}
                  </th>
                  {state.players.map((p, idx) => (
                    <th
                      key={p.id}
                      className={`py-4 px-4 border-l border-line ${
                        idx === state.currentPlayerIndex ? 'bg-accent/15 text-ink' : 'text-ink-muted'
                      }`}
                    >
                      <p className="text-2xl lg:text-3xl font-black truncate flex items-center justify-center gap-2">
                        <PlayerAvatar
                          icon={p.avatarIcon}
                          color={getPlayerDisplayColor(p, p.id)}
                          size="sm"
                        />
                        <span>{p.name}</span>
                        {p.isBot && (
                          <span className="text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-accent/20 border border-accent text-accent shrink-0">
                            {t('game.botBadge')}
                          </span>
                        )}
                      </p>
                      <p className="text-lg font-bold text-accent mt-1">
                        {p.score} Pkt. · MPR {p.mpr.toFixed(2)}
                      </p>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {CRICKET_TARGETS.map((target) => {
                  const allClosed = state.players.every((p) => (p.marks[target] ?? 0) >= 3);
                  return (
                    <tr
                      key={target}
                      className={`border-b border-line last:border-b-0 ${allClosed ? 'opacity-35' : ''}`}
                    >
                      <td className="py-2 px-5 text-3xl lg:text-4xl font-black text-ink bg-surface/50">
                        {target === 25 ? 'BULL' : target}
                      </td>
                      {state.players.map((p, idx) => (
                        <td
                          key={p.id}
                          className={`py-2 px-4 border-l border-line text-3xl ${
                            idx === state.currentPlayerIndex ? 'bg-accent/10' : ''
                          }`}
                        >
                          <div className="scale-150 inline-block">
                            <CricketMark count={p.marks[target] ?? 0} />
                          </div>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
            )}
          </div>

          {state.winnerName ? (
            <div className="flex-none text-center py-4 rounded-xl bg-board-green/20 border-2 border-board-green text-board-green text-3xl font-black uppercase tracking-wider">
              {t('tv.winBanner', { name: state.winnerName })}
            </div>
          ) : (
            <div className="flex-none terminal-panel rounded-xl px-7 py-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {state.players[state.currentPlayerIndex]?.isBot
                    ? t('game.botTurn')
                    : t('tv.currentVisit')}
                </p>
                <p className="text-2xl font-black text-ink truncate">
                  {state.players[state.currentPlayerIndex]?.name}
                </p>
              </div>
              <div className="flex gap-3 shrink-0">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-24 h-14 terminal-surface rounded-lg flex items-center justify-center"
                  >
                    <span className="text-2xl font-black tabular-nums text-ink">
                      {state.currentThrows[i] || (
                        <span className="text-ink-muted/35 text-base font-normal">D{i + 1}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Checkout Trainer TV View */}
      {state.mode === 'checkout_trainer' && (
        <div className="flex-grow min-h-0 flex flex-col justify-between gap-6">
          <div className="flex-grow terminal-panel rounded-2xl border-2 border-line p-8 flex flex-col items-center justify-center text-center gap-4">
            <p className="text-lg font-bold uppercase tracking-widest text-ink-muted">
              {t('trainer.targetRemaining', { target: state.targetScore })}
            </p>
            <p className="text-9xl lg:text-[10rem] font-black leading-none tabular-nums text-ink">
              {state.remainingScore}
            </p>
            {state.hintText && state.status === 'active' && (
              <div className="px-6 py-2.5 rounded-lg bg-board-green/20 border-2 border-board-green text-board-green text-3xl font-black tabular-nums">
                {state.hintText}
              </div>
            )}
            {state.status !== 'active' && (
              <div
                className={`px-7 py-2.5 rounded-lg border-2 text-3xl font-black uppercase tracking-wider ${
                  state.status === 'hit'
                    ? 'bg-board-green/20 border-board-green text-board-green'
                    : 'bg-board-red/20 border-board-red text-board-red'
                }`}
              >
                {state.status === 'hit' && t('trainer.hitBanner')}
                {state.status === 'bust' && t('trainer.bustBanner')}
                {state.status === 'miss' && t('trainer.missBanner')}
              </div>
            )}
          </div>
          <div className="flex-none terminal-panel rounded-xl px-7 py-4 flex items-center justify-between gap-6">
            <div className="flex items-center gap-8 tabular-nums">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('trainer.hits')}
                </p>
                <p className="text-3xl font-black text-board-green">
                  {state.hits}/{state.attempts}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('trainer.quote')}
                </p>
                <p className="text-3xl font-black text-accent">
                  {state.attempts > 0 ? `${((state.hits / state.attempts) * 100).toFixed(1)}%` : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('trainer.streak')}
                </p>
                <p className="text-3xl font-black text-ink">
                  {state.currentStreak} ({state.bestStreak})
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              {Array.from({ length: Math.min(state.dartsAllowed, 6) }, (_, i) => (
                <div
                  key={i}
                  className="w-20 h-14 terminal-surface rounded-lg flex items-center justify-center"
                >
                  <span className="text-xl font-black tabular-nums text-ink">
                    {state.currentThrows[i] || (
                      <span className="text-ink-muted/35 text-sm font-normal">D{i + 1}</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* JDC Challenge TV View */}
      {state.mode === 'jdc' && (
        <div className="flex-grow min-h-0 flex flex-col justify-between gap-6">
          <div className="grid grid-cols-3 gap-4 text-center tabular-nums">
            {(
              [
                { p: 1, label: t('jdc.phase1'), score: state.phase1Score },
                { p: 2, label: t('jdc.phase2'), score: state.phase2Score },
                { p: 3, label: t('jdc.phase3'), score: state.phase3Score },
              ] as const
            ).map((item) => (
              <div
                key={item.p}
                className={`rounded-xl border-2 px-5 py-4 ${
                  state.status === 'active' && state.phase === item.p
                    ? 'bg-accent/15 border-accent text-ink'
                    : 'bg-panel/60 border-line text-ink-muted'
                }`}
              >
                <p className="text-sm font-bold uppercase tracking-wider">{item.label}</p>
                <p className="text-4xl font-black text-ink mt-1">{item.score}</p>
              </div>
            ))}
          </div>
          <div className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="terminal-panel rounded-2xl border-2 border-line p-8 flex flex-col items-center justify-center text-center">
              <p className="text-lg font-bold uppercase tracking-widest text-ink-muted">
                {state.phase === 1
                  ? t('jdc.phase1')
                  : state.phase === 2
                    ? t('jdc.phase2')
                    : t('jdc.phase3')}
              </p>
              <p className="text-9xl font-black text-accent leading-none tabular-nums mt-2">
                {state.targetLabel}
              </p>
            </div>
            <div className="terminal-panel rounded-2xl border-2 border-line p-8 flex flex-col items-center justify-center text-center">
              <p className="text-lg font-bold uppercase tracking-widest text-ink-muted">
                {t('jdc.totalScore')}
              </p>
              <p className="text-9xl font-black text-ink leading-none tabular-nums mt-2">
                {state.totalScore}
              </p>
              <p className="text-2xl font-black uppercase tracking-wider text-accent mt-4">
                {t('jdc.grade')}: {t(`jdc.grade.${state.grade}` as Parameters<typeof t>[0])}
              </p>
            </div>
          </div>
          <div className="flex-none terminal-panel rounded-xl px-7 py-4 flex items-center justify-between gap-6">
            <span className="text-xl font-black tabular-nums text-ink-muted">
              {state.totalDartsThrown}/{state.totalDarts}D
            </span>
            {state.status === 'completed' ? (
              <div className="px-6 py-2 rounded-lg border-2 bg-board-green/20 border-board-green text-board-green text-2xl font-black uppercase tracking-wider">
                {t('jdc.completed')}
              </div>
            ) : (
              <div className="flex gap-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-24 h-14 terminal-surface rounded-lg flex items-center justify-center"
                  >
                    <span className="text-2xl font-black tabular-nums text-ink">
                      {state.currentThrows[i] || (
                        <span className="text-ink-muted/35 text-base font-normal">D{i + 1}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Round-Robin League TV Broadcast View */}
      {state.mode === 'league' && (() => {
        const useTwoColumns = state.standings.length > 8;
        const hasSets = state.standings.some((r) => r.setsWon !== undefined);
        const splitIdx = useTwoColumns ? Math.ceil(state.standings.length / 2) : state.standings.length;
        const leftRows = state.standings.slice(0, splitIdx);
        const rightRows = useTwoColumns ? state.standings.slice(splitIdx) : [];

        const renderTable = (rows: typeof state.standings, dense: boolean, headerLabel?: string) => (
          <div className="flex-1 min-h-0 terminal-panel rounded-2xl overflow-hidden flex flex-col p-4">
            {headerLabel && (
              <p className="flex-none text-xs font-black uppercase tracking-widest text-accent border-b border-line pb-1.5 mb-1.5">
                {headerLabel}
              </p>
            )}
            <table className={`w-full h-full tabular-nums border-collapse ${dense ? 'text-base' : 'text-xl'}`}>
              <thead>
                <tr className="border-b-2 border-line text-xs font-black uppercase tracking-widest text-ink-muted">
                  <th className="py-1.5 px-2 text-left">{t('league.rank')}</th>
                  <th className="py-1.5 px-2 text-left">{t('league.player')}</th>
                  <th className="py-1.5 px-1.5 text-center">{t('league.played')}</th>
                  <th className="py-1.5 px-1.5 text-center">{t('league.wins')}</th>
                  <th className="py-1.5 px-1.5 text-center">{t('league.losses')}</th>
                  {hasSets && <th className="py-1.5 px-1.5 text-center">{t('league.sets')}</th>}
                  <th className="py-1.5 px-1.5 text-center">{t('league.legs')}</th>
                  <th className="py-1.5 px-1.5 text-center">{t('league.diff')}</th>
                  <th className="py-1.5 px-2 text-right">{t('league.points')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={`${row.rank}-${row.name}`}
                    className={`border-b border-line last:border-b-0 ${
                      row.rank === 1 && state.completed ? 'bg-board-green/15' : ''
                    }`}
                  >
                    <td className={`${dense ? 'py-1 px-2 text-base' : 'py-2 px-3 text-2xl'} font-black text-ink-muted`}>
                      {row.rank}
                    </td>
                    <td className={`${dense ? 'py-1 px-2 text-lg max-w-[200px]' : 'py-2 px-3 text-3xl max-w-[300px]'} font-black text-ink truncate`}>
                      {row.name}
                    </td>
                    <td className={`${dense ? 'py-1 px-1.5' : 'py-2 px-2'} text-center text-ink-muted`}>
                      {row.played}
                    </td>
                    <td className={`${dense ? 'py-1 px-1.5' : 'py-2 px-2'} text-center font-bold text-board-green`}>
                      {row.wins}
                    </td>
                    <td className={`${dense ? 'py-1 px-1.5' : 'py-2 px-2'} text-center text-ink-muted`}>
                      {row.losses}
                    </td>
                    {hasSets && (
                      <td className={`${dense ? 'py-1 px-1.5' : 'py-2 px-2'} text-center text-ink`}>
                        {row.setsWon ?? 0}:{row.setsLost ?? 0}
                      </td>
                    )}
                    <td className={`${dense ? 'py-1 px-1.5' : 'py-2 px-2'} text-center text-ink`}>
                      {row.legsWon}:{row.legsLost}
                    </td>
                    <td
                      className={`${dense ? 'py-1 px-1.5' : 'py-2 px-2'} text-center font-bold ${
                        row.legDiff > 0
                          ? 'text-board-green'
                          : row.legDiff < 0
                            ? 'text-board-red'
                            : 'text-ink-muted'
                      }`}
                    >
                      {row.legDiff > 0 ? `+${row.legDiff}` : row.legDiff}
                    </td>
                    <td className={`${dense ? 'py-1 px-2 text-xl' : 'py-2 px-3 text-4xl'} text-right font-black text-accent`}>
                      {row.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

        return (
          <div className="flex-grow min-h-0 flex flex-col gap-3">
            {state.completed ? (
              state.standings[0] && (
                <div className="flex-none rounded-2xl border-2 border-board-green bg-board-green/20 px-8 py-3 text-center">
                  <p className="text-xs font-black uppercase tracking-[0.25em] text-board-green">
                    {t('tv.leagueCompleted')} · {t('league.podium')}
                  </p>
                  <p className="text-4xl font-black text-ink mt-0.5">{state.standings[0].name}</p>
                </div>
              )
            ) : (
              state.nextUp && (
                <div className="flex-none rounded-2xl border-2 border-accent bg-accent/15 px-6 py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="px-2.5 py-1 rounded-md bg-accent text-sisal text-xs font-black uppercase tracking-widest shrink-0">
                      {t('tv.nextUp')}
                    </span>
                    <span className="text-sm font-black uppercase tracking-wider text-accent shrink-0">
                      {t('league.round', { n: state.nextUp.roundNumber ?? state.currentRoundNumber ?? 1 })}
                      {state.doubleRoundRobin
                        ? ` · ${state.nextUp.isReturnLeg ? t('league.returnLeg') : t('league.firstLeg')}`
                        : ''}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-2xl lg:text-3xl font-black text-ink truncate">
                    <span className="truncate">{state.nextUp.player1Name}</span>
                    <span className="text-accent text-base uppercase font-black">vs</span>
                    <span className="truncate">{state.nextUp.player2Name}</span>
                  </div>
                  {state.nextUp.distanceLabel && (
                    <span className="text-xs font-bold uppercase tracking-wider text-ink-muted shrink-0 tabular-nums">
                      {state.nextUp.distanceLabel}
                    </span>
                  )}
                </div>
              )
            )}

            <div className={`flex-grow min-h-0 flex gap-4 ${useTwoColumns ? 'flex-row' : 'flex-col'}`}>
              {renderTable(
                leftRows,
                useTwoColumns,
                useTwoColumns ? t('tv.standingsPart1', { max: leftRows.length }) : undefined
              )}
              {useTwoColumns &&
                renderTable(
                  rightRows,
                  true,
                  t('tv.standingsPart2', { min: leftRows.length + 1, max: state.standings.length })
                )}
            </div>
          </div>
        );
      })()}

      {/* Tournament Bracket TV Broadcast View */}
      {state.mode === 'tournament' && (
        <div className="flex-grow min-h-0 flex flex-col gap-3.5">
          {state.completed || (state.championName && !state.nextUp) ? (
            state.podium && (state.podium.secondName || state.podium.thirdName) ? (
              <div className="flex-none rounded-2xl border-2 border-board-green bg-board-green/15 px-6 py-3">
                <p className="text-xs font-black uppercase tracking-[0.25em] text-board-green text-center mb-2">
                  {t('tv.tournamentCompleted')} · {t('tournament.podium')}
                </p>
                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl border border-board-amber/60 bg-board-amber/15 px-4 py-2">
                    <p className="text-[11px] font-black uppercase text-board-amber">
                      {t('tournament.place1')}
                    </p>
                    <p className="text-2xl font-black text-ink truncate">{state.podium.firstName ?? '—'}</p>
                  </div>
                  <div className="rounded-xl border border-line bg-panel px-4 py-2">
                    <p className="text-[11px] font-black uppercase text-ink-muted">
                      {t('tournament.place2')}
                    </p>
                    <p className="text-2xl font-black text-ink truncate">{state.podium.secondName ?? '—'}</p>
                  </div>
                  <div className="rounded-xl border border-accent/50 bg-accent/10 px-4 py-2">
                    <p className="text-[11px] font-black uppercase text-accent">
                      {t('tournament.place3')}
                    </p>
                    <p className="text-2xl font-black text-ink truncate">{state.podium.thirdName ?? '—'}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-none rounded-2xl border-2 border-board-green bg-board-green/20 px-8 py-4 text-center">
                <p className="text-sm font-black uppercase tracking-[0.25em] text-board-green">
                  {t('tv.tournamentCompleted')} · {t('tournament.champion')}
                </p>
                <p className="text-5xl font-black text-ink mt-1">{state.championName}</p>
              </div>
            )
          ) : (
            state.nextUp && (
              <div className="flex-none rounded-2xl border-2 border-accent bg-accent/15 px-6 py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 shrink-0">
                  <span className="px-2.5 py-1 rounded-md bg-accent text-sisal text-xs font-black uppercase tracking-widest">
                    {t('tv.nextUp')}
                  </span>
                  <span className="text-sm font-black uppercase tracking-wider text-accent">
                    {t(state.nextUp.roundLabelKey as Parameters<typeof t>[0])}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-2xl lg:text-3xl font-black text-ink truncate">
                  <span className="flex items-center gap-1.5 truncate">
                    {state.nextUp.player1Seed && (
                      <span className="text-xs font-black px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted tabular-nums">
                        #{state.nextUp.player1Seed}
                      </span>
                    )}
                    <span className="truncate">{state.nextUp.player1Name}</span>
                  </span>
                  <span className="text-accent text-base uppercase font-black">vs</span>
                  <span className="flex items-center gap-1.5 truncate">
                    {state.nextUp.player2Seed && (
                      <span className="text-xs font-black px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted tabular-nums">
                        #{state.nextUp.player2Seed}
                      </span>
                    )}
                    <span className="truncate">{state.nextUp.player2Name}</span>
                  </span>
                </div>
                {state.nextUp.distanceLabel && (
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-muted shrink-0 tabular-nums">
                    {state.nextUp.distanceLabel}
                  </span>
                )}
              </div>
            )
          )}
          <div
            className="flex-grow min-h-0 grid gap-5"
            style={{
              gridTemplateColumns: `repeat(${state.rounds.length}, minmax(0, 1fr))`,
            }}
          >
            {state.rounds.map((r, rIdx) => {
              const isFinalCol = rIdx === state.rounds.length - 1;
              return (
                <div key={rIdx} className="flex flex-col gap-3 min-h-0">
                  <p className="text-lg font-black uppercase tracking-widest text-accent text-center border-b-2 border-line pb-2">
                    {t(r.roundLabelKey as Parameters<typeof t>[0])}
                  </p>
                  <div className="flex-1 flex flex-col justify-around gap-3">
                    {r.matches.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl border-2 p-4 flex flex-col gap-1.5 ${
                          m.isBye ? 'bg-panel/40 border-line/60 opacity-60' : 'terminal-panel border-line'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-2 text-xl font-bold ${
                            m.winnerName && m.winnerName === m.player1Name
                              ? 'text-board-green font-black'
                              : 'text-ink'
                          }`}
                        >
                          <span className="truncate flex items-center gap-1.5">
                            {m.player1Seed ? (
                              <span className="text-xs font-black px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted tabular-nums">
                                #{m.player1Seed}
                              </span>
                            ) : null}
                            <span className="truncate">{m.player1Name ?? t('tournament.tbd')}</span>
                          </span>
                          {m.scoreLabel && m.winnerName === m.player1Name && (
                            <span className="text-sm tabular-nums">{m.scoreLabel}</span>
                          )}
                        </div>
                        <div className="border-t border-line" />
                        <div
                          className={`flex items-center justify-between gap-2 text-xl font-bold ${
                            m.winnerName && m.winnerName === m.player2Name
                              ? 'text-board-green font-black'
                              : 'text-ink'
                          }`}
                        >
                          <span className="truncate flex items-center gap-1.5">
                            {!m.isBye && m.player2Seed ? (
                              <span className="text-xs font-black px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted tabular-nums">
                                #{m.player2Seed}
                              </span>
                            ) : null}
                            <span className="truncate">
                              {m.isBye ? t('tournament.bye') : (m.player2Name ?? t('tournament.tbd'))}
                            </span>
                          </span>
                          {m.scoreLabel && m.winnerName === m.player2Name && (
                            <span className="text-sm tabular-nums">{m.scoreLabel}</span>
                          )}
                        </div>
                      </div>
                    ))}

                    {isFinalCol && state.thirdPlaceMatch && (
                      <div className="mt-2 pt-2 border-t border-dashed border-line">
                        <p className="text-xs font-black uppercase tracking-widest text-ink-muted text-center mb-1.5">
                          {t('tournament.thirdPlace')}
                        </p>
                        <div className="rounded-xl border-2 border-accent/50 terminal-panel p-4 flex flex-col gap-1.5">
                          <div
                            className={`flex items-center justify-between gap-2 text-xl font-bold ${
                              state.thirdPlaceMatch.winnerName &&
                              state.thirdPlaceMatch.winnerName === state.thirdPlaceMatch.player1Name
                                ? 'text-board-green font-black'
                                : 'text-ink'
                            }`}
                          >
                            <span className="truncate">
                              {state.thirdPlaceMatch.player1Name ?? t('tournament.tbd')}
                            </span>
                            {state.thirdPlaceMatch.scoreLabel &&
                              state.thirdPlaceMatch.winnerName === state.thirdPlaceMatch.player1Name && (
                                <span className="text-sm tabular-nums">
                                  {state.thirdPlaceMatch.scoreLabel}
                                </span>
                              )}
                          </div>
                          <div className="border-t border-line" />
                          <div
                            className={`flex items-center justify-between gap-2 text-xl font-bold ${
                              state.thirdPlaceMatch.winnerName &&
                              state.thirdPlaceMatch.winnerName === state.thirdPlaceMatch.player2Name
                                ? 'text-board-green font-black'
                                : 'text-ink'
                            }`}
                          >
                            <span className="truncate">
                              {state.thirdPlaceMatch.player2Name ?? t('tournament.tbd')}
                            </span>
                            {state.thirdPlaceMatch.scoreLabel &&
                              state.thirdPlaceMatch.winnerName === state.thirdPlaceMatch.player2Name && (
                                <span className="text-sm tabular-nums">
                                  {state.thirdPlaceMatch.scoreLabel}
                                </span>
                              )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Segment Practice TV View */}
      {state.mode === 'custom_segment' && (
        <div className="flex-grow min-h-0 flex flex-col justify-between gap-6">
          <div className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="terminal-panel rounded-2xl border-2 border-line p-8 flex flex-col items-center justify-center text-center">
              <p className="text-lg font-bold uppercase tracking-widest text-ink-muted">
                {t('customSegment.target')}
              </p>
              <p className="text-9xl lg:text-[10rem] font-black text-accent leading-none tabular-nums mt-2">
                {state.targetLabel}
              </p>
              {state.lastOutcome && (
                <span
                  className={`mt-5 px-5 py-1.5 rounded-lg border-2 text-2xl font-black uppercase tracking-wider ${
                    state.lastOutcome === 'hit'
                      ? 'bg-board-green/20 border-board-green text-board-green'
                      : state.lastOutcome === 'neighbor'
                        ? 'bg-board-amber/20 border-board-amber text-board-amber'
                        : 'bg-board-red/20 border-board-red text-board-red'
                  }`}
                >
                  {state.lastOutcome === 'hit' && t('customSegment.lastHit')}
                  {state.lastOutcome === 'neighbor' && t('customSegment.lastNeighbor')}
                  {state.lastOutcome === 'miss' && t('customSegment.lastMiss')}
                </span>
              )}
            </div>
            <div className="terminal-panel rounded-2xl border-2 border-line p-8 flex flex-col items-center justify-center text-center">
              <p className="text-lg font-bold uppercase tracking-widest text-ink-muted">
                {t('customSegment.hitRate')}
              </p>
              <p className="text-9xl lg:text-[10rem] font-black text-ink leading-none tabular-nums mt-2">
                {state.hitRate.toFixed(1)}%
              </p>
              <p className="text-2xl font-bold text-ink-muted tabular-nums mt-4">
                {t('customSegment.hits')}: {state.hits}/{state.dartsThrown} ·{' '}
                {t('customSegment.totalScore')}: {state.totalScore}
              </p>
            </div>
          </div>

          <div className="flex-none terminal-panel rounded-xl px-7 py-4 flex items-center justify-between gap-6">
            <div className="flex items-center gap-8 tabular-nums">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('customSegment.dartsLeft')}
                </p>
                <p className="text-3xl font-black text-ink">{state.dartsRemaining}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('customSegment.neighbors')}
                </p>
                <p className="text-3xl font-black text-board-amber">{state.neighbors}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('customSegment.misses')}
                </p>
                <p className="text-3xl font-black text-board-red">{state.misses}</p>
              </div>
            </div>
            {state.status === 'completed' ? (
              <div className="px-6 py-2 rounded-lg border-2 bg-board-green/20 border-board-green text-board-green text-2xl font-black uppercase tracking-wider">
                {t('customSegment.completed')}
              </div>
            ) : (
              <div className="flex gap-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-24 h-14 terminal-surface rounded-lg flex items-center justify-center"
                  >
                    <span className="text-2xl font-black tabular-nums text-ink">
                      {state.currentThrows[i] || (
                        <span className="text-ink-muted/35 text-base font-normal">D{i + 1}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bob's 27 TV View */}
      {state.mode === 'bobs27' && (
        <div className="flex-grow min-h-0 flex flex-col justify-between gap-6">
          <div className="flex-grow grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="terminal-panel rounded-2xl border-2 border-line p-8 flex flex-col items-center justify-center text-center">
              <p className="text-lg font-bold uppercase tracking-widest text-ink-muted">
                {t('bobs27.target')}
              </p>
              <p className="text-9xl font-black text-accent leading-none tabular-nums mt-2">
                {state.targetLabel}
              </p>
              <p className="text-2xl font-bold text-ink-muted tabular-nums mt-4">
                +{state.doubleValue} / −{state.doubleValue}
              </p>
            </div>
            <div className="terminal-panel rounded-2xl border-2 border-line p-8 flex flex-col items-center justify-center text-center">
              <p className="text-lg font-bold uppercase tracking-widest text-ink-muted">
                {t('bobs27.score')}
              </p>
              <p
                className={`text-9xl font-black leading-none tabular-nums mt-2 ${
                  state.score < 0 ? 'text-board-red' : 'text-ink'
                }`}
              >
                {state.score}
              </p>
              {state.lastDelta !== null && (
                <p
                  className={`text-3xl font-black tabular-nums mt-4 ${
                    state.lastDelta > 0 ? 'text-board-green' : 'text-board-red'
                  }`}
                >
                  {state.lastDelta > 0 ? `+${state.lastDelta}` : state.lastDelta}
                </p>
              )}
            </div>
          </div>

          <div className="flex-none terminal-panel rounded-xl px-7 py-4 flex items-center justify-between gap-6">
            <div className="flex items-center gap-6 tabular-nums">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('bobs27.round')}
                </p>
                <p className="text-3xl font-black text-ink">
                  {state.roundNumber}/{state.totalRounds}
                </p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('bobs27.hitRate')}
                </p>
                <p className="text-3xl font-black text-accent">{state.hitRate.toFixed(1)}%</p>
              </div>
            </div>
            {state.status !== 'active' ? (
              <div
                className={`px-6 py-2 rounded-lg border-2 text-2xl font-black uppercase tracking-wider ${
                  state.status === 'completed'
                    ? 'bg-board-green/20 border-board-green text-board-green'
                    : 'bg-board-red/20 border-board-red text-board-red'
                }`}
              >
                {state.status === 'completed' ? t('bobs27.completed') : t('bobs27.gameOver')}
              </div>
            ) : (
              <div className="flex gap-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-24 h-14 terminal-surface rounded-lg flex items-center justify-center"
                  >
                    <span className="text-2xl font-black tabular-nums text-ink">
                      {state.currentThrows[i] || (
                        <span className="text-ink-muted/35 text-base font-normal">D{i + 1}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Around the Clock TV View */}
      {state.mode === 'atc' && (
        <div className="flex-grow min-h-0 flex flex-col gap-5">
          <div
            className={`flex-grow min-h-0 grid gap-5 ${
              state.players.length <= 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-2'
            }`}
          >
            {state.players.map((p, idx) => {
              const isActive = idx === state.currentPlayerIndex;
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border-2 p-7 flex flex-col justify-between transition-all ${
                    isActive
                      ? 'bg-panel border-line-strong border-l-8 shadow-xl'
                      : 'bg-panel/50 border-line opacity-70'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className={`text-3xl lg:text-4xl font-black truncate ${isActive ? 'text-ink' : 'text-ink-muted'}`}>
                        {p.name}
                      </p>
                      <p className="text-lg font-bold text-ink-muted tabular-nums mt-1">
                        {p.dartsThrown} {t('atc.darts')} · {p.hitRate.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 mt-4">
                    <div>
                      <p className="text-sm font-bold uppercase tracking-widest text-ink-muted">
                        {t('atc.target')}
                      </p>
                      <span className="text-8xl lg:text-[9rem] font-black tracking-tight tabular-nums leading-none text-accent">
                        {p.targetLabel}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {state.winnerName ? (
            <div className="flex-none text-center py-4 rounded-xl bg-board-green/20 border-2 border-board-green text-board-green text-3xl font-black uppercase tracking-wider">
              {t('tv.winBanner', { name: state.winnerName })}
            </div>
          ) : (
            <div className="flex-none terminal-panel rounded-xl px-7 py-4 flex items-center justify-end gap-3">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="w-28 h-16 terminal-surface rounded-lg flex items-center justify-center"
                >
                  <span className="text-3xl font-black tabular-nums text-ink">
                    {state.currentThrows[i] || (
                      <span className="text-ink-muted/35 text-lg font-normal">D{i + 1}</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Shanghai TV View */}
      {state.mode === 'shanghai' && (
        <div className="flex-grow min-h-0 flex flex-col gap-5">
          <div
            className={`flex-grow min-h-0 grid gap-5 ${
              state.players.length <= 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-2'
            }`}
          >
            {state.players.map((p, idx) => {
              const isActive = idx === state.currentPlayerIndex;
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border-2 p-7 flex flex-col justify-between transition-all ${
                    isActive
                      ? 'bg-panel border-line-strong border-l-8 shadow-xl'
                      : 'bg-panel/50 border-line opacity-70'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <p className={`text-3xl lg:text-4xl font-black truncate ${isActive ? 'text-ink' : 'text-ink-muted'}`}>
                    {p.name}
                  </p>
                  <span className="text-8xl lg:text-[9rem] font-black tracking-tight tabular-nums leading-none text-accent mt-4">
                    {p.score}
                  </span>
                </div>
              );
            })}
          </div>
          {state.status === 'finished' ? (
            <div className="flex-none text-center py-4 rounded-xl bg-board-green/20 border-2 border-board-green text-board-green text-3xl font-black uppercase tracking-wider animate-event-pulse">
              {state.winReason === 'shanghai'
                ? `${t('shanghai.banner')} · ${state.winnerName ?? ''}`
                : state.winReason === 'draw'
                  ? t('shanghai.draw')
                  : t('tv.winBanner', { name: state.winnerName ?? '' })}
            </div>
          ) : (
            <div className="flex-none terminal-panel rounded-xl px-7 py-4 flex items-center justify-between gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('shanghai.target')}
                </p>
                <p className="text-4xl font-black tabular-nums text-accent">
                  {state.currentTarget}
                </p>
              </div>
              <div className="flex gap-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-28 h-16 terminal-surface rounded-lg flex items-center justify-center"
                  >
                    <span className="text-3xl font-black tabular-nums text-ink">
                      {state.currentThrows[i] || (
                        <span className="text-ink-muted/35 text-lg font-normal">D{i + 1}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Killer TV View */}
      {state.mode === 'killer' && (
        <div className="flex-grow min-h-0 flex flex-col gap-5">
          <div className="flex-grow min-h-0 grid grid-cols-2 lg:grid-cols-3 gap-4">
            {state.players.map((p, idx) => {
              const isActive = idx === state.currentPlayerIndex && !p.eliminated;
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border-2 p-6 flex flex-col justify-between transition-all ${
                    p.eliminated
                      ? 'bg-panel/30 border-line opacity-35 line-through'
                      : isActive
                        ? 'bg-panel border-line-strong border-l-8 shadow-xl'
                        : 'bg-panel/60 border-line opacity-80'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-2xl lg:text-3xl font-black text-ink truncate">{p.name}</p>
                    {p.isKiller && !p.eliminated && (
                      <span className="px-2.5 py-1 rounded bg-board-red/20 border-2 border-board-red text-board-red text-xs font-black uppercase tracking-wider shrink-0">
                        ☠ {t('killer.badge')}
                      </span>
                    )}
                    {p.eliminated && (
                      <span className="px-2.5 py-1 rounded bg-surface border border-line text-ink-muted text-xs font-black uppercase tracking-wider shrink-0">
                        {t('killer.eliminated')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline justify-between mt-4">
                    <span className="text-7xl font-black text-accent tabular-nums leading-none">
                      #{p.number}
                    </span>
                    <span className="text-4xl font-black text-ink tabular-nums">
                      {p.lives}/{state.maxLives}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {state.winnerName ? (
            <div className="flex-none text-center py-4 rounded-xl bg-board-green/20 border-2 border-board-green text-board-green text-3xl font-black uppercase tracking-wider">
              {t('tv.winBanner', { name: state.winnerName })}
            </div>
          ) : (
            <div className="flex-none terminal-panel rounded-xl px-7 py-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('tv.currentVisit')}
                </p>
                <p className="text-2xl font-black text-ink truncate">
                  {state.players[state.currentPlayerIndex]?.name}
                </p>
              </div>
              <div className="flex gap-3 shrink-0">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-24 h-14 terminal-surface rounded-lg flex items-center justify-center"
                  >
                    <span className="text-2xl font-black tabular-nums text-ink">
                      {state.currentThrows[i] || (
                        <span className="text-ink-muted/35 text-base font-normal">D{i + 1}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Halve-It TV View */}
      {state.mode === 'halveit' && (
        <div className="flex-grow min-h-0 flex flex-col gap-5">
          <div
            className={`flex-grow min-h-0 grid gap-5 ${
              state.players.length <= 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-2'
            }`}
          >
            {state.players.map((p, idx) => {
              const isActive = idx === state.currentPlayerIndex;
              const accentHex = PLAYER_ACCENT_COLORS[idx % PLAYER_ACCENT_COLORS.length];
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border-2 p-7 flex flex-col justify-between transition-all ${
                    isActive
                      ? 'bg-panel border-line-strong border-l-8 shadow-xl'
                      : 'bg-panel/50 border-line opacity-70'
                  }`}
                  style={{ borderLeftColor: isActive ? accentHex : undefined }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className={`text-3xl lg:text-4xl font-black truncate ${isActive ? 'text-ink' : 'text-ink-muted'}`}>
                      {p.name}
                    </p>
                    {p.lastHalved && (
                      <span className="px-2.5 py-1 rounded bg-board-red/20 border-2 border-board-red text-board-red text-xs font-black uppercase tracking-wider shrink-0">
                        {t('halveit.halved')}
                      </span>
                    )}
                  </div>
                  <span className="text-8xl lg:text-[9rem] font-black tracking-tight tabular-nums leading-none text-accent mt-4">
                    {p.score}
                  </span>
                </div>
              );
            })}
          </div>
          {state.status === 'finished' ? (
            <div className="flex-none text-center py-4 rounded-xl bg-board-green/20 border-2 border-board-green text-board-green text-3xl font-black uppercase tracking-wider">
              {state.winReason === 'draw'
                ? t('halveit.draw')
                : t('tv.winBanner', { name: state.winnerName ?? '' })}
            </div>
          ) : (
            <div className="flex-none terminal-panel rounded-xl px-7 py-4 flex items-center justify-between gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-ink-muted">
                  {t('halveit.target')}
                </p>
                <p className="text-4xl font-black tabular-nums text-accent">{state.targetLabel}</p>
              </div>
              <div className="flex gap-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-28 h-16 terminal-surface rounded-lg flex items-center justify-center"
                  >
                    <span className="text-3xl font-black tabular-nums text-ink">
                      {state.currentThrows[i] || (
                        <span className="text-ink-muted/35 text-lg font-normal">D{i + 1}</span>
                      )}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Event Overlay */}
      {overlayText && (
        <div className="fixed inset-0 pointer-events-none flex items-center justify-center z-50">
          <div
            className={`px-14 py-9 rounded-2xl border-4 shadow-2xl text-center animate-event-pulse backdrop-blur-sm ${
              overlayText.tone === 'bust'
                ? 'bg-canvas/95 border-board-red text-board-red'
                : 'bg-canvas/95 border-board-green text-board-green'
            }`}
          >
            <p className="text-7xl lg:text-8xl font-black tracking-tight leading-none">
              {overlayText.label}
            </p>
            {overlayText.sub && (
              <p className="text-2xl lg:text-3xl font-bold text-ink mt-3">{overlayText.sub}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ScoreboardScreen;
