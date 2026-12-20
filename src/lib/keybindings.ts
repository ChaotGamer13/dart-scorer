export const KEYBINDING_ACTIONS = [
  'single',
  'double',
  'triple',
  'bull',
  'miss',
  'undo',
  'redo',
] as const;

export type KeybindingAction = (typeof KEYBINDING_ACTIONS)[number];

export type Keybindings = Record<KeybindingAction, string>;

export const DEFAULT_KEYBINDINGS: Keybindings = {
  single: 's',
  double: 'd',
  triple: 't',
  bull: 'b',
  miss: 'm',
  undo: 'ctrl+z',
  redo: 'ctrl+y',
};

export const USB_NUMPAD_PRESET: Keybindings = {
  single: 's',
  double: '+',
  triple: '*',
  bull: 'b',
  miss: 'm',
  undo: '-',
  redo: 'ctrl+y',
};

const MAX_KEY_COMBO_LENGTH = 24;
const VALID_COMBO_RE = /^(?:ctrl\+)?(?:shift\+)?(?:alt\+)?[a-z0-9+\-*/.,;:=[\]\\'`]$/i;

export function normalizeKeyCombo(raw: string): string {
  const cleaned = raw.trim().toLowerCase().slice(0, MAX_KEY_COMBO_LENGTH);
  if (!cleaned) return '';

  const parts = cleaned
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);

  // Special case: literal '+' key
  if (cleaned === '+' || cleaned.endsWith('++')) {
    const hasCtrl = parts.includes('ctrl') || parts.includes('control') || parts.includes('meta');
    const hasShift = parts.includes('shift');
    const hasAlt = parts.includes('alt');
    const mods = [hasCtrl ? 'ctrl' : '', hasShift ? 'shift' : '', hasAlt ? 'alt' : ''].filter(
      Boolean
    );
    return mods.length > 0 ? `${mods.join('+')}+` : '+';
  }

  let hasCtrl = false;
  let hasShift = false;
  let hasAlt = false;
  let mainKey = '';

  for (const part of parts) {
    if (part === 'ctrl' || part === 'control' || part === 'meta' || part === 'cmd') {
      hasCtrl = true;
    } else if (part === 'shift') {
      hasShift = true;
    } else if (part === 'alt' || part === 'option') {
      hasAlt = true;
    } else {
      mainKey = part;
    }
  }

  if (!mainKey) return '';
  if (mainKey.length > 1) return '';

  const mods = [hasCtrl ? 'ctrl' : '', hasShift ? 'shift' : '', hasAlt ? 'alt' : ''].filter(
    Boolean
  );
  return mods.length > 0 ? `${mods.join('+')}+${mainKey}` : mainKey;
}

export function formatKeyComboLabel(combo: string): string {
  if (!combo) return '—';
  if (combo === '+') return '+';
  if (combo.endsWith('++')) {
    const prefix = combo.slice(0, -2);
    const modLabels = prefix.split('+').map((p) => p.charAt(0).toUpperCase() + p.slice(1));
    return [...modLabels, '+'].join('+');
  }
  const parts = combo.split('+');
  return parts
    .map((p) => {
      if (p === 'ctrl') return 'Ctrl';
      if (p === 'shift') return 'Shift';
      if (p === 'alt') return 'Alt';
      return p.toUpperCase();
    })
    .join('+');
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { tagName?: string; isContentEditable?: boolean };
  if (el.isContentEditable) return true;
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function eventToKeyCombo(e: KeyboardEvent): string | null {
  const key = e.key;
  if (key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta') {
    return null;
  }
  if (key.length !== 1) return null;
  const lower = key.toLowerCase();
  const isSymbolKey = lower === '+' || lower === '*' || lower === '-' || lower === '/';
  const mod = e.ctrlKey || e.metaKey;
  const parts: string[] = [];
  if (mod) parts.push('ctrl');
  // Avoid adding Shift+ when user pressed Shift to produce symbols like '+' or '*'
  if (e.shiftKey && !isSymbolKey) parts.push('shift');
  if (e.altKey) parts.push('alt');
  if (lower === '+') {
    return parts.length > 0 ? `${parts.join('+')}+` : '+';
  }
  parts.push(lower);
  const combo = parts.join('+');
  return VALID_COMBO_RE.test(combo) ? combo : null;
}

export function matchesKeybinding(e: KeyboardEvent, combo: string): boolean {
  const normalizedTarget = normalizeKeyCombo(combo);
  if (!normalizedTarget) return false;
  const pressed = eventToKeyCombo(e);
  if (!pressed) return false;
  return pressed === normalizedTarget;
}

export function findKeybindingConflict(
  bindings: Keybindings,
  action: KeybindingAction,
  candidateKey: string
): KeybindingAction | null {
  const normalized = normalizeKeyCombo(candidateKey);
  if (!normalized) return null;
  for (const other of KEYBINDING_ACTIONS) {
    if (other === action) continue;
    if (normalizeKeyCombo(bindings[other]) === normalized) {
      return other;
    }
  }
  return null;
}

export function sanitizeKeybindings(
  raw: unknown,
  fallback: Keybindings = DEFAULT_KEYBINDINGS
): Keybindings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  const result: Keybindings = { ...fallback };
  const used = new Set<string>();

  for (const action of KEYBINDING_ACTIONS) {
    const rawVal = obj[action];
    const candidate = typeof rawVal === 'string' ? normalizeKeyCombo(rawVal) : '';
    const isValid = candidate.length > 0 && (candidate === '+' || VALID_COMBO_RE.test(candidate));
    if (isValid && !used.has(candidate)) {
      result[action] = candidate;
      used.add(candidate);
    } else {
      const fb = normalizeKeyCombo(fallback[action]);
      if (fb && !used.has(fb)) {
        result[action] = fb;
        used.add(fb);
      }
    }
  }

  return result;
}
