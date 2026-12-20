import React from 'react';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  trend?: {
    value: string;
    isPositive?: boolean;
    label?: string;
  };
  accentColor?: 'primary' | 'secondary' | 'accent' | 'success' | 'warning' | 'danger';
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  accentColor = 'primary',
  className = '',
}) => {
  // Value accent colors - applied selectively to value text or subtle status, not full-width border stripes
  const valueColorMap = {
    primary: 'text-[#F8FAFC]',
    secondary: 'text-[#F8FAFC]',
    accent: 'text-[#00C896]',
    success: 'text-[#00C896]',
    warning: 'text-[#F59E0B]',
    danger: 'text-rose-400',
  };

  const iconContainerBg = {
    primary: 'bg-[#1E293B] text-[#3B82F6]',
    secondary: 'bg-[#1E293B] text-[#8B5CF6]',
    accent: 'bg-[#1E293B] text-[#00C896]',
    success: 'bg-[#1E293B] text-[#00C896]',
    warning: 'bg-[#1E293B] text-[#F59E0B]',
    danger: 'bg-[#1E293B] text-rose-400',
  };

  return (
    <div
      className={`bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 shadow-xs transition-colors hover:border-[#3B82F6]/30 flex flex-col justify-between ${className}`}
    >
      <div>
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <span className="text-xs font-medium text-[#94A3B8] tracking-normal truncate">
            {title}
          </span>
          {icon && (
            <div className={`p-1.5 rounded-lg shrink-0 border border-[#263247]/60 ${iconContainerBg[accentColor]}`}>
              {icon}
            </div>
          )}
        </div>

        <div className={`text-2xl sm:text-3xl font-bold font-mono tracking-tight tabular-nums ${valueColorMap[accentColor]}`}>
          {value}
        </div>
      </div>

      {(subtitle || trend) && (
        <div className="mt-3 pt-2.5 border-t border-[#263247]/50 flex items-center gap-2 text-xs text-[#94A3B8]">
          {trend && (
            <span
              className={`font-semibold font-mono tabular-nums ${
                trend.isPositive ? 'text-[#00C896]' : 'text-rose-400'
              }`}
            >
              {trend.value}
            </span>
          )}
          {trend && subtitle && <span aria-hidden="true" className="text-slate-600">·</span>}
          {subtitle && <span className="truncate">{subtitle}</span>}
        </div>
      )}
    </div>
  );
};

