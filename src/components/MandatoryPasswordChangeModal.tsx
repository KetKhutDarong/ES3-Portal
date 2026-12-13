import React, { useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { KeyRound, ShieldAlert, CheckCircle2, AlertCircle, ArrowRight, Check } from 'lucide-react';
import { Button, PasswordInput } from './common/index.js';

interface MandatoryPasswordChangeModalProps {
  initialIdentifier?: string;
  onSuccess: (updatedUser: any, token: string) => void;
  onCancel: () => void;
}

export const MandatoryPasswordChangeModal: React.FC<MandatoryPasswordChangeModalProps> = ({
  initialIdentifier,
  onSuccess,
  onCancel,
}) => {
  const { showToast, tr } = useAuth();
  const [currentPassword, setCurrentPassword] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const hasMinLength = newPassword.length >= 12 && newPassword.length <= 128;
    const hasComplexity =
      /[A-Z]/.test(newPassword) &&
      /[a-z]/.test(newPassword) &&
      /[0-9]/.test(newPassword) &&
      /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(newPassword);

    if (!currentPassword) {
      setError(
        tr(
          'Please enter the temporary password provided by your Class Monitor.',
          'សូមបញ្ចូលពាក្យសម្ងាត់បណ្តោះអាសន្នដែលផ្តល់ដោយប្រធានថ្នាក់របស់អ្នក។'
        )
      );
      return;
    }

    if (!hasMinLength || !hasComplexity) {
      setError(
        tr(
          'Your new password must be 12–128 characters long and include uppercase, lowercase, a number, and a special character.',
          'ពាក្យសម្ងាត់ថ្មីរបស់អ្នកត្រូវតែមានពី ១២–១២៨ តួអក្សរ និងរួមមានអក្សរធំ អក្សរតូច លេខ និងនិមិត្តសញ្ញាពិសេស។'
        )
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setError(
        tr(
          'Passwords do not match. Please ensure both fields are identical.',
          'ពាក្យសម្ងាត់មិនត្រូវគ្នាទេ។ សូមប្រាកដថាប្រអប់ទាំងពីរដូចគ្នា។'
        )
      );
      return;
    }

    try {
      setIsLoading(true);
      const res = await api.completeMandatoryPasswordChange({
        currentPassword: currentPassword.trim(),
        newPassword: newPassword.trim(),
        confirmPassword: confirmPassword.trim(),
      });

      if (res.success && res.token && res.user) {
        showToast(
          tr('Password updated successfully. Welcome!', 'បានធ្វើបច្ចុប្បន្នភាពពាក្យសម្ងាត់ដោយជោគជ័យ។ សូមស្វាគមន៍!'),
          'success'
        );
        onSuccess(res.user, res.token);
      } else {
        throw new Error(res.message || tr('Failed to update password.', 'បរាជ័យក្នុងការធ្វើបច្ចុប្បន្នភាពពាក្យសម្ងាត់។'));
      }
    } catch (err: any) {
      setError(
        err.message ||
          tr(
            'Failed to change temporary password. Please check your credentials.',
            'បរាជ័យក្នុងការផ្លាស់ប្តូរពាក្យសម្ងាត់បណ្តោះអាសន្ន។ សូមពិនិត្យមើលព័ត៌មានសម្ងាត់របស់អ្នក។'
          )
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07090D]/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-[#263247]">
        {/* Header */}
        <div className="px-6 py-5 bg-[#07090D] border-b border-[#263247] text-[#F8FAFC]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#F8FAFC]">
                {tr('Mandatory Password Setup', 'ការកំណត់ពាក្យសម្ងាត់ជាចាំបាច់')}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {tr(
                  'Establish your private password to access the portal',
                  'បង្កើតពាក្យសម្ងាត់ផ្ទាល់ខ្លួនរបស់អ្នក ដើម្បីចូលប្រើប្រាស់ប្រព័ន្ធ'
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-2.5 text-xs text-amber-300">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <div className="text-[11px] leading-relaxed">
              {tr(
                'Your Class Monitor issued a temporary password reset. For security, you must establish a new personal password (at least 12 characters) before proceeding.',
                'ប្រធានថ្នាក់របស់អ្នកបានចេញពាក្យសម្ងាត់បណ្តោះអាសន្ន។ ដើម្បីសុវត្ថិភាព អ្នកត្រូវតែបង្កើតពាក្យសម្ងាត់ផ្ទាល់ខ្លួនថ្មី (យ៉ាងតិច ១២ តួអក្សរ) មុននឹងបន្ត។'
              )}
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-2 text-xs text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#94A3B8]">
                {tr('Temporary Password *', 'ពាក្យសម្ងាត់បណ្តោះអាសន្ន *')}
              </label>
              <PasswordInput
                required
                placeholder={tr('Temporary password from Class Monitor', 'ពាក្យសម្ងាត់បណ្តោះអាសន្នពីប្រធានថ្នាក់')}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#94A3B8]">
                {tr(
                  'New Personal Password (min 12 characters) *',
                  'ពាក្យសម្ងាត់ផ្ទាល់ខ្លួនថ្មី (យ៉ាងតិច ១២ តួអក្សរ) *'
                )}
              </label>
              <PasswordInput
                required
                placeholder={tr('Choose a strong password', 'ជ្រើសរើសពាក្យសម្ងាត់ដ៏រឹងមាំ')}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#94A3B8]">
                {tr('Confirm New Password *', 'បញ្ជាក់ពាក្យសម្ងាត់ថ្មី *')}
              </label>
              <PasswordInput
                required
                placeholder={tr('Re-type your new password', 'វាយពាក្យសម្ងាត់ថ្មីរបស់អ្នកម្តងទៀត')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>

            {/* Checklist */}
            <div className="p-2.5 bg-[#1E293B]/60 border border-[#263247] rounded-xl space-y-1 text-[11px]">
              <div className="flex items-center gap-1.5">
                <div
                  className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[10px] ${
                    newPassword.length >= 12 && newPassword.length <= 128
                      ? 'bg-[#00C896] text-[#07090D]'
                      : 'bg-[#263247] text-[#94A3B8]'
                  }`}
                >
                  <Check className="w-2.5 h-2.5" />
                </div>
                <span className={newPassword.length >= 12 ? 'text-[#00C896]' : 'text-[#94A3B8]'}>
                  {tr(
                    `At least 12 characters long (${newPassword.length}/12)`,
                    `យ៉ាងតិច ១២ តួអក្សរ (${newPassword.length}/12)`
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <div
                  className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[10px] ${
                    /[A-Z]/.test(newPassword) &&
                    /[a-z]/.test(newPassword) &&
                    /[0-9]/.test(newPassword) &&
                    /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(newPassword)
                      ? 'bg-[#00C896] text-[#07090D]'
                      : 'bg-[#263247] text-[#94A3B8]'
                  }`}
                >
                  <Check className="w-2.5 h-2.5" />
                </div>
                <span
                  className={
                    /[A-Z]/.test(newPassword) &&
                    /[a-z]/.test(newPassword) &&
                    /[0-9]/.test(newPassword) &&
                    /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(newPassword)
                      ? 'text-[#00C896]'
                      : 'text-[#94A3B8]'
                  }
                >
                  {tr(
                    'Upper, lower, number, & special character',
                    'អក្សរធំ អក្សរតូច លេខ និងនិមិត្តសញ្ញាពិសេស'
                  )}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <div
                  className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[10px] ${
                    newPassword.length >= 12 && newPassword === confirmPassword
                      ? 'bg-[#00C896] text-[#07090D]'
                      : 'bg-[#263247] text-[#94A3B8]'
                  }`}
                >
                  <Check className="w-2.5 h-2.5" />
                </div>
                <span
                  className={
                    newPassword && newPassword === confirmPassword
                      ? 'text-[#00C896]'
                      : 'text-[#94A3B8]'
                  }
                >
                  {tr('Passwords match', 'ពាក្យសម្ងាត់ត្រូវគ្នា')}
                </span>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                {tr('Cancel', 'បោះបង់')}
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                isLoading={isLoading}
                disabled={
                  newPassword.length < 12 ||
                  newPassword.length > 128 ||
                  !/[A-Z]/.test(newPassword) ||
                  !/[a-z]/.test(newPassword) ||
                  !/[0-9]/.test(newPassword) ||
                  !/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(newPassword) ||
                  newPassword !== confirmPassword
                }
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                {tr('Save & Enter Dashboard', 'រក្សាទុក និងចូលផ្ទាំងគ្រប់គ្រង')}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
