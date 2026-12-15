import React, { useState, useEffect } from 'react';
import { SpielerProfil, Statistiken } from '../types';

interface EditPlayerModalProps {
  player: SpielerProfil;
  onUpdate: (player: SpielerProfil) => void;
  onClose: () => void;
}

type NumericStatKey = Exclude<keyof Statistiken, 'averageHistory'>;

interface StatInputProps {
  label: string;
  name: NumericStatKey;
  value: number;
  onChange: (name: NumericStatKey, value: number) => void;
}

const StatInput: React.FC<StatInputProps> = ({ label, name, value, onChange }) => (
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
      className="w-full bg-surface text-ink border border-line rounded-md px-3 py-2 tabular-nums focus:outline-none focus:border-accent"
    />
  </div>
);

const EditPlayerModal: React.FC<EditPlayerModalProps> = ({ player, onUpdate, onClose }) => {
  const [formData, setFormData] = useState<SpielerProfil>(player);

  useEffect(() => {
    setFormData(player);
  }, [player]);

  const handleStatChange = (name: NumericStatKey, value: number) => {
    setFormData((prev) => ({
      ...prev,
      statistiken: { ...prev.statistiken, [name]: value },
    }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formData.name.trim();
    if (!trimmedName) return;
    onUpdate({ ...formData, name: trimmedName });
  };

  return (
    <div className="fixed inset-0 bg-black/75 flex justify-center items-center z-50 p-4">
      <div className="terminal-panel rounded-lg p-6 w-full max-w-lg relative max-h-[90vh] overflow-y-auto">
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
              value={formData.name}
              onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
              className="w-full bg-surface text-ink border border-line rounded-md px-3 py-2 focus:outline-none focus:border-accent"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StatInput label="Gespielte Spiele" name="gespielteSpiele" value={formData.statistiken.gespielteSpiele} onChange={handleStatChange} />
            <StatInput label="Gewonnene Spiele" name="gewonneneSpiele" value={formData.statistiken.gewonneneSpiele} onChange={handleStatChange} />
            <StatInput label="3-Dart-Average" name="threeDartAverage" value={formData.statistiken.threeDartAverage} onChange={handleStatChange} />
            <StatInput label="Checkout-Quote (%)" name="checkoutQuote" value={formData.statistiken.checkoutQuote} onChange={handleStatChange} />
            <StatInput label="Anzahl 180er" name="anzahl180er" value={formData.statistiken.anzahl180er} onChange={handleStatChange} />
            <StatInput label="Höchster Checkout" name="highestCheckout" value={formData.statistiken.highestCheckout} onChange={handleStatChange} />
          </div>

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
      </div>
    </div>
  );
};

export default EditPlayerModal;
