import React, { useMemo, useState } from 'react';
import { DoubleAttemptMap } from '../types';
import { computeDoubleBreakdown } from '../lib/dartboardStats';
import { useI18n } from '../hooks/useI18n';

interface DoubleBreakdownProps {
  doubleStats: DoubleAttemptMap;
}

type SortKey = 'field' | 'attempts' | 'hits' | 'rate';

const DoubleBreakdown: React.FC<DoubleBreakdownProps> = ({ doubleStats }) => {
  const { t } = useI18n();
  const [sortKey, setSortKey] = useState<SortKey>('attempts');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [onlyThrown, setOnlyThrown] = useState<boolean>(true);

  const breakdown = useMemo(() => computeDoubleBreakdown(doubleStats), [doubleStats]);

  const sortedRows = useMemo(() => {
    const dir = sortDir === 'asc' ? 1 : -1;
    const filtered = onlyThrown
      ? breakdown.rows.filter((r) => r.attempts > 0)
      : breakdown.rows;
    return [...filtered].sort((a, b) => {
      if (sortKey === 'field') return (a.value - b.value) * dir;
      if (sortKey === 'attempts') return (a.attempts - b.attempts) * dir || a.value - b.value;
      if (sortKey === 'hits') return (a.hits - b.hits) * dir || a.value - b.value;
      // rate (nulls always sorted last)
      if (a.rate === null && b.rate === null) return a.value - b.value;
      if (a.rate === null) return 1;
      if (b.rate === null) return -1;
      return (a.rate - b.rate) * dir || b.attempts - a.attempts;
    });
  }, [breakdown.rows, onlyThrown, sortKey, sortDir]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'field' ? 'asc' : 'desc');
    }
  };

  const sortArrow = (key: SortKey) =>
    sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  if (breakdown.totalAttempts === 0) {
    return (
      <div className="terminal-surface p-6 rounded-md text-center text-sm text-ink-muted">
        {t('stats.doublesEmpty')}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {/* Filter: Thrown Only / All Doubles */}
      <div className="flex justify-end">
        <div className="flex gap-1 p-0.5 terminal-surface rounded-md">
          <button
            type="button"
            onClick={() => setOnlyThrown(true)}
            className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-colors ${
              onlyThrown ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t('stats.doublesOnlyThrown')}
          </button>
          <button
            type="button"
            onClick={() => setOnlyThrown(false)}
            className={`px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-colors ${
              !onlyThrown ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {t('stats.doublesShowAll')}
          </button>
        </div>
      </div>

      {/* Highlights: Favorite & Practice Double */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="terminal-surface p-3 rounded-md flex items-center justify-between gap-2 border-l-4 border-l-board-green">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              {t('stats.doublesFavorite')}
            </p>
            <p className="text-lg font-black text-ink tabular-nums">
              {breakdown.favoriteDouble ? breakdown.favoriteDouble.key : '—'}
            </p>
          </div>
          {breakdown.favoriteDouble && (
            <div className="text-right tabular-nums">
              <p className="text-lg font-black text-board-green">
                {(breakdown.favoriteDouble.rate ?? 0).toFixed(1)}%
              </p>
              <p className="text-[11px] text-ink-muted">
                {breakdown.favoriteDouble.hits} / {breakdown.favoriteDouble.attempts}
              </p>
            </div>
          )}
        </div>

        <div className="terminal-surface p-3 rounded-md flex items-center justify-between gap-2 border-l-4 border-l-accent">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              {t('stats.doublesPractice')}
            </p>
            <p className="text-lg font-black text-ink tabular-nums">
              {breakdown.practiceDouble ? breakdown.practiceDouble.key : '—'}
            </p>
          </div>
          {breakdown.practiceDouble && (
            <div className="text-right tabular-nums">
              <p className="text-lg font-black text-accent">
                {breakdown.practiceDouble.misses} {t('stats.doublesMisses')}
              </p>
              <p className="text-[11px] text-ink-muted">
                {breakdown.practiceDouble.hits} / {breakdown.practiceDouble.attempts}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Sortable Table */}
      <div className="terminal-surface rounded-md overflow-hidden max-h-56 overflow-y-auto">
        <table className="w-full text-left border-collapse text-xs sm:text-sm tabular-nums">
          <thead className="sticky top-0 bg-panel border-b border-line text-[10px] font-bold uppercase tracking-wider text-ink-muted">
            <tr>
              <th className="py-2 px-3">
                <button
                  type="button"
                  onClick={() => handleSort('field')}
                  className="hover:text-ink transition-colors cursor-pointer"
                >
                  {t('stats.doublesField')}
                  {sortArrow('field')}
                </button>
              </th>
              <th className="py-2 px-2.5 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('attempts')}
                  className="hover:text-ink transition-colors cursor-pointer"
                >
                  {t('stats.doublesAttempts')}
                  {sortArrow('attempts')}
                </button>
              </th>
              <th className="py-2 px-2.5 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('hits')}
                  className="hover:text-ink transition-colors cursor-pointer"
                >
                  {t('stats.doublesHits')}
                  {sortArrow('hits')}
                </button>
              </th>
              <th className="py-2 px-3 text-right">
                <button
                  type="button"
                  onClick={() => handleSort('rate')}
                  className="hover:text-ink transition-colors cursor-pointer"
                >
                  {t('stats.doublesRate')}
                  {sortArrow('rate')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedRows.map((row) => {
              const isFavorite = breakdown.favoriteDouble?.key === row.key;
              const isPractice = breakdown.practiceDouble?.key === row.key;
              const pct = row.rate ?? 0;

              return (
                <tr
                  key={row.key}
                  className={`border-b border-line last:border-b-0 ${
                    isFavorite ? 'bg-board-green/10' : isPractice ? 'bg-accent/10' : ''
                  }`}
                >
                  <td className="py-2 px-3 font-black text-ink whitespace-nowrap">
                    {row.key}
                    {isFavorite && (
                      <span className="ml-2 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-board-green/20 border border-board-green text-board-green">
                        ★
                      </span>
                    )}
                    {isPractice && (
                      <span className="ml-2 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-accent/20 border border-accent text-accent">
                        !
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-2.5 text-right text-ink-muted">{row.attempts}</td>
                  <td className="py-2 px-2.5 text-right font-bold text-ink">{row.hits}</td>
                  <td className="py-2 px-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-16 sm:w-24 h-2 rounded-full bg-surface border border-line overflow-hidden hidden sm:block">
                        <div
                          className={`h-full transition-all ${
                            isFavorite ? 'bg-board-green' : 'bg-accent'
                          }`}
                          style={{ width: `${row.rate !== null ? Math.min(100, pct) : 0}%` }}
                        />
                      </div>
                      <span className="w-12 text-right font-bold text-ink">
                        {row.rate !== null ? `${pct.toFixed(0)}%` : '—'}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DoubleBreakdown;
