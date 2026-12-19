import React, { useEffect, useRef } from 'react';

interface BaseModalProps {
  isOpen: boolean;
  ariaLabel: string;
  onClose?: () => void;
  closeOnEscape?: boolean;
  backdropClassName?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const BaseModal: React.FC<BaseModalProps> = ({
  isOpen,
  ariaLabel,
  onClose,
  closeOnEscape = true,
  backdropClassName = 'bg-black/75 backdrop-blur-[2px]',
  panelClassName = 'max-w-sm',
  children,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const panel = panelRef.current;
    const prevFocused = document.activeElement as HTMLElement | null;

    if (panel && !panel.contains(document.activeElement)) {
      const firstFocusable = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      firstFocusable?.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape && onClose) {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && panel) {
        const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevFocused?.focus?.();
    };
  }, [closeOnEscape, isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 ${backdropClassName} flex justify-center items-center z-50 p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div
        ref={panelRef}
        className={`terminal-panel rounded-lg p-6 w-full animate-modal-pop shadow-2xl ${panelClassName}`}
      >
        {children}
      </div>
    </div>
  );
};

export default BaseModal;
