import React from 'react';
import { useAuth } from '../context/AuthContext.js';

export type AttendanceStatusKey = 'PRESENT' | 'PERMISSION' | 'EXCUSED' | 'ABSENT' | 'Pr' | 'P' | 'E' | 'A' | 'UNMARKED' | '-';

interface StatusBadgeProps {
  status: AttendanceStatusKey;
  showLabel?: boolean;
  size?: 'sm' | 'md' | 'lg';
  interactive?: boolean;
  onClick?: () => void;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  showLabel = false,
  size = 'md',
  interactive = false,
  onClick,
}) => {
  const { tr } = useAuth();

  // Normalize
  let code = 'A';
  let label = tr('Absent', 'អវត្តមាន');
  let colorClasses = 'bg-rose-50 text-rose-700 border-rose-200';

  if (status === 'PRESENT' || status === 'Pr') {
    code = 'Pr';
    label = tr('Present', 'វត្តមាន');
    colorClasses = 'bg-[#00C896]/15 text-[#00C896] border-[#00C896]/30';
  } else if (status === 'PERMISSION' || status === 'P') {
    code = 'P';
    label = tr('Permission', 'សុំច្បាប់');
    colorClasses = 'bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/30';
  } else if (status === 'EXCUSED' || status === 'E') {
    code = 'E';
    label = tr('Excused', 'លើកលែង');
    colorClasses = 'bg-[#F59E0B]/15 text-[#F59E0B] border-[#F59E0B]/30';
  } else if (status === 'UNMARKED' || status === '-') {
    code = '-';
    label = tr('Unmarked', 'មិនទាន់កត់ត្រា');
    colorClasses = 'bg-[#1E293B] text-[#94A3B8] border-[#263247]';
  } else {
    code = 'A';
    label = tr('Absent', 'អវត្តមាន');
    colorClasses = 'bg-rose-500/15 text-rose-400 border-rose-500/30';
  }

  const sizeClasses =
    size === 'sm'
      ? 'px-2 py-0.5 text-xs font-mono font-semibold'
      : size === 'lg'
      ? 'px-3.5 py-1.5 text-sm font-mono font-bold'
      : 'px-2.5 py-1 text-xs font-mono font-semibold';

  const Component = interactive ? 'button' : 'span';

  return (
    <Component
      onClick={interactive ? onClick : undefined}
      className={`inline-flex items-center justify-center gap-1.5 border rounded-md transition-colors ${sizeClasses} ${colorClasses} ${
        interactive ? 'hover:brightness-95 cursor-pointer shadow-xs active:scale-95' : ''
      }`}
      title={`${label} (${code})`}
    >
      <span>{code}</span>
      {showLabel && <span className="font-sans font-normal opacity-90 text-[11px]">{label}</span>}
    </Component>
  );
};
