import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import {
  ShieldCheck,
  UserCheck,
  Lock,
  Mail,
  Phone,
  User,
  GraduationCap,
  ArrowRight,
  Eye,
  EyeOff,
  Check,
  AlertCircle,
} from 'lucide-react';
import { ForgotPasswordModal } from '../features/auth/ForgotPasswordModal.jsx';

export const LoginPage = () => {
  const { login, quickDemoLogin, showToast, language, setLanguage } = useAuth();
  const [tab, setTab] = useState('login'); // 'login' | 'register'
  const [isLoading, setIsLoading] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);

  // Login form state
  const [identifier, setIdentifier] = useState(() => localStorage.getItem('sams_remembered_id') || 'monitor@university.edu');
  const [password, setPassword] = useState('Monitor123!');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => !!localStorage.getItem('sams_remembered_id'));

  // Registration form state (All 8 PATH 02 required fields)
  const [nameEnglish, setNameEnglish] = useState('');
  const [nameKhmer, setNameKhmer] = useState('');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('FEMALE');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Registration password strength evaluation
  const passwordRules = {
    length: regPassword.length >= 8,
    upper: /[A-Z]/.test(regPassword),
    lower: /[a-z]/.test(regPassword),
    number: /[0-9]/.test(regPassword),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(regPassword),
  };
  const isRegPasswordValid = Object.values(passwordRules).every(Boolean);
  const doPasswordsMatch = regPassword.length > 0 && regPassword === confirmPassword;

  // Handle Login Submit
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      showToast('Please provide both an identifier and password.', 'error');
      return;
    }

    try {
      setIsLoading(true);
      const res = await api.login(identifier.trim(), password.trim());
      const token = res.data?.token || res.token;
      const user = res.data?.user || res.user;

      if (res.success && token && user) {
        if (rememberMe) {
          localStorage.setItem('sams_remembered_id', identifier.trim());
        } else {
          localStorage.removeItem('sams_remembered_id');
        }
        login(token, user);
      }
    } catch (err) {
      showToast(err.message || 'Invalid email/phone number or password.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Register Submit
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();

    if (!nameEnglish.trim() || !studentId.trim() || !email.trim() || !regPassword.trim()) {
      showToast('Please fill in all required fields.', 'error');
      return;
    }

    if (!isRegPasswordValid) {
      showToast('Password does not meet the minimum security strength criteria.', 'error');
      return;
    }

    if (!doPasswordsMatch) {
      showToast('Confirm password does not match chosen password.', 'error');
      return;
    }

    try {
      setIsLoading(true);
      const res = await api.registerStudent({
        nameEnglish: nameEnglish.trim(),
        nameKhmer: nameKhmer.trim(),
        studentId: studentId.trim(),
        email: email.trim(),
        phone: phone.trim(),
        gender,
        password: regPassword.trim(),
        confirmPassword: confirmPassword.trim(),
      });

      const token = res.data?.token || res.token;
      const user = res.data?.user || res.user;

      if (res.success && token && user) {
        showToast('Registration successful! Welcome to the student attendance portal.', 'success');
        login(token, user);
      }
    } catch (err) {
      showToast(err.message || 'Registration failed. Please check your information.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col justify-center py-10 sm:px-6 lg:px-8">
      {/* Language Switcher */}
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <button
          onClick={() => setLanguage(language === 'en' ? 'km' : 'en')}
          className="px-3 py-1 text-xs font-medium text-[#202B38] bg-white border border-[#E2E8F0] rounded-md hover:bg-slate-100 transition-colors cursor-pointer shadow-xs"
        >
          {language === 'en' ? 'ភាសាខ្មែរ (KM)' : 'English (EN)'}
        </button>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#17324D] text-white mb-2 shadow-sm">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17324D]">CampusTrack</h1>
          <p className="mt-1 text-xs text-[#64748B]">
            University Student Attendance Management System
          </p>
        </div>

        {/* Quick Demo Login Preset Bar */}
        <div className="mt-5 bg-slate-100 p-2.5 rounded-lg border border-[#E2E8F0]">
          <div className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider mb-2 text-center">
            One-Click Verified Demo Access
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => quickDemoLogin('CLASS_MONITOR')}
              disabled={isLoading}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-white hover:bg-slate-50 text-[#202B38] rounded-md border border-[#E2E8F0] text-xs font-medium transition-colors shadow-xs cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#356A9A]" />
              <span>Class Monitor</span>
            </button>
            <button
              onClick={() => quickDemoLogin('STUDENT')}
              disabled={isLoading}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 bg-white hover:bg-slate-50 text-[#202B38] rounded-md border border-[#E2E8F0] text-xs font-medium transition-colors shadow-xs cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-[#16845B]" />
              <span>Student (Dara)</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mt-5 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-6 px-6 shadow-sm border border-[#E2E8F0] sm:rounded-xl">
          {/* Navigation Tabs */}
          <div className="flex border-b border-[#E2E8F0] mb-5">
            <button
              onClick={() => setTab('login')}
              className={`flex-1 pb-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === 'login'
                  ? 'border-[#17324D] text-[#17324D]'
                  : 'border-transparent text-[#64748B] hover:text-[#202B38]'
              }`}
            >
              Sign In
            </button>
            <button
              onClick={() => setTab('register')}
              className={`flex-1 pb-3 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === 'register'
                  ? 'border-[#17324D] text-[#17324D]'
                  : 'border-transparent text-[#64748B] hover:text-[#202B38]'
              }`}
            >
              Student Registration
            </button>
          </div>

          {/* Tab 1: Login Form */}
          {tab === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#202B38] mb-1">
                  Email or Phone Number
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type="text"
                    required
                    placeholder="e.g. monitor@university.edu or +855 12 345 678"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    className="w-full text-xs pl-9 pr-3 py-2.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[#202B38]">Password</label>
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-[11px] text-[#356A9A] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full text-xs pl-9 pr-9 py-2.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer text-xs text-[#64748B]">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[#E2E8F0] text-[#17324D] focus:ring-[#17324D]"
                  />
                  <span>Remember my identifier</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#17324D] hover:bg-[#356A9A] text-white text-xs font-semibold rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                <span>{isLoading ? 'Verifying Credentials...' : 'Sign In'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="text-center pt-2">
                <span className="text-xs text-[#64748B]">Don't have a student account? </span>
                <button
                  type="button"
                  onClick={() => setTab('register')}
                  className="text-xs font-semibold text-[#356A9A] hover:underline cursor-pointer"
                >
                  Register here
                </button>
              </div>
            </form>
          ) : (
            /* Tab 2: Student Registration Form (PATH 02 Specifications) */
            <form onSubmit={handleRegisterSubmit} className="space-y-3">
              <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-md text-[11px] text-blue-900 flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  Public registration assigns the <strong>STUDENT</strong> role only. Class Monitor accounts are initialized via server-side bootstrap.
                </span>
              </div>

              {/* 1. Name English & 2. Name Khmer */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#202B38] mb-1">
                    Name (English) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. Sreynich Chan"
                      value={nameEnglish}
                      onChange={(e) => setNameEnglish(e.target.value)}
                      className="w-full text-xs pl-8 pr-2.5 py-1.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#202B38] mb-1">
                    Name (Khmer)
                  </label>
                  <input
                    type="text"
                    placeholder="ឈ្មោះជាភាសាខ្មែរ"
                    value={nameKhmer}
                    onChange={(e) => setNameKhmer(e.target.value)}
                    className="w-full text-xs px-2.5 py-1.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                </div>
              </div>

              {/* 3. Student ID & 4. Gender */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-[#202B38] mb-1">
                    Student ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="STU-1008"
                    value={studentId}
                    onChange={(e) => setStudentId(e.target.value.toUpperCase())}
                    className="w-full text-xs px-2.5 py-1.5 border border-[#E2E8F0] rounded-md font-mono focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#202B38] mb-1">
                    Gender <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full text-xs px-2.5 py-1.5 border border-[#E2E8F0] rounded-md bg-white focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  >
                    <option value="FEMALE">Female</option>
                    <option value="MALE">Male</option>
                    <option value="OTHER">Other</option>
                    <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                  </select>
                </div>
              </div>

              {/* 5. Email (Personal email, not university email) */}
              <div>
                <label className="block text-xs font-medium text-[#202B38] mb-1">
                  Email (Personal Email / អ៊ីមែលផ្ទាល់ខ្លួន) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="email"
                    required
                    placeholder="e.g. yourname@gmail.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs pl-8 pr-2.5 py-1.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                </div>
                <p className="text-[10px] text-[#64748B] mt-0.5">
                  * Please use your personal email address (e.g. Gmail, Outlook, Yahoo) — not a university email.
                </p>
              </div>

              {/* 6. Phone Number */}
              <div>
                <label className="block text-xs font-medium text-[#202B38] mb-1">
                  Phone Number
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    placeholder="+855 12 345 678"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full text-xs pl-8 pr-2.5 py-1.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                </div>
              </div>

              {/* 7. Password */}
              <div>
                <label className="block text-xs font-medium text-[#202B38] mb-1">
                  Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type={showRegPassword ? 'text' : 'password'}
                    required
                    placeholder="Min 8 characters with upper, lower, num, symbol"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    className="w-full text-xs pl-8 pr-8 py-1.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRegPassword(!showRegPassword)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Real-time Password Strength Criteria Checklist */}
              <div className="p-2 bg-slate-50 border border-slate-200 rounded-md text-[10px] space-y-0.5">
                <div className="font-semibold text-slate-700 mb-0.5">Password Strength Checklist:</div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5">
                  <span className={`flex items-center gap-1 ${passwordRules.length ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${passwordRules.length ? 'text-[#16845B]' : 'text-slate-300'}`} /> Min 8 characters
                  </span>
                  <span className={`flex items-center gap-1 ${passwordRules.upper ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${passwordRules.upper ? 'text-[#16845B]' : 'text-slate-300'}`} /> Uppercase (A-Z)
                  </span>
                  <span className={`flex items-center gap-1 ${passwordRules.lower ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${passwordRules.lower ? 'text-[#16845B]' : 'text-slate-300'}`} /> Lowercase (a-z)
                  </span>
                  <span className={`flex items-center gap-1 ${passwordRules.number ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${passwordRules.number ? 'text-[#16845B]' : 'text-slate-300'}`} /> Number (0-9)
                  </span>
                  <span className={`flex items-center gap-1 col-span-2 ${passwordRules.special ? 'text-[#16845B] font-medium' : 'text-slate-400'}`}>
                    <Check className={`w-3 h-3 ${passwordRules.special ? 'text-[#16845B]' : 'text-slate-300'}`} /> Special symbol (!@#$%^&*...)
                  </span>
                </div>
              </div>

              {/* 8. Confirm Password */}
              <div>
                <label className="block text-xs font-medium text-[#202B38] mb-1">
                  Confirm Password <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`w-full text-xs pl-8 pr-8 py-1.5 border rounded-md focus:outline-none ${
                      confirmPassword && !doPasswordsMatch
                        ? 'border-rose-400 focus:ring-1 focus:ring-rose-500'
                        : 'border-[#E2E8F0] focus:ring-1 focus:ring-[#17324D]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {confirmPassword && !doPasswordsMatch && (
                  <p className="text-[10px] text-rose-600 mt-0.5">Passwords do not match.</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoading || !isRegPasswordValid || !doPasswordsMatch}
                className="w-full mt-2 py-2 px-4 bg-[#17324D] hover:bg-[#356A9A] text-white text-xs font-semibold rounded-md shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isLoading ? 'Registering Student...' : 'Create Student Account'}
              </button>

              <div className="text-center pt-1">
                <span className="text-xs text-[#64748B]">Already registered? </span>
                <button
                  type="button"
                  onClick={() => setTab('login')}
                  className="text-xs font-semibold text-[#356A9A] hover:underline cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {showForgotModal && <ForgotPasswordModal onClose={() => setShowForgotModal(false)} />}
    </div>
  );
};
