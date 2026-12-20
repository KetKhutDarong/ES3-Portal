import React from 'react';
import { useAuth } from '../../context/AuthContext.js';

export type AttendanceStatusType = 'PRESENT' | 'PERMISSION' | 'EXCUSED' | 'ABSENT';

export interface AttendanceStatusSelectorProps {
  value: AttendanceStatusType | string;
  onChange: (status: AttendanceStatusType) => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const AttendanceStatusSelector: React.FC<AttendanceStatusSelectorProps> = ({
  value,
  onChange,
  disabled = false,
  size = 'md',
  className = '',
}) => {
  const { tr } = useAuth();
  const options: Array<{
    status: AttendanceStatusType;
    code: 'Pr' | 'P' | 'E' | 'A';
    label: string;
    activeClass: string;
  }> = [
    {
      status: 'PRESENT',
      code: 'Pr',
      label: tr('Present', 'វត្តមាន'),
      activeClass: 'bg-[#16845B] text-white shadow-xs',
    },
    {
      status: 'PERMISSION',
      code: 'P',
      label: tr('Permission', 'សុំច្បាប់'),
      activeClass: 'bg-[#356A9A] text-white shadow-xs',
    },
    {
      status: 'EXCUSED',
      code: 'E',
      label: tr('Excused', 'មានច្បាប់អនុញ្ញាត'),
      activeClass: 'bg-[#B7791F] text-white shadow-xs',
    },
    {
      status: 'ABSENT',
      code: 'A',
      label: tr('Absent', 'អវត្តមាន'),
      activeClass: 'bg-[#C24141] text-white shadow-xs',
    },
  ];

  const sizeClasses = {
    sm: 'p-0.5 text-xs',
    md: 'p-1 text-xs',
  };

  const btnPadding = {
    sm: 'px-2 py-1',
    md: 'px-3 py-1.5',
  };

  return (
    <div
      role="radiogroup"
      aria-label={tr('Attendance Status Selector', 'ឧបករណ៍ជ្រើសរើសស្ថានភាពវត្តមាន')}
      className={`inline-flex items-center rounded-lg bg-slate-100 border border-slate-200 ${sizeClasses[size]} ${className}`}
    >
      {options.map((opt) => {
        const isSelected = value === opt.status;
        return (
          <button
            key={opt.status}
            type="button"
            role="radio"
            aria-checked={isSelected}
            disabled={disabled}
            onClick={() => onChange(opt.status)}
            className={`
              flex items-center gap-1.5 font-medium rounded-md transition-all duration-150 cursor-pointer select-none
              ${btnPadding[size]}
              ${
                isSelected
                  ? opt.activeClass
                  : 'text-[#64748B] hover:text-[#202B38] hover:bg-slate-200/50'
              }
              ${disabled ? 'opacity-50 cursor-not-allowed' : ''}
            `}
          >
            <span className="font-bold">{opt.code}</span>
            <span className="hidden sm:inline font-normal">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};
