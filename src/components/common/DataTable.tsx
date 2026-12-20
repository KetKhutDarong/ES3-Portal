import React from 'react';
import { EmptyState } from './EmptyState.js';
import { LoadingSkeleton } from './LoadingSkeleton.js';
import { useAuth } from '../../context/AuthContext.js';

export interface Column<T> {
  key: string;
  header: React.ReactNode;
  align?: 'left' | 'center' | 'right';
  className?: string;
  render?: (row: T, index: number) => React.ReactNode;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string | number;
  isLoading?: boolean;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyAction?: React.ReactNode;
  onRowClick?: (row: T) => void;
  className?: string;
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  isLoading = false,
  emptyTitle,
  emptyMessage,
  emptyAction,
  onRowClick,
  className = '',
}: DataTableProps<T>) {
  const { tr } = useAuth();
  const resolvedEmptyTitle = emptyTitle || tr('No records found', 'មិនមានទិន្នន័យទេ');
  const resolvedEmptyMessage =
    emptyMessage || tr('There are no items matching your criteria.', 'មិនមានធាតុដែលត្រូវនឹងលក្ខខណ្ឌរបស់អ្នកទេ។');

  if (isLoading) {
    return (
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-xs p-5">
        <LoadingSkeleton variant="table" rows={6} />
      </div>
    );
  }

  if (data.length === 0) {
    return (
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-xs">
        <EmptyState title={resolvedEmptyTitle} message={resolvedEmptyMessage} action={emptyAction} />
      </div>
    );
  }

  const alignStyles = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
  };

  return (
    <div
      className={`bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-xs ${className}`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs text-[#F8FAFC] border-collapse">
          <thead>
            <tr className="border-b border-[#263247] bg-[#07090D] text-[11px] font-medium text-[#94A3B8] uppercase tracking-wider">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-2.5 whitespace-nowrap ${alignStyles[col.align || 'left']} ${
                    col.className || ''
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#263247]/60">
            {data.map((row, index) => (
              <tr
                key={keyExtractor(row, index)}
                onClick={() => onRowClick?.(row)}
                className={`transition-colors ${
                  onRowClick
                    ? 'hover:bg-[#1E293B]/60 cursor-pointer active:bg-[#1E293B]'
                    : 'hover:bg-[#1E293B]/30'
                }`}
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-2.5 text-xs leading-relaxed ${
                      alignStyles[col.align || 'left']
                    } ${col.className || ''}`}
                  >
                    {col.render
                      ? col.render(row, index)
                      : (row as any)[col.key] ?? '-'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
