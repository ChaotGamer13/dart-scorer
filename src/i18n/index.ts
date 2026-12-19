import { Language } from '../types';
import { en, TranslationKey } from './en';
import { de } from './de';

export const DEFAULT_LANGUAGE: Language = 'en';

export const TRANSLATIONS: Record<Language, Record<TranslationKey, string>> = {
  en,
  de,
};

export function normalizeLanguage(raw: unknown): Language {
  return raw === 'de' ? 'de' : 'en';
}

export function translate(
  language: Language,
  key: TranslationKey | string,
  params?: Record<string, string | number>
): string {
  const dict = TRANSLATIONS[language] ?? TRANSLATIONS[DEFAULT_LANGUAGE];
  const fallbackDict = TRANSLATIONS[DEFAULT_LANGUAGE];
  let template =
    (dict as Record<string, string>)[key] ??
    (fallbackDict as Record<string, string>)[key] ??
    key;

  if (params) {
    for (const [k, v] of Object.entries(params)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}

export type { TranslationKey };
