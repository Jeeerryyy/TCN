/* Brex Design System – High Contrast Toast Notification Engine */

import React, { useContext, useState, useCallback } from 'react';
import { createHmrContext } from '../utils/hmrContext';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  duration?: number;
}

interface ToastContextType {
  toasts: ToastItem[];
  addToast: (toast: Omit<ToastItem, 'id'>) => string;
  removeToast: (id: string) => void;
  success: (message: string, title?: string) => string;
  error: (message: string, title?: string) => string;
  warning: (message: string, title?: string) => string;
  info: (message: string, title?: string) => string;
}

const ToastContext = createHmrContext<ToastContextType>('ToastContext');

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ type, title, message, duration = 4000 }: Omit<ToastItem, 'id'>) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      setToasts((prev) => [...prev.slice(-4), { id, type, title, message, duration }]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
      return id;
    },
    [removeToast]
  );

  const success = useCallback(
    (message: string, title = 'Operation Successful') => addToast({ type: 'success', title, message }),
    [addToast]
  );

  const error = useCallback(
    (message: string, title = 'Attention Required') => addToast({ type: 'error', title, message, duration: 6000 }),
    [addToast]
  );

  const warning = useCallback(
    (message: string, title = 'Warning') => addToast({ type: 'warning', title, message }),
    [addToast]
  );

  const info = useCallback(
    (message: string, title = 'Notice') => addToast({ type: 'info', title, message }),
    [addToast]
  );

  return (
    <ToastContext.Provider value={{ toasts, addToast, removeToast, success, error, warning, info }}>
      {children}
      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};

/* --- TOAST CONTAINER & FLOATING TOAST CARDS --- */
interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onDismiss }) => {
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-4 right-3 left-3 sm:left-auto sm:right-4 z-[70] flex flex-col gap-2.5 sm:max-w-sm sm:w-full pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const config = {
          success: {
            icon: CheckCircle2,
            iconClass: 'text-[#096B1A]',
            badgeBg: 'bg-[#D1F4D2] border-[#0D9926]/30',
            barBg: 'bg-[#0D9926]',
          },
          error: {
            icon: AlertCircle,
            iconClass: 'text-[#CF1322]',
            badgeBg: 'bg-[#FFF1F0] border-[#CF1322]/30',
            barBg: 'bg-[#CF1322]',
          },
          warning: {
            icon: AlertTriangle,
            iconClass: 'text-[#C44200]',
            badgeBg: 'bg-[#FFF4ED] border-[#FF5900]/30',
            barBg: 'bg-[#FF5900]',
          },
          info: {
            icon: Info,
            iconClass: 'text-[#0052CC]',
            badgeBg: 'bg-[#D5E8FB] border-[#006EF5]/30',
            barBg: 'bg-[#006EF5]',
          },
        }[toast.type];

        const IconComponent = config.icon;

        return (
          <div
            key={toast.id}
            className="pointer-events-auto bg-[#FFFFFF] border border-[#B9BBC6] rounded-[8px] p-3 shadow-tcn-overlay flex items-start gap-2.5 transform transition-all duration-150"
            role="alert"
          >
            <div className={`w-8 h-8 rounded-[6px] flex items-center justify-center shrink-0 border ${config.badgeBg}`}>
              <IconComponent className={`w-4 h-4 ${config.iconClass}`} aria-hidden="true" />
            </div>

            <div className="flex-1 min-w-0 pr-1 pt-0.5">
              <h4 className="text-[14px] font-semibold text-[#000000] leading-tight">{toast.title}</h4>
              {toast.message && (
                <p className="text-[12px] text-[#60646C] mt-0.5 leading-normal break-words">{toast.message}</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="min-w-[44px] min-h-[44px] -my-1.5 -mr-1.5 text-[#60646C] hover:text-[#15191E] rounded-[6px] [@media(hover:hover)]:hover:bg-[#F3F3F7] flex items-center justify-center transition-colors shrink-0"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
