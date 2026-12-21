import React, { ChangeEvent, useEffect, useRef, useState } from 'react';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';
import { AppSettings, BackupEntry, SpielerProfil } from '../types';
import { MAX_BACKUP_BYTES, buildBackupJson, parseBackupJson } from '../lib/storage';
import { StorageInfo, UpdateInfo, getPlatformBridge } from '../platform';
import ConfirmationModal from '../components/ConfirmationModal';
import ScreenHeader from '../components/ui/ScreenHeader';
import ToggleSwitch from '../components/ui/ToggleSwitch';
import KeybindingsSection from '../components/KeybindingsSection';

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
  const { language, setLanguage, t } = useI18n();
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
        setUpdateStatus(t('update.found', { version: info.version }));
      } else {
        setFoundUpdate(null);
        setUpdateStatus(t('update.upToDate'));
      }
    } finally {
      setUpdateChecking(false);
    }
  };

  const handleInstallFoundUpdate = async () => {
    if (!bridge.downloadAndInstallUpdate) return;
    setInstallingUpdate(true);
    setUpdateStatus(t('update.installing'));
    const res = await bridge.downloadAndInstallUpdate((pct) => {
      setUpdateStatus(
        pct !== null ? t('update.downloading', { percent: pct }) : t('update.installing')
      );
    });
    if (!res.ok) {
      setInstallingUpdate(false);
      setUpdateStatus(res.error ?? t('update.upToDate'));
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
    `min-h-[34px] px-3 py-1.5 rounded text-xs font-bold uppercase tracking-wider transition-colors ${
      active ? 'bg-accent text-sisal' : 'text-ink-muted hover:text-ink'
    }`;

  return (
    <div className="flex flex-col flex-1 min-h-0 max-w-[1600px] mx-auto w-full gap-4 pb-2">
      <ScreenHeader backLabel={t('common.menu')} onBack={onBack} title={t('settings.title')} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Display */}
        <div className="terminal-panel rounded-xl p-5 flex flex-col">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-1">
            {t('settings.display')}
          </p>
          <SettingsRow label={t('settings.language')}>
            <div className="flex gap-1 p-0.5 terminal-surface rounded-md">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={seg(language === 'en')}
              >
                English (EN)
              </button>
              <button
                type="button"
                onClick={() => setLanguage('de')}
                className={seg(language === 'de')}
              >
                Deutsch (DE)
              </button>
            </div>
          </SettingsRow>

          <SettingsRow label={t('settings.scale')}>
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

          <SettingsRow label={t('settings.theme')}>
            <div className="flex gap-1 p-0.5 terminal-surface rounded-md">
              <button
                type="button"
                onClick={() => updateSetting('theme', 'dark')}
                className={seg(settings.theme === 'dark')}
              >
                {t('common.themeDarkFull')}
              </button>
              <button
                type="button"
                onClick={() => updateSetting('theme', 'light')}
                className={seg(settings.theme === 'light')}
              >
                {t('common.themeLightFull')}
              </button>
            </div>
          </SettingsRow>

          <SettingsRow label={t('settings.accent')}>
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
        <div className="terminal-panel rounded-xl p-5 flex flex-col">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-1">
            {t('settings.audio')}
          </p>
          <SettingsRow label={t('settings.master')}>
            <Slider value={settings.masterVolume} onChange={handleVolumeChange('masterVolume')} />
          </SettingsRow>
          <SettingsRow label={t('settings.sfx')}>
            <Slider value={settings.sfxVolume} onChange={handleVolumeChange('sfxVolume')} />
          </SettingsRow>
          <SettingsRow label={t('settings.uiFeedback')}>
            <Slider value={settings.uiVolume} onChange={handleVolumeChange('uiVolume')} />
          </SettingsRow>
        </div>

        {/* Gameplay */}
        <div className="terminal-panel rounded-xl p-5 flex flex-col">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-1">
            {t('settings.gameplay')}
          </p>
          <SettingsRow
            label={t('settings.defaultInput')}
            description={t('settings.defaultInputDesc')}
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
              <button
                type="button"
                onClick={() => updateSetting('defaultInputMode', 'board')}
                className={seg(settings.defaultInputMode === 'board')}
              >
                {t('input.dartboard')}
              </button>
            </div>
          </SettingsRow>

          <SettingsRow
            label={t('settings.showCheckout')}
            description={t('settings.showCheckoutDesc')}
          >
            <ToggleSwitch
              checked={settings.showCheckoutSuggestion}
              onChange={handleToggleChange('showCheckoutSuggestion')}
              ariaLabel={t('settings.showCheckout')}
            />
          </SettingsRow>

          <SettingsRow
            label={t('settings.autoAdvance')}
            description={t('settings.autoAdvanceDesc')}
          >
            <ToggleSwitch
              checked={settings.autoAdvanceTurn}
              onChange={handleToggleChange('autoAdvanceTurn')}
              ariaLabel={t('settings.autoAdvance')}
            />
          </SettingsRow>

          <SettingsRow
            label={t('settings.wakeLock')}
            description={t('settings.wakeLockDesc')}
          >
            <ToggleSwitch
              checked={settings.keepScreenAwake}
              onChange={handleToggleChange('keepScreenAwake')}
              ariaLabel={t('settings.wakeLock')}
            />
          </SettingsRow>
        </div>

        <KeybindingsSection />

        {/* Data & Storage */}
        <div className="terminal-panel rounded-xl p-5 flex flex-col">
          <p className="text-xs font-bold uppercase tracking-wider text-accent border-b border-line pb-2 mb-3">
            {isDesktop ? t('settings.storageDesktop') : t('settings.storageWeb')}
          </p>

          {isDesktop ? (
            <>
              <div className="terminal-surface rounded-md p-3 mb-3 space-y-1.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('settings.activeFolder')}
                </p>
                <p className="text-xs font-mono text-ink break-all">
                  {storageInfo ? storageInfo.currentPath : t('settings.loadingPath')}
                </p>
                {storageInfo && (
                  <p className="text-[11px] text-ink-muted tabular-nums pt-1">
                    {storageInfo.isCustomPath ? t('settings.customPath') : t('settings.defaultDocs')} ·{' '}
                    {t('settings.autoBackups', { count: storageInfo.backupCount })}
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
                  {t('settings.changeFolder')}
                </button>
                <button
                  type="button"
                  disabled={storageBusy}
                  onClick={handleOpenStorageDir}
                  className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink transition-colors disabled:opacity-40"
                >
                  {t('settings.openFolder')}
                </button>
                <button
                  type="button"
                  disabled={storageBusy}
                  onClick={handleCreateBackupNow}
                  className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink transition-colors disabled:opacity-40"
                >
                  {t('settings.backupNow')}
                </button>
                {storageInfo?.isCustomPath ? (
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={handleResetStorageDir}
                    className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink-muted transition-colors disabled:opacity-40"
                  >
                    {t('settings.defaultFolder')}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={storageBusy}
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink-muted transition-colors disabled:opacity-40"
                  >
                    {t('settings.webImport')}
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
                    {t('settings.existingBackups', { count: backups.length })}
                  </p>
                  <div className="max-h-28 overflow-y-auto space-y-1.5 pr-0.5">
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
                          className="shrink-0 min-h-[28px] px-2.5 py-1 rounded border border-board-amber/60 bg-board-amber/15 hover:bg-board-amber/25 text-board-amber font-bold text-[10px] uppercase tracking-wider transition-colors disabled:opacity-40"
                        >
                          {t('settings.restore')}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {bridge.supportsAutoUpdate && (
                <div className="mt-3 pt-3 border-t border-line">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                    {t('update.sectionTitle')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={updateChecking || installingUpdate}
                      onClick={() => void handleCheckUpdates()}
                      className="min-h-[42px] px-4 rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink transition-colors disabled:opacity-40"
                    >
                      {updateChecking ? t('update.checking') : t('update.checkBtn')}
                    </button>
                    {foundUpdate && (
                      <button
                        type="button"
                        disabled={installingUpdate}
                        onClick={() => void handleInstallFoundUpdate()}
                        className="min-h-[42px] px-4 rounded-md font-bold text-xs uppercase tracking-wider bg-board-green hover:bg-board-green-hover text-sisal transition-colors disabled:opacity-40"
                      >
                        {installingUpdate
                          ? t('update.installing')
                          : t('update.installBtn', { version: foundUpdate.version })}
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
              <p className="text-xs text-ink-muted mb-4">{t('settings.webStorageDesc')}</p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleExport}
                  className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider bg-accent hover:bg-accent-hover text-sisal transition-colors"
                >
                  {t('settings.jsonExport')}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[42px] rounded-md font-bold text-xs uppercase tracking-wider border border-line bg-surface hover:bg-surface-hover text-ink transition-colors"
                >
                  {t('settings.jsonImport')}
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
          title={t('settings.importTitle')}
          message={t('settings.importMessage', {
            current: players.length,
            incoming: pendingImport.players.length,
            withSettings: pendingImport.settings ? t('settings.importWithSettings') : '',
          })}
          onConfirm={handleConfirmImport}
          onCancel={() => setPendingImport(null)}
          confirmText={t('settings.importConfirm')}
          cancelText={t('common.cancel')}
          confirmVariant="warning"
        />
      )}

      {pendingRestoreFile && (
        <ConfirmationModal
          isOpen={true}
          title={t('settings.restoreTitle')}
          message={t('settings.restoreMessage', { file: pendingRestoreFile })}
          onConfirm={handleConfirmRestore}
          onCancel={() => setPendingRestoreFile(null)}
          confirmText={t('settings.restoreConfirm')}
          cancelText={t('common.cancel')}
          confirmVariant="warning"
        />
      )}
    </div>
  );
};

export default SettingsScreen;
