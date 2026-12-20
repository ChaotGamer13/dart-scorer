import React, { useState, useEffect } from 'react';
import { SpielerProfil, Statistiken } from '../types';
import { MAX_PLAYER_NAME_LENGTH } from '../lib/storage';
import {
  MAX_PLAYER_NICKNAME_LENGTH,
  PLAYER_AVATAR_ICONS,
  PLAYER_PROFILE_COLORS,
  getPlayerDisplayColor,
  sanitizeNickname,
} from '../lib/playerProfileMeta';
import { useI18n } from '../hooks/useI18n';
import BaseModal from './ui/BaseModal';
import PlayerAvatar from './ui/PlayerAvatar';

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
  const { t } = useI18n();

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
      setError(t('edit.errEmptyName'));
      return;
    }

    const s = formData.statistiken;
    const gespielteSpiele = Math.max(0, Math.round(s.gespielteSpiele));
    const gewonneneSpiele = Math.max(0, Math.round(s.gewonneneSpiele));
    if (gewonneneSpiele > gespielteSpiele) {
      setError(t('edit.errWinsExceed'));
      return;
    }
    if (s.threeDartAverage < 0 || s.threeDartAverage > 180) {
      setError(t('edit.errAvgRange'));
      return;
    }
    if (s.checkoutQuote < 0 || s.checkoutQuote > 100) {
      setError(t('edit.errQuoteRange'));
      return;
    }
    if (s.highestCheckout < 0 || s.highestCheckout > 180) {
      setError(t('edit.errCoRange'));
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
      nickname: sanitizeNickname(formData.nickname),
      avatarIcon: formData.avatarIcon,
      accentColor: formData.accentColor,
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
      ariaLabel={t('edit.title')}
      onClose={onClose}
      panelClassName="max-w-lg relative max-h-[90vh] overflow-y-auto"
    >
      <div className="flex items-center justify-between border-b border-line pb-3 mb-5">
          <h2 className="text-lg font-bold uppercase tracking-wider text-ink">{t('edit.title')}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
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
              {t('edit.name')}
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

          <div className="mb-4">
            <label htmlFor="edit-player-nickname" className="block text-xs font-bold uppercase tracking-wider text-ink-muted mb-1">
              {t('edit.nickname')}
            </label>
            <input
              type="text"
              id="edit-player-nickname"
              maxLength={MAX_PLAYER_NICKNAME_LENGTH}
              placeholder={t('edit.nicknamePlaceholder')}
              value={formData.nickname ?? ''}
              onChange={(e) => {
                setError(null);
                setFormData((prev) => ({ ...prev, nickname: e.target.value }));
              }}
              className="w-full bg-surface text-ink border border-line rounded-md px-3 py-2 focus:outline-none focus:border-accent"
            />
          </div>

          <div className="mb-4">
            <span className="block text-xs font-bold uppercase tracking-wider text-ink-muted mb-1.5">
              {t('edit.avatarIcon')}
            </span>
            <div className="grid grid-cols-6 gap-1.5">
              {PLAYER_AVATAR_ICONS.map((icon) => {
                const selected = (formData.avatarIcon ?? 'target') === icon;
                const displayColor = getPlayerDisplayColor(formData, player.id);
                return (
                  <button
                    key={icon}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, avatarIcon: icon }))}
                    aria-label={icon}
                    className={`flex items-center justify-center p-1.5 rounded-md border transition-colors ${
                      selected
                        ? 'border-accent bg-accent/15 ring-1 ring-accent'
                        : 'border-line bg-surface hover:bg-surface-hover'
                    }`}
                  >
                    <PlayerAvatar icon={icon} color={displayColor} size="sm" />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mb-4">
            <span className="block text-xs font-bold uppercase tracking-wider text-ink-muted mb-1.5">
              {t('edit.playerColor')}
            </span>
            <div className="flex flex-wrap gap-2">
              {PLAYER_PROFILE_COLORS.map((hex) => {
                const selected = getPlayerDisplayColor(formData, player.id).toLowerCase() === hex;
                return (
                  <button
                    key={hex}
                    type="button"
                    aria-label={hex}
                    onClick={() => setFormData((prev) => ({ ...prev, accentColor: hex }))}
                    className={`h-8 w-8 rounded-full border-2 transition-transform ${
                      selected ? 'scale-110 border-ink ring-2 ring-accent' : 'border-line hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <StatInput label={t('edit.played')} name="gespielteSpiele" value={formData.statistiken.gespielteSpiele} onChange={handleStatChange} />
            <StatInput label={t('edit.won')} name="gewonneneSpiele" value={formData.statistiken.gewonneneSpiele} onChange={handleStatChange} />
            <StatInput label={t('edit.avg')} name="threeDartAverage" value={formData.statistiken.threeDartAverage} max={180} onChange={handleStatChange} />
            <StatInput label={t('edit.coPct')} name="checkoutQuote" value={formData.statistiken.checkoutQuote} max={100} onChange={handleStatChange} />
            <StatInput label={t('edit.count180')} name="anzahl180er" value={formData.statistiken.anzahl180er} onChange={handleStatChange} />
            <StatInput label={t('edit.bestCo')} name="highestCheckout" value={formData.statistiken.highestCheckout} max={180} onChange={handleStatChange} />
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
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={!formData.name.trim()}
              className="min-h-[44px] px-5 bg-accent hover:bg-accent-hover text-sisal font-bold rounded-md transition-colors disabled:opacity-35"
            >
              {t('common.save')}
            </button>
          </div>
        </form>
    </BaseModal>
  );
};

export default EditPlayerModal;
