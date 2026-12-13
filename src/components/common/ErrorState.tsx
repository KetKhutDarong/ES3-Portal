import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from './Button.js';
import { useAuth } from '../../context/AuthContext.js';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title,
  message,
  onRetry,
  className = '',
}) => {
  const { tr } = useAuth();
  const resolvedTitle = title || tr('Failed to load content', 'មិនអាចផ្ទុកខ្លឹមសារបានទេ');

  return (
    <div
      role="alert"
      className={`p-6 sm:p-8 rounded-xl border border-[#C24141]/20 bg-[#FDF1F1]/50 text-center flex flex-col items-center justify-center ${className}`}
    >
      <div className="w-10 h-10 rounded-full bg-[#FDF1F1] border border-[#C24141]/30 flex items-center justify-center text-[#C24141] mb-3">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h3 className="text-sm font-semibold text-[#202B38] mb-1">{resolvedTitle}</h3>
      <p className="text-xs text-[#64748B] max-w-md mb-4 leading-relaxed">{message}</p>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          {tr('Try Again', 'ព្យាយាមម្តងទៀត')}
        </Button>
      )}
    </div>
  );
};

export default ErrorState;
