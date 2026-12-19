import { useCallback } from 'react';
import { useSettings } from './useSettings';
import { TranslationKey, translate } from '../i18n';
import { Language } from '../types';

export function useI18n() {
  const { settings, updateSetting } = useSettings();
  const language: Language = settings.language === 'de' ? 'de' : 'en';

  const t = useCallback(
    (key: TranslationKey | string, params?: Record<string, string | number>) =>
      translate(language, key, params),
    [language]
  );

  const setLanguage = useCallback(
    (next: Language) => {
      updateSetting('language', next);
    },
    [updateSetting]
  );

  return { language, setLanguage, t };
}
