import { describe, it, expect } from 'vitest';
import { DEFAULT_LANGUAGE, normalizeLanguage, translate } from '../../i18n';
import { defaultSettings, sanitizeSettings } from '../storage';

describe('i18n helpers & persistence', () => {
  it('uses English as default language and normalizes invalid values to en', () => {
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(defaultSettings.language).toBe('en');
    expect(normalizeLanguage('de')).toBe('de');
    expect(normalizeLanguage('en')).toBe('en');
    expect(normalizeLanguage('fr')).toBe('en');
    expect(normalizeLanguage(null)).toBe('en');
  });

  it('translates keys in EN and DE with parameter interpolation and falls back cleanly', () => {
    expect(translate('en', 'menu.play.title')).toBe('Start Match');
    expect(translate('de', 'menu.play.title')).toBe('Spiel starten');
    expect(translate('en', 'update.available', { version: '0.1.5' })).toBe(
      'Update v0.1.5 available'
    );
    expect(translate('de', 'update.available', { version: '0.1.5' })).toBe(
      'Update auf v0.1.5 verfügbar'
    );
    expect(translate('de', 'non.existent.key')).toBe('non.existent.key');
  });

  it('persists and sanitizes language setting strictly in sanitizeSettings', () => {
    const cleanDe = sanitizeSettings({ language: 'de' }, defaultSettings);
    expect(cleanDe.language).toBe('de');

    const cleanInvalid = sanitizeSettings({ language: 'es' }, defaultSettings);
    expect(cleanInvalid.language).toBe('en');
  });
});
