import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { TournamentState } from '../lib/tournamentEngine';
import { LeagueState } from '../lib/leagueEngine';
import {
  buildLeagueCardData,
  buildTournamentCardData,
  sanitizePngFileName,
} from '../lib/competitionCard';
import {
  CompetitionCardLabels,
  canvasToPngBlob,
  renderLeagueCardToCanvas,
  renderTournamentCardToCanvas,
} from '../lib/competitionCardCanvas';
import { copyMatchCardToClipboard } from '../lib/matchCardCanvas';
import { getPlatformBridge } from '../platform';
import { useI18n } from '../hooks/useI18n';
import { useSettings } from '../hooks/useSettings';

interface CompetitionExportButtonProps {
  tournament?: TournamentState | null;
  league?: LeagueState | null;
}

type FeedbackState = {
  kind: 'success' | 'error' | 'info';
  message: string;
} | null;

const CompetitionExportButton: React.FC<CompetitionExportButtonProps> = ({
  tournament,
  league,
}) => {
  const { language, t } = useI18n();
  const { settings } = useSettings();
  const [busy, setBusy] = useState<'save' | 'copy' | null>(null);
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
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const labels = useMemo<CompetitionCardLabels>(
    () => ({
      statusLive: t('comp.statusLive'),
      statusFinal: t('comp.statusFinal'),
      roundLabels: {
        'tournament.roundOf16': t('tournament.roundOf16'),
        'tournament.quarterFinal': t('tournament.quarterFinal'),
        'tournament.semiFinal': t('tournament.semiFinal'),
        'tournament.final': t('tournament.final'),
        'tournament.thirdPlace': t('tournament.thirdPlace'),
      },
      thirdPlace: t('tournament.thirdPlace'),
      place1: t('tournament.place1'),
      place2: t('tournament.place2'),
      place3: t('tournament.place3'),
      firstLeg: t('league.firstLeg'),
      doubleRound: t('league.doubleRound'),
      rank: t('league.rank'),
      player: t('league.player'),
      played: t('league.played'),
      wins: t('league.wins'),
      losses: t('league.losses'),
      sets: t('league.sets'),
      legs: t('league.legs'),
      diff: t('league.diff'),
      points: t('league.points'),
      leader: t('comp.highlightLeader'),
      bestAvg: t('comp.highlightBestAvg'),
      bestMpr: t('comp.highlightBestMpr'),
      matches: t('comp.highlightMatches'),
    }),
    [t]
  );

  const renderCanvas = useCallback((): { canvas: HTMLCanvasElement; fileName: string } | null => {
    if (tournament) {
      const data = buildTournamentCardData(
        tournament,
        language,
        t('tournament.tbd'),
        t('tournament.bye')
      );
      const canvas = renderTournamentCardToCanvas(data, labels, settings.accentColor);
      const fileName = sanitizePngFileName(tournament.name, 'tournament', tournament.createdAt);
      return { canvas, fileName };
    }
    if (league) {
      const data = buildLeagueCardData(league, language);
      const canvas = renderLeagueCardToCanvas(data, labels, settings.accentColor);
      const fileName = sanitizePngFileName(league.name, 'league', league.createdAt);
      return { canvas, fileName };
    }
    return null;
  }, [labels, language, league, settings.accentColor, t, tournament]);

  const handleSave = useCallback(async () => {
    if (busy) return;
    setBusy('save');
    try {
      const rendered = renderCanvas();
      if (!rendered) return;
      const dataUrl = rendered.canvas.toDataURL('image/png');
      const res = await getPlatformBridge().savePngImage(rendered.fileName, dataUrl);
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
      console.error('Failed to export competition PNG', error);
      showFeedback({ kind: 'error', message: t('matchCard.exportError') });
    } finally {
      setBusy(null);
    }
  }, [busy, renderCanvas, showFeedback, t]);

  const handleCopy = useCallback(async () => {
    if (busy) return;
    setBusy('copy');
    try {
      const rendered = renderCanvas();
      if (!rendered) return;
      const blob = await canvasToPngBlob(rendered.canvas);
      const res = await copyMatchCardToClipboard(blob);
      if (res.ok) {
        showFeedback({ kind: 'success', message: t('matchCard.copiedToast') });
      } else if (res.reason === 'unsupported') {
        showFeedback({ kind: 'info', message: t('matchCard.copyUnsupported') });
      } else {
        showFeedback({ kind: 'error', message: t('matchCard.exportError') });
      }
    } catch (error) {
      console.error('Failed to copy competition PNG', error);
      showFeedback({ kind: 'error', message: t('matchCard.exportError') });
    } finally {
      setBusy(null);
    }
  }, [busy, renderCanvas, showFeedback, t]);

  return (
    <div className="relative flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => void handleSave()}
        disabled={busy !== null}
        className="px-2.5 py-1 rounded border border-accent/60 bg-accent/15 hover:bg-accent/25 text-[11px] font-bold uppercase tracking-wider text-ink transition-colors whitespace-nowrap disabled:opacity-50"
      >
        {busy === 'save' ? t('matchCard.saving') : t('comp.exportPng')}
      </button>
      <button
        type="button"
        onClick={() => void handleCopy()}
        disabled={busy !== null}
        title={t('matchCard.copyImage')}
        aria-label={t('matchCard.copyImage')}
        className="px-2 py-1 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold uppercase tracking-wider text-ink-muted hover:text-ink transition-colors disabled:opacity-50"
      >
        ⧉
      </button>
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-12 right-5 z-50 max-w-md rounded-lg border px-3.5 py-2 text-xs font-semibold shadow-lg animate-panel-enter ${
            feedback.kind === 'success'
              ? 'border-board-green/70 bg-panel text-ink'
              : feedback.kind === 'info'
                ? 'border-board-amber/70 bg-panel text-ink'
                : 'border-board-red/70 bg-panel text-ink'
          }`}
        >
          {feedback.message}
        </div>
      )}
    </div>
  );
};

export default CompetitionExportButton;
