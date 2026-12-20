import React, { useEffect, useState } from 'react';
import {
  DEFAULT_KEYBINDINGS,
  KEYBINDING_ACTIONS,
  KeybindingAction,
  Keybindings,
  USB_NUMPAD_PRESET,
  eventToKeyCombo,
  findKeybindingConflict,
  formatKeyComboLabel,
  isEditableEventTarget,
} from '../lib/keybindings';
import { useSettings } from '../hooks/useSettings';
import { useI18n } from '../hooks/useI18n';

const KeybindingsSection: React.FC = () => {
  const { settings, updateSetting, playSound } = useSettings();
  const { t } = useI18n();
  const [listeningAction, setListeningAction] = useState<KeybindingAction | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  const bindings: Keybindings = settings.keybindings ?? DEFAULT_KEYBINDINGS;

  useEffect(() => {
    if (!listeningAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableEventTarget(e.target)) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setListeningAction(null);
        setConflictMessage(null);
        return;
      }
      const combo = eventToKeyCombo(e);
      if (!combo) return;
      e.preventDefault();

      const conflict = findKeybindingConflict(bindings, listeningAction, combo);
      if (conflict) {
        playSound('bust', 'sfx');
        setConflictMessage(
          t('settings.keybindingsConflict', {
            key: formatKeyComboLabel(combo),
            action: t(`settings.keyAction.${conflict}`),
          })
        );
        return;
      }

      playSound('click', 'ui');
      updateSetting('keybindings', { ...bindings, [listeningAction]: combo });
      setListeningAction(null);
      setConflictMessage(null);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bindings, listeningAction, playSound, t, updateSetting]);

  const applyPreset = (preset: Keybindings) => {
    playSound('click', 'ui');
    setListeningAction(null);
    setConflictMessage(null);
    updateSetting('keybindings', { ...preset });
  };

  return (
    <div className="terminal-panel rounded-xl p-5 flex flex-col gap-3">
      <div className="border-b border-line pb-2">
        <p className="text-xs font-bold uppercase tracking-wider text-accent">
          {t('settings.keybindings')}
        </p>
        <p className="text-xs text-ink-muted mt-0.5">{t('settings.keybindingsDesc')}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => applyPreset(USB_NUMPAD_PRESET)}
          className="min-h-[38px] px-3 rounded-md border border-accent bg-accent/15 hover:bg-accent/25 text-accent text-xs font-bold uppercase tracking-wider transition-colors"
        >
          {t('settings.keybindingsPresetNumpad')}
        </button>
        <button
          type="button"
          onClick={() => applyPreset(DEFAULT_KEYBINDINGS)}
          className="min-h-[38px] px-3 rounded-md border border-line bg-surface hover:bg-surface-hover text-ink text-xs font-bold uppercase tracking-wider transition-colors"
        >
          {t('settings.keybindingsReset')}
        </button>
      </div>

      {conflictMessage && (
        <div
          role="alert"
          className="p-2.5 rounded-md border border-board-red bg-board-red/15 text-board-red text-xs font-semibold"
        >
          {conflictMessage}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {KEYBINDING_ACTIONS.map((action) => {
          const isListening = listeningAction === action;
          return (
            <div
              key={action}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-line bg-surface"
            >
              <span className="text-xs font-bold uppercase tracking-wider text-ink">
                {t(`settings.keyAction.${action}`)}
              </span>
              <button
                type="button"
                onClick={() => {
                  playSound('click', 'ui');
                  setConflictMessage(null);
                  setListeningAction(isListening ? null : action);
                }}
                className={`min-h-[32px] min-w-[84px] px-2.5 rounded border font-mono text-xs font-bold transition-colors ${
                  isListening
                    ? 'border-accent bg-accent text-sisal animate-pulse'
                    : 'border-line-strong bg-panel hover:bg-surface-hover text-ink'
                }`}
              >
                {isListening
                  ? t('settings.keybindingsListening')
                  : formatKeyComboLabel(bindings[action])}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default KeybindingsSection;
