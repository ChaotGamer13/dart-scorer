import React from 'react';
import { SpielerProfil } from '../types';
import AverageChart from '../components/AverageChart';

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

const StatisticsScreen: React.FC<StatisticsScreenProps> = ({ player, onBack }) => {
  const { statistiken } = player;
  const winRate =
    statistiken.gespielteSpiele > 0
      ? `${((statistiken.gewonneneSpiele / statistiken.gespielteSpiele) * 100).toFixed(1)}%`
      : '—';

  const checkoutRate =
    statistiken.checkoutVersuche > 0
      ? `${statistiken.checkoutQuote.toFixed(1)}%`
      : `${statistiken.checkoutQuote.toFixed(0)}%`;

  return (
    <div className="terminal-panel rounded-lg p-4 sm:p-6 max-w-5xl mx-auto flex flex-col w-full gap-5">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-semibold text-ink-muted hover:text-ink transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>Profile</span>
        </button>
        <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-ink">
          Statistik · <span className="text-accent">{player.name}</span>
        </h2>
        <div className="w-16" />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        <StatTile label="Spiele" value={statistiken.gespielteSpiele} />
        <StatTile label="Siege" value={statistiken.gewonneneSpiele} />
        <StatTile label="Siegquote" value={winRate} />
        <StatTile label="3-Dart Avg" value={statistiken.threeDartAverage.toFixed(2)} accent />
        <StatTile label="Checkout %" value={checkoutRate} />
        <StatTile label="180er" value={statistiken.anzahl180er} />
        <StatTile label="140+" value={statistiken.anzahl140Plus} />
        <StatTile label="100+" value={statistiken.anzahl100Plus} />
        <StatTile label="Best Visit" value={statistiken.highestScore} />
        <StatTile label="Best Checkout" value={statistiken.highestCheckout} />
      </div>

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
    </div>
  );
};

export default StatisticsScreen;
