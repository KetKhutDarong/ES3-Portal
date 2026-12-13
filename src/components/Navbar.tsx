import React from 'react';
import { useAuth } from '../context/AuthContext.js';
import { LogOut, Globe, ShieldCheck, User as UserIcon } from 'lucide-react';

interface NavbarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onOpenScanner?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentTab, onTabChange }) => {
  const { user, logout, language, setLanguage, t, tr } = useAuth();

  if (!user) return null;

  const isMonitor = user.role === 'CLASS_MONITOR';

  const monitorNavLinks = [
    { id: 'dashboard', label: t.dashboard },
    { id: 'sessions', label: t.sessions },
    { id: 'students', label: t.students },
    { id: 'academic', label: t.academic },
    { id: 'reports', label: t.reports },
    { id: 'audit-logs', label: t.auditLogs },
  ];

  const studentNavLinks = [
    { id: 'dashboard', label: t.dashboard },
    { id: 'history', label: t.history },
    { id: 'profile', label: t.profile },
  ];

  const links = isMonitor ? monitorNavLinks : studentNavLinks;

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-8 h-16">
          {/* Zone 1: Single text wordmark */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => onTabChange('dashboard')}
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap text-left hover:text-slate-700 transition-colors cursor-pointer"
            >
              <span>{t.appName}</span>
              <span className="text-xs font-normal text-slate-500 ml-2 hidden sm:inline">
                {isMonitor ? tr('Monitor Portal', 'ផ្ទាំងគ្រប់គ្រងប្រធានថ្នាក់') : tr('Student Portal', 'ផ្ទាំងនិស្សិត')}
              </span>
            </button>
          </div>

          {/* Zone 2: Single-line clean text nav links */}
          <nav className="hidden md:flex items-center gap-6 overflow-x-auto py-1">
            {links.map((link) => {
              const active = currentTab === link.id;
              return (
                <button
                  key={link.id}
                  onClick={() => onTabChange(link.id)}
                  className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors py-1 cursor-pointer ${
                    active
                      ? 'text-slate-950 border-b-2 border-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Account info, language switcher, and primary action */}
          <div className="flex items-center gap-3 shrink-0">
            {/* Language Switcher */}
            <button
              onClick={() => setLanguage(language === 'en' ? 'km' : 'en')}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-md transition-colors border border-slate-200 cursor-pointer"
              title={tr('Toggle English / Khmer', 'ប្តូរភាសា អង់គ្លេស / ខ្មែរ')}
            >
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <span>{language === 'en' ? 'ខ្មែរ' : 'EN'}</span>
            </button>

            {/* Role indicator and user name */}
            <div className="hidden lg:flex flex-col items-end text-right">
              <span className="text-xs font-semibold text-slate-900 max-w-[140px] truncate">
                {user.name}
              </span>
              <span className="text-[11px] text-slate-500 flex items-center gap-1 font-mono">
                {isMonitor ? (
                  <>
                    <ShieldCheck className="w-3 h-3 text-indigo-600" />
                    <span>{tr('Class Monitor', 'ប្រធានថ្នាក់')}</span>
                  </>
                ) : (
                  <>
                    <UserIcon className="w-3 h-3 text-slate-400" />
                    <span>{user.studentId || tr('Student', 'និស្សិត')}</span>
                  </>
                )}
              </span>
            </div>

            {/* Logout button */}
            <button
              onClick={logout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
              title={t.logout}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </div>
        </div>

        {/* Mobile secondary navigation strip */}
        <div className="md:hidden flex items-center gap-4 overflow-x-auto py-2.5 border-t border-slate-100 scrollbar-none">
          {links.map((link) => {
            const active = currentTab === link.id;
            return (
              <button
                key={link.id}
                onClick={() => onTabChange(link.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 transition-colors py-1 px-2.5 rounded-sm ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 bg-slate-50'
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
