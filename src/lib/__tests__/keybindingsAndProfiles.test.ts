import { describe, it, expect } from 'vitest';
import {
  DEFAULT_KEYBINDINGS,
  USB_NUMPAD_PRESET,
  findKeybindingConflict,
  formatKeyComboLabel,
  isEditableEventTarget,
  normalizeKeyCombo,
  sanitizeKeybindings,
} from '../keybindings';
import {
  MAX_PLAYER_NICKNAME_LENGTH,
  PLAYER_AVATAR_ICONS,
  PLAYER_CARD_ACCENT_PALETTE,
  getPlayerCardAccent,
  getPlayerDisplayColor,
  getPlayerInitials,
  sanitizeAvatarIcon,
  sanitizeNickname,
  sanitizePlayerColor,
} from '../playerProfileMeta';
import { defaultSettings, normalizePlayer, sanitizeSettings } from '../storage';

describe('Keybindings & USB Numpad Preset', () => {
  it('provides non-conflicting default and USB numpad presets', () => {
    expect(USB_NUMPAD_PRESET.double).toBe('+');
    expect(USB_NUMPAD_PRESET.triple).toBe('*');
    expect(USB_NUMPAD_PRESET.undo).toBe('-');

    for (const action of Object.keys(DEFAULT_KEYBINDINGS) as (keyof typeof DEFAULT_KEYBINDINGS)[]) {
      expect(findKeybindingConflict(DEFAULT_KEYBINDINGS, action, DEFAULT_KEYBINDINGS[action])).toBeNull();
      expect(findKeybindingConflict(USB_NUMPAD_PRESET, action, USB_NUMPAD_PRESET[action])).toBeNull();
    }
  });

  it('detects duplicate keybinding conflicts accurately', () => {
    expect(findKeybindingConflict(DEFAULT_KEYBINDINGS, 'double', 't')).toBe('triple');
    expect(findKeybindingConflict(DEFAULT_KEYBINDINGS, 'double', 'T')).toBe('triple');
    expect(findKeybindingConflict(DEFAULT_KEYBINDINGS, 'double', 'd')).toBeNull();
    expect(findKeybindingConflict(USB_NUMPAD_PRESET, 'miss', '+')).toBe('double');
    expect(findKeybindingConflict(DEFAULT_KEYBINDINGS, 'redo', 'ctrl+z')).toBe('undo');
  });

  it('normalizes and formats key combos cleanly', () => {
    expect(normalizeKeyCombo('Ctrl+Shift+Z')).toBe('ctrl+shift+z');
    expect(normalizeKeyCombo('Meta+Y')).toBe('ctrl+y');
    expect(normalizeKeyCombo('+')).toBe('+');
    expect(normalizeKeyCombo('  ')).toBe('');

    expect(formatKeyComboLabel('ctrl+z')).toBe('Ctrl+Z');
    expect(formatKeyComboLabel('ctrl+y')).toBe('Ctrl+Y');
    expect(formatKeyComboLabel('+')).toBe('+');
    expect(formatKeyComboLabel('*')).toBe('*');
    expect(formatKeyComboLabel('-')).toBe('-');
  });

  it('sanitizes invalid and conflicting keybindings in settings persistence', () => {
    const cleaned = sanitizeKeybindings({
      single: 'q',
      double: 'q', // conflicts with single -> falls back to default 'd'
      triple: 'INVALID_MULTI_CHAR', // invalid -> falls back to default 't'
      bull: 'b',
      miss: 'm',
      undo: '-',
      redo: 'ctrl+y',
    });

    expect(cleaned.single).toBe('q');
    expect(cleaned.double).toBe('d');
    expect(cleaned.triple).toBe('t');
    expect(cleaned.undo).toBe('-');

    const persisted = sanitizeSettings({ keybindings: USB_NUMPAD_PRESET }, defaultSettings);
    expect(persisted.keybindings).toEqual(USB_NUMPAD_PRESET);
  });

  it('identifies editable DOM targets to ignore shortcuts while typing', () => {
    expect(isEditableEventTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'textarea' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true);
    expect(isEditableEventTarget({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false);
    expect(isEditableEventTarget(null)).toBe(false);
  });
});

describe('Player Profile Metadata (Nickname, Avatar Icon, Color)', () => {
  it('provides exactly 12 built-in vector dart icons', () => {
    expect(PLAYER_AVATAR_ICONS).toHaveLength(12);
    expect(new Set(PLAYER_AVATAR_ICONS).size).toBe(12);
  });

  it('sanitizes nicknames against XSS, HTML tags, control chars, and enforces max length 24', () => {
    expect(sanitizeNickname('  The Power  ')).toBe('The Power');
    expect(sanitizeNickname('<script>alert(1)</script>Ace')).toBe('alert(1)Ace');
    expect(sanitizeNickname('<b>Bull</b>')).toBe('Bull');
    expect(sanitizeNickname('<>')).toBeUndefined();
    expect(sanitizeNickname('   ')).toBeUndefined();
    expect(sanitizeNickname('A'.repeat(40))).toHaveLength(MAX_PLAYER_NICKNAME_LENGTH);
    expect(sanitizeNickname('Ice\u0000Man')).toBe('IceMan');
    expect(sanitizeNickname(123)).toBeUndefined();
  });

  it('validates avatar icon and hex color strictly', () => {
    expect(sanitizeAvatarIcon('crown')).toBe('crown');
    expect(sanitizeAvatarIcon('invalid-icon')).toBeUndefined();
    expect(sanitizePlayerColor('#1F8A4C')).toBe('#1f8a4c');
    expect(sanitizePlayerColor('red')).toBeUndefined();
    expect(sanitizePlayerColor('#fff')).toBeUndefined();
    expect(getPlayerDisplayColor({ accentColor: '#c83232' }, 0)).toBe('#c83232');
    expect(getPlayerDisplayColor({}, 0)).toBe('#1f8a4c');
  });

  it('normalizes legacy player profiles without nickname, avatar, or color seamlessly', () => {
    const legacy = normalizePlayer({
      id: 7,
      name: 'Phil',
      statistiken: {
        gespielteSpiele: 10,
        gewonneneSpiele: 8,
        threeDartAverage: 95.5,
      },
    });
    expect(legacy).not.toBeNull();
    expect(legacy?.name).toBe('Phil');
    expect(legacy?.nickname).toBeUndefined();
    expect(legacy?.avatarIcon).toBeUndefined();
    expect(legacy?.accentColor).toBeUndefined();
  });

  it('preserves and sanitizes valid nickname, avatarIcon, and accentColor on normalizePlayer', () => {
    const modern = normalizePlayer({
      id: 9,
      name: 'Michael',
      nickname: '<b>Mighty Mike</b>',
      avatarIcon: 'bolt',
      accentColor: '#3B82F6',
      statistiken: {},
    });
    expect(modern).not.toBeNull();
    expect(modern?.nickname).toBe('Mighty Mike');
    expect(modern?.avatarIcon).toBe('bolt');
    expect(modern?.accentColor).toBe('#3b82f6');
  });

  it('assigns deterministic, distinct card accents from the curated 8-color palette', () => {
    expect(PLAYER_CARD_ACCENT_PALETTE).toHaveLength(8);
    expect(new Set(PLAYER_CARD_ACCENT_PALETTE).size).toBe(8);

    const assigned = Array.from({ length: 8 }, (_, idx) =>
      getPlayerCardAccent({ id: idx + 1 }, idx)
    );
    expect(new Set(assigned).size).toBe(8);
    for (const color of assigned) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }

    // Same input always yields same color
    expect(getPlayerCardAccent({ id: 42 }, 3)).toBe(getPlayerCardAccent({ id: 42 }, 3));
    // Explicit valid color overrides palette
    expect(getPlayerCardAccent({ id: 1, accentColor: '#E11D48' }, 0)).toBe('#e11d48');
    // Invalid color falls back cleanly
    expect(getPlayerCardAccent({ id: 1, accentColor: 'not-a-hex' }, 2)).toBe(
      PLAYER_CARD_ACCENT_PALETTE[2]
    );
  });

  it('computes safe uppercase initials for player avatars', () => {
    expect(getPlayerInitials('Phil Taylor')).toBe('PT');
    expect(getPlayerInitials('Alice')).toBe('AL');
    expect(getPlayerInitials('  ')).toBe('?');
  });
});
