import React from "react";
import { Menu, Globe, Shield } from "lucide-react";
import { useAuth } from "../../context/AuthContext.js";
import { PWAInstallButton } from "../PWAInstallButton.js";

export interface TopNavbarProps {
  currentTab: string;
  onOpenMobileMenu: () => void;
  onOpenScanner?: () => void;
  className?: string;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  currentTab,
  onOpenMobileMenu,
  onOpenScanner,
  className = "",
}) => {
  const { user, language, setLanguage, tr } = useAuth();
  if (!user) return null;

  const isMonitor = user.role === "CLASS_MONITOR";

  const tabTitles: Record<string, string> = {
    dashboard: isMonitor
      ? tr("Class Monitor Dashboard", "ផ្ទាំងគ្រប់គ្រងប្រធានថ្នាក់")
      : tr("Student Overview", "ទិដ្ឋភាពទូទៅនិស្សិត"),
    sessions: tr("Attendance Sessions & Live QR", "វេនកត់វត្តមាន និងកូដ QR"),
    students: tr(
      "Class Roster & Enrollment",
      "បញ្ជីឈ្មោះនិស្សិត និងការចុះឈ្មោះ",
    ),
    academic: tr("Academic Semesters & Subjects", "ឆមាសសិក្សា និងមុខវិជ្ជា"),
    reports: tr(
      "Attendance Analytics & Multi-Format Exports",
      "ការវិភាគវត្តមាន និងការទាញយករបាយការណ៍",
    ),
    "audit-logs": tr("Immutable Audit Ledger", "កំណត់ត្រាកែប្រែសុវត្ថិភាព"),
    requests: isMonitor
      ? tr("Permission & Excuse Requests", "សំណើសុំច្បាប់ និងលើកលែង")
      : tr(
          "My Permission & Excuse Requests",
          "សំណើសុំច្បាប់ និងលើកលែងរបស់ខ្ញុំ",
        ),
    announcements: tr(
      "Class Announcements & Room Notices",
      "សេចក្តីជូនដំណឹង និងការប្តូរបន្ទប់",
    ),
    timetable: tr("Class Timetable & Schedule", "កាលវិភាគសិក្សាប្រចាំសប្តាហ៍"),
    scanner: tr("Scan Attendance QR", "ស្កេន QR កត់វត្តមាន"),
    history: tr("Attendance History & Records", "ប្រវត្តិ និងកំណត់ត្រាវត្តមាន"),
    profile: tr(
      "Profile & Account Settings",
      "ព័ត៌មានផ្ទាល់ខ្លួន និងការកំណត់គណនី",
    ),
  };

  return (
    <header
      className={`bg-[#0D1424] border-b border-[#263247] pt-[env(safe-area-inset-top)] sticky top-0 z-30 ${className}`}
    >
      <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Left: Mobile Toggle + Institutional Context Breadcrumb */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="lg:hidden p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
            aria-label={tr("Open navigation menu", "បើកម៉ឺនុយ")}
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-[#F8FAFC] tracking-tight truncate">
              <span>
                {tabTitles[currentTab] || tr("ES3 Portal", "ផតថល ES3")}
              </span>
            </div>
            <div className="text-[11px] text-[#94A3B8] hidden sm:flex items-center gap-1.5 font-normal">
              <span>
                {tr(
                  "Semester 1 (Academic Year 2026–2027)",
                  "ឆមាសទី ១ (ឆ្នាំសិក្សា ២០២៦–២០២៧)",
                )}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="text-[#3B82F6] font-medium">
                {tr(
                  "Faculty of Computer Science",
                  "មហាវិទ្យាល័យវិទ្យាសាស្ត្រកុំព្យូទ័រ",
                )}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Institutional Controls & User Identity */}
        <div className="flex items-center gap-2">
          <PWAInstallButton compact />

          {/* Bilingual Selector (English / Khmer) */}
          <button
            type="button"
            onClick={() => setLanguage(language === "en" ? "km" : "en")}
            title={
              language === "en"
                ? "ប្តូរទៅភាសាខ្មែរ (Switch to Khmer)"
                : "Switch to English"
            }
            aria-label={
              language === "en"
                ? "Switch language to Khmer"
                : "Switch language to English"
            }
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#1E293B]/80 hover:bg-[#1E293B] text-[#F8FAFC] border border-[#263247] hover:border-[#3B82F6]/50 text-xs transition-colors cursor-pointer select-none"
          >
            <Globe className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
            <span
              className={`font-semibold ${language === "en" ? "text-[#F8FAFC]" : "text-[#94A3B8]"}`}
            >
              EN
            </span>
            <span className="text-slate-600">/</span>
            <span
              className={`font-semibold ${language === "km" ? "text-[#00C896]" : "text-[#94A3B8]"}`}
            >
              ភាសាខ្មែរ
            </span>
          </button>

          {/* Academic Role Indicator */}
          <div
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border ${
              isMonitor
                ? "bg-[#1E293B] text-[#A78BFA] border-[#8B5CF6]/30"
                : "bg-[#1E293B] text-[#60A5FA] border-[#3B82F6]/30"
            }`}
          >
            <Shield className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isMonitor
                ? tr("Class Monitor", "ប្រធានថ្នាក់")
                : tr("Student", "និស្សិត")}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
};
