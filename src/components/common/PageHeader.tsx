import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
  active?: boolean;
}

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  kicker?: string;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  breadcrumbs,
  actions,
  kicker,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#263247] ${className}`}
    >
      <div className="space-y-1">
        {breadcrumbs && breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#94A3B8] mb-1">
            {breadcrumbs.map((item, index) => (
              <React.Fragment key={index}>
                {index > 0 && <ChevronRight className="w-3 h-3 text-[#94A3B8]" />}
                {item.onClick ? (
                  <button
                    onClick={item.onClick}
                    className="hover:text-[#3B82F6] transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ) : (
                  <span className={item.active ? 'text-[#F8FAFC] font-semibold' : ''}>
                    {item.label}
                  </span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}

        {kicker && (
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#00C896]">
            {kicker}
          </p>
        )}

        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F8FAFC]">
          {title}
        </h1>

        {subtitle && (
          <p className="text-xs text-[#94A3B8] max-w-2xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-center">
          {actions}
        </div>
      )}
    </div>
  );
};
