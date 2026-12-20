import React, { useEffect, useState } from 'react';
import { InMode, OutMode, SpielerProfil } from '../types';
import { X01GameMode } from '../lib/constants';
import {
  TOURNAMENT_MAX_PLAYERS,
  TOURNAMENT_MIN_PLAYERS,
  TOURNAMENT_NAME_MAX_LENGTH,
  TOURNAMENT_PLAYER_NAME_MAX_LENGTH,
  TournamentMatch,
  TournamentParticipant,
  TournamentState,
  createTournamentState,
  getMatchStatus,
  getNextPowerOfTwo,
  getRoundLabelKey,
  getTournamentChampion,
  sanitizeParticipantName,
} from '../lib/tournamentEngine';
import {
  LEAGUE_MAX_PLAYERS,
  LEAGUE_MIN_PLAYERS,
  LeagueMatch,
  LeagueState,
  createLeagueState,
  getLeagueStandings,
  isLeagueCompleted,
} from '../lib/leagueEngine';
import {
  buildLeagueScoreboardState,
  buildTournamentScoreboardState,
} from '../lib/scoreboard';
import { getPlatformBridge } from '../platform';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';
import ScreenHeader from '../components/ui/ScreenHeader';
import ConfirmationModal from '../components/ConfirmationModal';

interface TournamentScreenProps {
  allPlayers: SpielerProfil[];
  tournament: TournamentState | null;
  league: LeagueState | null;
  onUpdateTournament: (next: TournamentState | null) => void;
  onUpdateLeague: (next: LeagueState | null) => void;
  onStartMatch: (match: TournamentMatch, tournament: TournamentState) => void;
  onStartLeagueMatch: (match: LeagueMatch, league: LeagueState) => void;
  onBack: () => void;
}

const TOURNAMENT_X01_OPTIONS: readonly X01GameMode[] = [301, 501, 701];
const TOURNAMENT_LEG_OPTIONS = [1, 2, 3] as const;

const TournamentScreen: React.FC<TournamentScreenProps> = ({
  allPlayers,
  tournament,
  league,
  onUpdateTournament,
  onUpdateLeague,
  onStartMatch,
  onStartLeagueMatch,
  onBack,
}) => {
  const { playSound } = useSettings();
  const { t } = useI18n();

  const [setupFormat, setSetupFormat] = useState<'knockout' | 'league'>('knockout');
  const [doubleRoundRobin, setDoubleRoundRobin] = useState<boolean>(false);
  const [name, setName] = useState<string>('');
  const [guestName, setGuestName] = useState<string>('');
  const [participants, setParticipants] = useState<TournamentParticipant[]>(() =>
    allPlayers.slice(0, Math.min(allPlayers.length, 4)).map((p) => ({ id: p.id, name: p.name }))
  );
  const [mode, setMode] = useState<X01GameMode>(501);
  const [legsToWin, setLegsToWin] = useState<number>(2);
  const [outMode, setOutMode] = useState<OutMode>('double');
  const [inMode, setInMode] = useState<InMode>('straight');
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [confirmLeagueReset, setConfirmLeagueReset] = useState<boolean>(false);

  // Sync live bracket or league table to TV Scoreboard window (Desktop)
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    if (tournament) {
      void bridge.emitGameState(buildTournamentScoreboardState(tournament));
    } else if (league) {
      void bridge.emitGameState(buildLeagueScoreboardState(league));
    } else {
      void bridge.emitGameState({ mode: 'idle' });
    }
  }, [league, tournament]);

  const maxAllowed = setupFormat === 'league' ? LEAGUE_MAX_PLAYERS : TOURNAMENT_MAX_PLAYERS;
  const minRequired = setupFormat === 'league' ? LEAGUE_MIN_PLAYERS : TOURNAMENT_MIN_PLAYERS;

  const handleAddProfile = (player: SpielerProfil) => {
    if (participants.length >= maxAllowed) return;
    if (participants.some((p) => p.id === player.id)) return;
    playSound('click', 'ui');
    setParticipants((prev) => [...prev, { id: player.id, name: player.name }]);
  };

  const handleAddGuest = (e: React.FormEvent) => {
    e.preventDefault();
    if (participants.length >= maxAllowed) return;
    const clean = sanitizeParticipantName(guestName);
    if (!clean) return;
    playSound('click', 'ui');
    const guestId = -Math.floor(Date.now() + Math.random() * 1000);
    setParticipants((prev) => [...prev, { id: guestId, name: clean, isGuest: true }]);
    setGuestName('');
  };

  const handleRemoveParticipant = (id: number) => {
    playSound('click', 'ui');
    setParticipants((prev) => prev.filter((p) => p.id !== id));
  };

  const handleCreateBracket = () => {
    if (setupFormat === 'league') {
      if (participants.length < LEAGUE_MIN_PLAYERS || participants.length > LEAGUE_MAX_PLAYERS) {
        return;
      }
      const created = createLeagueState(name || t('league.title'), participants, {
        mode,
        legsToWin,
        outMode,
        inMode,
        doubleRoundRobin,
      });
      if (!created) return;
      playSound('win', 'sfx');
      onUpdateLeague(created);
      return;
    }
    if (participants.length < TOURNAMENT_MIN_PLAYERS) return;
    const created = createTournamentState(name || t('tournament.title'), participants, {
      mode,
      legsToWin,
      outMode,
      inMode,
    });
    if (!created) return;
    playSound('win', 'sfx');
    onUpdateTournament(created);
  };

  const handleReset = () => {
    playSound('click', 'ui');
    setConfirmReset(false);
    onUpdateTournament(null);
  };

  const handleResetLeague = () => {
    playSound('click', 'ui');
    setConfirmLeagueReset(false);
    onUpdateLeague(null);
  };

  const segBtn = (active: boolean) =>
    `min-h-[40px] px-2.5 rounded border text-xs sm:text-sm font-bold transition-colors ${
      active
        ? 'bg-accent border-accent text-sisal'
        : 'bg-surface hover:bg-surface-hover border-line text-ink'
    }`;

  const legLabel = (val: number) => {
    if (val === 1) return t('setup.singleLeg');
    if (val === 2) return t('setup.bestOf3');
    return t('setup.bestOf5');
  };

  // Active League View (Side-by-side Schedule & Live Standings)
  if (!tournament && league) {
    const standings = getLeagueStandings(league);
    const completed = isLeagueCompleted(league);
    const podium = standings.slice(0, 3);

    return (
      <div className="flex-1 flex flex-col lg:justify-center w-full py-1 lg:py-2">
        <div className="terminal-panel rounded-xl p-4 sm:p-5 lg:p-6 lg:min-h-[540px] max-w-7xl mx-auto flex flex-col w-full gap-4">
          <ScreenHeader
            backLabel={t('common.menu')}
            onBack={onBack}
            title={
              <>
                {league.name} ·{' '}
                <span className="text-accent tabular-nums">
                  {league.config.mode} ({legLabel(league.config.legsToWin)})
                </span>
              </>
            }
            rightSlot={
              <button
                type="button"
                onClick={() => (completed ? handleResetLeague() : setConfirmLeagueReset(true))}
                className="px-3 py-1 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors whitespace-nowrap"
              >
                {t('league.newLeague')}
              </button>
            }
          />

          {completed && podium.length > 0 && (
            <div className="rounded-xl border-2 border-board-green bg-board-green/10 p-4 flex flex-col gap-3 animate-panel-enter">
              <p className="text-xs font-black uppercase tracking-[0.2em] text-board-green text-center">
                {t('league.podium')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-center tabular-nums">
                {podium.map((entry) => (
                  <div
                    key={entry.player.id}
                    className={`rounded-lg border p-3 ${
                      entry.rank === 1
                        ? 'bg-accent/15 border-accent'
                        : 'bg-panel border-line'
                    }`}
                  >
                    <p className="text-xs font-black uppercase text-ink-muted">#{entry.rank}</p>
                    <p className="text-lg font-black text-ink truncate mt-0.5">{entry.player.name}</p>
                    <p className="text-xs font-bold text-accent mt-0.5">
                      {entry.points} {t('league.points')} · {entry.legsWon}:{entry.legsLost}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left: Live Standings Table */}
            <div className="lg:col-span-7 terminal-surface rounded-lg p-4 flex flex-col gap-2 min-h-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted border-b border-line pb-1.5">
                {t('league.standings')}
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums border-collapse">
                  <thead>
                    <tr className="text-[11px] font-bold uppercase tracking-wider text-ink-muted border-b border-line">
                      <th className="py-2 px-1.5 text-left">{t('league.rank')}</th>
                      <th className="py-2 px-2 text-left">{t('league.player')}</th>
                      <th className="py-2 px-1.5 text-center">{t('league.played')}</th>
                      <th className="py-2 px-1.5 text-center">{t('league.wins')}</th>
                      <th className="py-2 px-1.5 text-center">{t('league.losses')}</th>
                      <th className="py-2 px-2 text-center">{t('league.legs')}</th>
                      <th className="py-2 px-1.5 text-center">{t('league.diff')}</th>
                      <th className="py-2 px-2 text-right">{t('league.points')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {standings.map((row) => (
                      <tr
                        key={row.player.id}
                        className={`border-b border-line/60 last:border-b-0 ${
                          row.rank === 1 && completed ? 'bg-board-green/10' : ''
                        }`}
                      >
                        <td className="py-2.5 px-1.5 font-black text-ink-muted">{row.rank}</td>
                        <td className="py-2.5 px-2 font-bold text-ink truncate max-w-[160px]">
                          {row.player.name}
                        </td>
                        <td className="py-2.5 px-1.5 text-center text-ink-muted">{row.played}</td>
                        <td className="py-2.5 px-1.5 text-center font-bold text-board-green">
                          {row.wins}
                        </td>
                        <td className="py-2.5 px-1.5 text-center text-ink-muted">{row.losses}</td>
                        <td className="py-2.5 px-2 text-center text-ink">
                          {row.legsWon}:{row.legsLost}
                        </td>
                        <td
                          className={`py-2.5 px-1.5 text-center font-bold ${
                            row.legDiff > 0
                              ? 'text-board-green'
                              : row.legDiff < 0
                                ? 'text-board-red'
                                : 'text-ink-muted'
                          }`}
                        >
                          {row.legDiff > 0 ? `+${row.legDiff}` : row.legDiff}
                        </td>
                        <td className="py-2.5 px-2 text-right font-black text-accent text-base">
                          {row.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right: Schedule */}
            <div className="lg:col-span-5 terminal-surface rounded-lg p-4 flex flex-col gap-2 min-h-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted border-b border-line pb-1.5">
                {t('league.schedule')}
              </p>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 max-h-[380px] pr-1">
                {league.matches.map((match) => {
                  const finished = match.winnerId !== null;
                  const p1Won = finished && match.winnerId === match.player1.id;
                  const p2Won = finished && match.winnerId === match.player2.id;
                  return (
                    <button
                      key={match.id}
                      type="button"
                      disabled={finished}
                      onClick={() => {
                        if (finished) return;
                        playSound('click', 'ui');
                        onStartLeagueMatch(match, league);
                      }}
                      className={`w-full rounded-md border px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                        finished
                          ? 'bg-panel/60 border-line opacity-80 cursor-default'
                          : 'bg-panel border-accent/60 hover:border-accent hover:bg-accent/10 cursor-pointer'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-0.5">
                          <span>{t('league.round', { n: match.roundNumber })}</span>
                          {match.isReturnLeg && (
                            <span className="text-accent">· {t('league.returnLeg')}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs sm:text-sm truncate">
                          <span className={p1Won ? 'font-black text-board-green' : 'font-bold text-ink'}>
                            {match.player1.name}
                          </span>
                          <span className="text-ink-muted text-[11px]">vs</span>
                          <span className={p2Won ? 'font-black text-board-green' : 'font-bold text-ink'}>
                            {match.player2.name}
                          </span>
                        </div>
                      </div>
                      {finished ? (
                        <span className="text-xs font-black tabular-nums text-board-green shrink-0">
                          {match.player1Legs}–{match.player2Legs}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-accent text-sisal text-[10px] font-black uppercase shrink-0">
                          {t('tournament.playMatch')} ▶
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {confirmLeagueReset && (
          <ConfirmationModal
            isOpen={true}
            title={t('league.resetConfirmTitle')}
            message={t('league.resetConfirmMessage')}
            onConfirm={handleResetLeague}
            onCancel={() => setConfirmLeagueReset(false)}
            confirmText={t('league.resetConfirmBtn')}
            cancelText={t('common.cancel')}
            confirmVariant="danger"
          />
        )}
      </div>
    );
  }

  // Setup View
  if (!tournament) {
    const availableProfiles = allPlayers.filter(
      (p) => !participants.some((tp) => tp.id === p.id)
    );
    const byeCount =
      setupFormat === 'knockout' && participants.length >= TOURNAMENT_MIN_PLAYERS
        ? getNextPowerOfTwo(participants.length) - participants.length
        : 0;

    return (
      <div className="flex-1 flex flex-col lg:justify-center w-full py-1 lg:py-2">
        <div className="terminal-panel rounded-xl p-4 sm:p-6 lg:p-7 lg:min-h-[540px] max-w-7xl mx-auto flex flex-col w-full gap-5">
          <ScreenHeader
            backLabel={t('common.menu')}
            onBack={onBack}
            title={setupFormat === 'league' ? t('league.title') : t('tournament.title')}
          />

          {/* Mode Toggle: K.O. Bracket vs Round-Robin League */}
          <div className="grid grid-cols-2 gap-2 max-w-md mx-auto w-full">
            <button
              type="button"
              onClick={() => setSetupFormat('knockout')}
              className={segBtn(setupFormat === 'knockout')}
            >
              {t('tournament.modeKnockout')}
            </button>
            <button
              type="button"
              onClick={() => {
                setSetupFormat('league');
                setParticipants((prev) => prev.slice(0, LEAGUE_MAX_PLAYERS));
              }}
              className={segBtn(setupFormat === 'league')}
            >
              {t('tournament.modeLeague')}
            </button>
          </div>

          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* Left: Name, Rules & Add Players */}
            <div className="lg:col-span-6 flex flex-col gap-4">
              <div className="terminal-surface rounded-lg p-4">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                  {t('tournament.nameLabel')}
                </label>
                <input
                  type="text"
                  maxLength={TOURNAMENT_NAME_MAX_LENGTH}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('tournament.namePlaceholder')}
                  className="w-full bg-canvas border border-line rounded-md px-3 py-2 text-sm font-bold text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-accent"
                />
              </div>

              <div className="terminal-surface rounded-lg p-4 flex flex-col gap-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('tournament.rules')}
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {TOURNAMENT_X01_OPTIONS.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`${segBtn(mode === m)} tabular-nums`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {TOURNAMENT_LEG_OPTIONS.map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setLegsToWin(l)}
                      className={segBtn(legsToWin === l)}
                    >
                      {legLabel(l)}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setOutMode('straight')}
                    className={segBtn(outMode === 'straight')}
                  >
                    Straight-Out
                  </button>
                  <button
                    type="button"
                    onClick={() => setOutMode('double')}
                    className={segBtn(outMode === 'double')}
                  >
                    Double-Out
                  </button>
                  <button
                    type="button"
                    onClick={() => setInMode('straight')}
                    className={segBtn(inMode === 'straight')}
                  >
                    Straight-In
                  </button>
                  <button
                    type="button"
                    onClick={() => setInMode('double')}
                    className={segBtn(inMode === 'double')}
                  >
                    Double-In
                  </button>
                </div>
                {setupFormat === 'league' && (
                  <div className="grid grid-cols-2 gap-1.5 pt-1 border-t border-line">
                    <button
                      type="button"
                      onClick={() => setDoubleRoundRobin(false)}
                      className={segBtn(!doubleRoundRobin)}
                    >
                      {t('league.singleRound')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDoubleRoundRobin(true)}
                      className={segBtn(doubleRoundRobin)}
                    >
                      {t('league.doubleRound')}
                    </button>
                  </div>
                )}
              </div>

              <form onSubmit={handleAddGuest} className="terminal-surface rounded-lg p-4 flex flex-col gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('tournament.addGuest')}
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={TOURNAMENT_PLAYER_NAME_MAX_LENGTH}
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder={t('tournament.guestPlaceholder')}
                    className="flex-1 bg-canvas border border-line rounded-md px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-accent"
                  />
                  <button
                    type="submit"
                    disabled={!sanitizeParticipantName(guestName) || participants.length >= maxAllowed}
                    className="px-4 rounded-md border border-accent bg-accent/15 hover:bg-accent/25 text-accent text-xs font-black uppercase tracking-wider transition-colors disabled:opacity-35"
                  >
                    +
                  </button>
                </div>
              </form>

              {availableProfiles.length > 0 && (
                <div className="terminal-surface rounded-lg p-4 flex-1 min-h-0 flex flex-col">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                    {t('tournament.availableProfiles')}
                  </p>
                  <div className="flex flex-wrap gap-1.5 overflow-y-auto max-h-32 pr-1">
                    {availableProfiles.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        disabled={participants.length >= maxAllowed}
                        onClick={() => handleAddProfile(p)}
                        className="px-3 py-1.5 rounded-md border border-line bg-panel hover:border-accent text-xs font-bold text-ink transition-colors disabled:opacity-35"
                      >
                        + {p.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right: Selected Participants & Create */}
            <div className="lg:col-span-6 terminal-surface rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-line pb-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted tabular-nums">
                  {setupFormat === 'league'
                    ? t('league.participants', { count: participants.length })
                    : t('tournament.participants', { count: participants.length })}
                </p>
                {byeCount > 0 && (
                  <span className="text-[11px] font-bold text-board-amber tabular-nums">
                    {t('tournament.byesHint', { count: byeCount })}
                  </span>
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 max-h-[340px] pr-1">
                {participants.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 bg-panel border border-line rounded-md px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-black tabular-nums text-ink-muted w-5">
                        {idx + 1}.
                      </span>
                      <span className="text-sm font-bold text-ink truncate">{p.name}</span>
                      {p.isGuest && (
                        <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted">
                          Guest
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveParticipant(p.id)}
                      className="text-xs font-bold uppercase text-board-red hover:underline shrink-0"
                    >
                      {t('common.remove')}
                    </button>
                  </div>
                ))}
              </div>

              {participants.length < minRequired && (
                <p className="text-xs font-semibold text-board-red">
                  {setupFormat === 'league' ? t('league.minPlayers') : t('tournament.minPlayers')}
                </p>
              )}

              <button
                type="button"
                disabled={participants.length < minRequired}
                onClick={handleCreateBracket}
                className="w-full mt-auto min-h-[54px] bg-board-green hover:bg-board-green-hover text-sisal font-black uppercase tracking-wider text-sm rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
              >
                {setupFormat === 'league' ? t('league.create') : t('tournament.drawAndStart')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Bracket View
  const champion = getTournamentChampion(tournament);

  return (
    <div className="flex-1 flex flex-col lg:justify-center w-full py-1 lg:py-2">
      <div className="terminal-panel rounded-xl p-4 sm:p-5 lg:p-6 lg:min-h-[540px] max-w-7xl mx-auto flex flex-col w-full gap-4">
        <ScreenHeader
          backLabel={t('common.menu')}
          onBack={onBack}
          title={
            <>
              {tournament.name} ·{' '}
              <span className="text-accent tabular-nums">
                {tournament.config.mode} ({legLabel(tournament.config.legsToWin)})
              </span>
            </>
          }
          rightSlot={
            <button
              type="button"
              onClick={() => (champion ? handleReset() : setConfirmReset(true))}
              className="px-3 py-1 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors whitespace-nowrap"
            >
              {t('tournament.newTournament')}
            </button>
          }
        />

        {champion && (
          <div className="rounded-xl border-2 border-board-green bg-board-green/15 px-5 py-3 flex items-center justify-between gap-4 animate-panel-enter">
            <div>
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-board-green">
                {t('tournament.champion')}
              </p>
              <p className="text-2xl sm:text-3xl font-black text-ink">{champion.name}</p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[42px] px-5 rounded-md bg-board-green hover:bg-board-green-hover text-sisal text-xs font-black uppercase tracking-wider transition-colors"
            >
              {t('tournament.newTournament')}
            </button>
          </div>
        )}

        {/* Responsive Bracket Columns */}
        <div className="flex-1 min-h-0 overflow-x-auto pb-1">
          <div
            className="grid gap-4 h-full min-w-[680px]"
            style={{
              gridTemplateColumns: `repeat(${tournament.rounds.length}, minmax(190px, 1fr))`,
            }}
          >
            {tournament.rounds.map((round) => {
              const labelKey = getRoundLabelKey(round.index, tournament.rounds.length);
              return (
                <div key={round.index} className="flex flex-col gap-2 min-h-0">
                  <p className="text-[11px] font-black uppercase tracking-widest text-accent text-center border-b border-line pb-1.5">
                    {t(labelKey)}
                  </p>
                  <div className="flex-1 flex flex-col justify-around gap-2.5">
                    {round.matches.map((match) => {
                      const status = getMatchStatus(match);
                      const isPlayable = status === 'ready';
                      const p1Won = match.winnerId !== null && match.player1?.id === match.winnerId;
                      const p2Won = match.winnerId !== null && match.player2?.id === match.winnerId;

                      return (
                        <button
                          key={match.id}
                          type="button"
                          disabled={!isPlayable}
                          onClick={() => {
                            if (!isPlayable) return;
                            playSound('click', 'ui');
                            onStartMatch(match, tournament);
                          }}
                          className={`w-full rounded-lg border text-left p-2.5 flex flex-col gap-1 transition-all ${
                            isPlayable
                              ? 'terminal-surface border-accent hover:bg-accent/15 cursor-pointer shadow-sm'
                              : status === 'bye'
                                ? 'bg-panel/40 border-line/60 opacity-60 cursor-default'
                                : 'bg-panel border-line cursor-default'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider mb-0.5">
                            <span
                              className={
                                isPlayable
                                  ? 'text-accent'
                                  : status === 'finished'
                                    ? 'text-board-green'
                                    : 'text-ink-muted'
                              }
                            >
                              {isPlayable
                                ? t('tournament.nextMatch')
                                : status === 'bye'
                                  ? t('tournament.bye')
                                  : match.scoreLabel ?? ''}
                            </span>
                            {isPlayable && (
                              <span className="px-1.5 py-0.5 rounded bg-accent text-sisal text-[9px] font-black">
                                {t('tournament.playMatch')} ▶
                              </span>
                            )}
                          </div>

                          <div
                            className={`flex items-center justify-between text-xs sm:text-sm px-1.5 py-0.5 rounded ${
                              p1Won ? 'bg-board-green/15 font-black text-board-green' : 'font-bold text-ink'
                            }`}
                          >
                            <span className="truncate">
                              {match.player1 ? match.player1.name : t('tournament.tbd')}
                            </span>
                            {p1Won && <span>✓</span>}
                          </div>

                          <div className="border-t border-line/60" />

                          <div
                            className={`flex items-center justify-between text-xs sm:text-sm px-1.5 py-0.5 rounded ${
                              p2Won ? 'bg-board-green/15 font-black text-board-green' : 'font-bold text-ink'
                            }`}
                          >
                            <span className="truncate">
                              {match.isBye
                                ? t('tournament.bye')
                                : match.player2
                                  ? match.player2.name
                                  : t('tournament.tbd')}
                            </span>
                            {p2Won && <span>✓</span>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {confirmReset && (
        <ConfirmationModal
          isOpen={true}
          title={t('tournament.resetConfirmTitle')}
          message={t('tournament.resetConfirmMessage')}
          onConfirm={handleReset}
          onCancel={() => setConfirmReset(false)}
          confirmText={t('tournament.resetConfirmBtn')}
          cancelText={t('common.cancel')}
          confirmVariant="danger"
        />
      )}
    </div>
  );
};

export default TournamentScreen;
