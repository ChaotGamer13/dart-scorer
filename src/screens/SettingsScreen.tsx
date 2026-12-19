import React, { ChangeEvent, useEffect, useRef, useState } from 'react';
import { useSettings } from '../hooks/useSettings';
import { AppSettings, BackupEntry, SpielerProfil } from '../types';
import { MAX_BACKUP_BYTES, buildBackupJson, parseBackupJson } from '../lib/storage';
import { StorageInfo, UpdateInfo, getPlatformBridge } from '../platform';
import ConfirmationModal from '../components/ConfirmationModal';
import ScreenHeader from '../components/ui/ScreenHeader';
import ToggleSwitch from '../components/ui/ToggleSwitch';

interface SettingsScreenProps {
  players: SpielerProfil[];
  onImportBackup: (players: SpielerProfil[], settings?: Partial<AppSettings>) => void;
  onBack: () => void;
}

type VolumeKey = 'masterVolume' | 'sfxVolume' | 'uiVolume';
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
  const bridge = getPlatformBridge();
  const isDesktop = bridge.runtime === 'desktop';
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupStatus, setBackupStatus] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    players: SpielerProfil[];
    settings?: AppSettings;
  } | null>(null);
  const [storageInfo, setStorageInfo] = useState<StorageInfo | null>(null);
  const [backups, setBackups] = useState<BackupEntry[]>([]);
  const [pendingRestoreFile, setPendingRestoreFile] = useState<string | null>(null);
  const [storageBusy, setStorageBusy] = useState(false);
  const [updateChecking, setUpdateChecking] = useState(false);
  const [foundUpdate, setFoundUpdate] = useState<UpdateInfo | null>(null);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);

  const handleCheckUpdates = async () => {
    if (!bridge.checkForUpdates) return;
    setUpdateChecking(true);
    setUpdateStatus(null);
    try {
      const info = await bridge.checkForUpdates();
      if (info) {
        setFoundUpdate(info);
        setUpdateStatus(`Neue Version v${info.version} verfügbar.`);
      } else {
        setFoundUpdate(null);
        setUpdateStatus('Du nutzt bereits die aktuellste Version (oder bist offline).');
      }
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleInstallFoundUpdate = async () => {
    if (!bridge.downloadAndInstallUpdate) return;
    setInstallingUpdate(true);
    setUpdateStatus('Lade Update herunter…');
    const res = await bridge.downloadAndInstallUpdate((pct) => {
      setUpdateStatus(pct !== null ? `Lade Update herunter… ${pct}%` : 'Installiere Update…');
    });
    if (!res.ok) {
      setInstallingUpdate(false);
      setUpdateStatus(res.error ?? 'Update konnte nicht installiert werden.');
    }
  };

  const refreshStorageInfo = async () => {
    if (bridge.getStorageInfo) {
      try {
        const info = await bridge.getStorageInfo();
        setStorageInfo(info);
      } catch {
        // Ignore info refresh error
      }
    }
    if (bridge.listBackups) {
      try {
        const list = await bridge.listBackups();
        setBackups(list);
      } catch {
        // Ignore list refresh error
      }
    }
  };

  useEffect(() => {
    if (isDesktop) {
      void refreshStorageInfo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop]);

  const handleChooseStorageDir = async () => {
    if (!bridge.chooseStorageDirectory) return;
    setStorageBusy(true);
    try {
      const res = await bridge.chooseStorageDirectory();
      if (res.cancelled) return;
      if (!res.ok) {
        setBackupStatus({
          type: 'error',
          text: res.error ?? 'Speicherordner konnte nicht geändert werden.',
        });
        return;
      }
      const [loadedPlayers, loadedSettings] = await Promise.all([
        bridge.loadPlayers(),
        bridge.loadSettings(),
      ]);
      onImportBackup(loadedPlayers, loadedSettings);
      await refreshStorageInfo();
      setBackupStatus({
        type: 'success',
        text: `Speicherordner gewechselt: ${res.newPath}`,
      });
    } finally {
      setStorageBusy(false);
    }
  };

  const handleResetStorageDir = async () => {
    if (!bridge.resetStorageDirectory) return;
    setStorageBusy(true);
    try {
      const res = await bridge.resetStorageDirectory();
      if (!res.ok) {
        setBackupStatus({
          type: 'error',
          text: res.error ?? 'Standardpfad konnte nicht wiederhergestellt werden.',
        });
        return;
      }
      const [loadedPlayers, loadedSettings] = await Promise.all([
        bridge.loadPlayers(),
        bridge.loadSettings(),
      ]);
      onImportBackup(loadedPlayers, loadedSettings);
      await refreshStorageInfo();
      setBackupStatus({
        type: 'success',
        text: `Standardordner wiederhergestellt: ${res.newPath}`,
      });
    } finally {
      setStorageBusy(false);
    }
  };

  const handleOpenStorageDir = async () => {
    if (!bridge.openStorageDirectory) return;
    const res = await bridge.openStorageDirectory();
    if (!res.ok) {
      setBackupStatus({
        type: 'error',
        text: res.error ?? 'Ordner konnte nicht geöffnet werden.',
      });
    }
  };

  const handleCreateBackupNow = async () => {
    if (!bridge.createBackupNow) return;
    setStorageBusy(true);
    try {
      const res = await bridge.createBackupNow();
      if (!res.ok) {
        setBackupStatus({
          type: 'error',
          text: res.error ?? 'Backup konnte nicht erstellt werden.',
        });
        return;
      }
      await refreshStorageInfo();
      setBackupStatus({
        type: 'success',
        text: `SQLite-Backup erstellt: ${res.fileName}`,
      });
    } finally {
      setStorageBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestoreFile || !bridge.restoreBackup) return;
    const targetFile = pendingRestoreFile;
    setPendingRestoreFile(null);
    setStorageBusy(true);
    try {
      const res = await bridge.restoreBackup(targetFile);
      if (!res.ok) {
        setBackupStatus({
          type: 'error',
          text: res.error ?? 'Backup konnte nicht wiederhergestellt werden.',
        });
        return;
      }
      const [loadedPlayers, loadedSettings] = await Promise.all([
        bridge.loadPlayers(),
        bridge.loadSettings(),
      ]);
      onImportBackup(loadedPlayers, loadedSettings);
      await refreshStorageInfo();
      setBackupStatus({
        type: 'success',
        text: `Backup wiederhergestellt: ${targetFile}`,
      });
    } finally {
      setStorageBusy(false);
    }
  };

  const handleVolumeChange = (key: VolumeKey) => (e: ChangeEvent<HTMLInputElement>) => {
    updateSetting(key, parseInt(e.target.value, 10));
  };

  const handleToggleChange = (key: ToggleKey) => (checked: boolean) => {
    updateSetting(key, checked);
  };

  const handleExport = async () => {
    const json = buildBackupJson(players, settings);
    const dateStr = new Date().toISOString().slice(0, 10);
    const res = await getPlatformBridge().exportBackup(
      json,
      `dart-scorer-backup-${dateStr}.json`
    );
    if (res.ok) {
      setBackupStatus({
        type: 'success',
        text: `Backup mit ${players.length} Profil(en) exportiert.`,
      });
    } else {
      setBackupStatus({
        type: 'error',
        text: res.error ?? 'Backup-Datei konnte nicht exportiert werden.',
      });
    }
  };

  const handleFileImport = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) {
      setBackupStatus({ type: 'error', text: 'Die Backup-Datei ist zu groß (max. 2 MB).' });
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    try {
      const text = await file.text();
      const result = parseBackupJson(text);
      if (!result.ok) {
        setBackupStatus({ type: 'error', text: result.error });
      } else {
        setPendingImport({ players: result.players, settings: result.settings });
      }
    } catch {
      setBackupStatus({ type: 'error', text: 'Datei konnte nicht gelesen werden.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = () => {
    if (!pendingImport) return;
    onImportBackup(pendingImport.players, pendingImport.settings);
    setBackupStatus({
      type: 'success',
      text: `${pendingImport.players.length} Spielerprofil(e) importiert.`,
    });
    setPendingImport(null);
  };

  const seg = (active: boolean) =>
    `px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
      active ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
    }`;

  return (
    <div className="flex flex-col flex-grow max-w-5xl mx-auto w-full gap-4 pb-6">
      <ScreenHeader backLabel="Menü" onBack={onBack} title="System & Einstellungen" />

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
            Audio (Klick- &amp; Spiel-Effekte)
          </p>
          <SettingsRow label="Master">
            <Slider value={settings.masterVolume} onChange={handleVolumeChange('masterVolume')} />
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
            <ToggleSwitch
              checked={settings.showCheckoutSuggestion}
              onChange={handleToggleChange('showCheckoutSuggestion')}
              ariaLabel="Checkout-Vorschläge"
            />
          </SettingsRow>

          <SettingsRow
            label="Automatischer Zugwechsel"
            description="Nach dem 3. Einzeldart automatisch zum nächsten Spieler."
          >
            <ToggleSwitch
              checked={settings.autoAdvanceTurn}
              onChange={handleToggleChange('autoAdvanceTurn')}
              ariaLabel="Automatischer Zugwechsel"
            />
          </SettingsRow>

          <SettingsRow
            label="Display aktiv halten (Wake Lock)"
            description="Verhindert während laufender Matches das Abschalten des Android-Displays."
          >
            <ToggleSwitch
              checked={settings.keepScreenAwake}
              onChange={handleToggleChange('keepScreenAwake')}
              ariaLabel="Display aktiv halten"
            />
          </SettingsRow>
        </div>

        {/* Data & Storage */}
        <div className="terminal-panel rounded-lg p-4 h-min">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-3">
            {isDesktop ? 'Lokaler Speicher & SQLite-Datenbank' : 'Daten & JSON-Backup'}
          </p>

          {isDesktop ? (
            <>
              <div className="terminal-surface rounded-md p-3 mb-3 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Aktiver Speicherordner
                </p>
                <p className="text-xs font-mono text-ink break-all">
                  {storageInfo ? storageInfo.currentPath : 'Lade Pfad...'}
                </p>
                {storageInfo && (
                  <p className="text-[11px] text-ink-muted tabular-nums pt-1">
                    {storageInfo.isCustomPath ? 'Benutzerdefinierter Pfad' : 'Standard (Dokumente)'} ·{' '}
                    {storageInfo.backupCount} automatische(s) Backup(s)
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 mb-2">
                <button
                  type="button"
                  disabled={storageBusy}
                  onClick={handleChooseStorageDir}
                  className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider bg-accent hover:bg-accent-hover text-sisal transition-colors disabled:opacity-40"
                >
                  Ordner ändern
                </button>
                <button
                  type="button"
                  disabled={storageBusy}
                  onClick={handleOpenStorageDir}
                  className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink transition-colors disabled:opacity-40"
                >
                  Ordner öffnen
                </button>
                <button
                  type="button"
                  disabled={storageBusy}
                  onClick={handleCreateBackupNow}
                  className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink transition-colors disabled:opacity-40"
                >
                  Backup jetzt
                </button>
                {storageInfo?.isCustomPath ? (
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={handleResetStorageDir}
                    className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink-muted transition-colors disabled:opacity-40"
                  >
                    Standardpfad
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink-muted transition-colors disabled:opacity-40"
                  >
                    Web-Import
                  </button>
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileImport}
                className="hidden"
              />

              {backups.length > 0 && (
                <div className="mt-3 pt-3 border-t border-line">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                    Vorhandene Backups ({backups.length})
                  </p>
                  <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
                    {backups.map((b) => (
                      <div
                        key={b.fileName}
                        className="flex items-center justify-between gap-2 terminal-surface rounded px-2.5 py-1.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-ink truncate">{b.fileName}</p>
                          <p className="text-[10px] text-ink-muted tabular-nums">
                            {(b.sizeBytes / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={storageBusy}
                          onClick={() => setPendingRestoreFile(b.fileName)}
                          className="shrink-0 px-2.5 py-1 rounded border border-board-amber/60 bg-board-amber/15 hover:bg-board-amber/25 text-board-amber font-bold text-[10px] uppercase tracking-wider transition-colors disabled:opacity-40"
                        >
                          Restore
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {bridge.supportsAutoUpdate && (
                <div className="mt-3 pt-3 border-t border-line">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                    App-Updates (GitHub Releases)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={updateChecking || installingUpdate}
                      onClick={() => void handleCheckUpdates()}
                      className="min-h-[38px] px-4 rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink transition-colors disabled:opacity-40"
                    >
                      {updateChecking ? 'Prüfe…' : 'Nach Updates suchen'}
                    </button>
                    {foundUpdate && (
                      <button
                        type="button"
                        disabled={installingUpdate}
                        onClick={() => void handleInstallFoundUpdate()}
                        className="min-h-[38px] px-4 rounded-md font-bold text-xs uppercase tracking-wider bg-board-green hover:bg-board-green-hover text-sisal transition-colors disabled:opacity-40"
                      >
                        {installingUpdate
                          ? 'Installiere…'
                          : `v${foundUpdate.version} installieren`}
                      </button>
                    )}
                  </div>
                  {updateStatus && (
                    <p className="mt-2 text-xs text-ink-muted font-medium">{updateStatus}</p>
                  )}
                </div>
              )}
            </>
          ) : (
            <>
              <p className="text-xs text-ink-muted mb-4">
                Profile und Statistiken werden lokal in <code className="text-ink">localStorage</code>{' '}
                gespeichert. Exportiere ein JSON-Backup zur Sicherung oder Migration in die Desktop-App.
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
            </>
          )}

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

      {pendingImport && (
        <ConfirmationModal
          isOpen={true}
          title="Backup importieren?"
          message={`Deine aktuellen ${players.length} Profil(e) werden durch ${pendingImport.players.length} importierte Profil(e) ersetzt${pendingImport.settings ? ' (inkl. Einstellungen)' : ''}. Fortfahren?`}
          onConfirm={handleConfirmImport}
          onCancel={() => setPendingImport(null)}
          confirmText="Importieren"
          cancelText="Abbrechen"
          confirmVariant="warning"
        />
      )}

      {pendingRestoreFile && (
        <ConfirmationModal
          isOpen={true}
          title="Backup wiederherstellen?"
          message={`Der aktuelle Stand wird vorher automatisch gesichert. Möchtest du '${pendingRestoreFile}' wirklich wiederherstellen?`}
          onConfirm={handleConfirmRestore}
          onCancel={() => setPendingRestoreFile(null)}
          confirmText="Wiederherstellen"
          cancelText="Abbrechen"
          confirmVariant="warning"
        />
      )}
    </div>
  );
};

export default SettingsScreen;
