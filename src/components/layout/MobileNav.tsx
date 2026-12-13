import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { Sidebar } from './Sidebar.js';
import { useAuth } from '../../context/AuthContext.js';

export interface MobileNavProps {
  isOpen: boolean;
  onClose: () => void;
  currentTab: string;
  onTabChange: (tab: string) => void;
  onOpenScanner?: () => void;
}

export const MobileNav: React.FC<MobileNavProps> = ({
  isOpen,
  onClose,
  currentTab,
  onTabChange,
  onOpenScanner,
}) => {
  const { tr } = useAuth();

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex"
      role="dialog"
      aria-modal="true"
      aria-label={tr('Mobile Navigation', 'ម៉ឺនុយទូរស័ព្ទ')}
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="relative flex-1 flex flex-col max-w-xs w-full bg-[#0D1424] border-r border-[#263247] z-10 animate-in slide-in-from-left duration-200">
        <div className="absolute top-3 right-3 z-20">
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label={tr('Close navigation', 'បិទម៉ឺនុយ')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <Sidebar
          currentTab={currentTab}
          onTabChange={(tab) => {
            onTabChange(tab);
            onClose();
          }}
          onOpenScanner={() => {
            onOpenScanner?.();
            onClose();
          }}
          className="h-full border-r-0"
        />
      </div>
    </div>
  );
};
