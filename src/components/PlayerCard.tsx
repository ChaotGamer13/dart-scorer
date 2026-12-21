import React from 'react';
import { SpielerProfil } from '../types';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';
import { getPlayerCardAccent, getPlayerInitials } from '../lib/playerProfileMeta';
import PlayerAvatar from './ui/PlayerAvatar';

interface PlayerCardProps {
  player: SpielerProfil;
  colorIndex?: number;
  onEdit: (player: SpielerProfil) => void;
  onDelete: (id: number) => void;
  onViewStats: (player: SpielerProfil) => void;
}

const KpiBox: React.FC<{ label: string; value: string | number; accentColor?: string }> = ({
  label,
  value,
  accentColor,
}) => (
  <div className="bg-panel border border-line-strong/70 rounded-xl px-2.5 py-3 text-center flex flex-col justify-center gap-0.5 min-w-0">
    <p className="text-[10px] font-extrabold text-ink-muted uppercase tracking-wider truncate">
      {label}
    </p>
    <p
      className="font-black text-[clamp(1.15rem,0.9vw+0.7rem,1.5rem)] tabular-nums leading-tight"
      style={accentColor ? { color: accentColor } : undefined}
    >
      {value}
    </p>
  </div>
);

const StatsIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);

const EditIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
  </svg>
);

const TrashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
  </svg>
);

const PlayerCard: React.FC<PlayerCardProps> = ({
  player,
  colorIndex,
  onEdit,
  onDelete,
  onViewStats,
}) => {
  const { playSound } = useSettings();
  const { t } = useI18n();
  const accentColor = getPlayerCardAccent(player, colorIndex);
  const initials = getPlayerInitials(player.name);

  const createClickHandler = (action: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    playSound('click', 'ui');
    action();
  };

  return (
    <article
      className="terminal-panel rounded-2xl overflow-hidden flex flex-col cursor-pointer transition-all duration-150 hover:border-line-strong hover:-translate-y-0.5 group"
      style={{
        boxShadow: '0 2px 10px rgba(0, 0, 0, 0.16)',
      }}
      onClick={() => onViewStats(player)}
    >
      {/* Colored top accent bar */}
      <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: accentColor }} aria-hidden="true" />

      {/* Zone 1: Tinted Header with Avatar/Initials Ring, Name & Match/Win Pill */}
      <div
        className="px-4 pt-4 pb-3 flex items-center justify-between gap-3 min-w-0"
        style={{
          background: `linear-gradient(135deg, ${accentColor}1f 0%, transparent 72%)`,
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {player.avatarIcon ? (
            <PlayerAvatar
              icon={player.avatarIcon}
              color={accentColor}
              size="lg"
              className="!rounded-full ring-2"
            />
          ) : (
            <span
              className="h-11 w-11 rounded-full shrink-0 flex items-center justify-center font-black text-sm tracking-tight select-none"
              style={{
                backgroundColor: `${accentColor}26`,
                border: `2px solid ${accentColor}`,
                color: accentColor,
                boxShadow: `0 0 0 3px ${accentColor}22`,
              }}
              aria-hidden="true"
            >
              {initials}
            </span>
          )}
          <div className="min-w-0">
            <h3 className="text-lg xl:text-xl font-black text-ink truncate leading-tight">
              {player.name}
            </h3>
            {player.nickname && (
              <p className="text-xs font-semibold text-ink-muted truncate italic mt-0.5">
                &ldquo;{player.nickname}&rdquo;
              </p>
            )}
          </div>
        </div>

        <span
          className="text-[11px] font-black uppercase tracking-wider shrink-0 tabular-nums px-2.5 py-1 rounded-full border whitespace-nowrap"
          style={{
            backgroundColor: `${accentColor}1a`,
            borderColor: `${accentColor}66`,
            color: accentColor,
          }}
        >
          {player.statistiken.gespielteSpiele} · {player.statistiken.gewonneneSpiele}
          {t('profiles.winsShort')}
        </span>
      </div>

      {/* Zone 2: Core KPI Grid (3 high-contrast stat boxes) */}
      <div className="px-4 py-3 grid grid-cols-3 gap-2.5 flex-1 items-center">
        <KpiBox
          label={t('profiles.kpiAvg')}
          value={player.statistiken.threeDartAverage.toFixed(1)}
          accentColor={accentColor}
        />
        <KpiBox
          label={t('profiles.kpiCheckout')}
          value={`${player.statistiken.checkoutQuote.toFixed(0)}%`}
        />
        <KpiBox label={t('profiles.kpi180s')} value={player.statistiken.anzahl180er} />
      </div>

      {/* Zone 3: Footer Actions */}
      <div className="px-4 py-3 border-t border-line bg-surface/60 flex items-center gap-2 mt-auto">
        <button
          type="button"
          onClick={createClickHandler(() => onViewStats(player))}
          aria-label={t('profiles.viewStats')}
          title={t('profiles.viewStats')}
          className="min-h-[38px] px-3 flex-1 flex items-center justify-center gap-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider text-sisal bg-accent hover:bg-accent-hover transition-colors whitespace-nowrap cursor-pointer"
        >
          <StatsIcon />
          <span>{t('profiles.btnStats')}</span>
        </button>

        <button
          type="button"
          onClick={createClickHandler(() => onEdit(player))}
          aria-label={t('profiles.editProfile')}
          title={t('profiles.editProfile')}
          className="min-h-[38px] px-3 flex items-center justify-center gap-1.5 rounded-lg border border-line-strong/70 bg-panel hover:bg-surface-hover text-ink text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
        >
          <EditIcon />
          <span className="hidden sm:inline">{t('profiles.btnRename')}</span>
        </button>

        <button
          type="button"
          onClick={createClickHandler(() => onDelete(player.id))}
          aria-label={t('profiles.deleteProfile')}
          title={t('profiles.deleteProfile')}
          className="min-h-[38px] px-2.5 flex items-center justify-center gap-1.5 rounded-lg border border-board-red/60 bg-board-red/12 hover:bg-board-red text-board-red hover:text-sisal text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap cursor-pointer"
        >
          <TrashIcon />
          <span className="sr-only">{t('common.delete')}</span>
        </button>
      </div>
    </article>
  );
};

export default PlayerCard;
