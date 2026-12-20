import React from 'react';
import { SpielerProfil } from '../types';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';
import { getPlayerDisplayColor } from '../lib/playerProfileMeta';
import PlayerAvatar from './ui/PlayerAvatar';

interface PlayerCardProps {
  player: SpielerProfil;
  onEdit: (player: SpielerProfil) => void;
  onDelete: (id: number) => void;
  onViewStats: (player: SpielerProfil) => void;
}

const Stat: React.FC<{ label: string; value: string | number }> = ({ label, value }) => (
  <div className="text-center">
    <p className="text-[10px] font-bold text-ink-muted uppercase tracking-wider">{label}</p>
    <p className="font-black text-ink text-base sm:text-lg tabular-nums">{value}</p>
  </div>
);

const ActionButton: React.FC<{
  onClick: (e: React.MouseEvent) => void;
  children: React.ReactNode;
  className?: string;
  label: string;
  text: string;
}> = ({ onClick, children, className = '', label, text }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={label}
    title={label}
    className={`min-h-[36px] px-2.5 flex items-center justify-center gap-1.5 border border-line bg-surface hover:bg-surface-hover text-ink text-[11px] font-bold uppercase tracking-wider rounded-md transition-colors flex-1 whitespace-nowrap ${className}`}
  >
    {children}
    <span>{text}</span>
  </button>
);

const StatsIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
  </svg>
);

const EditIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
  </svg>
);

const TrashIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
  </svg>
);

const PlayerCard: React.FC<PlayerCardProps> = ({ player, onEdit, onDelete, onViewStats }) => {
  const { playSound } = useSettings();
  const { t } = useI18n();

  const createClickHandler = (action: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    playSound('click', 'ui');
    action();
  };

  return (
    <div
      className="terminal-panel p-4 rounded-lg flex flex-col gap-3 cursor-pointer transition-colors hover:border-accent"
      onClick={() => onViewStats(player)}
    >
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <PlayerAvatar
            icon={player.avatarIcon}
            color={getPlayerDisplayColor(player, player.id)}
            size="md"
          />
          <div className="min-w-0">
            <h3 className="text-lg font-black text-ink truncate leading-tight">{player.name}</h3>
            {player.nickname && (
              <p className="text-xs font-semibold text-ink-muted truncate italic">
                &ldquo;{player.nickname}&rdquo;
              </p>
            )}
          </div>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted shrink-0 tabular-nums">
          {player.statistiken.gespielteSpiele} {t('profiles.games')}
        </span>
      </div>

      <div className="grid grid-cols-4 gap-2 terminal-surface rounded-md py-2 px-2">
        <Stat label={t('profiles.games')} value={player.statistiken.gespielteSpiele} />
        <Stat label={t('profiles.avg')} value={player.statistiken.threeDartAverage.toFixed(1)} />
        <Stat label={t('profiles.coPct')} value={`${player.statistiken.checkoutQuote.toFixed(0)}%`} />
        <Stat label="180s" value={player.statistiken.anzahl180er} />
      </div>

      <div className="flex items-center gap-1.5 mt-auto">
        <ActionButton
          label={t('profiles.viewStats')}
          text={t('profiles.btnStats')}
          onClick={createClickHandler(() => onViewStats(player))}
        >
          <StatsIcon />
        </ActionButton>
        <ActionButton
          label={t('profiles.editProfile')}
          text={t('profiles.btnRename')}
          onClick={createClickHandler(() => onEdit(player))}
        >
          <EditIcon />
        </ActionButton>
        <ActionButton
          label={t('profiles.deleteProfile')}
          text={t('common.delete')}
          onClick={createClickHandler(() => onDelete(player.id))}
          className="!border-board-red/60 !bg-board-red/15 hover:!bg-board-red !text-board-red hover:!text-sisal"
        >
          <TrashIcon />
        </ActionButton>
      </div>
    </div>
  );
};

export default PlayerCard;
