import React from 'react';

interface CricketMarkProps {
  count: number;
}

const CricketMark: React.FC<CricketMarkProps> = ({ count }) => {
  if (count === 1) {
    return <span className="text-lg font-mono font-bold text-ink-muted">/</span>;
  }
  if (count === 2) {
    return <span className="text-lg font-mono font-black text-ink">X</span>;
  }
  if (count >= 3) {
    return <span className="text-xl font-mono font-black text-board-green">◎</span>;
  }
  return <span className="text-lg text-line-strong">·</span>;
};

export default CricketMark;
