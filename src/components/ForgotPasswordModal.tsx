import React, { useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  X,
  Mail,
  User,
  KeyRound,
  Check,
  AlertCircle,
  Clock,
  ShieldCheck,
  GraduationCap,
  Hash,
  ArrowLeft,
} from 'lucide-react';
import { Button, Input, PasswordInput } from './common/index.js';

interface ForgotPasswordModalProps {
  onClose: () => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ onClose }) => {
  const { showToast, language, tr } = useAuth();

  // View step: 'request' | 'dispatched' | 'enter_code' | 'reset_done'
  const [step, setStep] = useState<'request' | 'dispatched' | 'enter_code' | 'reset_done'>('request');

  // Request step state: 'STUDENT' (default, enter Student ID) | 'MONITOR' (enter email)
  const [targetType, setTargetType] = useState<'STUDENT' | 'MONITOR'>('STUDENT');
  const [studentId, setStudentId] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dispatchedMessage, setDispatchedMessage] = useState<string>('');

  // 6-digit code verification step state
  const [otpEmail, setOtpEmail] = useState<string>('');
  const [otpCode, setOtpCode] = useState<string>('');
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [isVerifyingCode, setIsVerifyingCode] = useState<boolean>(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  const hasMinLength = newPassword.length >= 8 && newPassword.length <= 128;
  const hasComplexity =
    /[A-Z]/.test(newPassword) &&
    /[a-z]/.test(newPassword) &&
    /[0-9]/.test(newPassword) &&
    /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(newPassword);
  const passwordsMatch = Boolean(newPassword && confirmPassword && newPassword === confirmPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload =
      targetType === 'STUDENT'
        ? { studentId: studentId.trim().toUpperCase() }
        : { email: email.trim().toLowerCase() };

    if (targetType === 'STUDENT' && !studentId.trim()) {
      setErrorMsg(tr('Please enter your Student ID.', 'សូមបញ្ចូលលេខសម្គាល់និស្សិតរបស់អ្នក។'));
      return;
    }
    if (targetType === 'MONITOR' && (!email.trim() || !email.includes('@'))) {
      setErrorMsg(
        tr('Please enter a valid monitor email address.', 'សូមបញ្ចូលអាសយដ្ឋានអ៊ីមែលប្រធានថ្នាក់ដែលត្រឹមត្រូវ។')
      );
      return;
    }

    try {
      setIsLoading(true);
      const res = await api.requestPasswordReset(payload);
      if (res.success) {
        if (targetType === 'MONITOR' && email.trim()) {
          setOtpEmail(email.trim().toLowerCase());
        }
        setDispatchedMessage(
          res.message ||
            tr(
              'If an active account with a verified email is associated with these credentials, a password reset link and 6-digit verification code have been dispatched.',
              'ប្រសិនបើមានគណនីសកម្មដែលបានផ្ទៀងផ្ទាត់អ៊ីមែលត្រូវគ្នានឹងព័ត៌មាននេះ តំណភ្ជាប់កំណត់ពាក្យសម្ងាត់ឡើងវិញ និងលេខកូដផ្ទៀងផ្ទាត់ ៦ ខ្ទង់ត្រូវបានផ្ញើចេញហើយ។'
            )
        );
        setStep('dispatched');
        showToast(tr('Password recovery request processed.', 'សំណើស្តារពាក្យសម្ងាត់ត្រូវបានដំណើរការ។'), 'success');
      } else {
        throw new Error(res.message || tr('Request failed.', 'សំណើបានបរាជ័យ។'));
      }
    } catch (err: any) {
      setErrorMsg(err.message || tr('Failed to dispatch reset link.', 'បរាជ័យក្នុងការផ្ញើតំណភ្ជាប់កំណត់ឡើងវិញ។'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtpReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError(null);

    const cleanEmail = otpEmail.trim().toLowerCase();
    const cleanOtp = otpCode.trim();

    if (!cleanEmail || !cleanEmail.includes('@')) {
      setCodeError(
        tr('Please enter your verified email address.', 'សូមបញ្ចូលអាសយដ្ឋានអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់របស់អ្នក។')
      );
      return;
    }
    if (!/^\d{6}$/.test(cleanOtp)) {
      setCodeError(
        tr(
          'Please enter the valid 6-digit verification code sent to your email.',
          'សូមបញ្ចូលលេខកូដផ្ទៀងផ្ទាត់ ៦ ខ្ទង់ដែលបានផ្ញើទៅអ៊ីមែលរបស់អ្នក។'
        )
      );
      return;
    }
    if (!hasMinLength || !hasComplexity) {
      setCodeError(
        tr(
          'New password must be 8–128 characters long and include uppercase, lowercase, a number, and a special character.',
          'ពាក្យសម្ងាត់ថ្មីត្រូវតែមានពី ៨–១២៨ តួអក្សរ និងរួមមានអក្សរធំ អក្សរតូច លេខ និងនិមិត្តសញ្ញាពិសេស។'
        )
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setCodeError(tr('Passwords do not match.', 'ពាក្យសម្ងាត់មិនត្រូវគ្នាទេ។'));
      return;
    }

    try {
      setIsVerifyingCode(true);
      const res = await api.verifyResetPassword({
        email: cleanEmail,
        otp: cleanOtp,
        newPassword,
        confirmPassword,
      });
      if (res.success) {
        setStep('reset_done');
        showToast(
          tr(
            'Password reset successfully. Please sign in with your new password.',
            'បានកំណត់ពាក្យសម្ងាត់ឡើងវិញដោយជោគជ័យ។ សូមចូលប្រើដោយប្រើពាក្យសម្ងាត់ថ្មីរបស់អ្នក។'
          ),
          'success'
        );
      } else {
        throw new Error(res.message || tr('Failed to reset password.', 'បរាជ័យក្នុងការកំណត់ពាក្យសម្ងាត់ឡើងវិញ។'));
      }
    } catch (err: any) {
      setCodeError(
        err.message || tr('Invalid or expired verification code.', 'លេខកូដផ្ទៀងផ្ទាត់មិនត្រឹមត្រូវ ឬបានផុតកំណត់។')
      );
    } finally {
      setIsVerifyingCode(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#07090D]/80 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-[#263247] text-[#F8FAFC]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#07090D] border-b border-[#263247] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#3B82F6]" />
            <h3 className="text-sm font-bold text-[#F8FAFC]">
              {tr('Reset Account Password', 'កំណត់ពាក្យសម្ងាត់គណនីឡើងវិញ')}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {step === 'request' && (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Target Type Selector */}
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#07090D] border border-[#263247] rounded-xl text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setTargetType('STUDENT');
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                    targetType === 'STUDENT'
                      ? 'bg-[#3B82F6] text-white shadow-sm'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>{tr('Student ID', 'លេខសម្គាល់និស្សិត')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTargetType('MONITOR');
                    setErrorMsg(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-lg font-semibold transition-all cursor-pointer ${
                    targetType === 'MONITOR'
                      ? 'bg-[#3B82F6] text-white shadow-sm'
                      : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{tr('Monitor Email', 'អ៊ីមែលប្រធានថ្នាក់')}</span>
                </button>
              </div>

              {targetType === 'STUDENT' ? (
                <div className="space-y-3">
                  <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-[11px] text-blue-300 leading-relaxed">
                    <strong className="text-blue-200 block mb-0.5">
                      {tr('Automated Verified Email Lookup:', 'ការស្វែងរកអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់ដោយស្វ័យប្រវត្តិ៖')}
                    </strong>
                    {tr(
                      'Enter your Student ID below. The system will send a 15-minute reset link and 6-digit code to the verified email bound to your account.',
                      'បញ្ចូលលេខសម្គាល់និស្សិតរបស់អ្នកខាងក្រោម។ ប្រព័ន្ធនឹងផ្ញើតំណភ្ជាប់កំណត់ឡើងវិញរយៈពេល ១៥ នាទី និងលេខកូដ ៦ ខ្ទង់ទៅអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់។'
                    )}
                  </div>

                  <Input
                    label={tr('Student ID *', 'លេខសម្គាល់និស្សិត *')}
                    required
                    placeholder={tr('e.g. STU-1001', 'ឧ. STU-1001')}
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value.toUpperCase())}
                    leftIcon={<User className="w-4 h-4" />}
                  />
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="p-3 bg-purple-500/10 border border-purple-500/30 rounded-xl text-[11px] text-purple-300 leading-relaxed">
                    <strong className="text-purple-200 block mb-0.5">
                      {tr('Class Monitor Recovery:', 'ការស្តារគណនីប្រធានថ្នាក់៖')}
                    </strong>
                    {tr(
                      'Enter your registered university email to receive a reset link and 6-digit verification code.',
                      'បញ្ចូលអ៊ីមែលសាកលវិទ្យាល័យដែលបានចុះឈ្មោះ ដើម្បីទទួលបានតំណភ្ជាប់កំណត់ឡើងវិញ និងលេខកូដផ្ទៀងផ្ទាត់ ៦ ខ្ទង់។'
                    )}
                  </div>

                  <Input
                    label={tr('Registered University Email *', 'អ៊ីមែលសាកលវិទ្យាល័យដែលបានចុះឈ្មោះ *')}
                    type="email"
                    required
                    placeholder="monitor@university.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    leftIcon={<Mail className="w-4 h-4" />}
                  />
                </div>
              )}

              {errorMsg && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2">
                <Button variant="outline" type="button" onClick={onClose}>
                  {tr('Cancel', 'បោះបង់')}
                </Button>
                <Button variant="primary" type="submit" isLoading={isLoading}>
                  {tr('Send Reset Link', 'ផ្ញើតំណភ្ជាប់កំណត់ឡើងវិញ')}
                </Button>
              </div>

              <div className="pt-2 border-t border-[#263247] flex flex-col items-center gap-1.5 text-[11px] text-[#94A3B8]">
                <button
                  type="button"
                  onClick={() => {
                    setCodeError(null);
                    setStep('enter_code');
                  }}
                  className="text-[#3B82F6] hover:text-blue-400 hover:underline font-semibold cursor-pointer"
                >
                  {tr(
                    'Already have a 6-digit code from your email? Enter it here',
                    'មានលេខកូដ ៦ ខ្ទង់ពីអ៊ីមែលរួចហើយមែនទេ? ចុចបញ្ចូលនៅទីនេះ'
                  )}
                </button>
                <span>
                  {language === 'km' ? (
                    <>
                      បាត់បង់ការចូលប្រើអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់? សូមទាក់ទង <strong className="text-slate-300">ប្រធានថ្នាក់</strong>។
                    </>
                  ) : (
                    <>
                      Lost access to your verified email? Contact your{' '}
                      <strong className="text-slate-300">Class Monitor</strong>.
                    </>
                  )}
                </span>
              </div>
            </form>
          )}

          {step === 'dispatched' && (
            <div className="space-y-4">
              <div className="text-center py-2 space-y-2">
                <div className="w-12 h-12 bg-[#00C896]/15 border border-[#00C896]/30 text-[#00C896] rounded-full flex items-center justify-center mx-auto">
                  <Check className="w-6 h-6" />
                </div>
                <h4 className="text-base font-bold text-[#F8FAFC]">
                  {tr('Request Dispatched', 'សំណើត្រូវបានផ្ញើចេញ')}
                </h4>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  {dispatchedMessage}
                </p>
              </div>

              <div className="p-3 bg-[#1E293B] border border-[#263247] rounded-xl text-xs space-y-1">
                <div className="flex items-center gap-2 text-amber-300">
                  <Clock className="w-4 h-4" />
                  <span className="font-semibold">
                    {tr('Valid for 15 minutes', 'មានសុពលភាពរយៈពេល ១៥ នាទី')}
                  </span>
                </div>
                <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                  {tr(
                    'Check your verified email inbox (including Spam/Junk) for the reset link or 6-digit verification code.',
                    'សូមពិនិត្យមើលប្រអប់សារអ៊ីមែលរបស់អ្នក (រួមទាំង Spam/Junk) សម្រាប់តំណភ្ជាប់កំណត់ឡើងវិញ ឬលេខកូដផ្ទៀងផ្ទាត់ ៦ ខ្ទង់។'
                  )}
                </p>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <Button
                  variant="primary"
                  fullWidth
                  onClick={() => {
                    setCodeError(null);
                    setStep('enter_code');
                  }}
                >
                  {tr('Enter 6-Digit Code From Email', 'បញ្ចូលលេខកូដ ៦ ខ្ទង់ពីអ៊ីមែល')}
                </Button>
                <Button variant="outline" fullWidth onClick={onClose}>
                  {tr('Done', 'រួចរាល់')}
                </Button>
              </div>
            </div>
          )}

          {step === 'enter_code' && (
            <form onSubmit={handleVerifyOtpReset} className="space-y-3.5">
              <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl text-[11px] text-blue-300 leading-relaxed">
                {tr(
                  'Enter your verified email address, the 6-digit code from your email, and choose a new strong password.',
                  'បញ្ចូលអាសយដ្ឋានអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់ លេខកូដ ៦ ខ្ទង់ពីអ៊ីមែល និងជ្រើសរើសពាក្យសម្ងាត់ថ្មីដ៏រឹងមាំ។'
                )}
              </div>

              <Input
                label={tr('Verified Email Address *', 'អាសយដ្ឋានអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់ *')}
                type="email"
                required
                placeholder="yourname@gmail.com"
                value={otpEmail}
                onChange={(e) => setOtpEmail(e.target.value)}
                leftIcon={<Mail className="w-4 h-4" />}
              />

              <Input
                label={tr('6-Digit Verification Code *', 'លេខកូដផ្ទៀងផ្ទាត់ ៦ ខ្ទង់ *')}
                required
                maxLength={6}
                placeholder="123456"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                leftIcon={<Hash className="w-4 h-4" />}
              />

              <PasswordInput
                label={tr('New Password *', 'ពាក្យសម្ងាត់ថ្មី *')}
                autoComplete="new-password"
                required
                placeholder={tr(
                  '8+ chars with upper, lower, number & symbol',
                  '៨+ តួអក្សរ រួមមានអក្សរធំ អក្សរតូច លេខ និងនិមិត្តសញ្ញា'
                )}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />

              <PasswordInput
                label={tr('Confirm New Password *', 'បញ្ជាក់ពាក្យសម្ងាត់ថ្មី *')}
                autoComplete="new-password"
                required
                placeholder={tr('Re-enter your new password', 'បញ្ចូលពាក្យសម្ងាត់ថ្មីម្តងទៀត')}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />

              {codeError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{codeError}</span>
                </div>
              )}

              <div className="pt-2 flex flex-col gap-2">
                <Button
                  variant="primary"
                  type="submit"
                  fullWidth
                  isLoading={isVerifyingCode}
                  disabled={!hasMinLength || !hasComplexity || !passwordsMatch || otpCode.length !== 6}
                >
                  {tr('Reset Password', 'កំណត់ពាក្យសម្ងាត់ឡើងវិញ')}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStep('request');
                  }}
                  className="py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{tr('Back to Request Reset', 'ត្រឡប់ទៅសំណើកំណត់ឡើងវិញ')}</span>
                </button>
              </div>
            </form>
          )}

          {step === 'reset_done' && (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 bg-[#00C896]/15 border border-[#00C896]/30 text-[#00C896] rounded-full flex items-center justify-center mx-auto">
                <Check className="w-6 h-6" />
              </div>
              <h4 className="text-base font-bold text-[#F8FAFC]">
                {tr('Password Updated', 'បានធ្វើបច្ចុប្បន្នភាពពាក្យសម្ងាត់')}
              </h4>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {tr(
                  'Your password has been reset and all prior login sessions have been safely revoked. You can now sign in with your new password.',
                  'ពាក្យសម្ងាត់របស់អ្នកត្រូវបានកំណត់ឡើងវិញ ហើយសម័យចូលប្រើពីមុនទាំងអស់ត្រូវបានបិទដោយសុវត្ថិភាព។ ឥឡូវនេះអ្នកអាចចូលប្រើជាមួយពាក្យសម្ងាត់ថ្មីបានហើយ។'
                )}
              </p>
              <Button variant="primary" fullWidth onClick={onClose}>
                {tr('Return to Sign In', 'ត្រឡប់ទៅការចូលប្រើប្រាស់')}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
