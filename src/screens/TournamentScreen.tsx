import React, { useEffect, useState } from 'react';
import { CricketVariant, InMode, OutMode, SpielerProfil } from '../types';
import { X01GameMode } from '../lib/constants';
import {
  TOURNAMENT_MAX_PLAYERS,
  TOURNAMENT_MIN_PLAYERS,
  TOURNAMENT_NAME_MAX_LENGTH,
  TOURNAMENT_PLAYER_NAME_MAX_LENGTH,
  TournamentDiscipline,
  TournamentMatch,
  TournamentParticipant,
  TournamentSeedingMode,
  TournamentState,
  createTournamentState,
  formatTournamentDistanceLabel,
  getMatchStatus,
  getNextPowerOfTwo,
  getRoundLabelKey,
  getTournamentMatchDistance,
  getTournamentPodium,
  sanitizeParticipantName,
  sortParticipantsByAverage,
} from '../lib/tournamentEngine';
import {
  LEAGUE_MAX_PLAYERS,
  LEAGUE_MIN_PLAYERS,
  LeagueMatch,
  LeagueState,
  createLeagueState,
  getLeagueStandings,
  getLeagueTotalRounds,
  isLeagueCompleted,
} from '../lib/leagueEngine';
import {
  buildLeagueScoreboardState,
  buildTournamentScoreboardState,
} from '../lib/scoreboard';
import {
  CompetitionRecord,
  getCompetitionMetadata,
} from '../lib/competitions';
import { getPlatformBridge } from '../platform';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';
import ScreenHeader from '../components/ui/ScreenHeader';
import ConfirmationModal from '../components/ConfirmationModal';
import ToggleSwitch from '../components/ui/ToggleSwitch';
import CompetitionExportButton from '../components/CompetitionExportButton';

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
const TOURNAMENT_LEG_WIN_OPTIONS = [1, 2, 3, 4, 5] as const;
const TOURNAMENT_SET_WIN_OPTIONS = [2, 3, 4, 5] as const;

function toParticipant(player: SpielerProfil): TournamentParticipant {
  return {
    id: player.id,
    name: player.name,
    ...(player.isBot ? { isBot: true } : {}),
    average: Number((player.statistiken?.threeDartAverage ?? 0).toFixed(1)),
  };
}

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

  // K.O. Tournament Pro Options
  const [discipline, setDiscipline] = useState<TournamentDiscipline>('x01');
  const [cricketVariant, setCricketVariant] = useState<CricketVariant>('standard');
  const [teamMode, setTeamMode] = useState<boolean>(false);
  const [mode, setMode] = useState<X01GameMode>(501);
  const [outMode, setOutMode] = useState<OutMode>('double');
  const [inMode, setInMode] = useState<InMode>('straight');

  // Distance (Legs Only or Sets & Legs)
  const [useSetPlay, setUseSetPlay] = useState<boolean>(false);
  const [legsToWin, setLegsToWin] = useState<number>(2);
  const [setsToWin, setSetsToWin] = useState<number>(2);

  // Custom Final / 3rd Place Distance
  const [useCustomFinalDistance, setUseCustomFinalDistance] = useState<boolean>(false);
  const [finalUseSetPlay, setFinalUseSetPlay] = useState<boolean>(false);
  const [finalLegsToWin, setFinalLegsToWin] = useState<number>(3);
  const [finalSetsToWin, setFinalSetsToWin] = useState<number>(2);

  // Seeding & 3rd Place
  const [seedingMode, setSeedingMode] = useState<TournamentSeedingMode>('shuffle');
  const [thirdPlaceMatch, setThirdPlaceMatch] = useState<boolean>(true);

  // Participants (1v1 players or 2v2 teams)
  const [participants, setParticipants] = useState<TournamentParticipant[]>(() =>
    allPlayers.slice(0, Math.min(allPlayers.length, 4)).map(toParticipant)
  );
  const [teamNameDraft, setTeamNameDraft] = useState<string>('');
  const [teamMember1Id, setTeamMember1Id] = useState<number | ''>(allPlayers[0]?.id ?? '');
  const [teamMember2Id, setTeamMember2Id] = useState<number | ''>(allPlayers[1]?.id ?? '');
  const [teamError, setTeamError] = useState<string | null>(null);

  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [confirmLeagueReset, setConfirmLeagueReset] = useState<boolean>(false);

  // Resume & Archive state (persisted via PlatformBridge)
  const [setupTab, setSetupTab] = useState<'new' | 'active' | 'archive'>('new');
  const [competitions, setCompetitions] = useState<CompetitionRecord[]>([]);
  const [archiveViewing, setArchiveViewing] = useState<CompetitionRecord | null>(null);
  const [compToDelete, setCompToDelete] = useState<CompetitionRecord | null>(null);

  const reloadCompetitions = async () => {
    const list = await getPlatformBridge().listCompetitions();
    setCompetitions(list);
  };

  useEffect(() => {
    if (!tournament && !league) {
      void reloadCompetitions();
    }
  }, [tournament, league]);

  // Sync live bracket or league table to TV Scoreboard window (Desktop)
  useEffect(() => {
    const bridge = getPlatformBridge();
    if (!bridge.supportsScoreboard || !bridge.emitGameState) return;
    if (archiveViewing) {
      if (archiveViewing.type === 'tournament') {
        void bridge.emitGameState(
          buildTournamentScoreboardState(archiveViewing.payload as TournamentState)
        );
      } else {
        void bridge.emitGameState(
          buildLeagueScoreboardState(archiveViewing.payload as LeagueState)
        );
      }
    } else if (tournament) {
      void bridge.emitGameState(buildTournamentScoreboardState(tournament));
    } else if (league) {
      void bridge.emitGameState(buildLeagueScoreboardState(league));
    } else {
      void bridge.emitGameState({ mode: 'idle' });
    }
  }, [archiveViewing, league, tournament]);

  const handleResumeCompetition = (record: CompetitionRecord) => {
    playSound('click', 'ui');
    setArchiveViewing(null);
    if (record.type === 'tournament') {
      onUpdateLeague(null);
      onUpdateTournament(record.payload as TournamentState);
    } else {
      onUpdateTournament(null);
      onUpdateLeague(record.payload as LeagueState);
    }
  };

  const handleConfirmDeleteCompetition = async () => {
    if (!compToDelete) return;
    playSound('click', 'ui');
    await getPlatformBridge().deleteCompetition(compToDelete.id);
    if (archiveViewing?.id === compToDelete.id) {
      setArchiveViewing(null);
    }
    setCompToDelete(null);
    await reloadCompetitions();
  };

  const formatShortDate = (iso: string): string => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  const maxAllowed = setupFormat === 'league' ? LEAGUE_MAX_PLAYERS : TOURNAMENT_MAX_PLAYERS;
  const minRequired = setupFormat === 'league' ? LEAGUE_MIN_PLAYERS : TOURNAMENT_MIN_PLAYERS;
  const isKoTeamMode = setupFormat === 'knockout' && teamMode;

  const handleToggleTeamMode = (nextTeamMode: boolean) => {
    if (nextTeamMode === teamMode) return;
    playSound('click', 'ui');
    setTeamMode(nextTeamMode);
    setTeamError(null);
    if (nextTeamMode) {
      setParticipants([]);
    } else {
      setParticipants(allPlayers.slice(0, Math.min(allPlayers.length, 4)).map(toParticipant));
    }
  };

  const handleAddProfile = (player: SpielerProfil) => {
    if (participants.length >= maxAllowed) return;
    if (participants.some((p) => p.id === player.id)) return;
    playSound('click', 'ui');
    setParticipants((prev) => [...prev, toParticipant(player)]);
  };

  const handleAddGuest = (e: React.FormEvent) => {
    e.preventDefault();
    if (participants.length >= maxAllowed) return;
    const clean = sanitizeParticipantName(guestName);
    if (!clean) return;
    playSound('click', 'ui');
    const guestId = -Math.floor(Date.now() + Math.random() * 1000);
    setParticipants((prev) => [...prev, { id: guestId, name: clean, isGuest: true, average: 0 }]);
    setGuestName('');
  };

  const handleAddTeam = (e: React.FormEvent) => {
    e.preventDefault();
    if (participants.length >= maxAllowed) return;
    if (teamMember1Id === '' || teamMember2Id === '' || teamMember1Id === teamMember2Id) {
      setTeamError(t('tournament.teamIncomplete'));
      return;
    }
    const m1 = allPlayers.find((p) => p.id === teamMember1Id);
    const m2 = allPlayers.find((p) => p.id === teamMember2Id);
    if (!m1 || !m2) {
      setTeamError(t('tournament.teamIncomplete'));
      return;
    }
    setTeamError(null);
    playSound('click', 'ui');
    const customName = sanitizeParticipantName(teamNameDraft);
    const teamName = customName || sanitizeParticipantName(`${m1.name} & ${m2.name}`);
    const avg1 = m1.statistiken?.threeDartAverage ?? 0;
    const avg2 = m2.statistiken?.threeDartAverage ?? 0;
    const teamAvg = Number(((avg1 + avg2) / 2).toFixed(1));
    const teamId = -Math.floor(Date.now() + Math.random() * 1000);

    setParticipants((prev) => [
      ...prev,
      {
        id: teamId,
        name: teamName,
        average: teamAvg,
        members: [
          { id: m1.id, name: m1.name, ...(m1.isBot ? { isBot: true } : {}) },
          { id: m2.id, name: m2.name, ...(m2.isBot ? { isBot: true } : {}) },
        ],
      },
    ]);
    setTeamNameDraft('');
  };

  const handleRemoveParticipant = (id: number) => {
    playSound('click', 'ui');
    setParticipants((prev) => prev.filter((p) => p.id !== id));
  };

  const handleMoveSeed = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= participants.length) return;
    playSound('click', 'ui');
    setParticipants((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleCreateBracket = () => {
    if (setupFormat === 'league') {
      if (participants.length < LEAGUE_MIN_PLAYERS || participants.length > LEAGUE_MAX_PLAYERS) {
        return;
      }
      const created = createLeagueState(name || t('league.title'), participants, {
        mode,
        discipline,
        cricketVariant,
        legsToWin,
        setsToWin: discipline === 'x01' && useSetPlay ? setsToWin : 1,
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
      discipline,
      cricketVariant,
      teamMode,
      legsToWin,
      setsToWin: useSetPlay ? setsToWin : 1,
      outMode,
      inMode,
      useCustomFinalDistance: discipline === 'x01' && useCustomFinalDistance,
      finalLegsToWin: useCustomFinalDistance ? finalLegsToWin : legsToWin,
      finalSetsToWin: useCustomFinalDistance && finalUseSetPlay ? finalSetsToWin : 1,
      seedingMode,
      thirdPlaceMatch,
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
    `min-h-[34px] px-2 rounded border text-[11px] sm:text-xs font-bold transition-colors whitespace-nowrap ${
      active
        ? 'bg-accent border-accent text-sisal'
        : 'bg-surface hover:bg-surface-hover border-line text-ink'
    }`;

  const legLabel = (val: number) => {
    if (val === 1) return 'Bo1';
    if (val === 2) return 'Bo3';
    if (val === 3) return 'Bo5';
    return `Bo${val * 2 - 1}`;
  };

  const formatHeaderSummary = (tState: TournamentState): string => {
    if (tState.config.discipline === 'cricket') {
      return `Cricket · ${tState.config.cricketVariant === 'cutthroat' ? 'Cut-Throat' : 'Standard'}`;
    }
    const dist = formatTournamentDistanceLabel(
      tState.config.legsToWin,
      tState.config.setsToWin ?? 1
    );
    return `${tState.config.mode} · ${dist}`;
  };

  const isArchiveMode = archiveViewing !== null;
  const displayedTournament = archiveViewing
    ? archiveViewing.type === 'tournament'
      ? (archiveViewing.payload as TournamentState)
      : null
    : tournament;
  const displayedLeague = archiveViewing
    ? archiveViewing.type === 'league'
      ? (archiveViewing.payload as LeagueState)
      : null
    : league;

  // Active or Archived League View
  if (!displayedTournament && displayedLeague) {
    const activeLeague = displayedLeague;
    const standings = getLeagueStandings(activeLeague);
    const completed = isLeagueCompleted(activeLeague);
    const podium = standings.slice(0, 3);
    const totalRounds = getLeagueTotalRounds(activeLeague);
    const useSets = Boolean(activeLeague.config.setsToWin && activeLeague.config.setsToWin > 1);
    const isCricket = activeLeague.config.discipline === 'cricket';
    const leagueHeaderSummary = isCricket
      ? `Cricket · ${activeLeague.config.cricketVariant === 'cutthroat' ? 'Cut-Throat' : 'Standard'}`
      : `${activeLeague.config.mode} · ${formatTournamentDistanceLabel(
          activeLeague.config.legsToWin,
          activeLeague.config.setsToWin ?? 1
        )}`;

    const rounds = Array.from({ length: totalRounds }, (_, idx) => {
      const roundNumber = idx + 1;
      const roundMatches = activeLeague.matches.filter((m) => m.roundNumber === roundNumber);
      const roundByes = (activeLeague.byes ?? []).filter((b) => b.roundNumber === roundNumber);
      const isReturnLeg = roundMatches[0]?.isReturnLeg ?? roundByes[0]?.isReturnLeg ?? false;
      return { roundNumber, isReturnLeg, matches: roundMatches, byes: roundByes };
    });

    return (
      <div className="flex-1 flex flex-col w-full py-1 min-h-0 overflow-hidden">
        <div className="terminal-panel rounded-xl p-3 sm:p-4 lg:p-5 max-w-7xl mx-auto flex flex-col w-full gap-3 flex-1 min-h-0 overflow-hidden">
          <ScreenHeader
            backLabel={isArchiveMode ? t('comp.backToArchive') : t('common.menu')}
            onBack={isArchiveMode ? () => setArchiveViewing(null) : onBack}
            title={
              <>
                {activeLeague.name} ·{' '}
                <span className="text-accent tabular-nums">{leagueHeaderSummary}</span>
                {isArchiveMode && (
                  <span className="ml-2 px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-bold uppercase text-ink-muted align-middle">
                    {t('comp.readOnly')}
                  </span>
                )}
              </>
            }
            rightSlot={
              <div className="flex items-center gap-1.5">
                <CompetitionExportButton league={activeLeague} />
                {!isArchiveMode && (
                  <button
                    type="button"
                    onClick={() => (completed ? handleResetLeague() : setConfirmLeagueReset(true))}
                    className="px-3 py-1 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors whitespace-nowrap"
                  >
                    {t('league.newLeague')}
                  </button>
                )}
              </div>
            }
          />

          {completed && podium.length > 0 && (
            <div className="flex-none rounded-xl border-2 border-board-green bg-board-green/10 p-2.5 flex flex-col gap-2 animate-panel-enter">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-board-green text-center">
                {t('league.podium')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center tabular-nums">
                {podium.map((entry) => (
                  <div
                    key={entry.player.id}
                    className={`rounded-lg border p-2 ${
                      entry.rank === 1 ? 'bg-board-amber/15 border-board-amber/60' : 'bg-panel border-line'
                    }`}
                  >
                    <p className="text-[10px] font-black uppercase text-ink-muted">#{entry.rank}</p>
                    <p className="text-base font-black text-ink truncate mt-0.5">{entry.player.name}</p>
                    <p className="text-xs font-bold text-accent mt-0.5">
                      {entry.points} {t('league.points')} · {entry.legsWon}:{entry.legsLost}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch overflow-hidden">
            <div className="lg:col-span-7 terminal-surface rounded-lg p-3 flex flex-col gap-2 min-h-0 overflow-hidden">
              <p className="flex-none text-[10px] font-bold uppercase tracking-wider text-ink-muted border-b border-line pb-1.5">
                {t('league.standings')}
              </p>
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto pr-1">
                <table className="w-full text-xs sm:text-sm tabular-nums border-collapse">
                  <thead className="sticky top-0 bg-surface z-10">
                    <tr className="text-[10px] font-bold uppercase tracking-wider text-ink-muted border-b border-line">
                      <th className="py-1.5 px-1 text-left">{t('league.rank')}</th>
                      <th className="py-1.5 px-1.5 text-left">{t('league.player')}</th>
                      <th className="py-1.5 px-1 text-center">{t('league.played')}</th>
                      <th className="py-1.5 px-1 text-center">{t('league.wins')}</th>
                      <th className="py-1.5 px-1 text-center">{t('league.losses')}</th>
                      {useSets && <th className="py-1.5 px-1 text-center">{t('league.sets')}</th>}
                      <th className="py-1.5 px-1.5 text-center">{t('league.legs')}</th>
                      <th className="py-1.5 px-1 text-center">{t('league.diff')}</th>
                      <th className="py-1.5 px-1.5 text-right">{t('league.points')}</th>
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
                        <td className="py-1.5 px-1 font-black text-ink-muted">{row.rank}</td>
                        <td className="py-1.5 px-1.5 font-bold text-ink truncate max-w-[160px]">
                          {row.player.name}
                          {row.average > 0 && (
                            <span className="ml-1.5 text-[10px] font-semibold text-ink-muted tabular-nums">
                              ({isCricket ? `${t('league.mpr')} ` : 'Ø '}
                              {row.average.toFixed(1)})
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-1 text-center text-ink-muted">{row.played}</td>
                        <td className="py-1.5 px-1 text-center font-bold text-board-green">
                          {row.wins}
                        </td>
                        <td className="py-1.5 px-1 text-center text-ink-muted">{row.losses}</td>
                        {useSets && (
                          <td className="py-1.5 px-1 text-center text-ink">
                            {row.setsWon}:{row.setsLost}
                          </td>
                        )}
                        <td className="py-1.5 px-1.5 text-center text-ink">
                          {row.legsWon}:{row.legsLost}
                        </td>
                        <td
                          className={`py-1.5 px-1 text-center font-bold ${
                            row.legDiff > 0
                              ? 'text-board-green'
                              : row.legDiff < 0
                                ? 'text-board-red'
                                : 'text-ink-muted'
                          }`}
                        >
                          {row.legDiff > 0 ? `+${row.legDiff}` : row.legDiff}
                        </td>
                        <td className="py-1.5 px-1.5 text-right font-black text-accent text-sm sm:text-base">
                          {row.points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 terminal-surface rounded-lg p-3 flex flex-col gap-2 min-h-0 overflow-hidden">
              <p className="flex-none text-[10px] font-bold uppercase tracking-wider text-ink-muted border-b border-line pb-1.5">
                {t('league.schedule')}
              </p>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2.5 pr-1">
                {rounds.map((r) => (
                  <div key={r.roundNumber} className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-accent px-1">
                      <span>{t('league.round', { n: r.roundNumber })}</span>
                      {activeLeague.config.doubleRoundRobin && (
                        <span className="text-ink-muted">
                          {r.isReturnLeg ? t('league.returnLeg') : t('league.firstLeg')}
                        </span>
                      )}
                    </div>

                    {r.matches.map((match) => {
                      const finished = match.winnerId !== null;
                      const p1Won = finished && match.winnerId === match.player1.id;
                      const p2Won = finished && match.winnerId === match.player2.id;
                      const scoreText = useSets
                        ? `${match.player1Sets ?? 0}–${match.player2Sets ?? 0} S (${match.player1Legs}:${match.player2Legs})`
                        : isCricket
                          ? '✓'
                          : `${match.player1Legs}–${match.player2Legs}`;

                      return (
                        <button
                          key={match.id}
                          type="button"
                          disabled={finished || isArchiveMode}
                          onClick={() => {
                            if (finished || isArchiveMode) return;
                            playSound('click', 'ui');
                            onStartLeagueMatch(match, activeLeague);
                          }}
                          className={`w-full rounded-md border px-2.5 py-1.5 flex items-center justify-between gap-2 text-left transition-colors ${
                            finished
                              ? 'bg-panel/60 border-line opacity-80 cursor-default'
                              : 'bg-panel border-accent/60 hover:border-accent hover:bg-accent/10 cursor-pointer'
                          }`}
                        >
                          <div className="min-w-0 flex-1 flex items-center gap-1.5 text-xs truncate">
                            <span className={p1Won ? 'font-black text-board-green truncate' : 'font-bold text-ink truncate'}>
                              {match.player1.name}
                            </span>
                            <span className="text-ink-muted text-[10px] shrink-0">vs</span>
                            <span className={p2Won ? 'font-black text-board-green truncate' : 'font-bold text-ink truncate'}>
                              {match.player2.name}
                            </span>
                          </div>
                          {finished ? (
                            <span className="text-[11px] font-black tabular-nums text-board-green shrink-0">
                              {scoreText}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-accent text-sisal text-[10px] font-black uppercase shrink-0">
                              {t('tournament.playMatch')} ▶
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {r.byes.map((bye) => (
                      <div
                        key={`bye-${r.roundNumber}-${bye.player.id}`}
                        className="rounded-md border border-dashed border-line bg-panel/40 px-2.5 py-1 flex items-center justify-between text-[11px] text-ink-muted"
                      >
                        <span className="font-semibold truncate">{bye.player.name}</span>
                        <span className="text-[10px] font-black uppercase tracking-wider text-board-amber shrink-0">
                          {t('league.bye')}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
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

  // Setup View (with New / Running / Archive tabs)
  if (!displayedTournament) {
    const activeCompetitions = competitions.filter((c) => c.status === 'active');
    const archivedCompetitions = competitions.filter((c) => c.status === 'completed');
    const availableProfiles = allPlayers.filter(
      (p) => !participants.some((tp) => tp.id === p.id)
    );
    const byeCount =
      setupFormat === 'knockout' && participants.length >= TOURNAMENT_MIN_PLAYERS
        ? getNextPowerOfTwo(participants.length) - participants.length
        : 0;
    const displayParticipants =
      setupFormat === 'knockout' && seedingMode === 'average'
        ? sortParticipantsByAverage(participants)
        : participants;

    const renderCompetitionList = (items: CompetitionRecord[], isArchive: boolean) => {
      if (items.length === 0) {
        return (
          <div className="flex-1 flex items-center justify-center terminal-surface rounded-lg p-8 text-sm font-semibold text-ink-muted">
            {isArchive ? t('comp.emptyArchive') : t('comp.emptyActive')}
          </div>
        );
      }

      return (
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-3 pr-1 content-start">
          {items.map((rec) => {
            const meta = getCompetitionMetadata(rec);
            const progressText = isArchive
              ? meta.winnerName
                ? `${t('comp.winner')}: ${meta.winnerName}`
                : ''
              : rec.type === 'league'
                ? t('comp.progressMatchday', {
                    current: meta.currentMatchday ?? 1,
                    total: meta.totalMatchdays ?? 1,
                  })
                : meta.currentRoundLabelKey
                  ? t(meta.currentRoundLabelKey)
                  : t('comp.progressFinal');

            return (
              <div
                key={rec.id}
                className="terminal-surface rounded-lg p-3.5 flex flex-col gap-2.5 border border-line"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded bg-accent/15 border border-accent/40 text-accent text-[9px] font-black uppercase tracking-wider">
                        {rec.type === 'tournament'
                          ? t('comp.typeTournament')
                          : t('comp.typeLeague')}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-surface border border-line text-[9px] font-bold uppercase text-ink-muted">
                        {meta.discipline === 'cricket' ? 'Cricket' : 'X01'}
                        {meta.teamMode ? ' · 2v2' : ''}
                      </span>
                    </div>
                    <p className="text-base font-black text-ink truncate mt-1">{rec.title}</p>
                    <p className="text-[11px] font-semibold text-ink-muted tabular-nums">
                      {t('comp.playersCount', { count: meta.participantCount })} ·{' '}
                      {t('comp.progressMatches', {
                        done: meta.completedMatches,
                        total: meta.totalMatches,
                      })}{' '}
                      · {formatShortDate(rec.updatedAt)}
                    </p>
                  </div>
                </div>

                {progressText && (
                  <div className="text-xs font-bold text-board-green bg-panel rounded px-2.5 py-1.5 border border-line/60 truncate">
                    {progressText}
                    {isArchive && meta.podiumNames[1] && (
                      <span className="text-ink-muted font-semibold ml-2">
                        2. {meta.podiumNames[1]}
                        {meta.podiumNames[2] ? ` · 3. ${meta.podiumNames[2]}` : ''}
                      </span>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 mt-auto">
                  {isArchive ? (
                    <button
                      type="button"
                      onClick={() => {
                        playSound('click', 'ui');
                        setArchiveViewing(rec);
                      }}
                      className="flex-1 min-h-[34px] rounded bg-accent hover:bg-accent/90 text-sisal text-xs font-black uppercase tracking-wider transition-colors"
                    >
                      {t('comp.view')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleResumeCompetition(rec)}
                      className="flex-1 min-h-[34px] rounded bg-board-green hover:bg-board-green-hover text-sisal text-xs font-black uppercase tracking-wider transition-colors"
                    >
                      {t('comp.resume')} ▶
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      playSound('click', 'ui');
                      setCompToDelete(rec);
                    }}
                    className="min-h-[34px] px-3 rounded border border-board-red/50 bg-board-red/10 hover:bg-board-red/20 text-board-red text-[11px] font-bold uppercase tracking-wider transition-colors"
                  >
                    {t('comp.deleteBtn')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      );
    };

    return (
      <div className="flex-1 flex flex-col w-full py-1 min-h-0 overflow-hidden">
        <div className="terminal-panel rounded-xl p-3 sm:p-4 lg:p-5 max-w-7xl mx-auto flex flex-col w-full gap-3 flex-1 min-h-0 overflow-hidden">
          <div className="flex-none flex flex-col gap-2">
            <ScreenHeader
              backLabel={t('common.menu')}
              onBack={onBack}
              title={setupFormat === 'league' ? t('league.title') : t('tournament.title')}
              rightSlot={
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  <button
                    type="button"
                    onClick={() => setSetupTab('new')}
                    className={segBtn(setupTab === 'new')}
                  >
                    {t('comp.tabNew')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetupTab('active')}
                    className={segBtn(setupTab === 'active')}
                  >
                    {t('comp.tabActive', { count: activeCompetitions.length })}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSetupTab('archive')}
                    className={segBtn(setupTab === 'archive')}
                  >
                    {t('comp.tabArchive', { count: archivedCompetitions.length })}
                  </button>
                </div>
              }
            />
            {setupTab === 'new' && (
              <div className="grid grid-cols-2 gap-1.5 max-w-sm">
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
                    setTeamMode(false);
                    setParticipants((prev) => prev.slice(0, LEAGUE_MAX_PLAYERS));
                  }}
                  className={segBtn(setupFormat === 'league')}
                >
                  {t('tournament.modeLeague')}
                </button>
              </div>
            )}
          </div>

          {setupTab === 'active' && renderCompetitionList(activeCompetitions, false)}
          {setupTab === 'archive' && renderCompetitionList(archivedCompetitions, true)}

          {setupTab === 'new' && (
            <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch overflow-hidden">
            {/* Left: Rules & Options */}
            <div className="lg:col-span-6 flex flex-col gap-2.5 min-h-0 overflow-y-auto pr-1">
              {/* Name & Format */}
              <div className="terminal-surface rounded-lg p-3 flex flex-col gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                    {t('tournament.nameLabel')}
                  </label>
                  <input
                    type="text"
                    maxLength={TOURNAMENT_NAME_MAX_LENGTH}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('tournament.namePlaceholder')}
                    className="w-full bg-canvas border border-line rounded-md px-2.5 py-1.5 text-sm font-bold text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-accent"
                  />
                </div>

                <div className={`grid ${setupFormat === 'knockout' ? 'grid-cols-2' : 'grid-cols-1'} gap-2.5`}>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                      {t('tournament.discipline')}
                    </p>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => setDiscipline('x01')}
                        className={segBtn(discipline === 'x01')}
                      >
                        {t('tournament.disciplineX01')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscipline('cricket')}
                        className={segBtn(discipline === 'cricket')}
                      >
                        {t('tournament.disciplineCricket')}
                      </button>
                    </div>
                  </div>
                  {setupFormat === 'knockout' && (
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                        {t('tournament.format')}
                      </p>
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleTeamMode(false)}
                          className={segBtn(!teamMode)}
                        >
                          {t('tournament.format1v1')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleTeamMode(true)}
                          className={segBtn(teamMode)}
                        >
                          {t('tournament.format2v2')}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Match Rules */}
              <div className="terminal-surface rounded-lg p-3 flex flex-col gap-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('tournament.rules')}
                </p>

                {discipline === 'cricket' ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCricketVariant('standard')}
                      className={segBtn(cricketVariant === 'standard')}
                    >
                      {t('common.standard')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCricketVariant('cutthroat')}
                      className={segBtn(cricketVariant === 'cutthroat')}
                    >
                      {t('common.cutthroat')}
                    </button>
                  </div>
                ) : (
                  <>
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

                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1">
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
                        onClick={() => setOutMode('master')}
                        className={segBtn(outMode === 'master')}
                      >
                        Master-Out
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

                    {/* Distance: Legs Only vs Sets & Legs */}
                    <div className="pt-2 border-t border-line flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                          {t('tournament.distance')}
                        </span>
                        <div className="grid grid-cols-2 gap-1">
                          <button
                            type="button"
                            onClick={() => setUseSetPlay(false)}
                            className={segBtn(!useSetPlay)}
                          >
                            {t('tournament.distanceLegs')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setUseSetPlay(true)}
                            className={segBtn(useSetPlay)}
                          >
                            {t('tournament.distanceSets')}
                          </button>
                        </div>
                      </div>

                      {useSetPlay ? (
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <p className="text-[10px] font-semibold text-ink-muted mb-1">
                              {t('tournament.setsToWin')}
                            </p>
                            <div className="grid grid-cols-4 gap-1">
                              {TOURNAMENT_SET_WIN_OPTIONS.map((s) => (
                                <button
                                  key={s}
                                  type="button"
                                  onClick={() => setSetsToWin(s)}
                                  className={`${segBtn(setsToWin === s)} tabular-nums`}
                                >
                                  {legLabel(s)}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <p className="text-[10px] font-semibold text-ink-muted mb-1">
                              {t('tournament.legsPerSet')}
                            </p>
                            <div className="grid grid-cols-5 gap-1">
                              {TOURNAMENT_LEG_WIN_OPTIONS.map((l) => (
                                <button
                                  key={l}
                                  type="button"
                                  onClick={() => setLegsToWin(l)}
                                  className={`${segBtn(legsToWin === l)} tabular-nums`}
                                >
                                  {legLabel(l)}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-5 gap-1">
                          {TOURNAMENT_LEG_WIN_OPTIONS.map((l) => (
                            <button
                              key={l}
                              type="button"
                              onClick={() => setLegsToWin(l)}
                              className={`${segBtn(legsToWin === l)} tabular-nums`}
                            >
                              {legLabel(l)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Custom Final / 3rd Place Distance */}
                    {setupFormat === 'knockout' && (
                      <div className="pt-2 border-t border-line flex flex-col gap-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-ink">
                              {t('tournament.customFinalDistance')}
                            </p>
                            <p className="text-[10px] text-ink-muted">
                              {t('tournament.customFinalDistanceDesc')}
                            </p>
                          </div>
                          <ToggleSwitch
                            checked={useCustomFinalDistance}
                            onChange={setUseCustomFinalDistance}
                            ariaLabel={t('tournament.customFinalDistance')}
                          />
                        </div>

                        {useCustomFinalDistance && (
                          <div className="rounded-md bg-panel border border-line p-2.5 flex flex-col gap-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-accent">
                                {t('tournament.finalDistance')}
                              </span>
                              <div className="grid grid-cols-2 gap-1">
                                <button
                                  type="button"
                                  onClick={() => setFinalUseSetPlay(false)}
                                  className={segBtn(!finalUseSetPlay)}
                                >
                                  {t('tournament.distanceLegs')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setFinalUseSetPlay(true)}
                                  className={segBtn(finalUseSetPlay)}
                                >
                                  {t('tournament.distanceSets')}
                                </button>
                              </div>
                            </div>
                            {finalUseSetPlay ? (
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <p className="text-[10px] font-semibold text-ink-muted mb-1">
                                    {t('tournament.setsToWin')}
                                  </p>
                                  <div className="grid grid-cols-4 gap-1">
                                    {TOURNAMENT_SET_WIN_OPTIONS.map((s) => (
                                      <button
                                        key={s}
                                        type="button"
                                        onClick={() => setFinalSetsToWin(s)}
                                        className={`${segBtn(finalSetsToWin === s)} tabular-nums`}
                                      >
                                        {legLabel(s)}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                <div>
                                  <p className="text-[10px] font-semibold text-ink-muted mb-1">
                                    {t('tournament.legsPerSet')}
                                  </p>
                                  <div className="grid grid-cols-5 gap-1">
                                    {TOURNAMENT_LEG_WIN_OPTIONS.map((l) => (
                                      <button
                                        key={l}
                                        type="button"
                                        onClick={() => setFinalLegsToWin(l)}
                                        className={`${segBtn(finalLegsToWin === l)} tabular-nums`}
                                      >
                                        {legLabel(l)}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="grid grid-cols-5 gap-1">
                                {TOURNAMENT_LEG_WIN_OPTIONS.map((l) => (
                                  <button
                                    key={l}
                                    type="button"
                                    onClick={() => setFinalLegsToWin(l)}
                                    className={`${segBtn(finalLegsToWin === l)} tabular-nums`}
                                  >
                                    {legLabel(l)}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                {setupFormat === 'league' && (
                  <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-line">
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

              {/* Seeding & 3rd Place Match */}
              {setupFormat === 'knockout' && (
                <div className="terminal-surface rounded-lg p-3 flex flex-col gap-2.5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                      {t('tournament.seeding')}
                    </p>
                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() => setSeedingMode('shuffle')}
                        className={segBtn(seedingMode === 'shuffle')}
                      >
                        {t('tournament.seedShuffle')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSeedingMode('manual')}
                        className={segBtn(seedingMode === 'manual')}
                      >
                        {t('tournament.seedManual')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSeedingMode('average')}
                        className={segBtn(seedingMode === 'average')}
                      >
                        {t('tournament.seedAverage')}
                      </button>
                    </div>
                    {seedingMode === 'manual' && (
                      <p className="text-[10px] text-ink-muted mt-1">{t('tournament.seedHintManual')}</p>
                    )}
                    {seedingMode === 'average' && (
                      <p className="text-[10px] text-ink-muted mt-1">{t('tournament.seedHintAverage')}</p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-line flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-ink">
                      {t('tournament.thirdPlaceToggle')}
                    </span>
                    <ToggleSwitch
                      checked={thirdPlaceMatch}
                      onChange={setThirdPlaceMatch}
                      ariaLabel={t('tournament.thirdPlaceToggle')}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Right: Add Players/Teams & Selected List */}
            <div className="lg:col-span-6 flex flex-col gap-2.5 min-h-0 overflow-hidden">
              {isKoTeamMode ? (
                <form
                  onSubmit={handleAddTeam}
                  className="flex-none terminal-surface rounded-lg p-3 flex flex-col gap-2"
                >
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    {t('tournament.addTeam')}
                  </p>
                  <input
                    type="text"
                    maxLength={TOURNAMENT_PLAYER_NAME_MAX_LENGTH}
                    value={teamNameDraft}
                    onChange={(e) => setTeamNameDraft(e.target.value)}
                    placeholder={t('tournament.teamNamePlaceholder')}
                    className="w-full bg-canvas border border-line rounded-md px-2.5 py-1.5 text-xs font-bold text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-accent"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <select
                      value={teamMember1Id}
                      onChange={(e) =>
                        setTeamMember1Id(e.target.value === '' ? '' : Number(e.target.value))
                      }
                      aria-label={t('tournament.teamMember1')}
                      className="bg-canvas border border-line rounded-md px-2 py-1.5 text-xs font-bold text-ink focus:outline-none focus:border-accent"
                    >
                      <option value="">{t('tournament.teamMember1')}</option>
                      {allPlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.isBot ? ` (${t('tournament.botTag')})` : ''}
                        </option>
                      ))}
                    </select>
                    <select
                      value={teamMember2Id}
                      onChange={(e) =>
                        setTeamMember2Id(e.target.value === '' ? '' : Number(e.target.value))
                      }
                      aria-label={t('tournament.teamMember2')}
                      className="bg-canvas border border-line rounded-md px-2 py-1.5 text-xs font-bold text-ink focus:outline-none focus:border-accent"
                    >
                      <option value="">{t('tournament.teamMember2')}</option>
                      {allPlayers.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                          {p.isBot ? ` (${t('tournament.botTag')})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  {teamError && <p className="text-[11px] font-semibold text-board-red">{teamError}</p>}
                  <button
                    type="submit"
                    disabled={participants.length >= maxAllowed}
                    className="min-h-[34px] rounded-md border border-accent bg-accent/15 hover:bg-accent/25 text-accent text-xs font-black uppercase tracking-wider transition-colors disabled:opacity-35"
                  >
                    + {t('tournament.addTeam')}
                  </button>
                </form>
              ) : (
                <>
                  <form
                    onSubmit={handleAddGuest}
                    className="flex-none terminal-surface rounded-lg p-3 flex flex-col gap-1.5"
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                      {t('tournament.addGuest')}
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={TOURNAMENT_PLAYER_NAME_MAX_LENGTH}
                        value={guestName}
                        onChange={(e) => setGuestName(e.target.value)}
                        placeholder={t('tournament.guestPlaceholder')}
                        className="flex-1 bg-canvas border border-line rounded-md px-2.5 py-1.5 text-xs text-ink placeholder:text-ink-muted/60 focus:outline-none focus:border-accent"
                      />
                      <button
                        type="submit"
                        disabled={!sanitizeParticipantName(guestName) || participants.length >= maxAllowed}
                        className="px-3.5 rounded-md border border-accent bg-accent/15 hover:bg-accent/25 text-accent text-xs font-black uppercase tracking-wider transition-colors disabled:opacity-35"
                      >
                        +
                      </button>
                    </div>
                  </form>

                  {availableProfiles.length > 0 && (
                    <div className="flex-none terminal-surface rounded-lg p-3 flex flex-col gap-1.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                        {t('tournament.availableProfiles')}
                      </p>
                      <div className="flex flex-wrap gap-1.5 overflow-y-auto max-h-20 pr-1">
                        {availableProfiles.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            disabled={participants.length >= maxAllowed}
                            onClick={() => handleAddProfile(p)}
                            className="px-2.5 py-1 rounded-md border border-line bg-panel hover:border-accent text-xs font-bold text-ink transition-colors disabled:opacity-35"
                          >
                            + {p.name}
                            {p.isBot && (
                              <span className="ml-1 text-[9px] font-black text-accent">
                                {t('tournament.botTag')}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* Selected Participants / Teams */}
              <div className="flex-1 min-h-0 terminal-surface rounded-lg p-3 flex flex-col gap-2 overflow-hidden">
                <div className="flex-none flex items-center justify-between border-b border-line pb-1.5 gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted tabular-nums">
                    {setupFormat === 'league'
                      ? t('league.participants', { count: participants.length })
                      : isKoTeamMode
                        ? t('tournament.teams', { count: participants.length })
                        : t('tournament.participants', { count: participants.length })}
                  </p>
                  {byeCount > 0 && (
                    <span className="text-[10px] font-bold text-board-amber tabular-nums">
                      {t('tournament.byesHint', { count: byeCount })}
                    </span>
                  )}
                  {setupFormat === 'league' &&
                    participants.length >= LEAGUE_MIN_PLAYERS &&
                    participants.length % 2 === 1 && (
                      <span className="text-[10px] font-bold text-board-amber">
                        {t('league.byeHint')}
                      </span>
                    )}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
                  {displayParticipants.map((p, idx) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 bg-panel border border-line rounded-md px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-black tabular-nums text-accent w-6 shrink-0">
                          {seedingMode !== 'shuffle' && setupFormat === 'knockout'
                            ? `#${idx + 1}`
                            : `${idx + 1}.`}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs sm:text-sm font-bold text-ink truncate">
                              {p.name}
                            </span>
                            {p.isBot && (
                              <span className="text-[9px] font-black uppercase px-1 py-0.5 rounded bg-accent/15 border border-accent/40 text-accent shrink-0">
                                {t('tournament.botTag')}
                              </span>
                            )}
                            {p.isGuest && (
                              <span className="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-surface border border-line text-ink-muted shrink-0">
                                {t('tournament.guestTag')}
                              </span>
                            )}
                          </div>
                          {p.members && (
                            <p className="text-[10px] text-ink-muted truncate">
                              {p.members[0].name} & {p.members[1].name}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {seedingMode === 'average' && setupFormat === 'knockout' && (
                          <span className="text-[10px] font-bold tabular-nums text-ink-muted">
                            Ø {(p.average ?? 0).toFixed(1)}
                          </span>
                        )}
                        {seedingMode === 'manual' && setupFormat === 'knockout' && (
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveSeed(idx, -1)}
                              aria-label={t('tournament.seedUp')}
                              className="w-6 h-6 rounded border border-line bg-surface hover:bg-surface-hover text-[10px] font-black text-ink disabled:opacity-30"
                            >
                              ▲
                            </button>
                            <button
                              type="button"
                              disabled={idx === participants.length - 1}
                              onClick={() => handleMoveSeed(idx, 1)}
                              aria-label={t('tournament.seedDown')}
                              className="w-6 h-6 rounded border border-line bg-surface hover:bg-surface-hover text-[10px] font-black text-ink disabled:opacity-30"
                            >
                              ▼
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveParticipant(p.id)}
                          className="text-[10px] font-bold uppercase text-board-red hover:underline ml-1"
                        >
                          {t('common.remove')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {participants.length < minRequired && (
                  <p className="flex-none text-[11px] font-semibold text-board-red">
                    {setupFormat === 'league'
                      ? t('league.minPlayers')
                      : isKoTeamMode
                        ? t('tournament.minTeams')
                        : t('tournament.minPlayers')}
                  </p>
                )}

                <button
                  type="button"
                  disabled={participants.length < minRequired}
                  onClick={handleCreateBracket}
                  className="flex-none w-full min-h-[44px] bg-board-green hover:bg-board-green-hover text-sisal font-black uppercase tracking-wider text-xs sm:text-sm rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
                >
                  {setupFormat === 'league'
                    ? t('league.create')
                    : seedingMode === 'shuffle'
                      ? t('tournament.drawAndStart')
                      : t('tournament.createAndStart')}
                </button>
              </div>
            </div>
            </div>
          )}
        </div>

        {compToDelete && (
          <ConfirmationModal
            isOpen={true}
            title={t('comp.deleteTitle')}
            message={t('comp.deleteMessage', { title: compToDelete.title })}
            onConfirm={() => void handleConfirmDeleteCompetition()}
            onCancel={() => setCompToDelete(null)}
            confirmText={t('comp.deleteBtn')}
            cancelText={t('common.cancel')}
            confirmVariant="danger"
          />
        )}
      </div>
    );
  }

  // Bracket View (Active or Archived Read-Only)
  const activeTournament = displayedTournament!;
  const podium = getTournamentPodium(activeTournament);
  const champion = podium.first;

  const renderMatchCard = (match: TournamentMatch, extraTitle?: string) => {
    const status = getMatchStatus(match);
    const isPlayable = status === 'ready' && !isArchiveMode;
    const p1Won = match.winnerId !== null && match.player1?.id === match.winnerId;
    const p2Won = match.winnerId !== null && match.player2?.id === match.winnerId;
    const showCustomDistBadge =
      activeTournament.config.discipline === 'x01' &&
      activeTournament.config.useCustomFinalDistance &&
      (match.isThirdPlace || match.roundIndex === activeTournament.rounds.length - 1);
    const dist = showCustomDistBadge ? getTournamentMatchDistance(activeTournament, match) : null;

    return (
      <button
        key={match.id}
        type="button"
        disabled={!isPlayable}
        onClick={() => {
          if (!isPlayable) return;
          playSound('click', 'ui');
          onStartMatch(match, activeTournament);
        }}
        className={`w-full rounded-lg border text-left p-2.5 flex flex-col gap-1 transition-all ${
          isPlayable
            ? 'terminal-surface border-accent hover:bg-accent/15 cursor-pointer shadow-sm'
            : status === 'bye'
              ? 'bg-panel/40 border-line/60 opacity-60 cursor-default'
              : 'bg-panel border-line cursor-default'
        }`}
      >
        <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider mb-0.5">
          <span
            className={
              isPlayable
                ? 'text-accent'
                : status === 'finished'
                  ? 'text-board-green'
                  : 'text-ink-muted'
            }
          >
            {extraTitle
              ? extraTitle
              : isPlayable
                ? t('tournament.nextMatch')
                : status === 'bye'
                  ? t('tournament.bye')
                  : match.scoreLabel ?? ''}
          </span>
          <div className="flex items-center gap-1 shrink-0">
            {dist && (
              <span className="px-1 py-0.5 rounded bg-surface border border-line text-[9px] text-ink-muted tabular-nums">
                {formatTournamentDistanceLabel(dist.legsToWin, dist.setsToWin)}
              </span>
            )}
            {isPlayable && (
              <span className="px-1.5 py-0.5 rounded bg-accent text-sisal text-[9px] font-black">
                {t('tournament.playMatch')} ▶
              </span>
            )}
          </div>
        </div>

        <div
          className={`flex items-center justify-between gap-1.5 text-xs sm:text-sm px-1.5 py-0.5 rounded ${
            p1Won ? 'bg-board-green/15 font-black text-board-green' : 'font-bold text-ink'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {match.player1?.seed ? (
              <span className="text-[9px] font-black px-1 py-0.5 rounded bg-surface border border-line text-ink-muted tabular-nums shrink-0">
                #{match.player1.seed}
              </span>
            ) : null}
            <span className="truncate">
              {match.player1 ? match.player1.name : t('tournament.tbd')}
            </span>
          </span>
          {p1Won && <span className="shrink-0">{match.scoreLabel ?? '✓'}</span>}
        </div>

        <div className="border-t border-line/60" />

        <div
          className={`flex items-center justify-between gap-1.5 text-xs sm:text-sm px-1.5 py-0.5 rounded ${
            p2Won ? 'bg-board-green/15 font-black text-board-green' : 'font-bold text-ink'
          }`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {!match.isBye && match.player2?.seed ? (
              <span className="text-[9px] font-black px-1 py-0.5 rounded bg-surface border border-line text-ink-muted tabular-nums shrink-0">
                #{match.player2.seed}
              </span>
            ) : null}
            <span className="truncate">
              {match.isBye
                ? t('tournament.bye')
                : match.player2
                  ? match.player2.name
                  : t('tournament.tbd')}
            </span>
          </span>
          {p2Won && <span className="shrink-0">{match.scoreLabel ?? '✓'}</span>}
        </div>
      </button>
    );
  };

  return (
    <div className="flex-1 flex flex-col w-full py-1 min-h-0 overflow-hidden">
      <div className="terminal-panel rounded-xl p-3 sm:p-4 lg:p-5 max-w-7xl mx-auto flex flex-col w-full gap-3 flex-1 min-h-0 overflow-hidden">
        <ScreenHeader
          backLabel={isArchiveMode ? t('comp.backToArchive') : t('common.menu')}
          onBack={isArchiveMode ? () => setArchiveViewing(null) : onBack}
          title={
            <>
              {activeTournament.name} ·{' '}
              <span className="text-accent tabular-nums">{formatHeaderSummary(activeTournament)}</span>
              {activeTournament.config.teamMode && (
                <span className="ml-2 px-1.5 py-0.5 rounded bg-accent/15 border border-accent text-accent text-[10px] font-black uppercase align-middle">
                  2v2
                </span>
              )}
              {isArchiveMode && (
                <span className="ml-2 px-1.5 py-0.5 rounded bg-surface border border-line text-[10px] font-bold uppercase text-ink-muted align-middle">
                  {t('comp.readOnly')}
                </span>
              )}
            </>
          }
          rightSlot={
            <div className="flex items-center gap-1.5">
              <CompetitionExportButton tournament={activeTournament} />
              {!isArchiveMode && (
                <button
                  type="button"
                  onClick={() => (champion ? handleReset() : setConfirmReset(true))}
                  className="px-3 py-1 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors whitespace-nowrap"
                >
                  {t('tournament.newTournament')}
                </button>
              )}
            </div>
          }
        />

        {/* Podium / Champion Banner */}
        {champion && (
          podium.second || podium.third ? (
            <div className="flex-none rounded-xl border-2 border-board-green bg-board-green/10 p-3 flex flex-col gap-2 animate-panel-enter">
              <p className="text-[10px] font-black uppercase tracking-[0.2em] text-board-green text-center">
                {t('tournament.podium')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center">
                <div className="rounded-lg border border-board-amber/60 bg-board-amber/15 p-2.5">
                  <p className="text-[10px] font-black uppercase text-board-amber">
                    {t('tournament.place1')}
                  </p>
                  <p className="text-lg font-black text-ink truncate mt-0.5">{podium.first?.name ?? '—'}</p>
                </div>
                <div className="rounded-lg border border-line bg-panel p-2.5">
                  <p className="text-[10px] font-black uppercase text-ink-muted">
                    {t('tournament.place2')}
                  </p>
                  <p className="text-lg font-black text-ink truncate mt-0.5">{podium.second?.name ?? '—'}</p>
                </div>
                <div className="rounded-lg border border-accent/50 bg-accent/10 p-2.5">
                  <p className="text-[10px] font-black uppercase text-accent">
                    {t('tournament.place3')}
                  </p>
                  <p className="text-lg font-black text-ink truncate mt-0.5">{podium.third?.name ?? '—'}</p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-none rounded-xl border-2 border-board-green bg-board-green/15 px-5 py-3 flex items-center justify-between gap-4 animate-panel-enter">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-board-green">
                  {t('tournament.champion')}
                </p>
                <p className="text-2xl sm:text-3xl font-black text-ink">{champion.name}</p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                className="min-h-[40px] px-4 rounded-md bg-board-green hover:bg-board-green-hover text-sisal text-xs font-black uppercase tracking-wider transition-colors"
              >
                {t('tournament.newTournament')}
              </button>
            </div>
          )
        )}

        {/* Responsive Bracket Columns */}
        <div className="flex-1 min-h-0 overflow-x-auto overflow-y-auto pb-1">
          <div
            className="grid gap-3.5 h-full min-w-[680px]"
            style={{
              gridTemplateColumns: `repeat(${activeTournament.rounds.length}, minmax(200px, 1fr))`,
            }}
          >
            {activeTournament.rounds.map((round) => {
              const labelKey = getRoundLabelKey(round.index, activeTournament.rounds.length);
              const isFinalCol = round.index === activeTournament.rounds.length - 1;
              return (
                <div key={round.index} className="flex flex-col gap-2 min-h-0">
                  <p className="text-[11px] font-black uppercase tracking-widest text-accent text-center border-b border-line pb-1.5">
                    {t(labelKey)}
                  </p>
                  <div className="flex-1 flex flex-col justify-around gap-2.5">
                    {round.matches.map((match) => renderMatchCard(match))}

                    {isFinalCol && activeTournament.thirdPlaceMatch && (
                      <div className="pt-2 border-t border-dashed border-line flex flex-col gap-1.5">
                        <p className="text-[10px] font-black uppercase tracking-widest text-ink-muted text-center">
                          {t('tournament.thirdPlace')}
                        </p>
                        {renderMatchCard(activeTournament.thirdPlaceMatch, t('tournament.thirdPlaceShort'))}
                      </div>
                    )}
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
