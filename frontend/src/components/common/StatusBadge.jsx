import React from 'react';
import { STATUS_DETAILS } from '../../constants/status.js';

export const StatusBadge = ({
  status,
  showLabel = false,
  size = 'md',
  interactive = false,
  onClick,
}) => {
  const normKey = status === 'PRESENT' ? 'Pr' : status === 'PERMISSION' ? 'P' : status === 'EXCUSED' ? 'E' : status === 'ABSENT' ? 'A' : status;
  const detail = STATUS_DETAILS[normKey] || {
    code: normKey || '-',
    label: 'Unmarked',
    colorClass: 'bg-slate-50 text-slate-500 border-slate-200',
  };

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
      className={`inline-flex items-center justify-center gap-1.5 border rounded-md transition-colors ${sizeClasses} ${detail.colorClass} ${
        interactive ? 'hover:brightness-95 cursor-pointer shadow-xs active:scale-95' : ''
      }`}
      title={`${detail.label} (${detail.code})`}
    >
      <span>{detail.code}</span>
      {showLabel && <span className="font-sans font-normal opacity-90 text-[11px]">{detail.label}</span>}
    </Component>
  );
};
