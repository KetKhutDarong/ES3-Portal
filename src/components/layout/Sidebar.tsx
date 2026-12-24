import React from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  CalendarCheck2,
  Users,
  GraduationCap,
  FileBarChart2,
  ShieldAlert,
  User,
  LogOut,
  QrCode,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  ClipboardCheck,
  Megaphone,
  Send,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.js';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: string | number;
  highlight?: boolean;
}

export interface SidebarProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onOpenScanner?: () => void;
  className?: string;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onTabChange,
  onOpenScanner,
  className = '',
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const { user, logout, tr, language } = useAuth();
  if (!user) return null;

  const isMonitor = user.role === 'CLASS_MONITOR';

  const monitorNavItems: NavItem[] = [
    {
      id: 'dashboard',
      label: tr('Class Overview', 'ទិដ្ឋភាពទូទៅថ្នាក់រៀន'),
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'sessions',
      label: tr('Attendance Sessions', 'វេនកត់វត្តមាន'),
      icon: <CalendarCheck2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'requests',
      label: tr('Leave Requests', 'សំណើសុំច្បាប់'),
      icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'announcements',
      label: tr('Announcements', 'សេចក្តីជូនដំណឹង'),
      icon: <Megaphone className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'students',
      label: tr('Class Roster', 'បញ្ជីឈ្មោះនិស្សិត'),
      icon: <Users className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'academic',
      label: tr('Semesters & Subjects', 'ឆមាស និងមុខវិជ្ជា'),
      icon: <GraduationCap className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'reports',
      label: tr('Reports & Exports', 'របាយការណ៍ និងទាញយក'),
      icon: <FileBarChart2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'audit-logs',
      label: tr('Audit Trail', 'កំណត់ត្រាកែប្រែ'),
      icon: <ShieldAlert className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'telegram',
      label: tr('Telegram Alerts', 'ការជូនដំណឹង Telegram'),
      icon: <Send className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'profile',
      label: tr('My Account', 'គណនីរបស់ខ្ញុំ'),
      icon: <User className="w-4 h-4 shrink-0" />,
    },
  ];

  const studentNavItems: NavItem[] = [
    {
      id: 'dashboard',
      label: tr('My Attendance', 'វត្តមានរបស់ខ្ញុំ'),
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'timetable',
      label: tr('Timetable', 'កាលវិភាគសិក្សា'),
      icon: <CalendarDays className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'scanner',
      label: tr('Scan Attendance', 'ស្កេនកត់វត្តមាន'),
      icon: <QrCode className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'requests',
      label: tr('Leave Requests', 'សំណើសុំច្បាប់'),
      icon: <ClipboardCheck className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'announcements',
      label: tr('Announcements', 'សេចក្តីជូនដំណឹង'),
      icon: <Megaphone className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'history',
      label: tr('Records & Transcripts', 'ប្រវត្តិ និងរបាយការណ៍'),
      icon: <FileBarChart2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'profile',
      label: tr('Student Profile', 'ព័ត៌មាននិស្សិត'),
      icon: <User className="w-4 h-4 shrink-0" />,
    },
    ...(user.isSubMonitor
      ? [
          {
            id: 'sub-monitor-sessions',
            label: tr('Class Duty (QR)', 'បំពេញភារកិច្ច (QR)'),
            icon: <ShieldCheck className="w-4 h-4 shrink-0 text-[#00C896]" />,
          },
        ]
      : []),
  ];

  const navItems = isMonitor ? monitorNavItems : studentNavItems;
  const displayName =
    language === 'km'
      ? user?.nameKhmer || user?.nameEnglish || user?.name || 'អ្នកប្រើប្រាស់'
      : user?.nameEnglish || user?.name || 'User';

  return (
    <aside
      className={`${
        isCollapsed ? 'w-20' : 'w-64'
      } bg-[#0D1424] text-[#F8FAFC] flex flex-col shrink-0 select-none border-r border-[#263247] transition-all duration-200 z-20 ${className}`}
    >
      {/* Brand & Portal Header */}
      <div className="h-14 flex items-center justify-between px-4 border-b border-[#263247]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#080E1E] border border-[#263247] shrink-0 shadow-xs">
            <img
              src="/assets/aistudio/ES3_Verification_Scan_Logo_f283c70a.png"
              alt="ES3 Monitor Logo"
              className="w-full h-full object-cover scale-[1.18]"
            />
          </div>
          {!isCollapsed && (
            <div className="min-w-0">
              <h1 className="text-xs font-bold tracking-tight text-[#F8FAFC] truncate">
                {tr('ES3 Portal', 'ផតថល ES3')}
              </h1>
              <p className="text-[10px] text-[#94A3B8] font-medium tracking-wider uppercase truncate">
                {tr('Attendance System', 'ប្រព័ន្ធគ្រប់គ្រងវត្តមាន')}
              </p>
            </div>
          )}
        </div>

        {/* Collapse / Expand Toggle Button */}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={isCollapsed ? tr('Expand sidebar', 'ពង្រីករបារចំហៀង') : tr('Collapse sidebar', 'បង្រួមរបារចំហៀង')}
            title={isCollapsed ? tr('Expand sidebar', 'ពង្រីករបារចំហៀង') : tr('Collapse sidebar', 'បង្រួមរបារចំហៀង')}
            className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
          >
            {isCollapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav aria-label={tr('Main Navigation', 'ម៉ឺនុយមេ')} className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = currentTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onTabChange(item.id)}
              title={isCollapsed ? item.label : undefined}
              className={`w-full flex items-center ${
                isCollapsed ? 'justify-center px-0' : 'justify-between px-3'
              } py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                isActive
                  ? 'bg-[#1E293B] text-[#F8FAFC] font-semibold border-l-2 border-l-[#3B82F6] pl-2.5'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B]/60 font-medium'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className={isActive ? 'text-[#3B82F6]' : 'text-[#94A3B8]'}>
                  {item.icon}
                </span>
                {!isCollapsed && <span className="truncate">{item.label}</span>}
              </div>
              {!isCollapsed && item.badge !== undefined && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#263247] text-[#F8FAFC] font-mono tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* User Footer Profile & Logout */}
      <div className="p-2.5 border-t border-[#263247] bg-[#07090D]/50">
        <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between'} gap-2 p-1 rounded-lg`}>
          <div className="flex items-center gap-2.5 min-w-0">
            {user?.profilePicture ? (
              <img
                src={user.profilePicture}
                alt={displayName}
                className="w-7 h-7 rounded-full object-cover border border-[#3B82F6] shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-full bg-[#1E293B] border border-[#263247] text-[#3B82F6] flex items-center justify-center font-bold text-xs shrink-0">
                {((user?.nameEnglish || user?.name || 'U')[0] || 'U').toUpperCase()}
              </div>
            )}
            {!isCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-medium text-[#F8FAFC] truncate">
                  {displayName}
                </div>
                <div className="text-[10px] text-[#94A3B8] font-mono truncate">
                  {user?.studentId ? user.studentId : isMonitor ? tr('Class Monitor', 'ប្រធានថ្នាក់') : tr('Student', 'និស្សិត')}
                </div>
              </div>
            )}
          </div>

          {!isCollapsed && (
            <button
              type="button"
              onClick={logout}
              className="p-1.5 text-[#94A3B8] hover:text-rose-400 hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer shrink-0"
              aria-label={tr('Sign out', 'ចាកចេញ')}
              title={tr('Sign out', 'ចាកចេញ')}
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
};
