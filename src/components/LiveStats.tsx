import React from 'react';
import { X01PlayerState } from '../lib/x01Engine';
import { useI18n } from '../hooks/useI18n';

interface LiveStatsProps {
  currentPlayer: X01PlayerState;
  liveStats: {
    legAverage: number;
    matchAverage: number;
    dartsThrownThisLeg: number;
    remainingScore: number;
  };
}

const StatCell: React.FC<{ label: string; value: string | number; highlight?: boolean }> = ({
  label,
  value,
  highlight = false,
}) => (
  <div className="flex flex-col justify-between bg-surface border border-line rounded px-2.5 py-2">
    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">{label}</span>
    <span
      className={`text-lg font-black tabular-nums leading-tight mt-0.5 ${
        highlight ? 'text-accent' : 'text-ink'
      }`}
    >
      {value}
    </span>
  </div>
);

const LiveStats: React.FC<LiveStatsProps> = ({ currentPlayer, liveStats }) => {
  const { t } = useI18n();
  const checkoutPct =
    currentPlayer.checkoutAttempts > 0
      ? `${((currentPlayer.checkoutHits / currentPlayer.checkoutAttempts) * 100).toFixed(0)}%`
      : '—';

  return (
    <div className="terminal-panel rounded-lg p-3 w-full">
      <div className="flex items-center justify-between border-b border-line pb-1.5 mb-2.5">
        <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
          {t('stats.liveTitle')}
        </span>
        <span className="text-xs font-bold text-ink truncate max-w-[160px]">
          {currentPlayer.name}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <StatCell label={t('stats.legAvg')} value={liveStats.legAverage.toFixed(2)} highlight />
        <StatCell label={t('stats.matchAvg')} value={liveStats.matchAverage.toFixed(2)} />
        <StatCell label={t('stats.dartsLeg')} value={liveStats.dartsThrownThisLeg} />
        <StatCell label={t('stats.checkoutPct')} value={checkoutPct} />
        <div className="col-span-2 flex items-center justify-between bg-surface border border-line rounded px-2.5 py-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            100+ / 140+ / 180
          </span>
          <span className="text-sm font-black tabular-nums text-ink">
            {currentPlayer.count100Plus} / {currentPlayer.count140Plus} / {currentPlayer.count180}
          </span>
        </div>
      </div>
    </div>
  );
};

export default LiveStats;
