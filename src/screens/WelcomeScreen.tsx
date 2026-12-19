import React, { useState } from 'react';
import { useSettings } from '../hooks/useSettings';
import { MAX_PLAYER_NAME_LENGTH } from '../lib/storage';

interface WelcomeScreenProps {
  onProfileCreate: (name: string) => string | null;
}

const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onProfileCreate }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { playSound } = useSettings();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed) {
      const err = onProfileCreate(trimmed);
      if (err) {
        setError(err);
        return;
      }
      setError(null);
      playSound('win', 'ui');
    }
  };

  return (
    <div className="flex-grow flex items-center justify-center p-4">
      <div className="w-full max-w-md terminal-panel rounded-lg p-7">
        <p className="text-xs font-bold uppercase tracking-widest text-accent mb-1">
          Dart Scorer Pro · Terminal
        </p>
        <h1 className="text-3xl font-black text-ink mb-2">Erstes Spielerprofil</h1>
        <p className="text-sm text-ink-muted mb-6">
          Lege dein Hauptprofil an, um Matches, Averages und Checkouts dauerhaft zu erfassen.
        </p>
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="text"
            value={name}
            maxLength={MAX_PLAYER_NAME_LENGTH}
            onChange={(e) => {
              setError(null);
              setName(e.target.value);
            }}
            placeholder="Spielername eingeben"
            className="w-full min-h-[48px] bg-surface text-ink placeholder-ink-muted border border-line rounded-md px-4 text-base font-semibold focus:outline-none focus:border-accent"
            autoFocus
          />
          {error && <p className="text-xs font-semibold text-board-red">{error}</p>}
          <button
            type="submit"
            disabled={!name.trim()}
            className="w-full min-h-[48px] bg-board-green hover:bg-board-green-hover text-sisal font-bold uppercase tracking-wider text-sm rounded-md transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
          >
            Profil erstellen &amp; starten
          </button>
        </form>
      </div>
    </div>
  );
};

export default WelcomeScreen;
