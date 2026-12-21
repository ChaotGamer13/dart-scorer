import { Multiplier } from '../types';

/**
 * Standard clockwise dartboard segment order starting at 12 o'clock (20).
 */
export const DARTBOARD_GEOMETRY_ORDER = [
  20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5,
] as const;

export type DartboardRing =
  | 'dbull'
  | 'bull'
  | 'inner_single'
  | 'triple'
  | 'outer_single'
  | 'double'
  | 'miss';

export interface DartboardHitResult {
  value: number;
  multiplier: Multiplier;
  points: number;
  ring: DartboardRing;
  label: string;
  key: string;
}

/**
 * Normalized ring radii relative to outer Double wire radius = 1.0.
 * Matches standard tournament steel-tip proportions with comfortable touch targets.
 */
export const DARTBOARD_RADII = {
  dbull: 9 / 142,
  bull: 20 / 142,
  tripleIn: 74 / 142,
  tripleOut: 88 / 142,
  doubleIn: 128 / 142,
  doubleOut: 1.0,
} as const;

/**
 * Converts normalized Cartesian coordinates `(x, y)` (origin = bullseye center,
 * `y < 0` is 12 o'clock, outer double wire radius = `1.0`) to the exact dartboard hit.
 */
export function getDartboardHit(x: number, y: number): DartboardHitResult {
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return { value: 0, multiplier: 'S', points: 0, ring: 'miss', label: 'MISS', key: 'MISS' };
  }

  const r = Math.hypot(x, y);

  if (r <= DARTBOARD_RADII.dbull) {
    return { value: 25, multiplier: 'D', points: 50, ring: 'dbull', label: 'DBULL', key: 'DBULL' };
  }
  if (r <= DARTBOARD_RADII.bull) {
    return { value: 25, multiplier: 'S', points: 25, ring: 'bull', label: 'SBULL', key: 'SBULL' };
  }
  if (r > DARTBOARD_RADII.doubleOut) {
    return { value: 0, multiplier: 'S', points: 0, ring: 'miss', label: 'MISS', key: 'MISS' };
  }

  // Angle in degrees clockwise from 12 o'clock (0..360)
  const rawDeg = (Math.atan2(y, x) * 180) / Math.PI + 90;
  const clockwiseDeg = ((rawDeg % 360) + 360) % 360;
  // Each wedge spans 18°, centered on multiples of 18° (so shift by +9° before dividing)
  const segmentIndex = Math.floor(((clockwiseDeg + 9) % 360) / 18);
  const value = DARTBOARD_GEOMETRY_ORDER[segmentIndex] ?? 20;

  if (r <= DARTBOARD_RADII.tripleIn) {
    return {
      value,
      multiplier: 'S',
      points: value,
      ring: 'inner_single',
      label: `S${value}`,
      key: `IS-${value}`,
    };
  }
  if (r <= DARTBOARD_RADII.tripleOut) {
    return {
      value,
      multiplier: 'T',
      points: value * 3,
      ring: 'triple',
      label: `T${value}`,
      key: `T-${value}`,
    };
  }
  if (r <= DARTBOARD_RADII.doubleIn) {
    return {
      value,
      multiplier: 'S',
      points: value,
      ring: 'outer_single',
      label: `S${value}`,
      key: `OS-${value}`,
    };
  }
  return {
    value,
    multiplier: 'D',
    points: value * 2,
    ring: 'double',
    label: `D${value}`,
    key: `D-${value}`,
  };
}

/**
 * Returns normalized `(x, y)` coordinates at the exact center of a given segment + ring.
 * Useful for deterministic tests and pin markers when throws come from keypads.
 */
export function getSegmentCenterCoords(
  value: number,
  ring: Exclude<DartboardRing, 'miss'>
): { x: number; y: number } {
  if (ring === 'dbull') return { x: 0, y: 0 };
  if (ring === 'bull') return { x: 0, y: -(DARTBOARD_RADII.dbull + DARTBOARD_RADII.bull) / 2 };

  const idx = DARTBOARD_GEOMETRY_ORDER.indexOf(value as (typeof DARTBOARD_GEOMETRY_ORDER)[number]);
  const angleDeg = (idx >= 0 ? idx : 0) * 18;
  const rad = ((angleDeg - 90) * Math.PI) / 180;

  const radius =
    ring === 'inner_single'
      ? (DARTBOARD_RADII.bull + DARTBOARD_RADII.tripleIn) / 2
      : ring === 'triple'
        ? (DARTBOARD_RADII.tripleIn + DARTBOARD_RADII.tripleOut) / 2
        : ring === 'outer_single'
          ? (DARTBOARD_RADII.tripleOut + DARTBOARD_RADII.doubleIn) / 2
          : (DARTBOARD_RADII.doubleIn + DARTBOARD_RADII.doubleOut) / 2;

  return {
    x: radius * Math.cos(rad),
    y: radius * Math.sin(rad),
  };
}

/**
 * Maps a DartThrow (`value`, `multiplier`) to a normalized dartboard coordinate for pin display.
 */
export function getDartPinCoords(value: number, multiplier: Multiplier): { x: number; y: number } | null {
  if (value === 0) return null;
  if (value === 25) return getSegmentCenterCoords(25, multiplier === 'D' ? 'dbull' : 'bull');
  if (multiplier === 'T') return getSegmentCenterCoords(value, 'triple');
  if (multiplier === 'D') return getSegmentCenterCoords(value, 'double');
  return getSegmentCenterCoords(value, 'outer_single');
}
