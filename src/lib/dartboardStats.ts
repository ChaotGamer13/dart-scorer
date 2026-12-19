import { DoubleAttemptMap, MatchRecord, Multiplier, SegmentHitMap } from '../types';

export type HeatmapFilter = 'all' | 'triples' | 'doubles';

export const DARTBOARD_SEGMENT_ORDER: readonly number[] = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
];

export const ALL_DOUBLE_KEYS: readonly string[] = [
  ...Array.from({ length: 20 }, (_, i) => `D${i + 1}`),
  'DBull',
];

const VALID_SEGMENT_KEY_SET: ReadonlySet<string> = new Set([
  ...Array.from({ length: 20 }, (_, i) => `S${i + 1}`),
  ...Array.from({ length: 20 }, (_, i) => `D${i + 1}`),
  ...Array.from({ length: 20 }, (_, i) => `T${i + 1}`),
  'S25',
  'D25',
]);

const VALID_DOUBLE_KEY_SET: ReadonlySet<string> = new Set(ALL_DOUBLE_KEYS);

export function getSegmentKey(value: number, multiplier: Multiplier): string | null {
  if (value === 25) {
    if (multiplier === 'S') return 'S25';
    if (multiplier === 'D') return 'D25';
    return null;
  }
  if (Number.isInteger(value) && value >= 1 && value <= 20) {
    if (multiplier === 'S' || multiplier === 'D' || multiplier === 'T') {
      return `${multiplier}${value}`;
    }
  }
  return null;
}

export function getDoubleKey(value: number): string | null {
  if (value === 25) return 'DBull';
  if (Number.isInteger(value) && value >= 1 && value <= 20) return `D${value}`;
  return null;
}

export function sanitizeSegmentHits(raw: unknown): SegmentHitMap | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const result: SegmentHitMap = {};
  let hasAny = false;

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_SEGMENT_KEY_SET.has(key)) continue;
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const count = Math.round(value);
    if (count <= 0) continue;
    result[key] = count;
    hasAny = true;
  }

  return hasAny ? result : undefined;
}

export function sanitizeDoubleStats(raw: unknown): DoubleAttemptMap | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const result: DoubleAttemptMap = {};
  let hasAny = false;

  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!VALID_DOUBLE_KEY_SET.has(key)) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    const entry = value as Record<string, unknown>;
    if (typeof entry.attempts !== 'number' || !Number.isFinite(entry.attempts)) continue;
    const attempts = Math.max(0, Math.round(entry.attempts));
    const rawHits =
      typeof entry.hits === 'number' && Number.isFinite(entry.hits)
        ? Math.max(0, Math.round(entry.hits))
        : 0;
    const hits = Math.min(attempts, rawHits);
    if (attempts === 0 && hits === 0) continue;
    result[key] = { attempts, hits };
    hasAny = true;
  }

  return hasAny ? result : undefined;
}

export function aggregateSegmentHitsFromMatches(
  matches: MatchRecord[],
  playerId?: number
): SegmentHitMap {
  const total: SegmentHitMap = {};

  for (const match of matches) {
    const participants = match.summary?.participants;
    if (!Array.isArray(participants)) continue;

    for (const p of participants) {
      if (p.isBot) continue;
      if (playerId !== undefined && p.id !== playerId) continue;
      if (!p.segmentHits || typeof p.segmentHits !== 'object') continue;

      for (const [key, count] of Object.entries(p.segmentHits)) {
        if (!VALID_SEGMENT_KEY_SET.has(key)) continue;
        if (typeof count !== 'number' || !Number.isFinite(count) || count <= 0) continue;
        total[key] = (total[key] ?? 0) + Math.round(count);
      }
    }
  }

  return total;
}

export function aggregateDoubleStatsFromMatches(
  matches: MatchRecord[],
  playerId?: number
): DoubleAttemptMap {
  const total: DoubleAttemptMap = {};

  for (const match of matches) {
    const participants = match.summary?.participants;
    if (!Array.isArray(participants)) continue;

    for (const p of participants) {
      if (p.isBot) continue;
      if (playerId !== undefined && p.id !== playerId) continue;
      if (!p.doubleStats || typeof p.doubleStats !== 'object') continue;

      for (const [key, entry] of Object.entries(p.doubleStats)) {
        if (!VALID_DOUBLE_KEY_SET.has(key)) continue;
        if (!entry || typeof entry !== 'object') continue;
        const attempts =
          typeof entry.attempts === 'number' && Number.isFinite(entry.attempts)
            ? Math.max(0, Math.round(entry.attempts))
            : 0;
        const hits =
          typeof entry.hits === 'number' && Number.isFinite(entry.hits)
            ? Math.min(attempts, Math.max(0, Math.round(entry.hits)))
            : 0;
        if (attempts === 0 && hits === 0) continue;

        const prev = total[key] ?? { attempts: 0, hits: 0 };
        total[key] = {
          attempts: prev.attempts + attempts,
          hits: prev.hits + hits,
        };
      }
    }
  }

  return total;
}

export interface DoubleBreakdownRow {
  key: string;
  value: number;
  attempts: number;
  hits: number;
  misses: number;
  rate: number | null;
}

export interface DoubleBreakdownSummary {
  rows: DoubleBreakdownRow[];
  totalAttempts: number;
  totalHits: number;
  overallRate: number | null;
  favoriteDouble: DoubleBreakdownRow | null;
  practiceDouble: DoubleBreakdownRow | null;
}

export function computeDoubleBreakdown(
  doubleStats: DoubleAttemptMap | undefined
): DoubleBreakdownSummary {
  const rows: DoubleBreakdownRow[] = ALL_DOUBLE_KEYS.map((key) => {
    const value = key === 'DBull' ? 25 : Number(key.slice(1));
    const entry = doubleStats?.[key];
    const attempts = entry && Number.isFinite(entry.attempts) ? Math.max(0, Math.round(entry.attempts)) : 0;
    const hits =
      entry && Number.isFinite(entry.hits)
        ? Math.min(attempts, Math.max(0, Math.round(entry.hits)))
        : 0;
    const misses = Math.max(0, attempts - hits);
    const rate = attempts > 0 ? (hits / attempts) * 100 : null;
    return { key, value, attempts, hits, misses, rate };
  });

  const totalAttempts = rows.reduce((sum, r) => sum + r.attempts, 0);
  const totalHits = rows.reduce((sum, r) => sum + r.hits, 0);
  const overallRate = totalAttempts > 0 ? (totalHits / totalAttempts) * 100 : null;

  const eligibleFavorites = rows.filter((r) => r.attempts >= 3 && r.rate !== null);
  const favoriteDouble =
    eligibleFavorites.length > 0
      ? [...eligibleFavorites].sort(
          (a, b) =>
            (b.rate ?? 0) - (a.rate ?? 0) || b.hits - a.hits || b.attempts - a.attempts
        )[0]
      : null;

  const eligiblePractice = rows.filter((r) => r.misses > 0);
  const practiceDouble =
    eligiblePractice.length > 0
      ? [...eligiblePractice].sort(
          (a, b) =>
            b.misses - a.misses || (a.rate ?? 0) - (b.rate ?? 0) || b.attempts - a.attempts
        )[0]
      : null;

  return {
    rows,
    totalAttempts,
    totalHits,
    overallRate,
    favoriteDouble,
    practiceDouble,
  };
}

export function getFilteredSegmentCounts(
  hits: SegmentHitMap | undefined,
  filter: HeatmapFilter
): { counts: SegmentHitMap; totalHits: number; maxHits: number } {
  const counts: SegmentHitMap = {};
  let totalHits = 0;
  let maxHits = 0;

  if (!hits) return { counts, totalHits, maxHits };

  for (const [key, rawCount] of Object.entries(hits)) {
    if (!VALID_SEGMENT_KEY_SET.has(key)) continue;
    if (typeof rawCount !== 'number' || !Number.isFinite(rawCount) || rawCount <= 0) continue;
    if (filter === 'triples' && !key.startsWith('T')) continue;
    if (filter === 'doubles' && !key.startsWith('D')) continue;

    const count = Math.round(rawCount);
    counts[key] = count;
    totalHits += count;
    if (count > maxHits) maxHits = count;
  }

  return { counts, totalHits, maxHits };
}

export function normalizeHeatIntensity(count: number, maxHits: number): number {
  if (count <= 0 || maxHits <= 0) return 0;
  return Math.max(0, Math.min(1, count / maxHits));
}

export function getHeatColor(intensity: number, theme: 'dark' | 'light'): string {
  if (intensity <= 0) return 'transparent';
  const t = Math.max(0, Math.min(1, intensity));

  if (theme === 'dark') {
    // High-contrast glow ramp on dark dartboard: amber-yellow -> orange -> bright crimson
    const r = Math.round(250);
    const g = Math.round(215 - t * 165);
    const b = Math.round(35 - t * 15);
    const a = (0.38 + t * 0.56).toFixed(2);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  // High-contrast ramp on light dartboard: warm amber -> deep orange -> saturated crimson
  const r = Math.round(245 - t * 25);
  const g = Math.round(175 - t * 145);
  const b = Math.round(25 - t * 10);
  const a = (0.36 + t * 0.58).toFixed(2);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function formatSegmentLabel(key: string): string {
  if (key === 'D25') return 'BULL';
  if (key === 'S25') return '25';
  if (key.startsWith('S')) return key.slice(1);
  return key;
}
