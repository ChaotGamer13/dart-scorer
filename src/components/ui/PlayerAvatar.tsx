import React from 'react';
import { PlayerAvatarIcon } from '../../lib/playerProfileMeta';

interface PlayerAvatarProps {
  icon?: PlayerAvatarIcon;
  color?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayerAvatarProps['size']>, string> = {
  xs: 'h-5 w-5 rounded p-0.5',
  sm: 'h-7 w-7 rounded-md p-1',
  md: 'h-9 w-9 rounded-md p-1.5',
  lg: 'h-11 w-11 rounded-lg p-2',
};

const ICON_PATHS: Record<PlayerAvatarIcon, React.ReactNode> = {
  target: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </>
  ),
  crown: <path d="M3 18h18l-1.5-10-4.5 4L12 5l-3 7-4.5-4L3 18z" />,
  bolt: <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />,
  flame: (
    <path d="M12 22c4 0 7-3 7-7 0-4.5-4-7.5-5-11-2 1.5-3 3.5-3 5-1.5-1-2.5-2.5-2.5-4C6.5 7.5 5 10.5 5 15c0 4 3 7 7 7z" />
  ),
  star: (
    <path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9L12 3z" />
  ),
  shield: <path d="M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6l8-3z" />,
  arrow: <path d="M4 20L20 4m0 0h-7m7 0v7M7 17l-3 3" />,
  trophy: (
    <>
      <path d="M8 4h8v5a4 4 0 01-8 0V4z" />
      <path d="M8 6H5v2a3 3 0 003 3M16 6h3v2a3 3 0 01-3 3M12 13v5M8 21h8" />
    </>
  ),
  diamond: <path d="M12 3l8 9-8 9-8-9 8-9z" />,
  rocket: (
    <path d="M12 3c4 2 6 6 6 10l-3 3-3-1-3 1-3-3c0-4 2-8 6-10zm0 14l-1.5 4L12 20l1.5 1L12 17z" />
  ),
  crosshair: (
    <>
      <circle cx="12" cy="12" r="7" />
      <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    </>
  ),
  medal: (
    <>
      <circle cx="12" cy="14" r="6" />
      <path d="M9 3l3 5 3-5M12 11.5v5" />
    </>
  ),
};

const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  icon = 'target',
  color = '#1f8a4c',
  size = 'sm',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 border ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: `${color}24`,
        borderColor: `${color}99`,
        color,
      }}
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-full h-full"
      >
        {ICON_PATHS[icon] ?? ICON_PATHS.target}
      </svg>
    </span>
  );
};

export default PlayerAvatar;
