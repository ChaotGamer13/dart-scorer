import React from 'react';
import { useI18n } from '../../hooks/useI18n';

interface WakeLockIconProps {
  active: boolean;
}

const WakeLockIcon: React.FC<WakeLockIconProps> = ({ active }) => {
  const { t } = useI18n();
  if (!active) return null;

  return (
    <span
      title={t('game.awakeTitle')}
      aria-label={t('game.awakeTitle')}
      className="inline-flex items-center justify-center h-8 w-8 rounded-md border border-line bg-panel text-ink-muted relative shrink-0"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="h-4 w-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2}
      >
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path strokeLinecap="round" d="M8 20h8M12 16v4" />
      </svg>
      <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-board-green" />
    </span>
  );
};

export default WakeLockIcon;
