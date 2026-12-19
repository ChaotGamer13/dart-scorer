import React, { useEffect } from 'react';

interface BaseModalProps {
  isOpen: boolean;
  ariaLabel: string;
  onClose?: () => void;
  closeOnEscape?: boolean;
  backdropClassName?: string;
  panelClassName?: string;
  children: React.ReactNode;
}

const BaseModal: React.FC<BaseModalProps> = ({
  isOpen,
  ariaLabel,
  onClose,
  closeOnEscape = true,
  backdropClassName = 'bg-black/75',
  panelClassName = 'max-w-sm',
  children,
}) => {
  useEffect(() => {
    if (!isOpen || !closeOnEscape || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeOnEscape, isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 ${backdropClassName} flex justify-center items-center z-50 p-4`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
    >
      <div className={`terminal-panel rounded-lg p-6 w-full ${panelClassName}`}>{children}</div>
    </div>
  );
};

export default BaseModal;
