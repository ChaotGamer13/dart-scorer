import { PLAYER_ACCENT_COLORS } from './constants';

export const MAX_PLAYER_NICKNAME_LENGTH = 24;

export const PLAYER_AVATAR_ICONS = [
  'target',
  'crown',
  'bolt',
  'flame',
  'star',
  'shield',
  'arrow',
  'trophy',
  'diamond',
  'rocket',
  'crosshair',
  'medal',
] as const;

export type PlayerAvatarIcon = (typeof PLAYER_AVATAR_ICONS)[number];

export const PLAYER_PROFILE_COLORS = [
  '#1f8a4c', // dartboard green
  '#c83232', // dartboard red
  '#d4a359', // brass gold
  '#3b82f6', // tournament blue
  '#8b5cf6', // royal violet
  '#0d9488', // teal
  '#ea580c', // amber orange
  '#64748b', // steel slate
] as const;

/**
 * Curated high-contrast accent palette for visually distinguishing player cards
 * in both Anthracite Dark-Mode and Sisal Light-Mode.
 */
export const PLAYER_CARD_ACCENT_PALETTE = [
  '#1f8a4c', // emerald
  '#d97706', // amber
  '#0284c7', // sky
  '#7c3aed', // violet
  '#e11d48', // rose
  '#0891b2', // cyan
  '#ea580c', // orange
  '#0d9488', // teal
] as const;

const AVATAR_ICON_SET: ReadonlySet<string> = new Set(PLAYER_AVATAR_ICONS);
const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const HTML_TAG_RE = /<[^>]*>/g;

/**
 * Strictly sanitizes optional player nicknames against XSS, HTML tags,
 * control characters, and excessive length (max 24 chars).
 */
export function sanitizeNickname(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .replace(CONTROL_CHARS_RE, '')
    .replace(HTML_TAG_RE, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PLAYER_NICKNAME_LENGTH);
  return cleaned.length > 0 ? cleaned : undefined;
}

export function sanitizeAvatarIcon(raw: unknown): PlayerAvatarIcon | undefined {
  if (typeof raw !== 'string') return undefined;
  return AVATAR_ICON_SET.has(raw) ? (raw as PlayerAvatarIcon) : undefined;
}

export function sanitizePlayerColor(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : undefined;
}

export function getPlayerDisplayColor(
  player: { accentColor?: string },
  fallbackIndex: number = 0
): string {
  const valid = sanitizePlayerColor(player.accentColor);
  if (valid) return valid;
  return PLAYER_ACCENT_COLORS[Math.abs(fallbackIndex) % PLAYER_ACCENT_COLORS.length];
}

/**
 * Deterministic accent color for player cards: honors an explicit valid player color,
 * otherwise distributes players across the curated 8-color palette.
 */
export function getPlayerCardAccent(
  player: { id?: number; accentColor?: string },
  fallbackIndex?: number
): string {
  const valid = sanitizePlayerColor(player.accentColor);
  if (valid) return valid;
  const seed = typeof fallbackIndex === 'number' ? fallbackIndex : (player.id ?? 0);
  return PLAYER_CARD_ACCENT_PALETTE[Math.abs(seed) % PLAYER_CARD_ACCENT_PALETTE.length];
}

/**
 * Returns up to two uppercase initials for a player name badge.
 */
export function getPlayerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
