import React from 'react';
import { useAuth } from '../../context/AuthContext.js';

export type AttendanceStatusCode = 'Pr' | 'P' | 'E' | 'A' | 'PRESENT' | 'PERMISSION' | 'EXCUSED' | 'ABSENT';
export type GeneralStatus = AttendanceStatusCode | 'ACTIVE' | 'CLOSED' | 'CANCELLED' | 'DRAFT' | 'Active' | 'Inactive' | string;

export interface StatusBadgeProps {
  status: GeneralStatus;
  showDot?: boolean;
  showLabel?: boolean;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  showDot = true,
  showLabel = true,
  size = 'sm',
  className = '',
}) => {
  const { tr } = useAuth();
  const norm = String(status).toUpperCase();

  // Color mapping according to the specified academic palette:
  // Success: #16845B, Warning: #B7791F, Danger: #C24141, Info/Secondary: #356A9A
  let label = status;
  let dotColor = 'bg-slate-400';
  let textColor = 'text-[#64748B]';

  switch (norm) {
    case 'PR':
    case 'PRESENT':
      label = norm === 'PR' ? tr('Pr · Present', 'Pr · វត្តមាន') : tr('Present (Pr)', 'វត្តមាន (Pr)');
      dotColor = 'bg-[#00C896]';
      textColor = 'text-[#00C896] font-semibold';
      break;
    case 'P':
    case 'PERMISSION':
      label = norm === 'P' ? tr('P · Permission', 'P · សុំច្បាប់') : tr('Permission (P)', 'សុំច្បាប់ (P)');
      dotColor = 'bg-[#3B82F6]';
      textColor = 'text-[#3B82F6] font-semibold';
      break;
    case 'E':
    case 'EXCUSED':
      label = norm === 'E' ? tr('E · Excused', 'E · លើកលែង') : tr('Excused (E)', 'លើកលែង (E)');
      dotColor = 'bg-[#F59E0B]';
      textColor = 'text-[#F59E0B] font-semibold';
      break;
    case 'A':
    case 'ABSENT':
      label = norm === 'A' ? tr('A · Absent', 'A · អវត្តមាន') : tr('Absent (A)', 'អវត្តមាន (A)');
      dotColor = 'bg-rose-500';
      textColor = 'text-rose-400 font-semibold';
      break;
    case 'ACTIVE':
    case 'OPEN':
      label = tr('Active Session', 'សម័យប្រជុំសកម្ម');
      dotColor = 'bg-[#00C896] animate-pulse';
      textColor = 'text-[#00C896] font-semibold';
      break;
    case 'CLOSED':
    case 'FINALIZED':
      label = tr('Finalized', 'បានបញ្ចប់');
      dotColor = 'bg-[#94A3B8]';
      textColor = 'text-[#94A3B8] font-medium';
      break;
    case 'CANCELLED':
      label = tr('No Class · Cancelled', 'ផ្អាកការបង្រៀន');
      dotColor = 'bg-[#F59E0B]';
      textColor = 'text-[#F59E0B] font-medium';
      break;
    case 'TRUE':
      label = tr('Active', 'សកម្ម');
      dotColor = 'bg-[#00C896]';
      textColor = 'text-[#00C896] font-medium';
      break;
    case 'FALSE':
      label = tr('Inactive', 'អសកម្ម');
      dotColor = 'bg-[#263247]';
      textColor = 'text-[#94A3B8] font-medium';
      break;
    default:
      label = status;
      dotColor = 'bg-slate-400';
      textColor = 'text-slate-600 font-medium';
  }

  const sizeClasses = {
    xs: 'text-[11px] gap-1.5',
    sm: 'text-xs gap-1.5',
    md: 'text-sm gap-2',
  };

  return (
    <span
      className={`inline-flex items-center ${sizeClasses[size]} ${textColor} ${className}`}
    >
      {showDot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`}
          aria-hidden="true"
        />
      )}
      {showLabel && <span>{label}</span>}
    </span>
  );
};
