import { useEffect } from 'react';
import {
  DEFAULT_KEYBINDINGS,
  isEditableEventTarget,
  matchesKeybinding,
} from '../lib/keybindings';
import { useSettings } from './useSettings';

export function useUndoShortcut(
  enabled: boolean,
  onUndo: () => void,
  onRedo?: () => void,
  redoEnabled: boolean = false
): void {
  const { settings } = useSettings();
  const bindings = settings.keybindings ?? DEFAULT_KEYBINDINGS;

  useEffect(() => {
    if (!enabled && !(onRedo && redoEnabled)) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target)) return;
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      const isUndoCombo =
        matchesKeybinding(e, bindings.undo) ||
        (mod && !e.altKey && !e.shiftKey && key === 'z');
      const isRedoCombo =
        matchesKeybinding(e, bindings.redo) ||
        (mod && !e.altKey && (key === 'y' || (key === 'z' && e.shiftKey)));

      if (isUndoCombo) {
        if (!enabled) return;
        e.preventDefault();
        onUndo();
      } else if (onRedo && redoEnabled && isRedoCombo) {
        e.preventDefault();
        onRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bindings.redo, bindings.undo, enabled, onUndo, onRedo, redoEnabled]);
}
