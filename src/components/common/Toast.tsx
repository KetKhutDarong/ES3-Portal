import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType, duration?: number) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info', duration: number = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
      const newToast: ToastMessage = { id, message, type, duration };

      setToasts((prev) => [...prev, newToast]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}
      <div
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onClose={() => removeToast(toast.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

const ToastItem: React.FC<{ toast: ToastMessage; onClose: () => void }> = ({ toast, onClose }) => {
  const icons = {
    success: <CheckCircle2 className="w-4 h-4 text-[#16845B] shrink-0" />,
    error: <AlertCircle className="w-4 h-4 text-[#C24141] shrink-0" />,
    warning: <AlertTriangle className="w-4 h-4 text-[#B7791F] shrink-0" />,
    info: <Info className="w-4 h-4 text-[#356A9A] shrink-0" />,
  };

  const borders = {
    success: 'border-[#16845B]/30 bg-white shadow-md',
    error: 'border-[#C24141]/30 bg-white shadow-md',
    warning: 'border-[#B7791F]/30 bg-white shadow-md',
    info: 'border-[#356A9A]/30 bg-white shadow-md',
  };

  return (
    <div
      role="status"
      className={`pointer-events-auto flex items-start justify-between gap-3 p-3.5 rounded-lg border text-sm text-[#202B38] animate-in slide-in-from-bottom-2 duration-200 ${borders[toast.type]}`}
    >
      <div className="flex items-start gap-2.5">
        <div className="mt-0.5">{icons[toast.type]}</div>
        <p className="text-xs font-medium leading-relaxed">{toast.message}</p>
      </div>

      <button
        onClick={onClose}
        className="text-slate-400 hover:text-slate-600 rounded p-0.5 transition-colors shrink-0"
        aria-label="Dismiss notification"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
