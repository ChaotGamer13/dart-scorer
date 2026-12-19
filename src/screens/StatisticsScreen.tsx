import React, { useEffect, useMemo, useState } from 'react';
import { MatchRecord, SpielerProfil } from '../types';
import { getPlatformBridge } from '../platform';
import {
  StatsTimeRange,
  aggregatePlayerStatsFromMatches,
  computeHeadToHeadStats,
  filterMatchesByTimeRange,
} from '../lib/statsEngine';
import {
  aggregateDoubleStatsFromMatches,
  aggregateSegmentHitsFromMatches,
} from '../lib/dartboardStats';
import AverageChart from '../components/AverageChart';
import DartboardHeatmap from '../components/DartboardHeatmap';
import DoubleBreakdown from '../components/DoubleBreakdown';
import ScreenHeader from '../components/ui/ScreenHeader';
import MatchDetailModal from '../components/MatchDetailModal';
import { useI18n } from '../hooks/useI18n';

interface StatisticsScreenProps {
  player: SpielerProfil;
  allPlayers?: SpielerProfil[];
  onBack: () => void;
}

const StatTile: React.FC<{ label: string; value: string | number; accent?: boolean }> = ({
  label,
  value,
  accent = false,
}) => (
  <div className="terminal-surface p-3 rounded-md text-center">
    <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">{label}</p>
    <p
      className={`text-2xl sm:text-3xl font-black tabular-nums mt-0.5 ${
        accent ? 'text-accent' : 'text-ink'
      }`}
    >
      {value}
    </p>
  </div>
);

const H2HRow: React.FC<{
  label: string;
  valueA: number | null;
  valueB: number | null;
  format: (v: number) => string;
}> = ({ label, valueA, valueB, format }) => {
  const aWins = valueA !== null && valueB !== null && valueA > valueB;
  const bWins = valueA !== null && valueB !== null && valueB > valueA;

  return (
    <div className="grid grid-cols-3 items-center gap-2 px-3 py-2.5 border-b border-line last:border-b-0 text-xs sm:text-sm tabular-nums">
      <div
        className={`text-left font-bold ${
          aWins ? 'text-accent font-black' : 'text-ink'
        }`}
      >
        {valueA !== null ? format(valueA) : '—'}
      </div>
      <div className="text-center text-[10px] sm:text-xs font-bold uppercase tracking-wider text-ink-muted">
        {label}
      </div>
      <div
        className={`text-right font-bold ${
          bWins ? 'text-board-green font-black' : 'text-ink'
        }`}
      >
        {valueB !== null ? format(valueB) : '—'}
      </div>
    </div>
  );
};

const formatDate = (iso: string, locale: string): string => {
  try {
    return new Date(iso).toLocaleString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

const StatisticsScreen: React.FC<StatisticsScreenProps> = ({ player, allPlayers, onBack }) => {
  const { statistiken } = player;
  const { language, t } = useI18n();
  const dateLocale = language === 'de' ? 'de-DE' : 'en-US';
  const [allMatches, setAllMatches] = useState<MatchRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'h2h'>('overview');
  const [timeRange, setTimeRange] = useState<StatsTimeRange>('all');
  const [filter, setFilter] = useState<'all' | 'x01' | 'cricket'>('all');
  const [selectedMatch, setSelectedMatch] = useState<MatchRecord | null>(null);

  const playerList = useMemo(() => {
    const base = allPlayers && allPlayers.length > 0 ? allPlayers : [player];
    return base.some((p) => p.id === player.id) ? base : [player, ...base];
  }, [allPlayers, player]);

  const [playerAId, setPlayerAId] = useState<number>(player.id);
  const [playerBId, setPlayerBId] = useState<number>(() => {
    const other = playerList.find((p) => p.id !== player.id);
    return other ? other.id : player.id;
  });

  useEffect(() => {
    setPlayerAId(player.id);
    const other = playerList.find((p) => p.id !== player.id);
    setPlayerBId((prev) =>
      prev !== player.id && playerList.some((p) => p.id === prev)
        ? prev
        : other
          ? other.id
          : player.id
    );
  }, [player.id, playerList]);

  useEffect(() => {
    let cancelled = false;
    void getPlatformBridge()
      .loadMatches(100)
      .then((all) => {
        if (cancelled) return;
        setAllMatches(all);
      })
      .catch((err) => {
        console.error('Failed to load match history:', err);
      });
    return () => {
      cancelled = true;
    };
  }, [player.id]);

  const playerMatches = useMemo(
    () =>
      allMatches.filter((m) =>
        Array.isArray(m.summary?.participants) &&
        m.summary.participants.some((p) => p.id === player.id && !p.isBot)
      ),
    [allMatches, player.id]
  );

  const periodMatches = useMemo(
    () => filterMatchesByTimeRange(playerMatches, timeRange),
    [playerMatches, timeRange]
  );

  const filteredMatches = useMemo(() => {
    if (filter === 'all') return periodMatches;
    return periodMatches.filter((m) => m.mode === filter);
  }, [filter, periodMatches]);

  const periodStats = useMemo(
    () => aggregatePlayerStatsFromMatches(periodMatches, player.id),
    [periodMatches, player.id]
  );

  const periodSegmentHits = useMemo(
    () => aggregateSegmentHitsFromMatches(periodMatches, player.id),
    [periodMatches, player.id]
  );

  const periodDoubleStats = useMemo(
    () => aggregateDoubleStatsFromMatches(periodMatches, player.id),
    [periodMatches, player.id]
  );

  const isAllTime = timeRange === 'all';
  const displayedGames = isAllTime ? statistiken.gespielteSpiele : periodStats.gespielteSpiele;
  const displayedWins = isAllTime ? statistiken.gewonneneSpiele : periodStats.gewonneneSpiele;
  const displayedWinRate = isAllTime
    ? statistiken.gespielteSpiele > 0
      ? `${((statistiken.gewonneneSpiele / statistiken.gespielteSpiele) * 100).toFixed(1)}%`
      : '—'
    : periodStats.winRate !== null
      ? `${periodStats.winRate.toFixed(1)}%`
      : '—';
  const displayedThreeDartAvg = isAllTime
    ? statistiken.threeDartAverage.toFixed(2)
    : periodStats.threeDartAverage !== null
      ? periodStats.threeDartAverage.toFixed(2)
      : '—';
  const displayedFirst9 = isAllTime
    ? statistiken.first9Darts > 0
      ? statistiken.first9Average.toFixed(2)
      : '—'
    : periodStats.first9Average !== null
      ? periodStats.first9Average.toFixed(2)
      : '—';
  const displayedBestLeg = isAllTime
    ? statistiken.bestLegDarts !== null
      ? `${statistiken.bestLegDarts} D`
      : '—'
    : periodStats.bestLegDarts !== null
      ? `${periodStats.bestLegDarts} D`
      : '—';
  const displayedCheckoutRate = isAllTime
    ? statistiken.checkoutVersuche > 0
      ? `${statistiken.checkoutQuote.toFixed(1)}%`
      : `${statistiken.checkoutQuote.toFixed(0)}%`
    : periodStats.checkoutPercent !== null
      ? `${periodStats.checkoutPercent.toFixed(1)}%`
      : '—';
  const displayed180 = isAllTime ? statistiken.anzahl180er : periodStats.anzahl180er;
  const displayed140 = isAllTime ? statistiken.anzahl140Plus : '—';
  const displayed100 = isAllTime ? statistiken.anzahl100Plus : '—';
  const displayedBestVisit = isAllTime
    ? statistiken.highestScore
    : periodStats.highestScore !== null
      ? periodStats.highestScore
      : '—';
  const displayedBestCheckout = isAllTime
    ? statistiken.highestCheckout
    : periodStats.highestCheckout !== null
      ? periodStats.highestCheckout
      : '—';
  const displayedAvgHistory = isAllTime ? statistiken.averageHistory : periodStats.averageHistory;

  const displayedCricketGames = isAllTime ? statistiken.cricketSpiele : periodStats.cricketSpiele;
  const displayedCricketWins = isAllTime ? statistiken.cricketSiege : periodStats.cricketSiege;
  const displayedCricketWinRate = isAllTime
    ? statistiken.cricketSpiele > 0
      ? `${((statistiken.cricketSiege / statistiken.cricketSpiele) * 100).toFixed(0)}%`
      : '—'
    : periodStats.cricketWinRate !== null
      ? `${periodStats.cricketWinRate.toFixed(0)}%`
      : '—';
  const displayedCricketMpr = isAllTime
    ? statistiken.cricketTotalDarts > 0
      ? ((statistiken.cricketTotalMarks / statistiken.cricketTotalDarts) * 3).toFixed(2)
      : '0.00'
    : periodStats.cricketMpr !== null
      ? periodStats.cricketMpr.toFixed(2)
      : '0.00';
  const displayedCricketVariants = isAllTime
    ? `${statistiken.cricketStandardSpiele} / ${statistiken.cricketCutThroatSpiele}`
    : `${periodStats.cricketStandardSpiele} / ${periodStats.cricketCutThroatSpiele}`;

  const playerA = useMemo(
    () => playerList.find((p) => p.id === playerAId) ?? player,
    [playerList, playerAId, player]
  );
  const playerB = useMemo(
    () => playerList.find((p) => p.id === playerBId) ?? player,
    [playerList, playerBId, player]
  );

  const h2h = useMemo(
    () => computeHeadToHeadStats(allMatches, playerA.id, playerB.id),
    [allMatches, playerA.id, playerB.id]
  );

  const filterBtn = (active: boolean) =>
    `px-2.5 py-1 rounded text-[11px] font-bold uppercase tracking-wider transition-colors ${
      active ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
    }`;

  const timeRangeOptions: { id: StatsTimeRange; label: string }[] = [
    { id: 'today', label: t('stats.rangeToday') },
    { id: '30d', label: t('stats.range30d') },
    { id: 'year', label: t('stats.rangeYear') },
    { id: 'all', label: t('stats.rangeAll') },
  ];

  const isEmptyPeriod = !isAllTime && periodMatches.length === 0;

  const winBarTotal = h2h.playerA.wins + h2h.playerB.wins;
  const winBarAPct = winBarTotal > 0 ? (h2h.playerA.wins / winBarTotal) * 100 : 50;
  const winBarBPct = winBarTotal > 0 ? (h2h.playerB.wins / winBarTotal) * 100 : 50;
  const streakPlayerName =
    h2h.currentStreak.playerId === playerA.id
      ? playerA.name
      : h2h.currentStreak.playerId === playerB.id
        ? playerB.name
        : null;

  return (
    <div className="terminal-panel rounded-lg p-3 sm:p-5 max-w-[1600px] mx-auto flex flex-col w-full gap-3 lg:flex-1 lg:min-h-0">
      <ScreenHeader
        backLabel={t('common.profiles')}
        onBack={onBack}
        title={
          <>
            {t('stats.title')} · <span className="text-accent">{player.name}</span>
          </>
        }
        rightSlot={<div className="w-16" />}
      />

      {/* Section Tabs: Overview / Head-to-Head */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 p-1 terminal-surface rounded-md">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
              activeTab === 'overview' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t('stats.tabOverview')}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('h2h')}
            className={`px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
              activeTab === 'h2h' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t('stats.tabH2h')}
          </button>
        </div>

        {/* Time Range Filter Bar (Overview tab) */}
        {activeTab === 'overview' && (
          <div className="flex flex-wrap gap-1 p-1 terminal-surface rounded-md">
            {timeRangeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={filterBtn(timeRange === opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'overview' ? (
        isEmptyPeriod ? (
          <div className="terminal-surface p-10 rounded-md text-center">
            <p className="text-base font-black text-ink">{t('stats.rangeEmptyTitle')}</p>
            <p className="text-sm text-ink-muted mt-1">{t('stats.rangeEmptyDesc')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start lg:flex-1 lg:min-h-0 lg:overflow-y-auto">
            {/* Left Column: Key Metrics + Trend Chart + Match History */}
            <div className="lg:col-span-7 flex flex-col gap-3 min-w-0">
              {/* Overall & X01 Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                <StatTile label={t('profiles.games')} value={displayedGames} />
                <StatTile label={t('stats.wins')} value={displayedWins} />
                <StatTile label={t('stats.winRate')} value={displayedWinRate} />
                <StatTile label={t('stats.threeDartAvg')} value={displayedThreeDartAvg} accent />
                <StatTile label={t('stats.first9Avg')} value={displayedFirst9} />
                <StatTile label={t('stats.bestLeg')} value={displayedBestLeg} />
                <StatTile label={t('stats.checkoutPct')} value={displayedCheckoutRate} />
                <StatTile label="180s" value={displayed180} />
                <StatTile label="140+" value={displayed140} />
                <StatTile label="100+" value={displayed100} />
                <StatTile label={t('stats.bestVisit')} value={displayedBestVisit} />
                <StatTile label={t('stats.bestCheckout')} value={displayedBestCheckout} />
              </div>

              {/* Cricket Stats */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-1.5">
                  {t('stats.cricketTitle')}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <StatTile label={t('stats.matches')} value={displayedCricketGames} />
                  <StatTile label={t('stats.wins')} value={displayedCricketWins} />
                  <StatTile label={t('stats.winRate')} value={displayedCricketWinRate} />
                  <StatTile label="MPR" value={displayedCricketMpr} accent />
                  <StatTile label={t('stats.stdCutthroat')} value={displayedCricketVariants} />
                </div>
              </div>

              {/* Average History Chart */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-1.5">
                  {t('stats.avgHistoryTitle', { count: Math.min(20, displayedAvgHistory.length) })}
                </p>
                {displayedAvgHistory.length >= 2 ? (
                  <div className="terminal-surface p-2.5 rounded-md h-44">
                    <AverageChart data={displayedAvgHistory} />
                  </div>
                ) : (
                  <div className="terminal-surface p-6 rounded-md text-center text-sm text-ink-muted">
                    {t('stats.avgHistoryEmpty')}
                  </div>
                )}
              </div>

              {/* Match History */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    {t('stats.matchHistory', { count: filteredMatches.length })}
                  </p>
                  <div className="flex gap-1 p-0.5 terminal-surface rounded-md">
                    <button
                      type="button"
                      onClick={() => setFilter('all')}
                      className={filterBtn(filter === 'all')}
                    >
                      {t('common.all')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilter('x01')}
                      className={filterBtn(filter === 'x01')}
                    >
                      X01
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilter('cricket')}
                      className={filterBtn(filter === 'cricket')}
                    >
                      Cricket
                    </button>
                  </div>
                </div>

                {filteredMatches.length === 0 ? (
                  <div className="terminal-surface p-4 rounded-md text-center text-sm text-ink-muted">
                    {t('stats.matchHistoryEmpty')}
                  </div>
                ) : (
                  <div className="terminal-surface rounded-md overflow-hidden max-h-44 overflow-y-auto">
                    {filteredMatches.map((m, idx) => {
                      const won = m.winnerId === player.id;
                      const self = m.summary.participants.find((p) => p.id === player.id);
                      const opponents = m.summary.participants
                        .filter((p) => p.id !== player.id)
                        .map((p) => p.name)
                        .join(', ');

                      return (
                        <button
                          type="button"
                          key={m.id ?? `${m.playedAt}-${idx}`}
                          onClick={() => setSelectedMatch(m)}
                          className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 border-b border-line last:border-b-0 text-xs sm:text-sm hover:bg-surface-hover focus:outline-none focus:bg-surface-hover transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 border ${
                                won
                                  ? 'bg-board-green/15 border-board-green text-board-green'
                                  : 'bg-surface border-line text-ink-muted'
                              }`}
                            >
                              {won ? t('common.win') : t('common.loss')}
                            </span>
                            <div className="min-w-0">
                              <p className="font-bold text-ink truncate">
                                {m.mode === 'cricket'
                                  ? `Cricket · ${m.summary.variant}`
                                  : m.summary.variant}
                                {opponents ? ` vs. ${opponents}` : ` (${t('common.solo')})`}
                              </p>
                              <p className="text-[11px] text-ink-muted tabular-nums">
                                {formatDate(m.playedAt, dateLocale)}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3 text-xs tabular-nums text-ink-muted shrink-0">
                            {m.mode === 'x01' && self && (
                              <>
                                <span className="font-black text-ink">
                                  Ø {(self.average ?? 0).toFixed(1)}
                                </span>
                                <span>{self.legsWon ?? 0} Legs</span>
                                {(self.highestCheckout ?? 0) > 0 && (
                                  <span>CO {self.highestCheckout}</span>
                                )}
                              </>
                            )}
                            {m.mode === 'cricket' && self && (
                              <>
                                <span className="font-black text-ink">
                                  MPR {(self.mpr ?? 0).toFixed(2)}
                                </span>
                                <span>{self.score ?? 0} Pkt.</span>
                              </>
                            )}
                            <span className="text-ink-muted/60 text-xs">›</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Dartboard Heatmap + Double Breakdown */}
            <div className="lg:col-span-5 flex flex-col gap-3 min-w-0">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-1.5">
                  {t('stats.heatmapTitle')}
                </p>
                <DartboardHeatmap segmentHits={periodSegmentHits} compact={true} />
              </div>

              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-1.5">
                  {t('stats.doublesTitle')}
                </p>
                <DoubleBreakdown doubleStats={periodDoubleStats} />
              </div>
            </div>
          </div>
        )
      ) : (
        /* Head-to-Head (H2H) Tab */
        <div className="flex flex-col gap-4">
          {/* Player Selectors */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 terminal-surface p-3 rounded-md">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-accent">
                {t('stats.h2hPlayerA')}
              </span>
              <select
                value={playerA.id}
                onChange={(e) => setPlayerAId(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-md border border-line bg-canvas text-ink text-sm font-bold focus:outline-none focus:border-accent"
              >
                {playerList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-board-green">
                {t('stats.h2hPlayerB')}
              </span>
              <select
                value={playerB.id}
                onChange={(e) => setPlayerBId(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-md border border-line bg-canvas text-ink text-sm font-bold focus:outline-none focus:border-accent"
              >
                {playerList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {playerA.id === playerB.id ? (
            <div className="terminal-surface p-8 rounded-md text-center text-sm text-ink-muted">
              {t('stats.h2hSamePlayer')}
            </div>
          ) : h2h.totalMatches === 0 ? (
            <div className="terminal-surface p-8 rounded-md text-center text-sm text-ink-muted">
              {t('stats.h2hEmpty', { a: playerA.name, b: playerB.name })}
            </div>
          ) : (
            <>
              {/* Summary & Win Comparison Bar */}
              <div className="terminal-surface p-4 rounded-md flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                    {t('stats.h2hDuels', { count: h2h.totalMatches })}
                    {h2h.draws > 0 ? ` · ${t('stats.h2hOtherWinner', { count: h2h.draws })}` : ''}
                  </span>
                  <span className="text-xs font-bold text-ink-muted">
                    {t('stats.h2hStreak')}:{' '}
                    <span className="text-ink font-black">
                      {streakPlayerName && h2h.currentStreak.count > 0
                        ? t('stats.h2hStreakValue', {
                            name: streakPlayerName,
                            count: h2h.currentStreak.count,
                          })
                        : t('stats.h2hNoStreak')}
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-3 items-center gap-2 tabular-nums">
                  <div className="text-left">
                    <p className="text-sm font-black text-accent truncate">{playerA.name}</p>
                    <p className="text-2xl sm:text-3xl font-black text-ink">
                      {h2h.playerA.wins}{' '}
                      <span className="text-xs font-bold text-ink-muted">
                        ({(h2h.playerA.winRate ?? 0).toFixed(0)}%)
                      </span>
                    </p>
                  </div>
                  <div className="text-center text-xs font-black uppercase tracking-widest text-ink-muted">
                    VS
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-board-green truncate">{playerB.name}</p>
                    <p className="text-2xl sm:text-3xl font-black text-ink">
                      {h2h.playerB.wins}{' '}
                      <span className="text-xs font-bold text-ink-muted">
                        ({(h2h.playerB.winRate ?? 0).toFixed(0)}%)
                      </span>
                    </p>
                  </div>
                </div>

                <div className="w-full h-3 rounded-full overflow-hidden flex bg-surface border border-line">
                  <div
                    className="h-full bg-accent transition-all duration-300"
                    style={{ width: `${winBarTotal > 0 ? winBarAPct : 50}%` }}
                  />
                  <div
                    className="h-full bg-board-green transition-all duration-300"
                    style={{ width: `${winBarTotal > 0 ? winBarBPct : 50}%` }}
                  />
                </div>
              </div>

              {/* Direct Metrics Comparison */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
                  {t('stats.h2hComparison')}
                </p>
                <div className="terminal-surface rounded-md overflow-hidden">
                  <H2HRow
                    label={t('stats.h2hX01Avg')}
                    valueA={h2h.playerA.threeDartAverage}
                    valueB={h2h.playerB.threeDartAverage}
                    format={(v) => v.toFixed(2)}
                  />
                  <H2HRow
                    label={t('stats.h2hFirst9Avg')}
                    valueA={h2h.playerA.first9Average}
                    valueB={h2h.playerB.first9Average}
                    format={(v) => v.toFixed(2)}
                  />
                  <H2HRow
                    label={t('stats.h2hBestVisit')}
                    valueA={h2h.playerA.bestVisit}
                    valueB={h2h.playerB.bestVisit}
                    format={(v) => `${v}`}
                  />
                  <H2HRow
                    label={t('stats.h2hBestCheckout')}
                    valueA={h2h.playerA.bestCheckout}
                    valueB={h2h.playerB.bestCheckout}
                    format={(v) => `${v}`}
                  />
                  <H2HRow
                    label={t('stats.h2hCricketMpr')}
                    valueA={h2h.playerA.cricketMpr}
                    valueB={h2h.playerB.cricketMpr}
                    format={(v) => v.toFixed(2)}
                  />
                </div>
              </div>

              {/* Recent Shared Matches */}
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
                  {t('stats.h2hMatchesTitle', { count: h2h.matches.length })}
                </p>
                <div className="terminal-surface rounded-md overflow-hidden max-h-72 overflow-y-auto">
                  {h2h.matches.map((m, idx) => {
                    const pA = m.summary.participants.find((p) => p.id === playerA.id && !p.isBot);
                    const pB = m.summary.participants.find((p) => p.id === playerB.id && !p.isBot);
                    const winnerBadgeClass =
                      m.winnerId === playerA.id
                        ? 'bg-accent/15 border-accent text-accent'
                        : m.winnerId === playerB.id
                          ? 'bg-board-green/15 border-board-green text-board-green'
                          : 'bg-surface border-line text-ink-muted';

                    return (
                      <button
                        type="button"
                        key={m.id ?? `${m.playedAt}-${idx}`}
                        onClick={() => setSelectedMatch(m)}
                        className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 border-b border-line last:border-b-0 text-xs sm:text-sm hover:bg-surface-hover focus:outline-none focus:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 border ${winnerBadgeClass}`}
                          >
                            {m.summary.winnerName}
                          </span>
                          <div className="min-w-0">
                            <p className="font-bold text-ink truncate">
                              {m.mode === 'cricket'
                                ? `Cricket · ${m.summary.variant}`
                                : m.summary.variant}
                            </p>
                            <p className="text-[11px] text-ink-muted tabular-nums">
                              {formatDate(m.playedAt, dateLocale)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-xs tabular-nums text-ink-muted shrink-0">
                          {m.mode === 'x01' && (
                            <span className="font-bold text-ink">
                              Ø {(pA?.average ?? 0).toFixed(1)} : {(pB?.average ?? 0).toFixed(1)}
                            </span>
                          )}
                          {m.mode === 'cricket' && (
                            <span className="font-bold text-ink">
                              MPR {(pA?.mpr ?? 0).toFixed(2)} : {(pB?.mpr ?? 0).toFixed(2)}
                            </span>
                          )}
                          <span className="text-ink-muted/60 text-xs">›</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {selectedMatch && (
        <MatchDetailModal match={selectedMatch} onClose={() => setSelectedMatch(null)} />
      )}
    </div>
  );
};

export default StatisticsScreen;
