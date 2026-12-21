export const SEMVER_REGEX =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export type PreReleaseBadge = 'ALPHA' | 'BETA' | 'RC' | 'PRE';

export interface VersionDisplayInfo {
  version: string;
  label: string;
  preReleaseTag: PreReleaseBadge | null;
  isPreRelease: boolean;
}

export function normalizeSemVer(raw: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^v/i, '');
  if (!trimmed || !SEMVER_REGEX.test(trimmed)) return null;
  return trimmed;
}

export function getVersionDisplayInfo(rawVersion: string): VersionDisplayInfo {
  const normalized = normalizeSemVer(rawVersion);
  const version = normalized ?? rawVersion.trim().replace(/^v/i, '');
  const label = `v${version}`;

  const preReleaseMatch = normalized ? normalized.match(SEMVER_REGEX)?.[4] ?? null : null;
  if (!preReleaseMatch) {
    return {
      version,
      label,
      preReleaseTag: null,
      isPreRelease: false,
    };
  }

  const lower = preReleaseMatch.toLowerCase();
  let preReleaseTag: PreReleaseBadge = 'PRE';
  if (lower.startsWith('alpha')) {
    preReleaseTag = 'ALPHA';
  } else if (lower.startsWith('beta')) {
    preReleaseTag = 'BETA';
  } else if (lower.startsWith('rc')) {
    preReleaseTag = 'RC';
  }

  return {
    version,
    label,
    preReleaseTag,
    isPreRelease: true,
  };
}
