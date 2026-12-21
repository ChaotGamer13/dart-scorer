import React from 'react';
import CricketMark from './CricketMark';
import { CRICKET_TARGETS } from '../lib/constants';
import { useI18n } from '../hooks/useI18n';

interface CricketScoreboardColumn {
  id: number;
  name: string;
  marks: Record<number, number>;
}

interface CricketScoreboardProps {
  players: CricketScoreboardColumn[];
  currentPlayerId: number;
}

const CricketScoreboard: React.FC<CricketScoreboardProps> = ({ players, currentPlayerId }) => {
  const { t } = useI18n();
  return (
    <div className="terminal-panel rounded-lg overflow-hidden">
      <table className="w-full text-center border-collapse">
        <thead>
          <tr className="border-b border-line bg-surface">
            <th className="py-1.5 px-2 text-xs font-bold uppercase tracking-wider text-ink-muted">
              {t('stats.target')}
            </th>
            {players.map((player) => (
              <th
                key={player.id}
                className={`py-1.5 px-2 text-xs font-bold truncate max-w-[90px] border-l border-line ${
                  player.id === currentPlayerId ? 'text-accent bg-accent/10' : 'text-ink-muted'
                }`}
              >
                {player.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CRICKET_TARGETS.map((target) => {
            const allClosed = players.every((p) => (p.marks[target] ?? 0) >= 3);
            return (
              <tr
                key={target}
                className={`border-b border-line last:border-b-0 ${allClosed ? 'opacity-35' : ''}`}
              >
                <td className="py-1.5 px-2 font-black text-sm sm:text-base tabular-nums text-ink bg-surface/50">
                  {target === 25 ? 'BULL' : target}
                </td>
                {players.map((player) => (
                  <td
                    key={player.id}
                    className={`py-1.5 px-2 border-l border-line ${
                      player.id === currentPlayerId ? 'bg-accent/10' : ''
                    }`}
                  >
                    <CricketMark count={player.marks[target] ?? 0} />
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default CricketScoreboard;
