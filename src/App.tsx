/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext.js";
import { ToastProvider } from "./components/common/Toast.js";
import { AppLayout } from "./components/layout/AppLayout.js";
import { LoginView } from "./views/LoginView.js";
import { MonitorDashboardView } from "./views/MonitorDashboardView.js";
import {
  MonitorSessionsView,
  CreateSessionPrefill,
} from "./views/MonitorSessionsView.js";
import { MonitorStudentsView } from "./views/MonitorStudentsView.js";
import { MonitorAcademicView } from "./views/MonitorAcademicView.js";
import { MonitorReportsView } from "./views/MonitorReportsView.js";
import { MonitorAuditLogsView } from "./views/MonitorAuditLogsView.js";
import { StudentDashboardView } from "./views/StudentDashboardView.js";
import { StudentTimetableView } from "./views/StudentTimetableView.js";
import { StudentScannerView } from "./views/StudentScannerView.js";
import { StudentHistoryView } from "./views/StudentHistoryView.js";
import { StudentProfileView } from "./views/StudentProfileView.js";
import { MonitorRequestsView } from "./views/MonitorRequestsView.js";
import { StudentRequestsView } from "./views/StudentRequestsView.js";
import { AnnouncementsView } from "./views/AnnouncementsView.js";
import { MonitorTelegramView } from "./views/MonitorTelegramView.js";
import { StudentScannerModal } from "./components/StudentScannerModal.js";
import { AccountActivationView } from "./views/AccountActivationView.js";
import { ResetPasswordView } from "./views/ResetPasswordView.js";
import { OfflineIndicator } from "./components/PWAInstallButton.js";
import {
  extractCheckinParamsFromUrl,
  extractOpenScannerIntentFromUrl,
  getPendingCheckin,
  savePendingCheckin,
  saveOpenScannerIntent,
  consumeOpenScannerIntent,
} from "./utils/qrPayload.js";

function MainApp() {
  const { user, isLoading, tr } = useAuth();
  const [currentTab, setCurrentTab] = useState<string>("dashboard");
  const [sessionContextId, setSessionContextId] = useState<string | null>(null);
  const [createSessionPrefill, setCreateSessionPrefill] =
    useState<CreateSessionPrefill | null>(null);
  const [showGlobalScanner, setShowGlobalScanner] = useState<boolean>(false);
  const [urlProcessed, setUrlProcessed] = useState<boolean>(false);
  const [pendingCheckinSeq, setPendingCheckinSeq] = useState<number>(0);

  // Capture phone-camera QR deep link (?checkin=1&sid=...&sec=...) or direct scanner link (?open=scanner)
  useEffect(() => {
    const incoming = extractCheckinParamsFromUrl(window.location.search);
    if (incoming) {
      savePendingCheckin(incoming);
      window.history.replaceState({}, document.title, window.location.pathname);
      setPendingCheckinSeq((n) => n + 1);
    } else if (extractOpenScannerIntentFromUrl(window.location.search)) {
      saveOpenScannerIntent();
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    setUrlProcessed(true);
  }, []);

  // Once authenticated as a student with a queued QR check-in or scanner shortcut, jump directly to scanner
  useEffect(() => {
    if (!urlProcessed || isLoading || !user || user.role !== "STUDENT") return;
    if (getPendingCheckin()) {
      setCurrentTab("scanner");
      setPendingCheckinSeq((n) => n + 1);
    } else if (consumeOpenScannerIntent()) {
      setCurrentTab("scanner");
    }
  }, [urlProcessed, isLoading, user]);

  const [resetToken, setResetToken] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (
      params.get("resetToken") ||
      (window.location.pathname.includes("reset-password")
        ? params.get("token") || ""
        : "")
    );
  });

  const [isResettingPassword, setIsResettingPassword] = useState<boolean>(
    () => {
      const params = new URLSearchParams(window.location.search);
      return (
        window.location.pathname.includes("reset-password") ||
        params.has("resetToken") ||
        (params.has("token") && window.location.pathname.includes("reset"))
      );
    },
  );

  const [isActivating, setIsActivating] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    const isReset =
      window.location.pathname.includes("reset-password") ||
      params.has("resetToken") ||
      (params.has("token") && window.location.pathname.includes("reset"));

    if (isReset) return false;

    return (
      window.location.pathname.includes("activate") ||
      params.has("activate") ||
      params.has("token") ||
      params.has("activationToken") ||
      params.has("invitationToken")
    );
  });

  const [hasExplicitTokenLink] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return (
      params.has("resetToken") ||
      params.has("token") ||
      params.has("activationToken") ||
      params.has("invitationToken") ||
      window.location.pathname.includes("activate") ||
      window.location.pathname.includes("reset-password")
    );
  });

  const isMonitor = user?.role === "CLASS_MONITOR";
  const isSubMonitor = Boolean(user && !isMonitor && user.isSubMonitor);

  useEffect(() => {
    if (
      user &&
      !isMonitor &&
      !isSubMonitor &&
      currentTab === "sub-monitor-sessions"
    ) {
      setCurrentTab("dashboard");
    }
  }, [user, isMonitor, isSubMonitor, currentTab]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#07090D] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-3 border-slate-700 border-t-[#3B82F6] rounded-full animate-spin"></div>
          <p className="text-xs font-semibold text-[#94A3B8]">
            {tr(
              "Initializing Attendance System...",
              "កំពុងផ្ទុកប្រព័ន្ធគ្រប់គ្រងវត្តមាន...",
            )}
          </p>
        </div>
      </div>
    );
  }

  if (isResettingPassword && (!user || hasExplicitTokenLink)) {
    return (
      <ResetPasswordView
        token={resetToken}
        onComplete={() => {
          setIsResettingPassword(false);
          setResetToken("");
          window.history.replaceState({}, document.title, "/");
        }}
        onCancel={() => {
          setIsResettingPassword(false);
          setResetToken("");
          window.history.replaceState({}, document.title, "/");
        }}
      />
    );
  }

  if (isActivating && (!user || hasExplicitTokenLink)) {
    return (
      <AccountActivationView
        onActivated={() => {
          setIsActivating(false);
          window.history.replaceState({}, document.title, "/");
        }}
        onCancel={() => {
          setIsActivating(false);
          window.history.replaceState({}, document.title, "/");
        }}
      />
    );
  }

  if (!user) {
    return (
      <LoginView
        onGoToActivate={() => setIsActivating(true)}
        onGoToResetPassword={(tok) => {
          setResetToken(tok);
          setIsResettingPassword(true);
        }}
      />
    );
  }

  const handleNavigate = (tab: string, contextId?: string) => {
    setCurrentTab(tab);
    if (contextId) {
      setSessionContextId(contextId);
    }
  };

  return (
    <AppLayout
      currentTab={currentTab}
      onTabChange={(tab) => {
        setCurrentTab(tab);
        setSessionContextId(null);
        setCreateSessionPrefill(null);
      }}
      onOpenScanner={() => setShowGlobalScanner(true)}
    >
      {/* Class Monitor Views */}
      {isMonitor ? (
        <>
          {currentTab === "dashboard" && (
            <MonitorDashboardView
              onNavigate={handleNavigate}
              onOpenCreateSession={() => {
                setSessionContextId(null);
                setCreateSessionPrefill(null);
                setCurrentTab("sessions");
              }}
              onStartScheduledSession={(prefill) => {
                setSessionContextId(null);
                setCreateSessionPrefill(prefill);
                setCurrentTab("sessions");
              }}
            />
          )}
          {currentTab === "sessions" && (
            <MonitorSessionsView
              initialSessionId={sessionContextId}
              onClearInitialSession={() => setSessionContextId(null)}
              initialCreatePrefill={createSessionPrefill}
              onClearInitialCreatePrefill={() => setCreateSessionPrefill(null)}
            />
          )}
          {currentTab === "students" && <MonitorStudentsView />}
          {currentTab === "academic" && (
            <MonitorAcademicView
              initialTab={
                sessionContextId === "holidays"
                  ? "holidays"
                  : sessionContextId === "semesters"
                    ? "semesters"
                    : undefined
              }
              onClearInitialTab={() => setSessionContextId(null)}
            />
          )}
          {currentTab === "requests" && <MonitorRequestsView />}
          {currentTab === "announcements" && <AnnouncementsView />}
          {currentTab === "reports" && <MonitorReportsView />}
          {currentTab === "audit-logs" && <MonitorAuditLogsView />}
          {currentTab === "telegram" && <MonitorTelegramView />}
          {currentTab === "profile" && <StudentProfileView />}
        </>
      ) : (
        /* Student Views */
        <>
          {currentTab === "dashboard" && (
            <StudentDashboardView onNavigate={(tab) => setCurrentTab(tab)} />
          )}
          {currentTab === "timetable" && <StudentTimetableView />}
          {currentTab === "scanner" && (
            <StudentScannerView pendingCheckinSeq={pendingCheckinSeq} />
          )}
          {currentTab === "requests" && <StudentRequestsView />}
          {currentTab === "announcements" && <AnnouncementsView />}
          {currentTab === "history" && <StudentHistoryView />}
          {currentTab === "profile" && <StudentProfileView />}
          {currentTab === "sub-monitor-sessions" && isSubMonitor && (
            <MonitorSessionsView isSubMonitorMode />
          )}
        </>
      )}

      {/* Global Student QR Scanner Modal if triggered from header/sidebar */}
      {showGlobalScanner && (
        <StudentScannerModal
          onClose={() => setShowGlobalScanner(false)}
          onSuccess={() => {
            setShowGlobalScanner(false);
          }}
        />
      )}
    </AppLayout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <MainApp />
        <OfflineIndicator />
      </ToastProvider>
    </AuthProvider>
  );
}
