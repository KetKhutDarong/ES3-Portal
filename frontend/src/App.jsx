import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { Navbar } from './components/common/Navbar.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { MonitorDashboardView } from '../../src/views/MonitorDashboardView.js';
import { MonitorSessionsView } from '../../src/views/MonitorSessionsView.js';
import { MonitorStudentsView } from '../../src/views/MonitorStudentsView.js';
import { MonitorAcademicView } from '../../src/views/MonitorAcademicView.js';
import { MonitorReportsView } from '../../src/views/MonitorReportsView.js';
import { MonitorAuditLogsView } from '../../src/views/MonitorAuditLogsView.js';
import { StudentDashboardView } from '../../src/views/StudentDashboardView.js';
import { StudentHistoryView } from '../../src/views/StudentHistoryView.js';
import { StudentProfileView } from '../../src/views/StudentProfileView.js';
import { StudentScannerModal } from './features/attendance/StudentScannerModal.jsx';

function MainLayout() {
  const { user, isLoading } = useAuth();
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [sessionContextId, setSessionContextId] = useState(null);
  const [showScanner, setShowScanner] = useState(false);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-slate-300 border-t-[#17324D] rounded-full animate-spin"></div>
          <p className="text-xs font-medium text-[#64748B]">Loading CampusTrack Portal...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  const isMonitor = user.role === 'CLASS_MONITOR';

  const handleNavigate = (tab, contextId) => {
    setCurrentTab(tab);
    if (contextId) setSessionContextId(contextId);
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col text-[#202B38]">
      <Navbar
        currentTab={currentTab}
        onTabChange={(tab) => {
          setCurrentTab(tab);
          setSessionContextId(null);
        }}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {isMonitor ? (
          <>
            {currentTab === 'dashboard' && (
              <MonitorDashboardView
                onNavigate={handleNavigate}
                onOpenCreateSession={() => setCurrentTab('sessions')}
              />
            )}
            {currentTab === 'sessions' && (
              <MonitorSessionsView
                initialSessionId={sessionContextId}
                onClearInitialSession={() => setSessionContextId(null)}
              />
            )}
            {currentTab === 'students' && <MonitorStudentsView />}
            {currentTab === 'academic' && <MonitorAcademicView />}
            {currentTab === 'reports' && <MonitorReportsView />}
            {currentTab === 'audit-logs' && <MonitorAuditLogsView />}
            {currentTab === 'profile' && <StudentProfileView />}
          </>
        ) : (
          <>
            {currentTab === 'dashboard' && (
              <StudentDashboardView onNavigate={(tab) => setCurrentTab(tab)} />
            )}
            {currentTab === 'history' && <StudentHistoryView />}
            {currentTab === 'profile' && <StudentProfileView />}
          </>
        )}
      </main>

      {showScanner && (
        <StudentScannerModal
          onClose={() => setShowScanner(false)}
          onSuccess={() => setShowScanner(false)}
        />
      )}

      <footer className="bg-white border-t border-[#E2E8F0] py-4 text-xs text-[#64748B] text-center">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>CampusTrack University Student Attendance Management System</span>
          <div className="flex items-center gap-4 text-slate-400">
            <span>Pr = Present</span>
            <span>·</span>
            <span>P = Permission</span>
            <span>·</span>
            <span>E = Excused</span>
            <span>·</span>
            <span>A = Absent</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainLayout />
    </AuthProvider>
  );
}
