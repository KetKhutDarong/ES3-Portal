import React from 'react';
import { Search, X, RotateCcw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';

export interface FilterOption {
  label: string;
  value: string;
}

export interface FilterConfig {
  id: string;
  label: string;
  options: FilterOption[];
  value: string;
}

export interface SearchFilterBarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: FilterConfig[];
  onFilterChange?: (filterId: string, value: string) => void;
  onReset?: () => void;
  activeFilterCount?: number;
  className?: string;
}

export const SearchFilterBar: React.FC<SearchFilterBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder,
  filters = [],
  onFilterChange,
  onReset,
  activeFilterCount = 0,
  className = '',
}) => {
  const { tr } = useAuth();
  const resolvedPlaceholder = searchPlaceholder || tr('Search by name, ID, or code...', 'ស្វែងរកតាមឈ្មោះ លេខសម្គាល់ ឬកូដ...');

  return (
    <div
      className={`bg-white p-3 sm:p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between ${className}`}
    >
      {/* Search Input */}
      <div className="relative flex-1 min-w-[240px]">
        <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={resolvedPlaceholder}
          className="w-full pl-9 pr-8 py-2 text-sm bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 focus:border-[#159A9C] focus:ring-1 focus:ring-[#159A9C] rounded-lg transition-colors placeholder:text-slate-400 text-[#202B38]"
        />
        {searchValue && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors"
            aria-label={tr('Clear search', 'សម្អាតការស្វែងរក')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Filter Selects */}
      {filters.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {filters.map((filter) => (
            <div key={filter.id} className="relative min-w-[130px]">
              <select
                value={filter.value}
                onChange={(e) => onFilterChange?.(filter.id, e.target.value)}
                aria-label={filter.label}
                className="w-full text-xs font-medium bg-slate-50 hover:bg-white border border-slate-200 focus:border-[#159A9C] focus:ring-1 focus:ring-[#159A9C] text-[#202B38] py-2 pl-2.5 pr-7 rounded-lg cursor-pointer transition-colors"
              >
                {filter.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          ))}

          {onReset && (activeFilterCount > 0 || searchValue) && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#202B38] hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{tr('Reset', 'កំណត់ឡើងវិញ')}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
