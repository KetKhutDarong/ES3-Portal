import React, { useEffect } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import { Button } from './Button.js';
import { useAuth } from '../../context/AuthContext.js';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: string;
  consequence?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  isLoading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  consequence,
  confirmLabel,
  cancelLabel,
  variant = 'primary',
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  const { tr } = useAuth();
  const resolvedConfirmLabel = confirmLabel || tr('Confirm', 'បញ្ជាក់');
  const resolvedCancelLabel = cancelLabel || tr('Cancel', 'បោះបង់');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isLoading) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const iconVariants = {
    danger: <AlertTriangle className="w-5 h-5 text-rose-400" />,
    warning: <AlertTriangle className="w-5 h-5 text-[#F59E0B]" />,
    primary: <Info className="w-5 h-5 text-[#3B82F6]" />,
  };

  const bgVariants = {
    danger: 'bg-rose-500/15 border border-rose-500/30',
    warning: 'bg-[#F59E0B]/15 border border-[#F59E0B]/30',
    primary: 'bg-[#3B82F6]/15 border border-[#3B82F6]/30',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090D]/85 backdrop-blur-md animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div
        className="w-full max-w-md bg-[#0D1424] rounded-2xl shadow-2xl border border-[#263247] overflow-hidden transform transition-all"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <div className={`p-2.5 rounded-xl shrink-0 ${bgVariants[variant]}`}>
              {iconVariants[variant]}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between">
                <h3
                  id="confirm-dialog-title"
                  className="text-base font-bold text-[#F8FAFC]"
                >
                  {title}
                </h3>
                <button
                  onClick={onCancel}
                  disabled={isLoading}
                  className="text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg p-1 -mr-1 transition-colors hover:bg-[#1E293B] cursor-pointer"
                  aria-label={tr('Close dialog', 'បិទប្រអប់សារ')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="mt-2 text-xs sm:text-sm text-[#94A3B8] leading-relaxed">
                {message}
              </p>

              {consequence && (
                <div className="mt-3 p-2.5 rounded-xl bg-[#07090D] border border-[#263247] text-xs text-[#94A3B8]">
                  <span className="font-semibold text-[#F8FAFC]">{tr('Note: ', 'ចំណាំ៖ ')}</span>
                  {consequence}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="bg-[#07090D] px-5 py-3.5 sm:px-6 flex items-center justify-end gap-2.5 border-t border-[#263247]">
          <Button
            variant="secondary"
            size="sm"
            onClick={onCancel}
            disabled={isLoading}
          >
            {resolvedCancelLabel}
          </Button>
          <Button
            variant={variant === 'danger' ? 'danger' : variant === 'warning' ? 'accent' : 'primary'}
            size="sm"
            onClick={onConfirm}
            isLoading={isLoading}
          >
            {resolvedConfirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};
