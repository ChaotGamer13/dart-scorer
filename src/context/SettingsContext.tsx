import React, { createContext, useState, useEffect, useCallback, ReactNode } from 'react';
import * as soundManager from '../lib/sounds';
import { AppSettings } from '../types';
import {
  defaultSettings,
  loadSettingsFromStorage,
  saveSettingsToStorage,
} from '../lib/storage';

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
  const [settings, setSettings] = useState<AppSettings>(() => loadSettingsFromStorage());

  useEffect(() => {
    saveSettingsToStorage(settings);
  }, [settings]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(settings.theme);
    root.style.fontSize = `${16 * settings.scale}px`;
    root.style.setProperty('--color-accent-rgb', hexToRgb(settings.accentColor));
  }, [settings.theme, settings.scale, settings.accentColor]);

  const updateSetting = useCallback(
    <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
      setSettings((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const replaceSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...defaultSettings,
      ...prev,
      ...partial,
      theme: partial.theme === 'light' ? 'light' : partial.theme === 'dark' ? 'dark' : prev.theme,
    }));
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
