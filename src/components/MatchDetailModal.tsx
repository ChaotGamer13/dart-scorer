import React, { useMemo, useState } from 'react';
import { MatchRecord } from '../types';
import { buildMatchCardFromRecord } from '../lib/matchCard';
import { useI18n } from '../hooks/useI18n';
import { useSettings } from '../hooks/useSettings';
import BaseModal from './ui/BaseModal';
import DartboardHeatmap from './DartboardHeatmap';
import DoubleBreakdown from './DoubleBreakdown';
import MatchCardExportButtons from './MatchCardExportButtons';

interface MatchDetailModalProps {
  match: MatchRecord;
  onClose: () => void;
}

const formatDateTime = (iso: string, locale: string): string => {
  try {
    return new Date(iso).toLocaleString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

const MatchDetailModal: React.FC<MatchDetailModalProps> = ({ match, onClose }) => {
  const { language, t } = useI18n();
  const { settings } = useSettings();
  const dateLocale = language === 'de' ? 'de-DE' : 'en-US';
  const matchCardData = useMemo(
    () => buildMatchCardFromRecord(match, settings.accentColor, language),
    [match, settings.accentColor, language]
  );
  const isX01 = match.mode === 'x01';
  const participants = [...(match.summary.participants ?? [])].sort((a, b) => {
    if (a.id === match.winnerId) return -1;
    if (b.id === match.winnerId) return 1;
    if (isX01) return (b.legsWon ?? 0) - (a.legsWon ?? 0) || (b.average ?? 0) - (a.average ?? 0);
    return (b.mpr ?? 0) - (a.mpr ?? 0);
  });

  const [tab, setTab] = useState<'stats' | 'heatmap'>('stats');
  const [selectedParticipantId, setSelectedParticipantId] = useState<number>(
    participants[0]?.id ?? 0
  );

  const hasHeatmapData = useMemo(
    () =>
      isX01 &&
      participants.some(
        (p) =>
          (p.segmentHits && Object.keys(p.segmentHits).length > 0) ||
          (p.doubleStats && Object.keys(p.doubleStats).length > 0)
      ),
    [isX01, participants]
  );

  const activeParticipant = useMemo(
    () => participants.find((p) => p.id === selectedParticipantId) ?? participants[0],
    [participants, selectedParticipantId]
  );

  return (
    <BaseModal
      isOpen={true}
      ariaLabel={`Match-Details: ${match.summary.variant}`}
      onClose={onClose}
      panelClassName="max-w-3xl max-h-[90vh] overflow-y-auto"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line pb-3 mb-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-accent">
            {t('stats.detailTitle')} · {isX01 ? 'X01' : 'Cricket'}
          </p>
          <h2 className="text-lg sm:text-xl font-black text-ink mt-0.5">
            {isX01 ? match.summary.variant : `Cricket · ${match.summary.variant}`}
          </h2>
          <p className="text-xs text-ink-muted tabular-nums mt-0.5">
            {formatDateTime(match.playedAt, dateLocale)} · {t('stats.detailWinner')}:{' '}
            <span className="font-bold text-board-green">{match.summary.winnerName}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="h-8 w-8 rounded border border-line bg-surface hover:bg-surface-hover text-ink-muted hover:text-ink flex items-center justify-center transition-colors shrink-0"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-4 w-4"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {isX01 && hasHeatmapData && (
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex gap-1 p-1 terminal-surface rounded-md">
            <button
              type="button"
              onClick={() => setTab('stats')}
              className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
                tab === 'stats' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t('stats.detailTabStats')}
            </button>
            <button
              type="button"
              onClick={() => setTab('heatmap')}
              className={`px-3 py-1 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
                tab === 'heatmap' ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {t('stats.detailTabHeatmap')}
            </button>
          </div>

          {tab === 'heatmap' && participants.length > 1 && (
            <select
              value={activeParticipant?.id ?? ''}
              onChange={(e) => setSelectedParticipantId(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-md border border-line bg-canvas text-ink text-xs font-bold focus:outline-none focus:border-accent"
            >
              {participants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {tab === 'heatmap' && isX01 ? (
        activeParticipant &&
        ((activeParticipant.segmentHits && Object.keys(activeParticipant.segmentHits).length > 0) ||
          (activeParticipant.doubleStats &&
            Object.keys(activeParticipant.doubleStats).length > 0)) ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
                {t('stats.heatmapTitle')} · {activeParticipant.name}
              </p>
              <DartboardHeatmap
                segmentHits={activeParticipant.segmentHits ?? {}}
                compact={true}
              />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-ink-muted mb-2">
                {t('stats.doublesTitle')}
              </p>
              <DoubleBreakdown doubleStats={activeParticipant.doubleStats ?? {}} />
            </div>
          </div>
        ) : (
          <div className="terminal-surface p-8 rounded-md text-center text-sm text-ink-muted">
            {t('stats.detailNoHeatmap')}
          </div>
        )
      ) : (
      <div className="overflow-x-auto terminal-surface rounded-md">
        <table className="w-full text-left border-collapse text-xs sm:text-sm tabular-nums">
          <thead>
            <tr className="border-b border-line bg-panel text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              <th className="py-2 px-3">{t('stats.player')}</th>
              {isX01 ? (
                <>
                  <th className="py-2 px-2.5 text-right">{t('game.legs')}</th>
                  <th className="py-2 px-2.5 text-right">{t('stats.threeDartAvg')}</th>
                  <th className="py-2 px-2.5 text-right">{t('stats.first9Avg')}</th>
                  <th className="py-2 px-2.5 text-right">{t('profiles.coPct')}</th>
                  <th className="py-2 px-2.5 text-right">{t('stats.bestVisit')}</th>
                  <th className="py-2 px-2.5 text-right">Best CO</th>
                  <th className="py-2 px-2.5 text-right">{t('stats.bestLeg')}</th>
                </>
              ) : (
                <>
                  <th className="py-2 px-2.5 text-right">{t('stats.points')}</th>
                  <th className="py-2 px-2.5 text-right">MPR</th>
                  <th className="py-2 px-2.5 text-right">{t('stats.marks')}</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {participants.map((p) => {
              const isWinner = p.id === match.winnerId;
              return (
                <tr
                  key={p.id}
                  className={`border-b border-line last:border-b-0 ${
                    isWinner ? 'bg-board-green/10' : ''
                  }`}
                >
                  <td className="py-2.5 px-3 font-bold text-ink whitespace-nowrap">
                    {p.name}
                    {isWinner && (
                      <span className="ml-2 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-board-green/20 border border-board-green text-board-green">
                        {t('common.win')}
                      </span>
                    )}
                  </td>
                  {isX01 ? (
                    <>
                      <td className="py-2.5 px-2.5 text-right font-black text-ink">
                        {p.legsWon ?? '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-bold text-accent">
                        {p.average !== undefined ? p.average.toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-ink">
                        {p.first9Average !== undefined ? p.first9Average.toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-ink-muted">
                        {p.checkoutPercent !== undefined ? `${p.checkoutPercent.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-ink-muted">
                        {p.bestVisit !== undefined ? p.bestVisit : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-ink-muted">
                        {p.highestCheckout && p.highestCheckout > 0 ? p.highestCheckout : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-ink-muted">
                        {p.bestLegDarts !== undefined ? `${p.bestLegDarts}D` : '—'}
                      </td>
                    </>
                  ) : (
                    <>
                      <td className="py-2.5 px-2.5 text-right font-black text-ink">
                        {p.score ?? '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-bold text-accent">
                        {p.mpr !== undefined ? p.mpr.toFixed(2) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right text-ink-muted">
                        {p.totalMarks ?? '—'}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}

      <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <MatchCardExportButtons data={matchCardData} compact={true} />
        <button
          type="button"
          onClick={onClose}
          className="min-h-[42px] px-5 rounded-md border border-line bg-surface hover:bg-surface-hover text-sm font-bold text-ink transition-colors shrink-0"
        >
          {t('common.close')}
        </button>
      </div>
    </BaseModal>
  );
};

export default MatchDetailModal;
