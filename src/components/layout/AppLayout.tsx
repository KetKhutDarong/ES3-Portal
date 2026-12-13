import React, { useState } from 'react';
import { Sidebar } from './Sidebar.js';
import { TopNavbar } from './TopNavbar.js';
import { MobileNav } from './MobileNav.js';
import { useAuth } from '../../context/AuthContext.js';

export interface AppLayoutProps {
  currentTab: string;
  onTabChange: (tab: string) => void;
  onOpenScanner?: () => void;
  children: React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  currentTab,
  onTabChange,
  onOpenScanner,
  children,
}) => {
  const { tr } = useAuth();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  return (
    <div className="min-h-screen bg-[#07090D] text-[#F8FAFC] flex flex-row">
      {/* Desktop Sidebar (collapsible, hidden on mobile) */}
      <Sidebar
        currentTab={currentTab}
        onTabChange={onTabChange}
        onOpenScanner={onOpenScanner}
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        className="hidden lg:flex"
      />

      {/* Mobile Drawer */}
      <MobileNav
        isOpen={mobileNavOpen}
        onClose={() => setMobileNavOpen(false)}
        currentTab={currentTab}
        onTabChange={onTabChange}
        onOpenScanner={onOpenScanner}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-[#07090D]">
        <TopNavbar
          currentTab={currentTab}
          onOpenMobileMenu={() => setMobileNavOpen(true)}
          onOpenScanner={onOpenScanner}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>

        {/* Quiet Dark Footer */}
        <footer className="bg-[#0D1424] border-t border-[#263247] py-3.5 px-6 text-xs text-[#94A3B8]">
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>
              {tr(
                'ES3 Portal · Student Attendance Management System',
                'ផតថល ES3 · ប្រព័ន្ធគ្រប់គ្រងវត្តមាននិស្សិត'
              )}
            </span>
            <div className="flex items-center gap-3 text-xs flex-wrap justify-center">
              <span className="text-[#00C896] font-semibold">
                {tr('Pr = Present', 'Pr = មានវត្តមាន')}
              </span>
              <span className="text-[#94A3B8]">·</span>
              <span className="text-[#3B82F6] font-semibold">
                {tr('P = Permission', 'P = សុំច្បាប់')}
              </span>
              <span className="text-[#94A3B8]">·</span>
              <span className="text-[#F59E0B] font-semibold">
                {tr('E = Excused', 'E = លើកលែង')}
              </span>
              <span className="text-[#94A3B8]">·</span>
              <span className="text-rose-400 font-semibold">
                {tr('A = Absent', 'A = អវត្តមាន')}
              </span>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
