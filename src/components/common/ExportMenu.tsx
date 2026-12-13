import React, { useState, useRef, useEffect } from 'react';
import { Download, FileSpreadsheet, FileText, FileCode, ChevronDown, Loader2 } from 'lucide-react';
import { Button } from './Button.js';
import { useAuth } from '../../context/AuthContext.js';

export interface ExportMenuProps {
  onExport: (format: 'xlsx' | 'pdf' | 'csv') => Promise<void> | void;
  isLoading?: boolean;
  label?: string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'outline' | 'primary' | 'secondary' | 'accent';
  className?: string;
}

export const ExportMenu: React.FC<ExportMenuProps> = ({
  onExport,
  isLoading = false,
  label,
  size = 'sm',
  variant = 'secondary',
  className = '',
}) => {
  const { tr } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [activeFormat, setActiveFormat] = useState<'xlsx' | 'pdf' | 'csv' | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const resolvedLabel = label || tr('Export', 'នាំចេញ');

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = async (format: 'xlsx' | 'pdf' | 'csv') => {
    setIsOpen(false);
    setActiveFormat(format);
    try {
      await onExport(format);
    } finally {
      setActiveFormat(null);
    }
  };

  return (
    <div ref={menuRef} className={`relative inline-block text-left ${className}`}>
      <Button
        variant={variant}
        size={size}
        onClick={() => setIsOpen(!isOpen)}
        disabled={isLoading || !!activeFormat}
        leftIcon={
          activeFormat ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )
        }
        rightIcon={<ChevronDown className="w-3 h-3 text-[#94A3B8]" />}
      >
        {activeFormat
          ? `${tr('Exporting', 'កំពុងនាំចេញ')} ${activeFormat.toUpperCase()}...`
          : resolvedLabel}
      </Button>

      {isOpen && (
        <div
          role="menu"
          aria-orientation="vertical"
          className="absolute right-0 mt-1.5 w-56 rounded-xl bg-[#0D1424] border border-[#263247] shadow-2xl py-1.5 z-40 focus:outline-none animate-in fade-in zoom-in-95 duration-100"
        >
          <div className="px-3 py-1 text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider">
            {tr('Choose Format', 'ជ្រើសរើសទម្រង់')}
          </div>

          <button
            type="button"
            role="menuitem"
            onClick={() => handleSelect('xlsx')}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F8FAFC] hover:bg-[#1E293B] transition-colors text-left cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#00C896]" />
            <div>
              <div className="font-medium">{tr('Excel Workbook (.xlsx)', 'ឯកសារ Excel (.xlsx)')}</div>
              <div className="text-[10px] text-[#94A3B8]">
                {tr('Multi-sheet with KPI summaries', 'សន្លឹកច្រើនជាមួយសង្ខេប KPI')}
              </div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => handleSelect('pdf')}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F8FAFC] hover:bg-[#1E293B] transition-colors text-left cursor-pointer"
          >
            <FileText className="w-4 h-4 text-rose-400" />
            <div>
              <div className="font-medium">{tr('Official PDF Document', 'ឯកសារ PDF ផ្លូវការ')}</div>
              <div className="text-[10px] text-[#94A3B8]">
                {tr('Formatted institution report', 'របាយការណ៍ស្ថាប័នតាមទម្រង់')}
              </div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => handleSelect('csv')}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs text-[#F8FAFC] hover:bg-[#1E293B] transition-colors text-left cursor-pointer"
          >
            <FileCode className="w-4 h-4 text-[#3B82F6]" />
            <div>
              <div className="font-medium">{tr('CSV Spreadsheet (.csv)', 'ឯកសារ CSV (.csv)')}</div>
              <div className="text-[10px] text-[#94A3B8]">{tr('Raw data export', 'នាំចេញទិន្នន័យឆៅ')}</div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};
