import React, { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { Input, InputProps } from './Input.js';
import { useAuth } from '../../context/AuthContext.js';

export interface PasswordInputProps extends Omit<InputProps, 'type' | 'leftIcon' | 'rightIcon'> {
  showStrengthIndicator?: boolean;
}

export const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ showStrengthIndicator = false, value, onChange, ...props }, ref) => {
    const { tr } = useAuth();
    const [showPassword, setShowPassword] = useState(false);

    // Calculate basic strength score (0-4)
    const calculateStrength = (pwd: string) => {
      let score = 0;
      if (pwd.length >= 8) score++;
      if (/[A-Z]/.test(pwd)) score++;
      if (/[0-9]/.test(pwd)) score++;
      if (/[^A-Za-z0-9]/.test(pwd)) score++;
      return score;
    };

    const pwdString = typeof value === 'string' ? value : '';
    const strength = calculateStrength(pwdString);

    const strengthLabels = [
      tr('Too Weak', 'ខ្សោយពេក'),
      tr('Weak', 'ខ្សោយ'),
      tr('Fair', 'មធ្យម'),
      tr('Good', 'ល្អ'),
      tr('Strong', 'រឹងមាំ'),
    ];
    const strengthColors = [
      'bg-[#1E293B]',
      'bg-rose-500',
      'bg-[#F59E0B]',
      'bg-[#3B82F6]',
      'bg-[#00C896]',
    ];

    return (
      <div className="w-full space-y-1.5">
        <Input
          ref={ref}
          type={showPassword ? 'text' : 'password'}
          leftIcon={<Lock className="w-4 h-4 text-[#94A3B8]" />}
          rightIcon={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="text-[#94A3B8] hover:text-[#F8FAFC] focus:outline-hidden transition-colors p-1 cursor-pointer"
              aria-label={showPassword ? tr('Hide password', 'លាក់ពាក្យសម្ងាត់') : tr('Show password', 'បង្ហាញពាក្យសម្ងាត់')}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          }
          value={value}
          onChange={onChange}
          {...props}
        />

        {showStrengthIndicator && pwdString.length > 0 && (
          <div className="space-y-1 pt-0.5">
            <div className="grid grid-cols-4 gap-1.5 h-1">
              {[1, 2, 3, 4].map((step) => (
                <div
                  key={step}
                  className={`h-full rounded-full transition-all duration-200 ${
                    step <= strength ? strengthColors[strength] : 'bg-[#1E293B]'
                  }`}
                />
              ))}
            </div>
            <p className="text-[11px] text-[#94A3B8] text-right font-medium">
              {tr('Password strength:', 'កម្រិតពាក្យសម្ងាត់៖')}{' '}
              <span
                className={`font-semibold ${
                  strength >= 4
                    ? 'text-[#00C896]'
                    : strength === 3
                    ? 'text-[#3B82F6]'
                    : strength === 2
                    ? 'text-[#F59E0B]'
                    : 'text-rose-400'
                }`}
              >
                {strengthLabels[strength]}
              </span>
            </p>
          </div>
        )}
      </div>
    );
  }
);

PasswordInput.displayName = 'PasswordInput';
