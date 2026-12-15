import React, { ChangeEvent, useRef, useState } from 'react';
import { useSettings } from '../hooks/useSettings';
import { AppSettings, SpielerProfil } from '../types';
import { downloadBackupJson, parseBackupJson } from '../lib/storage';

interface SettingsScreenProps {
  players: SpielerProfil[];
  onImportBackup: (players: SpielerProfil[], settings?: Partial<AppSettings>) => void;
  onBack: () => void;
}

type VolumeKey = 'masterVolume' | 'announcerVolume' | 'sfxVolume' | 'uiVolume';
type ToggleKey = 'showCheckoutSuggestion' | 'autoAdvanceTurn' | 'keepScreenAwake';

// Functional tournament accent palette (no neon/playful colors)
const ACCENT_COLORS = [
  { hex: '#1f8a4c', name: 'Dartboard-Grün' },
  { hex: '#c83232', name: 'Dartboard-Rot' },
  { hex: '#d4a359', name: 'Messing' },
  { hex: '#3b82f6', name: 'Turnier-Blau' },
  { hex: '#94a3b8', name: 'Schiefer' },
];

const SettingsRow: React.FC<{
  label: string;
  description?: string;
  children: React.ReactNode;
}> = ({ label, description, children }) => (
  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center py-3 border-b border-line last:border-b-0 gap-2">
    <div>
      <h4 className="font-bold text-sm text-ink">{label}</h4>
      {description && <p className="text-xs text-ink-muted max-w-xs">{description}</p>}
    </div>
    <div className="w-full sm:w-auto flex justify-end">{children}</div>
  </div>
);

const Slider: React.FC<{
  value: number;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}> = ({ value, onChange }) => (
  <div className="flex items-center gap-3 w-full sm:w-44">
    <input
      type="range"
      min={0}
      max={100}
      value={value}
      onChange={onChange}
      className="w-full h-1.5 bg-line rounded cursor-pointer accent-accent"
    />
    <span className="font-mono text-xs font-bold w-8 text-right tabular-nums text-ink">
      {value}
    </span>
  </div>
);

const SettingsScreen: React.FC<SettingsScreenProps> = ({
  players,
  onImportBackup,
  onBack,
}) => {
  const { settings, updateSetting } = useSettings();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupStatus, setBackupStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleVolumeChange = (key: VolumeKey) => (e: ChangeEvent<HTMLInputElement>) => {
    updateSetting(key, parseInt(e.target.value, 10));
  };

  const handleToggleChange = (key: ToggleKey) => (e: ChangeEvent<HTMLInputElement>) => {
    updateSetting(key, e.target.checked);
  };

  const handleExport = () => {
    downloadBackupJson(players, settings);
    setBackupStatus({
      type: 'success',
      text: `Backup mit ${players.length} Profil(en) exportiert.`,
    });
  };

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = parseBackupJson(text);
      if (!result.ok) {
        setBackupStatus({ type: 'error', text: result.error });
      } else {
        onImportBackup(result.players, result.settings);
        setBackupStatus({
          type: 'success',
          text: `${result.players.length} Spielerprofil(e) importiert.`,
        });
      }
    } catch {
      setBackupStatus({ type: 'error', text: 'Datei konnte nicht gelesen werden.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const seg = (active: boolean) =>
    `px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
      active ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
    }`;

  return (
    <div className="flex flex-col flex-grow max-w-5xl mx-auto w-full gap-4 pb-6">
      <div className="flex items-center justify-between border-b border-line pb-3">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-semibold text-ink-muted hover:text-ink transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          <span>Menü</span>
        </button>
        <h2 className="text-base sm:text-lg font-black uppercase tracking-wider text-ink">
          System &amp; Einstellungen
        </h2>
        <div className="w-14" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Display */}
        <div className="terminal-panel rounded-lg p-4 h-min">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-1">
            Anzeige &amp; Oberfläche
          </p>
          <SettingsRow label="UI-Skalierung">
            <div className="flex gap-1 p-0.5 terminal-surface rounded-md">
              {[
                { val: 0.9, label: '90%' },
                { val: 1.0, label: '100%' },
                { val: 1.1, label: '110%' },
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => updateSetting('scale', opt.val)}
                  className={`${seg(settings.scale === opt.val)} tabular-nums`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </SettingsRow>

          <SettingsRow label="Farbschema">
            <div className="flex gap-1 p-0.5 terminal-surface rounded-md">
              <button
                type="button"
                onClick={() => updateSetting('theme', 'dark')}
                className={seg(settings.theme === 'dark')}
              >
                Anthrazit
              </button>
              <button
                type="button"
                onClick={() => updateSetting('theme', 'light')}
                className={seg(settings.theme === 'light')}
              >
                Sisal Hell
              </button>
            </div>
          </SettingsRow>

          <SettingsRow label="Akzentfarbe">
            <div className="flex gap-2">
              {ACCENT_COLORS.map((color) => (
                <button
                  key={color.hex}
                  type="button"
                  title={color.name}
                  aria-label={color.name}
                  onClick={() => updateSetting('accentColor', color.hex)}
                  className={`w-7 h-7 rounded border transition-transform ${
                    settings.accentColor === color.hex
                      ? 'border-ink scale-110 ring-1 ring-ink'
                      : 'border-line'
                  }`}
                  style={{ backgroundColor: color.hex }}
                />
              ))}
            </div>
          </SettingsRow>
        </div>

        {/* Audio */}
        <div className="terminal-panel rounded-lg p-4 h-min">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-1">
            Audio
          </p>
          <SettingsRow label="Master">
            <Slider value={settings.masterVolume} onChange={handleVolumeChange('masterVolume')} />
          </SettingsRow>
          <SettingsRow label="Ansager">
            <Slider value={settings.announcerVolume} onChange={handleVolumeChange('announcerVolume')} />
          </SettingsRow>
          <SettingsRow label="Soundeffekte">
            <Slider value={settings.sfxVolume} onChange={handleVolumeChange('sfxVolume')} />
          </SettingsRow>
          <SettingsRow label="Tasten-Feedback">
            <Slider value={settings.uiVolume} onChange={handleVolumeChange('uiVolume')} />
          </SettingsRow>
        </div>

        {/* Gameplay */}
        <div className="terminal-panel rounded-lg p-4 h-min">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-1">
            Gameplay &amp; Eingabe
          </p>
          <SettingsRow
            label="Standard-Eingabe (X01)"
            description="Einzeldart-Tastenfeld oder schnelle 3-Dart-Aufnahme (0–180)."
          >
            <div className="flex gap-1 p-0.5 terminal-surface rounded-md">
              <button
                type="button"
                onClick={() => updateSetting('defaultInputMode', 'dart')}
                className={seg(settings.defaultInputMode === 'dart')}
              >
                Dart
              </button>
              <button
                type="button"
                onClick={() => updateSetting('defaultInputMode', 'visit')}
                className={seg(settings.defaultInputMode === 'visit')}
              >
                0–180
              </button>
            </div>
          </SettingsRow>

          <SettingsRow
            label="Checkout-Vorschläge"
            description="Finish-Wege passend zur verbleibenden Dart-Anzahl."
          >
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.showCheckoutSuggestion}
                onChange={handleToggleChange('showCheckoutSuggestion')}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-line rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-sisal after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-accent" />
            </label>
          </SettingsRow>

          <SettingsRow
            label="Automatischer Zugwechsel"
            description="Nach dem 3. Einzeldart automatisch zum nächsten Spieler."
          >
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoAdvanceTurn}
                onChange={handleToggleChange('autoAdvanceTurn')}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-line rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-sisal after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-accent" />
            </label>
          </SettingsRow>

          <SettingsRow
            label="Display aktiv halten (Wake Lock)"
            description="Verhindert während laufender Matches das Abschalten des Android-Displays."
          >
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={settings.keepScreenAwake}
                onChange={handleToggleChange('keepScreenAwake')}
                className="sr-only peer"
              />
              <div className="w-10 h-5 bg-line rounded-full peer peer-checked:after:translate-x-5 after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-sisal after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-accent" />
            </label>
          </SettingsRow>
        </div>

        {/* Data & Backup */}
        <div className="terminal-panel rounded-lg p-4 h-min">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-3">
            Daten &amp; JSON-Backup
          </p>
          <p className="text-xs text-ink-muted mb-4">
            Profile und Statistiken werden lokal in <code className="text-ink">localStorage</code>{' '}
            gespeichert. Exportiere ein JSON-Backup zur Sicherung oder Übertragung auf Android.
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-[44px] rounded-md font-bold text-xs uppercase tracking-wider bg-accent hover:bg-accent-hover text-sisal transition-colors"
            >
              JSON Export
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink transition-colors"
            >
              JSON Import
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileImport}
              className="hidden"
            />
          </div>

          {backupStatus && (
            <div
              className={`mt-3 p-2.5 rounded-md text-xs font-semibold border ${
                backupStatus.type === 'success'
                  ? 'bg-board-green/15 border-board-green text-board-green'
                  : 'bg-board-red/15 border-board-red text-board-red'
              }`}
            >
              {backupStatus.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SettingsScreen;
