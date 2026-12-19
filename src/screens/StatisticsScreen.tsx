import React, { useEffect, useMemo, useState } from 'react';
import { MatchRecord, SpielerProfil } from '../types';
import { getPlatformBridge } from '../platform';
import AverageChart from '../components/AverageChart';
import ScreenHeader from '../components/ui/ScreenHeader';
import MatchDetailModal from '../components/MatchDetailModal';

interface StatisticsScreenProps {
  player: SpielerProfil;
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

const formatDate = (iso: string): string => {
  try {
    return new Date(iso).toLocaleString('de-DE', {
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

const StatisticsScreen: React.FC<StatisticsScreenProps> = ({ player, onBack }) => {
  const { statistiken } = player;
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [filter, setFilter] = useState<'all' | 'x01' | 'cricket'>('all');
  const [selectedMatch, setSelectedMatch] = useState<MatchRecord | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getPlatformBridge()
      .loadMatches(100)
      .then((all) => {
        if (cancelled) return;
        setMatches(
          all.filter((m) => m.summary?.participants?.some((p) => p.id === player.id && !p.isBot))
        );
      });
    return () => {
      cancelled = true;
    };
  }, [player.id]);

  const filteredMatches = useMemo(() => {
    if (filter === 'all') return matches;
    return matches.filter((m) => m.mode === filter);
  }, [filter, matches]);

  const winRate =
    statistiken.gespielteSpiele > 0
      ? `${((statistiken.gewonneneSpiele / statistiken.gespielteSpiele) * 100).toFixed(1)}%`
      : '—';

  const checkoutRate =
    statistiken.checkoutVersuche > 0
      ? `${statistiken.checkoutQuote.toFixed(1)}%`
      : `${statistiken.checkoutQuote.toFixed(0)}%`;

  const cricketMpr =
    statistiken.cricketTotalDarts > 0
      ? ((statistiken.cricketTotalMarks / statistiken.cricketTotalDarts) * 3).toFixed(2)
      : '0.00';

  const cricketWinRate =
    statistiken.cricketSpiele > 0
      ? `${((statistiken.cricketSiege / statistiken.cricketSpiele) * 100).toFixed(0)}%`
      : '—';

  const filterBtn = (active: boolean) =>
    `px-2.5 py-1 rounded text-[11px] font-bold uppercase tracking-wider transition-colors ${
      active ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
    }`;

  return (
    <div className="terminal-panel rounded-lg p-4 sm:p-6 max-w-5xl mx-auto flex flex-col w-full gap-5">
      <ScreenHeader
        backLabel="Profile"
        onBack={onBack}
        title={
          <>
            Statistik · <span className="text-accent">{player.name}</span>
          </>
        }
        rightSlot={<div className="w-16" />}
      />

      {/* Overall & X01 Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <StatTile label="Spiele" value={statistiken.gespielteSpiele} />
        <StatTile label="Siege" value={statistiken.gewonneneSpiele} />
        <StatTile label="Siegquote" value={winRate} />
        <StatTile label="3-Dart Avg" value={statistiken.threeDartAverage.toFixed(2)} accent />
        <StatTile
          label="First-9 Avg"
          value={statistiken.first9Darts > 0 ? statistiken.first9Average.toFixed(2) : '—'}
        />
        <StatTile
          label="Bestes Leg"
          value={statistiken.bestLegDarts !== null ? `${statistiken.bestLegDarts} D` : '—'}
        />
        <StatTile label="Checkout %" value={checkoutRate} />
        <StatTile label="180er" value={statistiken.anzahl180er} />
        <StatTile label="140+" value={statistiken.anzahl140Plus} />
        <StatTile label="100+" value={statistiken.anzahl100Plus} />
        <StatTile label="Best Visit" value={statistiken.highestScore} />
        <StatTile label="Best Checkout" value={statistiken.highestCheckout} />
      </div>

      {/* Cricket Stats */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
          Cricket-Statistiken
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <StatTile label="Matches" value={statistiken.cricketSpiele} />
          <StatTile label="Siege" value={statistiken.cricketSiege} />
          <StatTile label="Siegquote" value={cricketWinRate} />
          <StatTile label="MPR" value={cricketMpr} accent />
          <StatTile
            label="Std / Cut-Throat"
            value={`${statistiken.cricketStandardSpiele} / ${statistiken.cricketCutThroatSpiele}`}
          />
        </div>
      </div>

      {/* Average History Chart */}
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
          Average-Verlauf (letzte {Math.min(20, statistiken.averageHistory.length)} X01-Matches)
        </p>
        {statistiken.averageHistory.length >= 2 ? (
          <div className="terminal-surface p-3 rounded-md h-56">
            <AverageChart data={statistiken.averageHistory} />
          </div>
        ) : (
          <div className="terminal-surface p-8 rounded-md text-center text-sm text-ink-muted">
            Spiele mindestens 2 X01-Matches, um deinen Average-Verlauf zu sehen.
          </div>
        )}
      </div>

      {/* Match History */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-2">
          <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
            Match-Historie ({filteredMatches.length})
          </p>
          <div className="flex gap-1 p-0.5 terminal-surface rounded-md">
            <button type="button" onClick={() => setFilter('all')} className={filterBtn(filter === 'all')}>
              Alle
            </button>
            <button type="button" onClick={() => setFilter('x01')} className={filterBtn(filter === 'x01')}>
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
          <div className="terminal-surface p-6 rounded-md text-center text-sm text-ink-muted">
            Noch keine gespeicherten Matches in dieser Kategorie.
          </div>
        ) : (
          <div className="terminal-surface rounded-md overflow-hidden max-h-72 overflow-y-auto">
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
                  className="w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2.5 border-b border-line last:border-b-0 text-xs sm:text-sm hover:bg-surface-hover focus:outline-none focus:bg-surface-hover transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 border ${
                        won
                          ? 'bg-board-green/15 border-board-green text-board-green'
                          : 'bg-surface border-line text-ink-muted'
                      }`}
                    >
                      {won ? 'Sieg' : 'Niederlage'}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-ink truncate">
                        {m.mode === 'cricket' ? `Cricket · ${m.summary.variant}` : m.summary.variant}
                        {opponents ? ` vs. ${opponents}` : ' (Solo)'}
                      </p>
                      <p className="text-[11px] text-ink-muted tabular-nums">
                        {formatDate(m.playedAt)}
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
      {selectedMatch && (
        <MatchDetailModal match={selectedMatch} onClose={() => setSelectedMatch(null)} />
      )}
    </div>
  );
};

export default StatisticsScreen;
