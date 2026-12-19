import React from 'react';
import { DartThrow } from '../../types';

interface DartSlotBarProps {
  throws: DartThrow[];
  compact?: boolean;
}

const DartSlotBar: React.FC<DartSlotBarProps> = ({ throws, compact = false }) => {
  const displays = [
    ...throws.map((t) => t.display),
    ...Array(Math.max(0, 3 - throws.length)).fill(''),
  ];

  return (
    <div className="flex gap-1.5 w-48 sm:w-64">
      {displays.map((display, i) => (
        <div
          key={i}
          className={`flex-1 ${
            compact ? 'min-w-[56px] h-10 sm:h-11' : 'min-w-[60px] h-11 sm:h-12'
          } terminal-surface rounded-md flex items-center justify-center px-2`}
        >
          <span
            className={`${
              compact ? 'text-base' : 'text-base sm:text-lg'
            } font-black tabular-nums text-ink`}
          >
            {display || <span className="text-ink-muted/40 font-normal text-xs">D{i + 1}</span>}
          </span>
        </div>
      ))}
    </div>
  );
};

export default DartSlotBar;
