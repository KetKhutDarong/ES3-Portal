import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalRecords?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  totalRecords,
  pageSize,
  onPageChange,
  className = '',
}) => {
  const { tr } = useAuth();

  if (totalPages <= 1) {
    if (totalRecords !== undefined) {
      return (
        <div className={`py-3 px-4 text-xs text-[#94A3B8] text-right ${className}`}>
          {tr('Total:', 'សរុប៖')} <span className="font-semibold text-[#F8FAFC]">{totalRecords}</span>{' '}
          {tr('records', 'កំណត់ត្រា')}
        </div>
      );
    }
    return null;
  }

  const startRecord = pageSize ? (currentPage - 1) * pageSize + 1 : undefined;
  const endRecord =
    pageSize && totalRecords
      ? Math.min(currentPage * pageSize, totalRecords)
      : undefined;

  return (
    <nav
      aria-label={tr('Pagination Navigation', 'ការរុករកទំព័រ')}
      className={`flex flex-col sm:flex-row items-center justify-between gap-3 py-3.5 px-4 bg-[#0D1424] border-t border-[#263247] ${className}`}
    >
      <div className="text-xs text-[#94A3B8]">
        {startRecord && endRecord && totalRecords ? (
          <>
            {tr('Showing', 'កំពុងបង្ហាញ')}{' '}
            <span className="font-semibold text-[#F8FAFC]">{startRecord}</span>{' '}
            {tr('to', 'ដល់')}{' '}
            <span className="font-semibold text-[#F8FAFC]">{endRecord}</span>{' '}
            {tr('of', 'នៃ')}{' '}
            <span className="font-semibold text-[#F8FAFC]">{totalRecords}</span>{' '}
            {tr('records', 'កំណត់ត្រា')}
          </>
        ) : (
          <>
            {tr('Page', 'ទំព័រ')}{' '}
            <span className="font-semibold text-[#F8FAFC]">{currentPage}</span>{' '}
            {tr('of', 'នៃ')}{' '}
            <span className="font-semibold text-[#F8FAFC]">{totalPages}</span>
          </>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage <= 1}
          aria-label={tr('Previous page', 'ទំព័រមុន')}
          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-[#263247] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {(() => {
          const windowSize = Math.min(5, totalPages);
          const safeCurrentPage = Math.max(1, Math.min(currentPage, totalPages));
          const startPage = Math.max(
            1,
            Math.min(safeCurrentPage - 2, totalPages - windowSize + 1)
          );
          const pageNumbers = Array.from({ length: windowSize }, (_, i) => startPage + i);

          return pageNumbers.map((p) => {
            const isActive = p === safeCurrentPage;

            return (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-w-8 h-8 px-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#3B82F6] text-white shadow-sm font-bold'
                    : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B]'
                }`}
              >
                {p}
              </button>
            );
          });
        })()}

        <button
          type="button"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage >= totalPages}
          aria-label={tr('Next page', 'ទំព័របន្ទាប់')}
          className="inline-flex items-center justify-center p-1.5 rounded-lg border border-[#263247] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </nav>
  );
};
