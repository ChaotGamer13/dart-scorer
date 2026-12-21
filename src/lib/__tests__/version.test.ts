import { describe, expect, it } from 'vitest';
import { getVersionDisplayInfo, normalizeSemVer } from '../version';
import { normalizeAndValidateVersion } from '../../../scripts/sync-version.mjs';

describe('version helper & sync-version validation', () => {
  it('validates strict SemVer strings with optional leading v', () => {
    expect(normalizeSemVer('0.6.0')).toBe('0.6.0');
    expect(normalizeSemVer('v0.6.0')).toBe('0.6.0');
    expect(normalizeSemVer('v0.6.0-1')).toBe('0.6.0-1');
    expect(normalizeSemVer('0.6.0-1')).toBe('0.6.0-1');
    expect(normalizeSemVer('v0.6.0-beta.1')).toBe('0.6.0-beta.1');
    expect(normalizeSemVer('0.6.0-rc.2')).toBe('0.6.0-rc.2');
    expect(normalizeSemVer('1.2.3-alpha.0')).toBe('1.2.3-alpha.0');

    expect(normalizeSemVer('')).toBeNull();
    expect(normalizeSemVer('0.6')).toBeNull();
    expect(normalizeSemVer('not-a-version')).toBeNull();
    expect(normalizeSemVer('vv0.6.0')).toBeNull();
    expect(normalizeSemVer('0.6.0; rm -rf /')).toBeNull();
  });

  it('formats stable and pre-release versions with appropriate badges', () => {
    expect(getVersionDisplayInfo('0.6.0')).toEqual({
      version: '0.6.0',
      label: 'v0.6.0',
      preReleaseTag: null,
      isPreRelease: false,
    });

    expect(getVersionDisplayInfo('0.6.0-1')).toEqual({
      version: '0.6.0-1',
      label: 'v0.6.0-1',
      preReleaseTag: 'PRE',
      isPreRelease: true,
    });

    expect(getVersionDisplayInfo('v0.6.0-1')).toEqual({
      version: '0.6.0-1',
      label: 'v0.6.0-1',
      preReleaseTag: 'PRE',
      isPreRelease: true,
    });

    expect(getVersionDisplayInfo('0.6.0-beta.1')).toEqual({
      version: '0.6.0-beta.1',
      label: 'v0.6.0-beta.1',
      preReleaseTag: 'BETA',
      isPreRelease: true,
    });

    expect(getVersionDisplayInfo('v0.6.0-rc.1')).toEqual({
      version: '0.6.0-rc.1',
      label: 'v0.6.0-rc.1',
      preReleaseTag: 'RC',
      isPreRelease: true,
    });

    expect(getVersionDisplayInfo('0.6.0-alpha.3')).toEqual({
      version: '0.6.0-alpha.3',
      label: 'v0.6.0-alpha.3',
      preReleaseTag: 'ALPHA',
      isPreRelease: true,
    });

    expect(getVersionDisplayInfo('0.6.0-preview.1')).toEqual({
      version: '0.6.0-preview.1',
      label: 'v0.6.0-preview.1',
      preReleaseTag: 'PRE',
      isPreRelease: true,
    });
  });

  it('validates SemVer strictly in scripts/sync-version.mjs', () => {
    expect(normalizeAndValidateVersion('v0.6.0-1')).toBe('0.6.0-1');
    expect(normalizeAndValidateVersion('0.6.0-1')).toBe('0.6.0-1');
    expect(normalizeAndValidateVersion('0.6.0')).toBe('0.6.0');
    expect(normalizeAndValidateVersion('v0.6.0-beta.1')).toBe('0.6.0-beta.1');
    expect(normalizeAndValidateVersion('0.6.0-rc.1')).toBe('0.6.0-rc.1');

    expect(() => normalizeAndValidateVersion('')).toThrow();
    expect(() => normalizeAndValidateVersion('1.2')).toThrow();
    expect(() => normalizeAndValidateVersion('abc')).toThrow();
  });
});
