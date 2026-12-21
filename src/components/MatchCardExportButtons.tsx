import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MatchCardData, buildMatchCardFileName } from '../lib/matchCard';
import {
  MatchCardLabels,
  copyMatchCardToClipboard,
  renderMatchCardToCanvas,
  renderMatchCardToPngBlob,
} from '../lib/matchCardCanvas';
import { getPlatformBridge } from '../platform';
import { useI18n } from '../hooks/useI18n';

interface MatchCardExportButtonsProps {
  data: MatchCardData;
  compact?: boolean;
}

type FeedbackState = {
  kind: 'success' | 'error' | 'info';
  message: string;
} | null;

const MatchCardExportButtons: React.FC<MatchCardExportButtonsProps> = ({
  data,
  compact = false,
}) => {
  const { t } = useI18n();
  const [busyAction, setBusyAction] = useState<'save' | 'copy' | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState>(null);
  const timerRef = useRef<number | null>(null);

  const showFeedback = useCallback((next: NonNullable<FeedbackState>) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    setFeedback(next);
    timerRef.current = window.setTimeout(() => {
      setFeedback(null);
      timerRef.current = null;
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const labels = useMemo<MatchCardLabels>(
    () => ({
      winnerBadge: t('matchCard.winnerBadge'),
      brandSubtitle: t('matchCard.brandSubtitle'),
      legs: t('matchCard.legs'),
      sets: t('matchCard.sets'),
      statLabels: {
        avg: t('matchCard.avg'),
        first9: t('matchCard.first9'),
        co: t('matchCard.coPct'),
        '180': t('matchCard.count180'),
        bestCo: t('matchCard.bestCo'),
        mpr: t('matchCard.mpr'),
        marks: t('matchCard.marks'),
        score: t('matchCard.score'),
        darts: t('matchCard.darts'),
        hitRate: t('matchCard.hitRate'),
        lives: t('matchCard.lives'),
        target: t('matchCard.target'),
        legs: t('matchCard.legs'),
        sets: t('matchCard.sets'),
      },
    }),
    [t]
  );

  const handleSavePng = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('save');
    try {
      const canvas = renderMatchCardToCanvas(data, labels);
      const dataUrl = canvas.toDataURL('image/png');
      const fileName = buildMatchCardFileName(data.playedAtIso, data.modeLabel);
      const res = await getPlatformBridge().savePngImage(fileName, dataUrl);
      if (res.cancelled) {
        showFeedback({ kind: 'info', message: t('comp.exportCancelled') });
      } else if (res.ok) {
        showFeedback({
          kind: 'success',
          message: res.filePath
            ? t('comp.savedToPath', { path: res.filePath })
            : t('matchCard.savedToast'),
        });
      } else {
        showFeedback({ kind: 'error', message: res.error || t('matchCard.exportError') });
      }
    } catch (error) {
      console.error('Failed to render/save match card PNG', error);
      showFeedback({ kind: 'error', message: t('matchCard.exportError') });
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, data, labels, showFeedback, t]);

  const handleCopyImage = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('copy');
    try {
      const blob = await renderMatchCardToPngBlob(data, labels);
      const res = await copyMatchCardToClipboard(blob);
      if (res.ok) {
        showFeedback({ kind: 'success', message: t('matchCard.copiedToast') });
      } else if (res.reason === 'unsupported') {
        showFeedback({ kind: 'info', message: t('matchCard.copyUnsupported') });
      } else {
        showFeedback({ kind: 'error', message: t('matchCard.exportError') });
      }
    } catch (error) {
      console.error('Failed to render/copy match card PNG', error);
      showFeedback({ kind: 'error', message: t('matchCard.exportError') });
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, data, labels, showFeedback, t]);

  const btnHeight = compact ? 'min-h-[38px] px-3 text-xs' : 'min-h-[42px] px-3.5 text-xs sm:text-sm';

  return (
    <div className="flex flex-col gap-2">
      <div className={`flex flex-wrap gap-2 ${compact ? 'justify-start' : 'justify-center'}`}>
        <button
          type="button"
          onClick={handleSavePng}
          disabled={busyAction !== null}
          className={`${btnHeight} inline-flex items-center justify-center gap-1.5 rounded-md border border-accent/60 bg-accent/10 hover:bg-accent/20 text-ink font-bold uppercase tracking-wider transition-colors disabled:opacity-50`}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-4 w-4 text-accent shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4"
            />
          </svg>
          <span>{busyAction === 'save' ? t('matchCard.saving') : t('matchCard.savePng')}</span>
        </button>

        <button
          type="button"
          onClick={handleCopyImage}
          disabled={busyAction !== null}
          className={`${btnHeight} inline-flex items-center justify-center gap-1.5 rounded-md border border-line-strong bg-surface hover:bg-surface-hover text-ink font-bold uppercase tracking-wider transition-colors disabled:opacity-50`}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-4 w-4 text-ink-muted shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-4 12h6a2 2 0 002-2v-8a2 2 0 00-2-2h-6a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
          </svg>
          <span>{busyAction === 'copy' ? t('matchCard.saving') : t('matchCard.copyImage')}</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-md border px-3 py-1.5 text-xs font-semibold text-center animate-panel-enter ${
            feedback.kind === 'success'
              ? 'border-board-green/60 bg-board-green/15 text-ink'
              : feedback.kind === 'info'
                ? 'border-board-amber/60 bg-board-amber/15 text-ink'
                : 'border-board-red/60 bg-board-red/15 text-ink'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </div>
  );
};

export default MatchCardExportButtons;
