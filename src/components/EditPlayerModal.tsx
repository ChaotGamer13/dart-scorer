import React, { useState, useEffect } from 'react';
import { SpielerProfil, Statistiken } from '../types';
import { MAX_PLAYER_NAME_LENGTH } from '../lib/storage';
import BaseModal from './ui/BaseModal';

interface EditPlayerModalProps {
  player: SpielerProfil;
  onUpdate: (player: SpielerProfil) => string | null;
  onClose: () => void;
}

type NumericStatKey = Exclude<keyof Statistiken, 'averageHistory'>;

interface StatInputProps {
  label: string;
  name: NumericStatKey;
  value: number;
  max?: number;
  onChange: (name: NumericStatKey, value: number) => void;
}

const StatInput: React.FC<StatInputProps> = ({ label, name, value, max, onChange }) => (
  <div>
    <label htmlFor={`stat-${name}`} className="block text-xs font-bold uppercase tracking-wider text-ink-muted mb-1">
      {label}
    </label>
    <input
      type="number"
      id={`stat-${name}`}
      name={name}
      value={value}
      onChange={(e) => onChange(name, parseFloat(e.target.value) || 0)}
      step="any"
      min={0}
      max={max}
      className="w-full bg-surface text-ink border border-line rounded-md px-3 py-2 tabular-nums focus:outline-none focus:border-accent"
    />
  </div>
);

const EditPlayerModal: React.FC<EditPlayerModalProps> = ({ player, onUpdate, onClose }) => {
  const [formData, setFormData] = useState<SpielerProfil>(player);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFormData(player);
    setError(null);
  }, [player]);

  const handleStatChange = (name: NumericStatKey, value: number) => {
    setError(null);
    setFormData((prev) => ({
      ...prev,
      statistiken: { ...prev.statistiken, [name]: Math.max(0, value) },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formData.name.trim().slice(0, MAX_PLAYER_NAME_LENGTH);
    if (!trimmedName) {
      setError('Bitte gib einen gültigen Spielernamen ein.');
      return;
    }

    const s = formData.statistiken;
    const gespielteSpiele = Math.max(0, Math.round(s.gespielteSpiele));
    const gewonneneSpiele = Math.max(0, Math.round(s.gewonneneSpiele));
    if (gewonneneSpiele > gespielteSpiele) {
      setError('Gewonnene Spiele dürfen nicht größer als gespielte Spiele sein.');
      return;
    }
    if (s.threeDartAverage < 0 || s.threeDartAverage > 180) {
      setError('3-Dart-Average muss zwischen 0 und 180 liegen.');
      return;
    }
    if (s.checkoutQuote < 0 || s.checkoutQuote > 100) {
      setError('Checkout-Quote muss zwischen 0 und 100 % liegen.');
      return;
    }
    if (s.highestCheckout < 0 || s.highestCheckout > 180) {
      setError('Höchster Checkout muss zwischen 0 und 180 liegen.');
      return;
    }

    const avgChanged = s.threeDartAverage !== player.statistiken.threeDartAverage;
    const quoteChanged = s.checkoutQuote !== player.statistiken.checkoutQuote;

    const totalPointsScored =
      avgChanged && s.totalDartsThrown > 0
        ? Math.round((s.threeDartAverage / 3) * s.totalDartsThrown)
        : s.totalPointsScored;

    const checkoutTreffer =
      quoteChanged && s.checkoutVersuche > 0
        ? Math.min(s.checkoutVersuche, Math.round((s.checkoutQuote / 100) * s.checkoutVersuche))
        : s.checkoutTreffer;

    const err = onUpdate({
      ...formData,
      name: trimmedName,
      statistiken: {
        ...s,
        gespielteSpiele,
        gewonneneSpiele,
        x01Spiele: Math.min(gespielteSpiele, s.x01Spiele),
        totalPointsScored,
        checkoutTreffer,
        anzahl180er: Math.max(0, Math.round(s.anzahl180er)),
        highestCheckout: Math.round(s.highestCheckout),
      },
    });
    if (err) {
      setError(err);
    }
  };

  return (
    <BaseModal
      isOpen={true}
      ariaLabel="Profil bearbeiten"
      onClose={onClose}
      panelClassName="max-w-lg relative max-h-[90vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between border-b border-line pb-3 mb-5">
          <h2 className="text-lg font-bold uppercase tracking-wider text-ink">Profil bearbeiten</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="text-ink-muted hover:text-ink transition-colors"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label htmlFor="edit-player-name" className="block text-xs font-bold uppercase tracking-wider text-ink-muted mb-1">
              Name
            </label>
            <input
              type="text"
              id="edit-player-name"
              maxLength={MAX_PLAYER_NAME_LENGTH}
              value={formData.name}
              onChange={(e) => {
                setError(null);
                setFormData((prev) => ({ ...prev, name: e.target.value }));
              }}
              className="w-full bg-surface text-ink border border-line rounded-md px-3 py-2 focus:outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StatInput label="Gespielte Spiele" name="gespielteSpiele" value={formData.statistiken.gespielteSpiele} onChange={handleStatChange} />
            <StatInput label="Gewonnene Spiele" name="gewonneneSpiele" value={formData.statistiken.gewonneneSpiele} onChange={handleStatChange} />
            <StatInput label="3-Dart-Average" name="threeDartAverage" value={formData.statistiken.threeDartAverage} max={180} onChange={handleStatChange} />
            <StatInput label="Checkout-Quote (%)" name="checkoutQuote" value={formData.statistiken.checkoutQuote} max={100} onChange={handleStatChange} />
            <StatInput label="Anzahl 180er" name="anzahl180er" value={formData.statistiken.anzahl180er} onChange={handleStatChange} />
            <StatInput label="Höchster Checkout" name="highestCheckout" value={formData.statistiken.highestCheckout} max={180} onChange={handleStatChange} />
          </div>

          {error && (
            <div className="mt-4 p-2.5 rounded-md text-xs font-semibold border bg-board-red/15 border-board-red text-board-red">
              {error}
            </div>
          )}

          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 border border-line bg-surface hover:bg-surface-hover text-ink font-semibold rounded-md transition-colors"
            >
              Abbrechen
            </button>
            <button
              type="submit"
              disabled={!formData.name.trim()}
              className="min-h-[44px] px-5 bg-accent hover:bg-accent-hover text-sisal font-bold rounded-md transition-colors disabled:opacity-35"
            >
              Speichern
            </button>
          </div>
        </form>
    </BaseModal>
  );
};

export default EditPlayerModal;
