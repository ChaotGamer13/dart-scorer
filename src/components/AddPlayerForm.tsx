import React, { useState } from 'react';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';
import { MAX_PLAYER_NAME_LENGTH } from '../lib/storage';

interface AddPlayerFormProps {
  onAddPlayer: (name: string) => string | null;
}

const AddPlayerForm: React.FC<AddPlayerFormProps> = ({ onAddPlayer }) => {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { playSound } = useSettings();
  const { t } = useI18n();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const err = onAddPlayer(trimmed);
    if (err) {
      setError(err);
      playSound('bust', 'sfx');
      return;
    }
    setError(null);
    playSound('click', 'ui');
    setName('');
  };

  return (
    <div className="setup-card p-4 xl:p-5 rounded-xl flex-none">
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <input
          type="text"
          value={name}
          maxLength={MAX_PLAYER_NAME_LENGTH}
          onChange={(e) => {
            setError(null);
            setName(e.target.value);
          }}
          placeholder={t('profiles.newPlaceholder')}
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
          <span>{t('common.add')}</span>
        </button>
      </form>
      {error && (
        <p className="mt-2 text-xs font-semibold text-board-red">{error}</p>
      )}
    </div>
  );
};

export default AddPlayerForm;
