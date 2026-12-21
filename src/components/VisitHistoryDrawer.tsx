import React, { useState } from 'react';
import { Multiplier } from '../types';
import { CRICKET_TARGETS } from '../lib/constants';
import { CricketVisitHistoryEntry, X01VisitHistoryEntry } from '../lib/visitHistory';
import { useI18n } from '../hooks/useI18n';
import BaseModal from './ui/BaseModal';

interface X01HistoryProps {
  mode: 'x01';
  isOpen: boolean;
  onClose: () => void;
  entries: X01VisitHistoryEntry[];
  undoCount: number;
  redoCount: number;
  onRedo: () => void;
  onJump: (visitIndex: number) => void;
  onCorrect: (visitIndex: number, newScore: number, dartsUsed?: 1 | 2 | 3) => string | null;
}

interface CricketHistoryProps {
  mode: 'cricket';
  isOpen: boolean;
  onClose: () => void;
  entries: CricketVisitHistoryEntry[];
  undoCount: number;
  redoCount: number;
  onRedo: () => void;
  onJump: (visitIndex: number) => void;
  onCorrect: (
    visitIndex: number,
    newDarts: ReadonlyArray<{ value: number; multiplier: Multiplier }>
  ) => string | null;
}

type VisitHistoryDrawerProps = X01HistoryProps | CricketHistoryProps;

const VisitHistoryDrawer: React.FC<VisitHistoryDrawerProps> = (props) => {
  const { isOpen, onClose, undoCount, redoCount, onRedo } = props;
  const { t } = useI18n();
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editScoreRaw, setEditScoreRaw] = useState<string>('');
  const [editDartsUsed, setEditDartsUsed] = useState<1 | 2 | 3>(3);
  const [editCricketDarts, setEditCricketDarts] = useState<
    Array<{ value: number; multiplier: Multiplier }>
  >([]);
  const [editError, setEditError] = useState<string | null>(null);

  if (!isOpen) return null;

  const startX01Edit = (entry: X01VisitHistoryEntry) => {
    setEditingIndex(entry.visitIndex);
    setEditScoreRaw(String(entry.totalScore));
    setEditDartsUsed(entry.dartsUsed);
    setEditError(null);
  };

  const startCricketEdit = (entry: CricketVisitHistoryEntry) => {
    setEditingIndex(entry.visitIndex);
    const padded = [...entry.darts.map((d) => ({ value: d.value, multiplier: d.multiplier }))];
    while (padded.length < 3) {
      padded.push({ value: 0, multiplier: 'S' });
    }
    setEditCricketDarts(padded.slice(0, 3));
    setEditError(null);
  };

  const cancelEdit = () => {
    setEditingIndex(null);
    setEditError(null);
  };

  const submitX01Edit = (visitIndex: number) => {
    if (props.mode !== 'x01') return;
    const trimmed = editScoreRaw.trim();
    if (!/^\d+$/.test(trimmed)) {
      setEditError(t('history.invalidScore'));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed) || parsed < 0 || parsed > 180) {
      setEditError(t('history.invalidScore'));
      return;
    }
    const err = props.onCorrect(visitIndex, parsed, editDartsUsed);
    if (err) {
      setEditError(err);
      return;
    }
    setEditingIndex(null);
    setEditError(null);
  };

  const submitCricketEdit = (visitIndex: number) => {
    if (props.mode !== 'cricket') return;
    const err = props.onCorrect(visitIndex, editCricketDarts);
    if (err) {
      setEditError(err);
      return;
    }
    setEditingIndex(null);
    setEditError(null);
  };

  const entries = props.entries;

  return (
    <BaseModal
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={t('history.title')}
      panelClassName="max-w-xl max-h-[85vh] flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
        <h2 className="text-lg font-black text-ink truncate">{t('history.title')}</h2>
        <button
          type="button"
          onClick={onClose}
          className="h-8 w-8 rounded border border-line bg-surface hover:bg-surface-hover text-ink text-sm font-bold flex items-center justify-center shrink-0"
          aria-label={t('common.close')}
        >
          ✕
        </button>
      </div>

      {/* Undo / Redo Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 terminal-surface rounded-md px-3 py-2">
        <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
          <span className="px-2 py-0.5 rounded bg-panel border border-line text-ink">
            {t('history.undoSteps', { count: undoCount })}
          </span>
          <span
            className={`px-2 py-0.5 rounded border ${
              redoCount > 0
                ? 'bg-accent/15 border-accent text-accent'
                : 'bg-panel border-line text-ink-muted'
            }`}
          >
            {t('history.redoSteps', { count: redoCount })}
          </span>
        </div>
        {redoCount > 0 && (
          <button
            type="button"
            onClick={onRedo}
            className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded border border-accent bg-accent/15 text-accent hover:bg-accent/25 transition-colors"
          >
            {t('history.redoNext')}
          </button>
        )}
      </div>

      <p className="text-[11px] font-medium text-ink-muted">{t('history.ruleHint')}</p>

      {/* Visit List */}
      <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
        {entries.length === 0 ? (
          <div className="py-8 text-center text-sm text-ink-muted">{t('history.empty')}</div>
        ) : (
          [...entries].reverse().map((entry) => {
            const isEditing = editingIndex === entry.visitIndex;
            return (
              <div
                key={entry.visitIndex}
                className={`rounded-lg border p-2.5 flex flex-col gap-2 ${
                  entry.canEdit
                    ? 'bg-panel border-line-strong'
                    : 'bg-surface/50 border-line opacity-70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-black tabular-nums px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted shrink-0">
                      {t('history.round', { round: entry.roundNumber })}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink truncate">
                        {entry.playerName}
                        {entry.teamName && (
                          <span className="ml-1.5 text-[10px] font-bold uppercase text-accent">
                            ({entry.teamName})
                          </span>
                        )}
                      </p>
                      {props.mode === 'x01' ? (
                        <p className="text-xs text-ink-muted tabular-nums">
                          {(entry as X01VisitHistoryEntry).display.join(' · ')} →{' '}
                          <strong className="text-ink">
                            {(entry as X01VisitHistoryEntry).remainingAfter}
                          </strong>
                        </p>
                      ) : (
                        <p className="text-xs text-ink-muted tabular-nums">
                          {(entry as CricketVisitHistoryEntry).darts.map((d) => d.display).join(' · ')}{' '}
                          (+{(entry as CricketVisitHistoryEntry).totalMarksAdded}M) →{' '}
                          <strong className="text-ink">
                            {(entry as CricketVisitHistoryEntry).scoreAfter}
                          </strong>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {props.mode === 'x01' && (entry as X01VisitHistoryEntry).isBust && (
                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-board-red/15 border border-board-red text-board-red">
                        BUST
                      </span>
                    )}
                    {props.mode === 'x01' && (entry as X01VisitHistoryEntry).is180 && (
                      <span className="text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-board-green/15 border border-board-green text-board-green">
                        180
                      </span>
                    )}
                    {entry.canEdit ? (
                      <>
                        <button
                          type="button"
                          onClick={() => props.onJump(entry.visitIndex)}
                          className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded border border-line bg-surface hover:bg-surface-hover text-ink transition-colors"
                        >
                          {t('history.jump')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            props.mode === 'x01'
                              ? startX01Edit(entry as X01VisitHistoryEntry)
                              : startCricketEdit(entry as CricketVisitHistoryEntry)
                          }
                          className="text-[10px] font-bold uppercase tracking-wider px-2 py-1 rounded border border-accent bg-accent/15 text-accent hover:bg-accent/25 transition-colors"
                        >
                          {t('history.edit')}
                        </button>
                      </>
                    ) : (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded border border-line text-ink-muted">
                        {t('history.lockedBadge')}
                      </span>
                    )}
                  </div>
                </div>

                {isEditing && props.mode === 'x01' && (
                  <div className="border-t border-line pt-2 flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={180}
                      value={editScoreRaw}
                      onChange={(e) => setEditScoreRaw(e.target.value)}
                      className="w-20 bg-canvas border border-line-strong rounded px-2 py-1 text-sm font-black tabular-nums text-center text-ink"
                    />
                    <div className="flex gap-1">
                      {([1, 2, 3] as const).map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setEditDartsUsed(d)}
                          className={`px-2 py-1 rounded border text-[11px] font-bold ${
                            editDartsUsed === d
                              ? 'bg-accent border-accent text-sisal'
                              : 'bg-surface border-line text-ink'
                          }`}
                        >
                          {d}D
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => submitX01Edit(entry.visitIndex)}
                      className="ml-auto px-3 py-1 rounded bg-board-green text-sisal text-xs font-bold uppercase"
                    >
                      {t('history.save')}
                    </button>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="px-2.5 py-1 rounded border border-line bg-surface text-xs font-bold uppercase text-ink"
                    >
                      {t('history.cancel')}
                    </button>
                  </div>
                )}

                {isEditing && props.mode === 'cricket' && (
                  <div className="border-t border-line pt-2 flex flex-col gap-2">
                    <div className="grid grid-cols-3 gap-1.5">
                      {editCricketDarts.map((dart, dIdx) => (
                        <div key={dIdx} className="flex flex-col gap-1 bg-surface/60 border border-line rounded p-1.5">
                          <select
                            value={dart.value}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value);
                              setEditCricketDarts((prev) =>
                                prev.map((item, idx) =>
                                  idx === dIdx
                                    ? {
                                        value: nextVal,
                                        multiplier:
                                          nextVal === 0
                                            ? 'S'
                                            : nextVal === 25 && item.multiplier === 'T'
                                              ? 'D'
                                              : item.multiplier,
                                      }
                                    : item
                                )
                              );
                            }}
                            className="bg-canvas border border-line rounded px-1 py-0.5 text-xs font-bold text-ink"
                          >
                            <option value={0}>MISS</option>
                            {CRICKET_TARGETS.map((num) => (
                              <option key={num} value={num}>
                                {num === 25 ? 'BULL' : num}
                              </option>
                            ))}
                          </select>
                          {dart.value !== 0 && (
                            <div className="grid grid-cols-3 gap-0.5">
                              {(['S', 'D', 'T'] as const)
                                .filter((m) => !(dart.value === 25 && m === 'T'))
                                .map((m) => (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() =>
                                      setEditCricketDarts((prev) =>
                                        prev.map((item, idx) =>
                                          idx === dIdx ? { ...item, multiplier: m } : item
                                        )
                                      )
                                    }
                                    className={`text-[10px] font-black py-0.5 rounded border ${
                                      dart.multiplier === m
                                        ? 'bg-accent border-accent text-sisal'
                                        : 'bg-panel border-line text-ink'
                                    }`}
                                  >
                                    {m}
                                  </button>
                                ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => submitCricketEdit(entry.visitIndex)}
                        className="px-3 py-1 rounded bg-board-green text-sisal text-xs font-bold uppercase"
                      >
                        {t('history.save')}
                      </button>
                      <button
                        type="button"
                        onClick={cancelEdit}
                        className="px-2.5 py-1 rounded border border-line bg-surface text-xs font-bold uppercase text-ink"
                      >
                        {t('history.cancel')}
                      </button>
                    </div>
                  </div>
                )}

                {isEditing && editError && (
                  <p className="text-xs font-semibold text-board-red">{editError}</p>
                )}
              </div>
            );
          })
        )}
      </div>
    </BaseModal>
  );
};

export default VisitHistoryDrawer;
