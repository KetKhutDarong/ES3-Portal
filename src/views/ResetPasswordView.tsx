import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  KeyRound,
  Lock,
  Mail,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ShieldCheck,
  Check,
  X,
} from 'lucide-react';
import { Button, Input, PasswordInput } from '../components/common/index.js';

interface ResetPasswordViewProps {
  token?: string;
  onComplete?: () => void;
  onCancel?: () => void;
}

export const ResetPasswordView: React.FC<ResetPasswordViewProps> = ({
  token: propToken,
  onComplete,
  onCancel,
}) => {
  const { showToast, language, setLanguage, tr } = useAuth();

  const [token, setToken] = useState<string>('');
  const [isVerifyingToken, setIsVerifyingToken] = useState<boolean>(true);
  const [tokenError, setTokenError] = useState<string | null>(null);

  const [studentInfo, setStudentInfo] = useState<{
    studentId?: string;
    email?: string;
    nameEnglish?: string;
  } | null>(null);

  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState<boolean>(false);

  useEffect(() => {
    const rawToken =
      propToken ||
      new URLSearchParams(window.location.search).get('token') ||
      new URLSearchParams(window.location.search).get('resetToken') ||
      '';

    setToken(rawToken);

    if (!rawToken) {
      setIsVerifyingToken(false);
      setTokenError(
        tr(
          'No password reset token was detected in the link. Please request a new password reset link.',
          'រកមិនឃើញលេខកូដកំណត់ពាក្យសម្ងាត់ឡើងវិញនៅក្នុងតំណភ្ជាប់ទេ។ សូមស្នើសុំតំណភ្ជាប់ថ្មី។'
        )
      );
      return;
    }

    const verify = async () => {
      try {
        setIsVerifyingToken(true);
        setTokenError(null);
        const res = await api.verifyResetPasswordToken(rawToken);
        if (res.success) {
          setStudentInfo({
            studentId: res.studentId || res.student?.studentId,
            email: res.email || res.student?.email,
            nameEnglish: res.student?.nameEnglish,
          });
        } else {
          throw new Error(res.message || tr('Verification failed.', 'ការផ្ទៀងផ្ទាត់បានបរាជ័យ។'));
        }
      } catch (err: any) {
        setTokenError(
          err.message ||
            tr(
              'This password reset link is invalid or has expired (15-minute validity limit). Please request a new link.',
              'តំណភ្ជាប់កំណត់ពាក្យសម្ងាត់ឡើងវិញនេះមិនត្រឹមត្រូវ ឬបានផុតកំណត់ (សុពលភាព ១៥ នាទី)។ សូមស្នើសុំតំណភ្ជាប់ថ្មី។'
            )
        );
      } finally {
        setIsVerifyingToken(false);
      }
    };

    verify();
  }, [propToken]);

  // Password rules validation (matches backend strong password policy)
  const hasMinLength = password.length >= 8 && password.length <= 128;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumbers = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(password);
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword);
  const isPasswordValid =
    hasMinLength && hasUppercase && hasLowercase && hasNumbers && hasSpecial && passwordsMatch;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!hasMinLength || !hasUppercase || !hasLowercase || !hasNumbers || !hasSpecial) {
      setFormError(
        tr(
          'Password must be 8–128 characters long and include uppercase, lowercase, a number, and a special character.',
          'ពាក្យសម្ងាត់ត្រូវតែមានពី ៨–១២៨ តួអក្សរ និងរួមមានអក្សរធំ អក្សរតូច លេខ និងនិមិត្តសញ្ញាពិសេស។'
        )
      );
      return;
    }
    if (password !== confirmPassword) {
      setFormError(
        tr('Passwords do not match. Please verify both fields.', 'ពាក្យសម្ងាត់មិនត្រូវគ្នាទេ។ សូមពិនិត្យមើលប្រអប់ទាំងពីរ។')
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await api.completeResetPassword({
        token,
        password,
        confirmPassword,
      });

      if (res.success) {
        setIsSuccess(true);
        showToast(
          res.message ||
            tr(
              'Password updated successfully! Previous sessions have been revoked.',
              'បានធ្វើបច្ចុប្បន្នភាពពាក្យសម្ងាត់ដោយជោគជ័យ! សម័យចូលប្រើពីមុនត្រូវបានបិទ។'
            ),
          'success'
        );
      } else {
        throw new Error(res.message || tr('Password reset failed.', 'ការកំណត់ពាក្យសម្ងាត់ឡើងវិញបរាជ័យ។'));
      }
    } catch (err: any) {
      setFormError(
        err.message ||
          tr('Failed to reset password. The link may have expired.', 'បរាជ័យក្នុងការកំណត់ពាក្យសម្ងាត់ឡើងវិញ។ តំណភ្ជាប់ប្រហែលជាផុតកំណត់។')
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoToLogin = () => {
    window.history.replaceState({}, document.title, window.location.pathname);
    if (onComplete) {
      onComplete();
    } else if (onCancel) {
      onCancel();
    }
  };

  return (
    <div className="min-h-screen bg-[#07090D] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative text-[#F8FAFC]">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-[#3B82F6]/10 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 -right-40 w-96 h-96 bg-[#00C896]/10 rounded-full blur-3xl" />
      </div>

      {/* Top right language switch */}
      <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
        <button
          onClick={() => setLanguage(language === 'en' ? 'km' : 'en')}
          className="px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] bg-[#0D1424] border border-[#263247] rounded-lg hover:bg-[#1E293B] hover:border-[#3B82F6]/50 transition-colors cursor-pointer shadow-sm"
        >
          {language === 'en' ? 'ភាសាខ្មែរ (KM)' : 'English (EN)'}
        </button>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl overflow-hidden bg-[#080E1E] border border-[#263247] mb-3 shadow-lg shadow-blue-500/20">
            <img
              src="/assets/aistudio/ES3_Verification_Scan_Logo_f283c70a.png"
              alt="ES3 Monitor Logo"
              className="w-full h-full object-cover scale-[1.18]"
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            {tr('Student Attendance System', 'ប្រព័ន្ធវត្តមាននិស្សិត')}
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {tr(
              'University Account Security & Password Recovery',
              'សុវត្ថិភាពគណនី និងការស្តារពាក្យសម្ងាត់សាកលវិទ្យាល័យ'
            )}
          </p>
        </div>

        <div className="bg-[#0D1424] py-6 px-6 sm:px-8 shadow-xl border border-[#263247] rounded-xl">
          {/* STATE 1: Token Verifying */}
          {isVerifyingToken && (
            <div className="py-8 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-slate-700 border-t-[#3B82F6] rounded-full animate-spin mx-auto" />
              <p className="text-xs text-[#94A3B8]">
                {tr('Verifying your password reset link...', 'កំពុងផ្ទៀងផ្ទាត់តំណភ្ជាប់កំណត់ពាក្យសម្ងាត់ឡើងវិញ...')}
              </p>
            </div>
          )}

          {/* STATE 2: Token Invalid / Expired */}
          {!isVerifyingToken && tokenError && (
            <div className="space-y-4">
              <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-start gap-3">
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-rose-200">
                    {tr('Invalid or Expired Link', 'តំណភ្ជាប់មិនត្រឹមត្រូវ ឬបានផុតកំណត់')}
                  </div>
                  <div>{tokenError}</div>
                </div>
              </div>

              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {tr(
                  'For security reasons, password reset links expire after 15 minutes and can only be used once. Please return to the login screen and request a new password reset link.',
                  'ដើម្បីសុវត្ថិភាព តំណភ្ជាប់កំណត់ពាក្យសម្ងាត់ឡើងវិញផុតកំណត់បន្ទាប់ពី ១៥ នាទី និងអាចប្រើបានតែម្តងគត់។ សូមត្រឡប់ទៅទំព័រចូលប្រើប្រាស់ ហើយស្នើសុំតំណភ្ជាប់ថ្មី។'
                )}
              </p>

              <div className="pt-2 flex flex-col gap-2">
                <Button variant="primary" fullWidth onClick={handleGoToLogin}>
                  {tr('Back to Sign In', 'ត្រឡប់ទៅការចូលប្រើប្រាស់')}
                </Button>
                {onCancel && (
                  <Button variant="outline" fullWidth onClick={onCancel}>
                    {tr('Cancel', 'បោះបង់')}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* STATE 3: Success */}
          {!isVerifyingToken && !tokenError && isSuccess && (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 bg-[#00C896]/15 border border-[#00C896]/30 text-[#00C896] rounded-full flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#F8FAFC]">
                  {tr('Password Reset Successful', 'កំណត់ពាក្យសម្ងាត់ឡើងវិញដោយជោគជ័យ')}
                </h2>
                <p className="text-xs text-[#94A3B8] mt-1.5 leading-relaxed">
                  {tr(
                    'Your new password is now active. All prior active sessions have been safely terminated for your protection.',
                    'ពាក្យសម្ងាត់ថ្មីរបស់អ្នកឥឡូវនេះសកម្មហើយ។ សម័យចូលប្រើសកម្មពីមុនទាំងអស់ត្រូវបានបិទដោយសុវត្ថិភាពដើម្បីការពារអ្នក។'
                  )}
                </p>
              </div>

              <div className="p-3 bg-[#1E293B] border border-[#263247] rounded-xl text-xs text-left">
                <div className="text-[11px] text-[#94A3B8] uppercase tracking-wider font-semibold">
                  {tr('Account Details', 'ព័ត៌មានលម្អិតគណនី')}
                </div>
                <div className="text-[#F8FAFC] font-semibold mt-1">
                  {tr('Student ID:', 'លេខសម្គាល់និស្សិត៖')}{' '}
                  {studentInfo?.studentId || tr('Verified Student', 'និស្សិតដែលបានផ្ទៀងផ្ទាត់')}
                </div>
                <div className="text-[#94A3B8] text-[11px]">
                  {tr('Verified Email:', 'អ៊ីមែលដែលបានផ្ទៀងផ្ទាត់៖')} {studentInfo?.email}
                </div>
              </div>

              <Button
                variant="primary"
                fullWidth
                onClick={handleGoToLogin}
                rightIcon={<ArrowRight className="w-4 h-4" />}
              >
                {tr('Sign In With New Password', 'ចូលប្រើដោយប្រើពាក្យសម្ងាត់ថ្មី')}
              </Button>
            </div>
          )}

          {/* STATE 4: Ready to Reset Password */}
          {!isVerifyingToken && !tokenError && !isSuccess && (
            <div>
              <div className="mb-5 pb-3 border-b border-[#263247]">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#3B82F6]" />
                  <h2 className="text-base font-bold text-[#F8FAFC]">
                    {tr('Reset Your Password', 'កំណត់ពាក្យសម្ងាត់របស់អ្នកឡើងវិញ')}
                  </h2>
                </div>
                <p className="text-xs text-[#94A3B8] mt-1">
                  {tr(
                    'Create a new secure password for your attendance account.',
                    'បង្កើតពាក្យសម្ងាត់សុវត្ថិភាពថ្មីសម្រាប់គណនីវត្តមានរបស់អ្នក។'
                  )}
                </p>
              </div>

              {formError && (
                <div className="mb-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Read-Only Verified Email Field per spec */}
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr(
                      'Verified Email Address (Read-only)',
                      'អាសយដ្ឋានអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់ (សម្រាប់អានប៉ុណ្ណោះ)'
                    )}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3 top-3" />
                    <input
                      type="text"
                      readOnly
                      value={studentInfo?.email || 'verified.email@university.edu'}
                      className="w-full text-xs pl-9 pr-10 py-2.5 bg-[#1E293B]/70 border border-[#263247] rounded-xl text-[#F8FAFC] font-mono cursor-not-allowed opacity-90 select-all"
                    />
                    <Lock className="w-3.5 h-3.5 text-[#00C896] absolute right-3 top-3.5" />
                  </div>
                  <p className="text-[11px] text-[#94A3B8] mt-1">
                    {tr(
                      'Password recovery token is cryptographically locked to this verified email.',
                      'កូដស្តារពាក្យសម្ងាត់ត្រូវបានចាក់សោជាមួយអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់នេះ។'
                    )}
                  </p>
                </div>

                {studentInfo?.studentId && (
                  <div className="p-2.5 bg-[#1E293B] border border-[#263247] rounded-lg flex items-center justify-between text-xs">
                    <span className="text-[#94A3B8]">{tr('Student Account:', 'គណនីនិស្សិត៖')}</span>
                    <span className="font-semibold text-[#F8FAFC]">
                      {studentInfo.studentId}
                      {studentInfo.nameEnglish ? ` (${studentInfo.nameEnglish})` : ''}
                    </span>
                  </div>
                )}

                {/* New Password */}
                <div>
                  <PasswordInput
                    label={tr('New Password *', 'ពាក្យសម្ងាត់ថ្មី *')}
                    placeholder={tr('Enter at least 8 characters', 'បញ្ចូលយ៉ាងតិច ៨ តួអក្សរ')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>

                {/* Confirm Password */}
                <div>
                  <PasswordInput
                    label={tr('Confirm New Password *', 'បញ្ជាក់ពាក្យសម្ងាត់ថ្មី *')}
                    placeholder={tr('Re-enter your new password', 'បញ្ចូលពាក្យសម្ងាត់ថ្មីម្តងទៀត')}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>

                {/* Password strength checklist */}
                <div className="p-3 bg-[#1E293B]/60 border border-[#263247] rounded-xl space-y-1.5 text-[11px]">
                  <div className="font-semibold text-[#94A3B8] mb-1">
                    {tr('Password Requirements:', 'លក្ខខណ្ឌពាក្យសម្ងាត់៖')}
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      hasMinLength ? 'text-[#00C896]' : 'text-[#64748B]'
                    }`}
                  >
                    {hasMinLength ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                    <span>{tr('8–128 characters long', 'មានប្រវែងពី ៨–១២៨ តួអក្សរ')}</span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      hasUppercase && hasLowercase ? 'text-[#00C896]' : 'text-[#64748B]'
                    }`}
                  >
                    {hasUppercase && hasLowercase ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                    <span>{tr('Uppercase & lowercase letters', 'មានអក្សរធំ និងអក្សរតូច')}</span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      hasNumbers ? 'text-[#00C896]' : 'text-[#64748B]'
                    }`}
                  >
                    {hasNumbers ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                    <span>{tr('Contains a number (0-9)', 'មានលេខ (0-9)')}</span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      hasSpecial ? 'text-[#00C896]' : 'text-[#64748B]'
                    }`}
                  >
                    {hasSpecial ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                    <span>{tr('Contains a special character (!@#$...)', 'មាននិមិត្តសញ្ញាពិសេស (!@#$...)')}</span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      passwordsMatch ? 'text-[#00C896]' : 'text-[#64748B]'
                    }`}
                  >
                    {passwordsMatch ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <X className="w-3.5 h-3.5" />
                    )}
                    <span>{tr('Passwords match', 'ពាក្យសម្ងាត់ត្រូវគ្នា')}</span>
                  </div>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    isLoading={isSubmitting}
                    disabled={!isPasswordValid || isSubmitting}
                    rightIcon={<ArrowRight className="w-4 h-4" />}
                  >
                    {tr('Update Password', 'ធ្វើបច្ចុប្បន្នភាពពាក្យសម្ងាត់')}
                  </Button>
                  <button
                    type="button"
                    onClick={handleGoToLogin}
                    className="py-2 text-xs text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer text-center"
                  >
                    {tr('Cancel and return to Sign In', 'បោះបង់ និងត្រឡប់ទៅការចូលប្រើប្រាស់')}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
