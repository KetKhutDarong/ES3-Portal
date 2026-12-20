import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { X, Mail, KeyRound, Check, Lock, Eye, EyeOff, AlertCircle, RefreshCw } from 'lucide-react';

export const ForgotPasswordModal = ({ onClose }) => {
  const { showToast } = useAuth();
  const [step, setStep] = useState('request'); // 'request' | 'verify' | 'done'
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Password rules validation
  const rules = {
    length: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    lower: /[a-z]/.test(newPassword),
    number: /[0-9]/.test(newPassword),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword),
  };
  const isPasswordStrong = Object.values(rules).every(Boolean);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;

  // Countdown for resend cooldown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    if (!email.trim()) {
      showToast('Please enter your university email address.', 'error');
      return;
    }

    try {
      setIsLoading(true);
      const res = await api.requestPasswordReset(email.trim());
      showToast(res.message || 'If an account exists, a verification code has been dispatched.', 'success');
      const demoOtp = res.data?.demoOtp || res.demoOtp;
      if (demoOtp) {
        setDemoOtpHint(demoOtp);
        setOtp(demoOtp);
      }
      setResendCooldown(60);
      setStep('verify');
    } catch (err) {
      showToast(err.message || 'Failed to dispatch verification code.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otp.trim() || otp.trim().length !== 6) {
      showToast('Please enter the 6-digit verification code.', 'error');
      return;
    }
    if (!isPasswordStrong) {
      showToast('Please ensure the new password satisfies all security requirements.', 'error');
      return;
    }
    if (!passwordsMatch) {
      showToast('Passwords do not match.', 'error');
      return;
    }

    try {
      setIsLoading(true);
      const res = await api.verifyResetPassword({
        email: email.trim(),
        otp: otp.trim(),
        newPassword: newPassword.trim(),
        confirmPassword: confirmPassword.trim(),
      });

      if (res.success) {
        showToast(res.message || 'Password reset successfully! Please sign in with your new password.', 'success');
        setStep('done');
      }
    } catch (err) {
      showToast(err.message || 'Password reset failed. Please check the code.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#17324D]/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden border border-[#E2E8F0]">
        <div className="px-5 py-4 bg-[#17324D] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-300" />
            <h3 className="text-sm font-bold text-white">Reset Account Password</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-300 hover:text-white rounded-md cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {step === 'request' && (
            <form onSubmit={handleRequestOtp} className="space-y-4">
              <p className="text-xs text-[#64748B] leading-relaxed">
                Enter your registered university email to receive a secure 6-digit OTP verification code valid for 5 minutes.
              </p>

              <div>
                <label className="block text-xs font-semibold text-[#202B38] mb-1">
                  University Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="email"
                    required
                    placeholder="student@university.edu"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs pl-9 pr-3 py-2.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-xs text-[#64748B] hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#17324D] hover:bg-[#356A9A] rounded-md transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? 'Dispatching...' : 'Send Verification OTP'}
                </button>
              </div>
            </form>
          )}

          {step === 'verify' && (
            <form onSubmit={handleVerifyOtp} className="space-y-3.5">
              <div className="p-2.5 bg-blue-50/80 border border-blue-200 rounded-md text-[11px] text-blue-900 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  Verification code dispatched to <strong>{email}</strong>. Valid for 5 minutes.
                </div>
              </div>

              {demoOtpHint && (
                <div className="p-2.5 rounded-md bg-emerald-50 border border-emerald-200 text-xs text-[#16845B] flex items-center justify-between">
                  <span>Development OTP Code:</span>
                  <span className="font-mono font-bold text-sm tracking-widest bg-white px-2 py-0.5 rounded border border-emerald-300">
                    {demoOtpHint}
                  </span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-[#202B38]">
                    6-Digit Verification Code
                  </label>
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={isLoading || resendCooldown > 0}
                    className="text-[11px] text-[#356A9A] hover:underline disabled:text-slate-400 disabled:no-underline cursor-pointer flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3 h-3 ${resendCooldown > 0 ? '' : ''}`} />
                    <span>{resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}</span>
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    maxLength={6}
                    placeholder="123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    className="w-full text-xs pl-9 pr-3 py-2 border border-[#E2E8F0] rounded-md font-mono tracking-widest text-center text-sm font-semibold focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202B38] mb-1">
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={showNewPass ? 'text' : 'password'}
                    required
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full text-xs pl-9 pr-9 py-2 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass(!showNewPass)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Password strength checklist */}
              <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-md text-[11px] space-y-1">
                <div className="font-semibold text-slate-700 mb-1">Password Requirements:</div>
                <div className="grid grid-cols-2 gap-1 text-[10px]">
                  <span className={`flex items-center gap-1 ${rules.length ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${rules.length ? 'text-[#16845B]' : 'text-slate-300'}`} /> Min 8 characters
                  </span>
                  <span className={`flex items-center gap-1 ${rules.upper ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${rules.upper ? 'text-[#16845B]' : 'text-slate-300'}`} /> Uppercase letter
                  </span>
                  <span className={`flex items-center gap-1 ${rules.lower ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${rules.lower ? 'text-[#16845B]' : 'text-slate-300'}`} /> Lowercase letter
                  </span>
                  <span className={`flex items-center gap-1 ${rules.number ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${rules.number ? 'text-[#16845B]' : 'text-slate-300'}`} /> Number (0-9)
                  </span>
                  <span className={`flex items-center gap-1 col-span-2 ${rules.special ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${rules.special ? 'text-[#16845B]' : 'text-slate-300'}`} /> Special character (!@#$%...)
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#202B38] mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={showConfirmPass ? 'text' : 'password'}
                    required
                    placeholder="Repeat new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`w-full text-xs pl-9 pr-9 py-2 border rounded-md focus:outline-none ${
                      confirmPassword && !passwordsMatch
                        ? 'border-rose-400 focus:ring-1 focus:ring-rose-500'
                        : 'border-[#E2E8F0] focus:ring-1 focus:ring-[#17324D]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPass(!showConfirmPass)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword && !passwordsMatch && (
                  <p className="text-[10px] text-rose-600 mt-1">Passwords do not match.</p>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStep('request')}
                  className="px-3 py-2 text-xs text-[#64748B] hover:bg-slate-100 rounded-md cursor-pointer"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={isLoading || !isPasswordStrong || !passwordsMatch || otp.length !== 6}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#17324D] hover:bg-[#356A9A] rounded-md transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isLoading ? 'Resetting...' : 'Confirm Reset Password'}</span>
                </button>
              </div>
            </form>
          )}

          {step === 'done' && (
            <div className="text-center py-4 space-y-3">
              <div className="w-12 h-12 bg-emerald-100 text-[#16845B] rounded-full mx-auto flex items-center justify-center">
                <Check className="w-6 h-6 stroke-[3]" />
              </div>
              <h4 className="text-sm font-bold text-[#202B38]">Password Reset Complete</h4>
              <p className="text-xs text-[#64748B]">
                Your password has been successfully updated and all prior active sessions were invalidated. You can now log in with your new credentials.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2 px-4 bg-[#17324D] hover:bg-[#356A9A] text-white text-xs font-semibold rounded-md shadow-xs transition-colors cursor-pointer"
                >
                  Return to Sign In
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
