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
