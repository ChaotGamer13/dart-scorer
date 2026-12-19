import React, { createContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import * as soundManager from '../lib/sounds';
import { AppSettings } from '../types';
import { defaultSettings, sanitizeSettings } from '../lib/storage';
import { getPlatformBridge } from '../platform';

function hexToRgb(hex: string): string {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  return result
    ? `${parseInt(result[1], 16)} ${parseInt(result[2], 16)} ${parseInt(result[3], 16)}`
    : '31 138 76';
}

interface SettingsContextType {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  replaceSettings: (partial: Partial<AppSettings>) => void;
  playSound: (soundName: soundManager.SoundName, category: soundManager.SoundCategory) => void;
}

export const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const bridge = getPlatformBridge();
  const hasSyncLoader = typeof bridge.loadSettingsSync === 'function';

  const [settings, setSettings] = useState<AppSettings>(() =>
    hasSyncLoader ? bridge.loadSettingsSync!() : defaultSettings
  );
  const [isHydrated, setIsHydrated] = useState<boolean>(hasSyncLoader);
  const skipNextSaveRef = useRef<boolean>(!hasSyncLoader);

  useEffect(() => {
    if (hasSyncLoader) return;
    let cancelled = false;
    void bridge
      .loadSettings()
      .then((loaded) => {
        if (cancelled) return;
        skipNextSaveRef.current = true;
        setSettings(sanitizeSettings(loaded, defaultSettings));
        setIsHydrated(true);
      })
      .catch(() => {
        if (cancelled) return;
        setIsHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bridge, hasSyncLoader]);

  useEffect(() => {
    if (!isHydrated) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    void bridge.saveSettings(settings);
  }, [bridge, isHydrated, settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(settings.theme);
    const safeScale = Number.isFinite(settings.scale)
      ? Math.max(0.8, Math.min(1.25, settings.scale))
      : 1.0;
    root.style.fontSize = `${16 * safeScale}px`;
    root.style.setProperty('--color-accent-rgb', hexToRgb(settings.accentColor));
  }, [settings.theme, settings.scale, settings.accentColor]);

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const replaceSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => sanitizeSettings(partial, prev));
  }, []);

  const playSound = useCallback(
    (soundName: soundManager.SoundName, category: soundManager.SoundCategory) => {
      let categoryVolume = 100;
      if (category === 'ui') categoryVolume = settings.uiVolume;
      else if (category === 'sfx') categoryVolume = settings.sfxVolume;
      else if (category === 'announcer') categoryVolume = settings.announcerVolume;

      const finalVolume = (settings.masterVolume / 100) * (categoryVolume / 100);
      soundManager.playSound(soundName, finalVolume);
    },
    [settings.masterVolume, settings.uiVolume, settings.sfxVolume, settings.announcerVolume]
  );

  return (
    <SettingsContext.Provider value={{ settings, updateSetting, replaceSettings, playSound }}>
      {children}
    </SettingsContext.Provider>
  );
};
