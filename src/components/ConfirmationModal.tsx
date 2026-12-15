import React from 'react';

interface ConfirmationModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmText?: string;
  cancelText?: string;
  confirmVariant?: 'danger' | 'success' | 'warning' | 'accent';
}

const CONFIRM_BUTTON_CLASSES: Record<NonNullable<ConfirmationModalProps['confirmVariant']>, string> = {
  danger: 'bg-board-red hover:bg-board-red-hover border-board-red',
  success: 'bg-board-green hover:bg-board-green-hover border-board-green',
  warning: 'bg-board-amber hover:bg-board-amber-hover border-board-amber',
  accent: 'bg-accent hover:bg-accent-hover border-accent',
};

const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  title,
  message,
  onConfirm,
  onCancel,
  confirmText = 'Bestätigen',
  cancelText = 'Abbrechen',
  confirmVariant = 'danger',
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex justify-center items-center z-50 p-4">
      <div className="terminal-panel rounded-lg p-6 w-full max-w-sm">
        <h2 className="text-lg font-bold uppercase tracking-wider text-ink mb-2">{title}</h2>
        <p className="text-sm text-ink-muted mb-6">{message}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[44px] px-4 border border-line bg-surface hover:bg-surface-hover text-ink font-semibold rounded-md transition-colors"
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[44px] px-4 border text-sisal font-bold rounded-md transition-colors ${CONFIRM_BUTTON_CLASSES[confirmVariant]}`}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmationModal;
