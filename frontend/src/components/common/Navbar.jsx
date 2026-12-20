import React from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { LogOut, Globe, ShieldCheck, User as UserIcon } from 'lucide-react';

export const Navbar = ({ currentTab, onTabChange }) => {
  const { user, logout, language, setLanguage } = useAuth();

  if (!user) return null;

  const isMonitor = user.role === 'CLASS_MONITOR';

  const monitorNavLinks = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'sessions', label: 'Sessions' },
    { id: 'students', label: 'Students' },
    { id: 'academic', label: 'Subjects' },
    { id: 'reports', label: 'Reports' },
    { id: 'audit-logs', label: 'Audit Logs' },
  ];

  const studentNavLinks = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'history', label: 'Attendance History' },
    { id: 'profile', label: 'Profile' },
  ];

  const links = isMonitor ? monitorNavLinks : studentNavLinks;

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-[#E2E8F0] shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-8 h-16">
          {/* Zone 1: Single text element wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => onTabChange('dashboard')}
              className="text-lg font-bold tracking-tight text-[#17324D] whitespace-nowrap text-left hover:text-[#356A9A] transition-colors cursor-pointer"
            >
              <span>CampusTrack</span>
              <span className="text-xs font-normal text-[#64748B] ml-2 hidden sm:inline">
                {isMonitor ? 'Monitor Portal' : 'Student Portal'}
              </span>
            </button>
          </div>

          {/* Zone 2: 4–5 concise single-line text links */}
          <nav className="hidden md:flex items-center gap-6 overflow-x-auto py-1">
            {links.map((link) => {
              const active = currentTab === link.id;
              return (
                <button
                  key={link.id}
                  onClick={() => onTabChange(link.id)}
                  className={`text-xs font-medium whitespace-nowrap shrink-0 transition-colors py-1 cursor-pointer ${
                    active
                      ? 'text-[#17324D] border-b-2 border-[#17324D] font-bold'
                      : 'text-[#64748B] hover:text-[#202B38]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action / account / language */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Language toggle */}
            <button
              onClick={() => setLanguage(language === 'en' ? 'km' : 'en')}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#202B38] hover:bg-slate-100 rounded-md transition-colors border border-[#E2E8F0] cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#64748B]" />
              <span>{language === 'en' ? 'ខ្មែរ' : 'EN'}</span>
            </button>

            {/* User chip */}
            <div className="hidden lg:flex flex-col items-end text-right">
              <span className="text-xs font-semibold text-[#202B38] max-w-[140px] truncate">
                {user.name}
              </span>
              <span className="text-[11px] text-[#64748B] flex items-center gap-1 font-mono">
                {isMonitor ? (
                  <>
                    <ShieldCheck className="w-3 h-3 text-[#356A9A]" />
                    <span>CLASS_MONITOR</span>
                  </>
                ) : (
                  <>
                    <UserIcon className="w-3 h-3 text-slate-400" />
                    <span>{user.studentId || 'STUDENT'}</span>
                  </>
                )}
              </span>
            </div>

            {/* Logout button */}
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#202B38] bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Mobile secondary navigation strip */}
        <div className="md:hidden flex items-center gap-3 overflow-x-auto py-2 border-t border-slate-100">
          {links.map((link) => {
            const active = currentTab === link.id;
            return (
              <button
                key={link.id}
                onClick={() => onTabChange(link.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 py-1 px-2.5 rounded-sm ${
                  active ? 'bg-[#17324D] text-white' : 'text-[#64748B] hover:text-[#202B38] bg-slate-50'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
