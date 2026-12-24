import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Lock,
  ArrowRight,
  ArrowLeft,
  Calendar,
  User,
  Clock,
  Check,
  Mail,
  Send,
} from 'lucide-react';
import { Button, Input, PasswordInput } from '../components/common/index.js';

interface AccountActivationViewProps {
  token?: string;
  onActivated?: () => void;
  onCancel?: () => void;
}

export const AccountActivationView: React.FC<AccountActivationViewProps> = ({
  token: propToken,
  onActivated,
  onCancel,
}) => {
  const { login, showToast, language, setLanguage, tr } = useAuth();

  // Mode: 'request_link' | 'link_sent' | 'setup_password' | 'success'
  const [mode, setMode] = useState<'request_link' | 'link_sent' | 'setup_password' | 'success'>(
    'request_link'
  );

  // Request form state
  const [studentId, setStudentId] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [dateOfBirth, setDateOfBirth] = useState<string>('');
  const [isRequesting, setIsRequesting] = useState<boolean>(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [sentInfo, setSentInfo] = useState<{
    email: string;
    studentId: string;
    expiresInMinutes: number;
  } | null>(null);

  // Password Setup form state (used when token is verified)
  const [token, setToken] = useState<string>('');
  const [isVerifyingToken, setIsVerifyingToken] = useState<boolean>(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [verifiedStudent, setVerifiedStudent] = useState<any | null>(null);
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [isSubmittingPassword, setIsSubmittingPassword] = useState<boolean>(false);
  const [passwordFormError, setPasswordFormError] = useState<string | null>(null);

  // Manual token paste field for link_sent screen
  const [manualToken, setManualToken] = useState<string>('');

  // Initial check: if token exists in prop or URL query params, go straight to setup_password
  useEffect(() => {
    const rawToken =
      propToken ||
      new URLSearchParams(window.location.search).get('token') ||
      new URLSearchParams(window.location.search).get('activationToken') ||
      new URLSearchParams(window.location.search).get('invitationToken');

    if (rawToken) {
      setToken(rawToken);
      setMode('setup_password');
      verifyTokenWithBackend(rawToken);
    }
  }, [propToken]);

  const verifyTokenWithBackend = async (tok: string) => {
    try {
      setIsVerifyingToken(true);
      setTokenError(null);
      const res = await api.verifyActivationToken(tok);
      if (res.success && res.student) {
        setVerifiedStudent(res.student);
        if (res.student.studentId) setStudentId(res.student.studentId);
        if (res.student.email) setEmail(res.student.email);
      } else {
        throw new Error(
          res.message ||
            tr(
              'Verification token is invalid or has expired.',
              'តំណភ្ជាប់ផ្ទៀងផ្ទាត់មិនត្រឹមត្រូវ ឬបានផុតកំណត់។'
            )
        );
      }
    } catch (err: any) {
      setTokenError(
        err.message ||
          tr(
            'Invalid or expired activation link. The link is valid for 15 minutes. Please request a new verification link.',
            'តំណភ្ជាប់បើកដំណើរការមិនត្រឹមត្រូវ ឬបានផុតកំណត់។ តំណភ្ជាប់មានសុពលភាព ១៥ នាទី។ សូមស្នើសុំតំណភ្ជាប់ផ្ទៀងផ្ទាត់ថ្មី។'
          )
      );
    } finally {
      setIsVerifyingToken(false);
    }
  };

  // Step 2 & 3: Submit activation request (Send Verification Link)
  const handleRequestActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestError(null);

    const cleanId = studentId.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanDob = dateOfBirth.trim();

    if (!cleanId) {
      setRequestError(tr('Please enter your Student ID.', 'សូមបញ្ចូលលេខសម្គាល់និស្សិតរបស់អ្នក។'));
      return;
    }
    if (!/^[A-Za-z0-9-]{4,30}$/.test(cleanId)) {
      setRequestError(
        tr(
          'Please enter a valid Student ID (letters, numbers, or hyphens only, e.g. B20242253).',
          'សូមបញ្ចូលលេខសម្គាល់និស្សិតដែលត្រឹមត្រូវ (អក្សរ លេខ ឬសញ្ញា - ប៉ុណ្ណោះ ឧ. B20242253)។'
        )
      );
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setRequestError(
        tr('Please enter a valid personal email address.', 'សូមបញ្ចូលអាសយដ្ឋានអ៊ីមែលផ្ទាល់ខ្លួនដែលត្រឹមត្រូវ។')
      );
      return;
    }
    if (!cleanDob) {
      setRequestError(
        tr(
          'Please enter your Date of Birth to verify your student identity.',
          'សូមបញ្ចូលថ្ងៃខែឆ្នាំកំណើតរបស់អ្នកដើម្បីផ្ទៀងផ្ទាត់អត្តសញ្ញាណនិស្សិត។'
        )
      );
      return;
    }
    const todayIso = new Date().toISOString().slice(0, 10);
    if (cleanDob > todayIso || cleanDob < '1940-01-01') {
      setRequestError(
        tr(
          'Please enter a valid Date of Birth (cannot be in the future).',
          'សូមបញ្ចូលថ្ងៃខែឆ្នាំកំណើតដែលត្រឹមត្រូវ (មិនអាចជាថ្ងៃអនាគតបានទេ)។'
        )
      );
      return;
    }

    try {
      setIsRequesting(true);
      const res = await api.requestAccountActivation({
        studentId: cleanId,
        email: cleanEmail,
        dateOfBirth: cleanDob,
      });

      if (res.success) {
        setSentInfo({
          email: cleanEmail,
          studentId: cleanId,
          expiresInMinutes: res.expiresInMinutes || 15,
        });
        setMode('link_sent');
        showToast(
          tr('Verification email dispatched successfully!', 'អ៊ីមែលផ្ទៀងផ្ទាត់ត្រូវបានផ្ញើដោយជោគជ័យ!'),
          'success'
        );
      } else {
        throw new Error(
          res.message || tr('Could not send verification email.', 'មិនអាចផ្ញើអ៊ីមែលផ្ទៀងផ្ទាត់បានទេ។')
        );
      }
    } catch (err: any) {
      setRequestError(
        err.message || tr('Failed to dispatch verification email.', 'ការផ្ញើអ៊ីមែលផ្ទៀងផ្ទាត់បានបរាជ័យ។')
      );
    } finally {
      setIsRequesting(false);
    }
  };

  // Password rules validation (matches backend strong password policy)
  const hasMinLength = password.length >= 8 && password.length <= 128;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumbers = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(password);
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword);
  const isPasswordValid =
    hasMinLength && hasUppercase && hasLowercase && hasNumbers && hasSpecial && passwordsMatch;

  // Step 4: Complete Account Activation (Create Password)
  const handleCompleteActivation = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFormError(null);

    if (!hasMinLength || !hasUppercase || !hasLowercase || !hasNumbers || !hasSpecial) {
      setPasswordFormError(
        tr(
          'Password must be 8–128 characters long and include uppercase, lowercase, a number, and a special character.',
          'ពាក្យសម្ងាត់ត្រូវតែមានពី ៨–១២៨ តួអក្សរ និងរួមមានអក្សរធំ អក្សរតូច លេខ និងនិមិត្តសញ្ញាពិសេស។'
        )
      );
      return;
    }
    if (password !== confirmPassword) {
      setPasswordFormError(
        tr(
          'Passwords do not match. Please verify your password confirmation.',
          'ពាក្យសម្ងាត់មិនត្រូវគ្នាទេ។ សូមពិនិត្យមើលការបញ្ជាក់ពាក្យសម្ងាត់ឡើងវិញ។'
        )
      );
      return;
    }

    try {
      setIsSubmittingPassword(true);
      const res = await api.completeAccountActivation({
        token,
        email: verifiedStudent?.email || email,
        password,
        confirmPassword,
      });

      if (res.success) {
        setMode('success');
        showToast(
          tr('Your student account is now active!', 'គណនីនិស្សិតរបស់អ្នកឥឡូវនេះត្រូវបានបើកដំណើរការហើយ!'),
          'success'
        );
        if (res.token && res.user) {
          login(res.token, res.user);
          if (onActivated) {
            onActivated();
          }
        }
      } else {
        throw new Error(res.message || tr('Activation failed.', 'ការបើកដំណើរការបរាជ័យ។'));
      }
    } catch (err: any) {
      setPasswordFormError(
        err.message || tr('Failed to complete activation.', 'បរាជ័យក្នុងការបញ្ចប់ការបើកដំណើរការ។')
      );
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  const handleReturnToLogin = () => {
    window.history.replaceState({}, document.title, window.location.pathname);
    if (onCancel) {
      onCancel();
    }
  };

  return (
    <div className="min-h-screen bg-[#07090D] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8 relative text-[#F8FAFC]">
      {/* Background ambient lighting */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-[#00C896]/10 rounded-full blur-3xl" />
        <div className="absolute top-1/2 -right-40 w-96 h-96 bg-[#3B82F6]/10 rounded-full blur-3xl" />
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
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl overflow-hidden bg-[#080E1E] border border-[#263247] mb-3 shadow-lg shadow-emerald-500/20">
            <img
              src="/assets/aistudio/ES3_Verification_Scan_Logo_f283c70a.png"
              alt="ES3 Monitor Logo"
              className="w-full h-full object-cover scale-[1.18]"
            />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#F8FAFC]">
            {tr('Activate Your Student Account', 'បើកដំណើរការគណនីនិស្សិតរបស់អ្នក')}
          </h1>
          <p className="mt-1 text-xs text-[#94A3B8]">
            {tr(
              'Verify your identity and personal email to establish your student login credentials',
              'ផ្ទៀងផ្ទាត់អត្តសញ្ញាណ និងអ៊ីមែលផ្ទាល់ខ្លួនរបស់អ្នក ដើម្បីបង្កើតព័ត៌មានចូលប្រើប្រាស់និស្សិត'
            )}
          </p>
        </div>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="bg-[#0D1424] py-6 px-6 sm:px-8 shadow-xl border border-[#263247] rounded-2xl">
          {/* =========================================================================
              VIEW 1: REQUEST VERIFICATION LINK FORM
             ========================================================================= */}
          {mode === 'request_link' && (
            <div className="space-y-4">
              <div className="border-b border-[#263247] pb-3">
                <h2 className="text-base font-bold text-[#F8FAFC]">
                  {tr('Activate Your Account', 'បើកដំណើរការគណនីរបស់អ្នក')}
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {tr(
                    'Verify your Student ID, Date of Birth, and personal email to receive an activation link.',
                    'ផ្ទៀងផ្ទាត់លេខសម្គាល់និស្សិត ថ្ងៃខែឆ្នាំកំណើត និងអ៊ីមែលផ្ទាល់ខ្លួន ដើម្បីទទួលបានតំណភ្ជាប់បើកដំណើរការ។'
                  )}
                </p>
              </div>

              {/* Identity Assurance & Security Notice */}
              <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded-xl flex items-start gap-2.5 text-xs text-blue-300">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-blue-400" />
                <div className="text-[11px] leading-relaxed">
                  <span className="font-semibold text-blue-200 block mb-0.5">
                    {tr('Identity Verification Required', 'តម្រូវឱ្យមានការផ្ទៀងផ្ទាត់អត្តសញ្ញាណ')}
                  </span>
                  {tr(
                    'Your Date of Birth must match your university roster record before your personal email is linked to your Student ID.',
                    'ថ្ងៃខែឆ្នាំកំណើតរបស់អ្នកត្រូវតែត្រូវគ្នានឹងកំណត់ត្រាបញ្ជីនិស្សិតសាកលវិទ្យាល័យ មុនពេលអ៊ីមែលផ្ទាល់ខ្លួនត្រូវបានភ្ជាប់ទៅលេខសម្គាល់និស្សិត។'
                  )}
                </div>
              </div>

              {requestError && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-2 text-xs text-rose-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                  <span>{requestError}</span>
                </div>
              )}

              <form onSubmit={handleRequestActivation} className="space-y-4">
                <Input
                  label={tr('Student ID *', 'លេខសម្គាល់និស្សិត *')}
                  required
                  placeholder={tr('e.g. STU-1001', 'ឧ. STU-1001')}
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value.toUpperCase())}
                  leftIcon={<User className="w-4 h-4" />}
                />

                <Input
                  label={tr('Personal Email Address *', 'អាសយដ្ឋានអ៊ីមែលផ្ទាល់ខ្លួន *')}
                  type="email"
                  required
                  placeholder={tr('e.g. yourname@gmail.com', 'ឧ. yourname@gmail.com')}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  leftIcon={<Mail className="w-4 h-4" />}
                />

                {/* Required DOB for strict identity assurance */}
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#94A3B8]">
                    {tr('Date of Birth *', 'ថ្ងៃខែឆ្នាំកំណើត *')}
                  </label>
                  <div className="relative">
                    <Calendar className="w-4 h-4 text-[#94A3B8] absolute left-3 top-2.5 pointer-events-none" />
                    <input
                      type="date"
                      required
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full text-xs pl-9 pr-3 py-2 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] placeholder-slate-500 focus:border-[#3B82F6] focus:outline-hidden"
                    />
                  </div>
                  <p className="text-[10px] text-[#94A3B8]">
                    {tr(
                      'Must match your Date of Birth recorded by the Class Monitor.',
                      'ត្រូវតែត្រូវគ្នានឹងថ្ងៃខែឆ្នាំកំណើតដែលបានកត់ត្រាដោយប្រធានថ្នាក់។'
                    )}
                  </p>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    fullWidth
                    isLoading={isRequesting}
                    rightIcon={<Send className="w-4 h-4" />}
                  >
                    {tr('Send Verification Link', 'ផ្ញើតំណភ្ជាប់ផ្ទៀងផ្ទាត់')}
                  </Button>

                  <button
                    type="button"
                    onClick={handleReturnToLogin}
                    className="w-full py-2 text-xs text-[#94A3B8] hover:text-[#F8FAFC] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{tr('Return to Sign In', 'ត្រឡប់ទៅការចូលប្រើប្រាស់')}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* =========================================================================
              VIEW 2: LINK DISPATCHED CONFIRMATION SCREEN
             ========================================================================= */}
          {mode === 'link_sent' && sentInfo && (
            <div className="space-y-4">
              <div className="text-center py-2 space-y-2">
                <div className="w-12 h-12 rounded-full bg-[#00C896]/15 border border-[#00C896]/30 text-[#00C896] mx-auto flex items-center justify-center">
                  <Mail className="w-6 h-6" />
                </div>
                <h2 className="text-base font-bold text-[#F8FAFC]">
                  {tr('Verification Link Sent!', 'តំណភ្ជាប់ផ្ទៀងផ្ទាត់ត្រូវបានផ្ញើ!')}
                </h2>
                <p className="text-xs text-[#94A3B8] leading-relaxed">
                  {language === 'km' ? (
                    <>
                      យើងបានផ្ញើអ៊ីមែលផ្ទៀងផ្ទាត់ទៅកាន់{' '}
                      <strong className="text-[#00C896] font-mono">{sentInfo.email}</strong> សម្រាប់លេខសម្គាល់និស្សិត{' '}
                      <strong className="text-[#F8FAFC]">{sentInfo.studentId}</strong>។
                    </>
                  ) : (
                    <>
                      We have dispatched a verification email to{' '}
                      <strong className="text-[#00C896] font-mono">{sentInfo.email}</strong> for Student ID{' '}
                      <strong className="text-[#F8FAFC]">{sentInfo.studentId}</strong>.
                    </>
                  )}
                </p>
              </div>

              <div className="p-3 bg-[#1E293B] border border-[#263247] rounded-xl text-xs space-y-2">
                <div className="flex items-center gap-2 text-amber-300">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span className="font-semibold">
                    {tr(
                      `Valid for ${sentInfo.expiresInMinutes} minutes`,
                      `មានសុពលភាពរយៈពេល ${sentInfo.expiresInMinutes} នាទី`
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                  {language === 'km' ? (
                    <>
                      សូមបើកប្រអប់សារអ៊ីមែលផ្ទាល់ខ្លួនរបស់អ្នក រកមើលសារដែលមានចំណងជើងថា{' '}
                      <strong className="text-slate-200">"Verify Your Student Account"</strong> ហើយចុចលើតំណភ្ជាប់ដើម្បីបង្កើតពាក្យសម្ងាត់។
                    </>
                  ) : (
                    <>
                      Please open your personal email inbox, find the message titled{' '}
                      <strong className="text-slate-200">"Verify Your Student Account"</strong>, and click the link to create your password.
                    </>
                  )}
                </p>
              </div>

              {/* Manual token input */}
              <div className="pt-2 border-t border-[#263247]">
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr(
                    'Have an activation token from your email?',
                    'មានលេខកូដបើកដំណើរការពីអ៊ីមែលរបស់អ្នកមែនទេ?'
                  )}
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder={tr('Paste activation token here', 'បិទភ្ជាប់លេខកូដបើកដំណើរការនៅទីនេះ')}
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value.trim())}
                    className="flex-1 text-xs px-3 py-2 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] font-mono focus:border-[#3B82F6] focus:outline-hidden"
                  />
                  <button
                    type="button"
                    disabled={!manualToken}
                    onClick={() => {
                      setToken(manualToken);
                      setMode('setup_password');
                      verifyTokenWithBackend(manualToken);
                    }}
                    className="px-3 py-2 bg-[#3B82F6] hover:bg-blue-600 disabled:opacity-40 text-white font-bold text-xs rounded-xl cursor-pointer transition-colors"
                  >
                    {tr('Verify', 'ផ្ទៀងផ្ទាត់')}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setMode('request_link')}
                  className="w-full py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer text-center"
                >
                  {tr('Send to a different email address', 'ផ្ញើទៅអាសយដ្ឋានអ៊ីមែលផ្សេងទៀត')}
                </button>
                <button
                  type="button"
                  onClick={handleReturnToLogin}
                  className="w-full py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer text-center"
                >
                  {tr('Return to Sign In', 'ត្រឡប់ទៅការចូលប្រើប្រាស់')}
                </button>
              </div>
            </div>
          )}

          {/* =========================================================================
              VIEW 3: SET UP YOUR PASSWORD (TOKEN VERIFIED)
             ========================================================================= */}
          {mode === 'setup_password' && (
            <div>
              {/* Token verification loading */}
              {isVerifyingToken && (
                <div className="py-8 text-center space-y-3">
                  <div className="w-8 h-8 border-3 border-slate-700 border-t-[#00C896] rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-[#94A3B8]">
                    {tr('Verifying activation token...', 'កំពុងផ្ទៀងផ្ទាត់តំណភ្ជាប់បើកដំណើរការ...')}
                  </p>
                </div>
              )}

              {/* Token invalid or expired */}
              {!isVerifyingToken && tokenError && (
                <div className="space-y-4">
                  <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-rose-300 text-xs flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 shrink-0 text-rose-400 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold text-rose-200">
                        {tr('Link Invalid or Expired', 'តំណភ្ជាប់មិនត្រឹមត្រូវ ឬបានផុតកំណត់')}
                      </div>
                      <div>{tokenError}</div>
                    </div>
                  </div>

                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    {tr(
                      'Activation links expire 15 minutes after request and can only be used once. Please request a new verification link.',
                      'តំណភ្ជាប់បើកដំណើរការផុតកំណត់រយៈពេល ១៥ នាទីបន្ទាប់ពីការស្នើសុំ និងអាចប្រើបានតែម្តងគត់។ សូមស្នើសុំតំណភ្ជាប់ផ្ទៀងផ្ទាត់ថ្មី។'
                    )}
                  </p>

                  <div className="pt-2 flex flex-col gap-2">
                    <Button variant="primary" fullWidth onClick={() => setMode('request_link')}>
                      {tr('Request New Activation Link', 'ស្នើសុំតំណភ្ជាប់បើកដំណើរការថ្មី')}
                    </Button>
                    <button
                      type="button"
                      onClick={handleReturnToLogin}
                      className="py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer text-center"
                    >
                      {tr('Return to Sign In', 'ត្រឡប់ទៅការចូលប្រើប្រាស់')}
                    </button>
                  </div>
                </div>
              )}

              {/* Ready to Set Up Password */}
              {!isVerifyingToken && !tokenError && (
                <form onSubmit={handleCompleteActivation} className="space-y-4">
                  <div className="border-b border-[#263247] pb-3">
                    <h2 className="text-base font-bold text-[#F8FAFC]">
                      {tr('Set Up Your Password', 'កំណត់ពាក្យសម្ងាត់របស់អ្នក')}
                    </h2>
                    <p className="text-xs text-[#94A3B8] mt-0.5">
                      {tr(
                        'Verify your email and create a password to finalize activation.',
                        'ផ្ទៀងផ្ទាត់អ៊ីមែលរបស់អ្នក និងបង្កើតពាក្យសម្ងាត់ដើម្បីបញ្ចប់ការបើកដំណើរការ។'
                      )}
                    </p>
                  </div>

                  {/* Student Identity Roster Badge */}
                  {verifiedStudent && (
                    <div className="p-3 bg-[#07090D] border border-[#263247] rounded-xl flex items-start gap-3">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#00C896] to-[#3B82F6] text-[#07090D] flex items-center justify-center font-bold text-xs shrink-0">
                        {(verifiedStudent.nameEnglish || verifiedStudent.name || 'S')[0].toUpperCase()}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-xs text-[#F8FAFC] truncate">
                            {language === 'km' && verifiedStudent.nameKhmer
                              ? verifiedStudent.nameKhmer
                              : verifiedStudent.nameEnglish || verifiedStudent.name}
                          </span>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#00C896] shrink-0" />
                        </div>
                        {verifiedStudent.nameKhmer && language !== 'km' && (
                          <div className="text-[11px] text-[#94A3B8] font-khmer">
                            {verifiedStudent.nameKhmer}
                          </div>
                        )}
                        <div className="text-[10px] text-[#94A3B8] font-mono mt-0.5">
                          {tr('Student ID:', 'លេខសម្គាល់និស្សិត៖')}{' '}
                          <span className="text-[#3B82F6] font-semibold">{verifiedStudent.studentId}</span>
                          {verifiedStudent.major && ` · ${verifiedStudent.major}`}
                          {verifiedStudent.year && ` · ${tr('Year', 'ឆ្នាំទី')} ${verifiedStudent.year}`}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Verified Email (Read-only) */}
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
                        value={verifiedStudent?.email || email || 'verified@university.edu'}
                        className="w-full text-xs pl-9 pr-10 py-2.5 bg-[#1E293B]/70 border border-[#263247] rounded-xl text-[#F8FAFC] font-mono cursor-not-allowed opacity-90 select-all"
                      />
                      <Lock className="w-3.5 h-3.5 text-[#00C896] absolute right-3 top-3.5" />
                    </div>
                    <p className="text-[10px] text-[#94A3B8] mt-1">
                      {tr(
                        'Locked to your activation token. Used for future password recovery.',
                        'ត្រូវបានចាក់សោជាមួយតំណភ្ជាប់បើកដំណើរការ។ ប្រើសម្រាប់ការស្តារពាក្យសម្ងាត់នាពេលអនាគត។'
                      )}
                    </p>
                  </div>

                  {passwordFormError && (
                    <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-2 text-xs text-rose-300">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                      <span>{passwordFormError}</span>
                    </div>
                  )}

                  <PasswordInput
                    label={tr('New Password *', 'ពាក្យសម្ងាត់ថ្មី *')}
                    autoComplete="new-password"
                    placeholder={tr(
                      '8+ chars with upper, lower, number & symbol',
                      '៨+ តួអក្សរ រួមមានអក្សរធំ អក្សរតូច លេខ និងនិមិត្តសញ្ញា'
                    )}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />

                  <PasswordInput
                    label={tr('Confirm Password *', 'បញ្ជាក់ពាក្យសម្ងាត់ *')}
                    autoComplete="new-password"
                    placeholder={tr('Re-enter chosen password', 'បញ្ចូលពាក្យសម្ងាត់ម្តងទៀត')}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />

                  {/* Password requirements */}
                  <div className="p-3 bg-[#1E293B]/60 border border-[#263247] rounded-xl space-y-1 text-[11px]">
                    <div className="font-semibold text-[#94A3B8] mb-1">
                      {tr('Password Requirements:', 'លក្ខខណ្ឌពាក្យសម្ងាត់៖')}
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasMinLength ? 'text-[#00C896]' : 'text-[#64748B]'}`}>
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('8–128 characters long', 'មានប្រវែងពី ៨–១២៨ តួអក្សរ')}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasUppercase && hasLowercase ? 'text-[#00C896]' : 'text-[#64748B]'}`}>
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('Uppercase & lowercase letters', 'មានអក្សរធំ និងអក្សរតូច')}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasNumbers ? 'text-[#00C896]' : 'text-[#64748B]'}`}>
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('Contains a number (0-9)', 'មានលេខ (0-9)')}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasSpecial ? 'text-[#00C896]' : 'text-[#64748B]'}`}>
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('Contains a special character (!@#$...)', 'មាននិមិត្តសញ្ញាពិសេស (!@#$...)')}</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${passwordsMatch ? 'text-[#00C896]' : 'text-[#64748B]'}`}>
                      <Check className="w-3.5 h-3.5" />
                      <span>{tr('Passwords match', 'ពាក្យសម្ងាត់ត្រូវគ្នា')}</span>
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col gap-2">
                    <Button
                      type="submit"
                      variant="primary"
                      fullWidth
                      isLoading={isSubmittingPassword}
                      disabled={!isPasswordValid || isSubmittingPassword}
                      rightIcon={<ArrowRight className="w-4 h-4" />}
                    >
                      {tr('Complete Account Activation', 'បញ្ចប់ការបើកដំណើរការគណនី')}
                    </Button>

                    <button
                      type="button"
                      onClick={() => setMode('request_link')}
                      className="py-1.5 text-xs text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer text-center"
                    >
                      {tr('Back to Activation Form', 'ត្រឡប់ទៅទម្រង់បើកដំណើរការ')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* =========================================================================
              VIEW 4: SUCCESS
             ========================================================================= */}
          {mode === 'success' && (
            <div className="space-y-4 text-center py-4">
              <div className="w-12 h-12 rounded-full bg-[#00C896]/15 border border-[#00C896]/30 text-[#00C896] mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h2 className="text-base font-bold text-[#F8FAFC]">
                {tr('Account Activated Successfully!', 'គណនីត្រូវបានបើកដំណើរការដោយជោគជ័យ!')}
              </h2>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {language === 'km' ? (
                  <>
                    អ៊ីមែលរបស់អ្នកត្រូវបានផ្ទៀងផ្ទាត់ ហើយពាក្យសម្ងាត់ផ្ទាល់ខ្លួនរបស់អ្នកត្រូវបានកំណត់រួចរាល់។ ស្ថានភាពគណនីនិស្សិតរបស់អ្នកឥឡូវនេះគឺ{' '}
                    <strong className="text-[#00C896]">សកម្ម (ACTIVE)</strong>។
                  </>
                ) : (
                  <>
                    Your email has been verified and your personal password is now established. Your student account status is now{' '}
                    <strong className="text-[#00C896]">ACTIVE</strong>.
                  </>
                )}
              </p>

              <div className="p-3 bg-[#1E293B] border border-[#263247] rounded-xl text-left text-xs space-y-1">
                <div className="text-[11px] text-[#F8FAFC] font-semibold">
                  {tr('How to sign in in the future:', 'របៀបចូលប្រើប្រាស់នាពេលអនាគត៖')}
                </div>
                <div className="text-[#94A3B8] text-[11px]">
                  • {tr('Identifier: Student ID', 'ឈ្មោះចូលប្រើ៖ លេខសម្គាល់និស្សិត')} (
                  <span className="text-[#3B82F6] font-mono">{studentId || verifiedStudent?.studentId}</span>)
                </div>
                <div className="text-[#94A3B8] text-[11px]">
                  • {tr('Password: The password you just created', 'ពាក្យសម្ងាត់៖ ពាក្យសម្ងាត់ដែលអ្នកទើបតែបានបង្កើត')}
                </div>
                <div className="text-[#94A3B8] text-[11px]">
                  • {tr('Password Recovery: Send reset link to verified email', 'ការស្តារពាក្យសម្ងាត់៖ ផ្ញើតំណភ្ជាប់កំណត់ឡើងវិញទៅអ៊ីមែលដែលបានផ្ទៀងផ្ទាត់')} (
                  <span className="text-slate-300 font-mono">{verifiedStudent?.email || email}</span>)
                </div>
              </div>

              <div className="pt-2">
                <Button variant="primary" fullWidth onClick={handleReturnToLogin} rightIcon={<ArrowRight className="w-4 h-4" />}>
                  {tr('Proceed to Portal', 'បន្តទៅកាន់ប្រព័ន្ធ')}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
