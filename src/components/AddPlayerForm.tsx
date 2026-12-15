import React, { useState } from 'react';
import { useSettings } from '../hooks/useSettings';

interface AddPlayerFormProps {
  onAddPlayer: (name: string) => void;
}

const AddPlayerForm: React.FC<AddPlayerFormProps> = ({ onAddPlayer }) => {
  const [name, setName] = useState('');
  const { playSound } = useSettings();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    playSound('click', 'ui');
    onAddPlayer(trimmed);
    setName('');
  };

  return (
    <div className="terminal-panel p-4 rounded-lg">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Neuer Spielername"
          className="flex-grow bg-surface text-ink placeholder-ink-muted border border-line rounded-md px-3.5 py-2.5 min-h-[44px] focus:outline-none focus:border-accent"
        />
        <button
          type="submit"
          className="min-h-[44px] flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-sisal font-bold px-5 rounded-md transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
          disabled={!name.trim()}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m6-6H6" />
          </svg>
          <span>Hinzufügen</span>
        </button>
      </form>
    </div>
  );
};

export default AddPlayerForm;
