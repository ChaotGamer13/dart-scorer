import React from 'react';

interface ScreenHeaderProps {
  backLabel: string;
  onBack: () => void;
  title: React.ReactNode;
  rightSlot?: React.ReactNode;
}

const ScreenHeader: React.FC<ScreenHeaderProps> = ({ backLabel, onBack, title, rightSlot }) => (
  <div className="flex items-center justify-between border-b border-line pb-3">
    <button
      type="button"
      onClick={onBack}
      className="flex items-center gap-2 text-sm font-semibold text-ink-muted hover:text-ink transition-colors"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="h-4 w-4"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth={2.5}
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
      </svg>
      <span>{backLabel}</span>
    </button>
    <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-ink">{title}</h2>
    {rightSlot ?? <div className="w-14" />}
  </div>
);

export default ScreenHeader;
