import React, { useState } from 'react';
import { X01MatchPlayerSummary } from '../types';
import { MatchCardData } from '../lib/matchCard';
import { useI18n } from '../hooks/useI18n';
import BaseModal from './ui/BaseModal';
import MatchCardExportButtons from './MatchCardExportButtons';

interface WinnerModalProps {
  winnerName: string;
  winnerText?: string;
  summary?: X01MatchPlayerSummary[];
  matchCardData?: MatchCardData;
  showRotateStarterToggle?: boolean;
  onRematch?: (rotateStarter: boolean) => void;
  onClose: () => void;
}

const WinnerModal: React.FC<WinnerModalProps> = ({
  winnerName,
  winnerText,
  summary,
  matchCardData,
  showRotateStarterToggle = true,
  onRematch,
  onClose,
}) => {
  const [rotateStarter, setRotateStarter] = useState(true);
  const { t } = useI18n();
  const hasSets = Boolean(summary?.some((p) => (p.setsWon ?? 0) > 0));
  const sortedSummary = summary
    ? [...summary].sort((a, b) => {
        if (hasSets && (b.setsWon ?? 0) !== (a.setsWon ?? 0)) {
          return (b.setsWon ?? 0) - (a.setsWon ?? 0);
        }
        return b.legsWon - a.legsWon || b.matchAverage - a.matchAverage;
      })
    : null;

  return (
    <BaseModal
      isOpen={true}
      ariaLabel={`Gewinner: ${winnerName}`}
      closeOnEscape={false}
      backdropClassName="bg-black/80"
      panelClassName="border-2 border-board-green max-w-lg text-center"
    >
        <p className="text-xs font-bold text-board-green uppercase tracking-widest mb-1">
          {t('winner.eyebrow')}
        </p>
        <h2 className="text-3xl sm:text-4xl font-black text-ink mb-1">{winnerName}</h2>
        {winnerText && <p className="text-sm text-ink-muted mb-5 tabular-nums">{winnerText}</p>}

        {sortedSummary && sortedSummary.length > 0 && (
          <div className="mb-5 text-left terminal-surface rounded-md overflow-hidden">
            <div className="px-3 py-1.5 border-b border-line bg-panel text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              {t('winner.ranking')}
            </div>
            {sortedSummary.map((p, idx) => (
              <div
                key={p.id}
                className="flex items-center justify-between text-sm px-3 py-2 border-b border-line last:border-b-0 tabular-nums"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-black text-accent w-5">{idx + 1}.</span>
                  <span className="font-bold text-ink truncate">{p.name}</span>
                </div>
                <div className="flex items-center gap-3 text-xs sm:text-sm text-ink-muted shrink-0">
                  {hasSets && (
                    <span className="font-black text-accent">
                      {p.setsWon ?? 0} {(p.setsWon ?? 0) === 1 ? t('game.set') : t('game.sets')}
                    </span>
                  )}
                  <span className="font-black text-ink">
                    {p.legsWon} {p.legsWon === 1 ? t('game.leg') : t('game.legs')}
                  </span>
                  <span>Ø {p.matchAverage.toFixed(1)}</span>
                  {p.highestCheckout > 0 && <span>CO {p.highestCheckout}</span>}
                </div>
              </div>
            ))}
          </div>
        )}

        {matchCardData && (
          <div className="mb-4">
            <MatchCardExportButtons data={matchCardData} />
          </div>
        )}

        {onRematch && showRotateStarterToggle && (
          <label className="mb-3 flex items-center justify-center gap-2 text-xs font-semibold text-ink-muted cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rotateStarter}
              onChange={(e) => setRotateStarter(e.target.checked)}
              className="accent-accent w-4 h-4 cursor-pointer"
            />
            <span>{t('winner.rotateStarter')}</span>
          </label>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {onRematch && (
            <button
              type="button"
              onClick={() => onRematch(rotateStarter)}
              className="min-h-[48px] bg-surface hover:bg-surface-hover border border-line-strong text-ink font-bold uppercase tracking-wider text-sm rounded-md transition-colors"
            >
              {t('winner.rematch')}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[48px] bg-board-green hover:bg-board-green-hover border border-board-green text-sisal font-bold uppercase tracking-wider text-sm rounded-md transition-colors"
          >
            {t('winner.saveAndMenu')}
          </button>
        </div>
    </BaseModal>
  );
};

export default WinnerModal;
