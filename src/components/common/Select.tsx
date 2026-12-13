import React, { useId } from 'react';
import { AlertCircle, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  options: SelectOption[];
  hint?: string;
  error?: string;
  required?: boolean;
  placeholder?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      label,
      options,
      hint,
      error,
      required,
      placeholder,
      id,
      className = '',
      disabled,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const selectId = id || generatedId;
    const errorId = `${selectId}-error`;
    const hintId = `${selectId}-hint`;

    return (
      <div className="w-full space-y-1">
        {label && (
          <label
            htmlFor={selectId}
            className="block text-xs font-semibold text-[#94A3B8]"
          >
            {label}
            {required && <span className="text-rose-400 ml-1">*</span>}
          </label>
        )}

        <div className="relative rounded-xl shadow-sm">
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            aria-invalid={!!error}
            aria-describedby={error ? errorId : hint ? hintId : undefined}
            className={`
              block w-full appearance-none rounded-xl border text-xs sm:text-sm transition-colors
              bg-[#1E293B] pl-3.5 pr-10 py-2.5 text-[#F8FAFC]
              ${
                error
                  ? 'border-rose-500 text-[#F8FAFC] focus:border-rose-500 focus:ring-1 focus:ring-rose-500'
                  : 'border-[#263247] text-[#F8FAFC] focus:border-[#3B82F6] focus:ring-1 focus:ring-[#3B82F6]'
              }
              ${disabled ? 'bg-[#0D1424] text-slate-600 cursor-not-allowed' : 'cursor-pointer'}
              ${className}
            `}
            {...props}
          >
            {placeholder && (
              <option value="" disabled className="bg-[#1E293B] text-[#94A3B8]">
                {placeholder}
              </option>
            )}
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled} className="bg-[#1E293B] text-[#F8FAFC]">
                {opt.label}
              </option>
            ))}
          </select>

          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-[#94A3B8]">
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>

        {error ? (
          <p id={errorId} className="flex items-center gap-1 text-xs text-rose-400 mt-1 font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{error}</span>
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-[#94A3B8] mt-0.5">
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);

Select.displayName = 'Select';
