import { useEffect } from 'react';

export function useUndoShortcut(
  enabled: boolean,
  onUndo: () => void,
  onRedo?: () => void,
  redoEnabled: boolean = false
): void {
  useEffect(() => {
    if (!enabled && !(onRedo && redoEnabled)) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();

      if (key === 'z' && !e.shiftKey) {
        if (!enabled) return;
        e.preventDefault();
        onUndo();
      } else if (onRedo && redoEnabled && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        onRedo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled, onUndo, onRedo, redoEnabled]);
}
