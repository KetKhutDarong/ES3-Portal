import React from 'react';

export interface LoadingSkeletonProps {
  variant?: 'table' | 'cards' | 'kpi' | 'line';
  rows?: number;
  className?: string;
}

export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({
  variant = 'line',
  rows = 4,
  className = '',
}) => {
  if (variant === 'table') {
    return (
      <div className={`space-y-3 animate-pulse ${className}`}>
        <div className="h-9 bg-[#1E293B] rounded-lg w-full border border-[#263247]" />
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 bg-[#0D1424] rounded-lg w-full flex items-center gap-4 px-4 border border-[#263247]/60">
            <div className="h-3 bg-[#1E293B] rounded w-8" />
            <div className="h-3 bg-[#1E293B] rounded w-24" />
            <div className="h-3 bg-[#1E293B] rounded w-36" />
            <div className="h-3 bg-[#1E293B] rounded w-20 ml-auto" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'kpi') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse ${className}`}>
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="bg-[#0D1424] p-4 rounded-xl border border-[#263247] space-y-3">
            <div className="flex items-center justify-between">
              <div className="h-3 bg-[#1E293B] rounded w-24" />
              <div className="w-6 h-6 bg-[#1E293B] rounded" />
            </div>
            <div className="h-7 bg-[#1E293B] rounded w-16" />
            <div className="h-2.5 bg-[#1E293B] rounded w-32" />
          </div>
        ))}
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div className={`grid grid-cols-1 md:grid-cols-3 gap-4 animate-pulse ${className}`}>
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="bg-[#0D1424] p-5 rounded-xl border border-[#263247] space-y-3">
            <div className="h-4 bg-[#1E293B] rounded w-2/3" />
            <div className="h-3 bg-[#1E293B] rounded w-1/2" />
            <div className="h-16 bg-[#1E293B]/60 rounded-lg w-full" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className={`space-y-2 animate-pulse ${className}`}>
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-3.5 bg-slate-200 rounded"
          style={{ width: `${Math.max(40, 100 - i * 15)}%` }}
        />
      ))}
    </div>
  );
};
