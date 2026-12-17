/* Brex Design System – High Contrast, Geometric Inter, Action Orange (#FF5900), Solid Surfaces */

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
}

export const Modal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'md',
}) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    // Move keyboard focus inside the dialog if current focus sits outside it
    const container = dialogRef.current;
    if (container && !container.contains(document.activeElement)) {
      const firstFocusable = container.querySelector<HTMLElement>(
        'button, [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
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

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus?.();
    };
  }, [isOpen]);

  // Lock body scroll while modal is active
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const maxWidthClass = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
  }[maxWidth];

  return (
    <div className="fixed inset-0 z-[50] flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#15191E]/60 backdrop-blur-sm transition-opacity duration-150"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Mobile Bottom Sheet (<640px) & Desktop Centered Modal (>=640px) */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitle ? descId : undefined}
        className={`relative w-full ${maxWidthClass} bg-[#FFFFFF] border border-b-0 sm:border-b border-[#B9BBC6] rounded-t-[16px] sm:rounded-[12px] shadow-tcn-overlay overflow-hidden z-10 flex flex-col max-h-[92dvh] sm:max-h-[90dvh] tcn-reveal`}
      >
        {/* Mobile bottom-sheet drag indicator */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 bg-[#FFFFFF] shrink-0" aria-hidden="true">
          <span className="w-10 h-1 rounded-full bg-[#B9BBC6]/80" />
        </div>

        {/* Sticky Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-[#B9BBC6] bg-[#FFFFFF] shrink-0 gap-2">
          <div className="pr-2 min-w-0">
            <h3 id={titleId} className="text-[16px] sm:text-[18px] font-semibold text-[#000000] tracking-[-0.015em] leading-[1.25]">{title}</h3>
            {subtitle && <p id={descId} className="text-[12px] text-[#60646C] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-[8px] [@media(hover:hover)]:hover:bg-[#15191E]/[0.08] active:bg-[#15191E]/[0.12] flex items-center justify-center text-[#60646C] hover:text-[#15191E] transition-colors shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div
          tabIndex={0}
          className={`p-4 sm:p-6 overflow-y-auto overflow-x-clip flex-1 bg-[#FFFFFF] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#FF5900]/40 ${footer ? '' : 'pb-[max(env(safe-area-inset-bottom,0px),1.25rem)] sm:pb-6'}`}
        >
          {children}
        </div>

        {/* Optional Pinned Action Footer (remains visible above mobile soft keyboards) */}
        {footer && (
          <div className="px-4 sm:px-6 py-3 pb-[max(env(safe-area-inset-bottom,0px),0.75rem)] border-t border-[#B9BBC6] bg-[#FFFFFF] shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
