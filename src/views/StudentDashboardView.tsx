import React, { useState, useEffect } from "react";
import { api, AnnouncementItem, HolidayItem } from "../services/api.js";
import { useAuth } from "../context/AuthContext.js";
import {
  doesScheduleIncludeDay,
  getLocalDateStr,
  getLocalWeekdayKey,
  parseScheduleSlots,
} from "../utils/schedule.js";
import {
  QrCode,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Calendar,
  Percent,
  BookOpen,
  ArrowRight,
  GraduationCap,
  Sparkles,
  MapPin,
  RefreshCw,
  User,
  ShieldCheck,
  ClipboardCheck,
  Megaphone,
  Pin,
  CalendarOff,
} from "lucide-react";
import { StatusBadge } from "../components/common/StatusBadge.js";
import { StudentScannerModal } from "../components/StudentScannerModal.js";
import {
  Button,
  PageHeader,
  StatCard,
  LoadingSkeleton,
  EmptyState,
} from "../components/common/index.js";

interface StudentDashboardViewProps {
  onNavigate: (tab: string) => void;
}

export const StudentDashboardView: React.FC<StudentDashboardViewProps> = ({
  onNavigate,
}) => {
  const { user, refreshUser, showToast, language, tr } = useAuth();
  const [stats, setStats] = useState<any>(null);
  const [subjectStats, setSubjectStats] = useState<any[]>([]);
  const [recentHistory, setRecentHistory] = useState<any[]>([]);
  const [todaySessions, setTodaySessions] = useState<any[]>([]);
  const [todaySubjects, setTodaySubjects] = useState<any[]>([]);
  const [activeNotices, setActiveNotices] = useState<AnnouncementItem[]>([]);
  const [todayHoliday, setTodayHoliday] = useState<HolidayItem | null>(null);
  const [activeSemester, setActiveSemester] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [showScanner, setShowScanner] = useState<boolean>(false);

  const loadData = async (retryCount = 0) => {
    try {
      setIsLoading(true);
      const [
        attResult,
        sessResult,
        semResult,
        subResult,
        annResult,
        holResult,
      ] = await Promise.allSettled([
        api.getMyAttendance(),
        api.getSessions(),
        api.getSemesters(),
        api.getSubjects(),
        api.getAnnouncements({ activeOnly: true }),
        api.getHolidays({ upcomingOnly: true }),
      ]);

      const rejected = [
        attResult,
        sessResult,
        semResult,
        subResult,
        annResult,
      ].filter((r): r is PromiseRejectedResult => r.status === "rejected");

      // Automatically retry once if a newly activated session hits a transient 403/401 across instances
      const hasTransientActivationError = rejected.some(
        (r) =>
          r.reason?.status === 403 &&
          String(r.reason?.message || "")
            .toLowerCase()
            .includes("activation"),
      );
      if (hasTransientActivationError && retryCount < 1) {
        await new Promise((resolve) => setTimeout(resolve, 350));
        api.invalidateCache();
        await loadData(retryCount + 1);
        return;
      }

      if (attResult.status === "fulfilled" && attResult.value.success) {
        setStats(attResult.value.stats);
        setSubjectStats(attResult.value.subjectStats);
        setRecentHistory(attResult.value.history.slice(0, 5));
      }

      if (semResult.status === "fulfilled" && semResult.value.success) {
        const active = semResult.value.semesters.find(
          (s) => s.isActive || s.status === "ACTIVE",
        );
        setActiveSemester(active || semResult.value.semesters[0] || null);
      }

      if (subResult.status === "fulfilled" && subResult.value.success) {
        const weekdayName = getLocalWeekdayKey();
        const scheduledToday = (subResult.value.subjects || []).filter(
          (sub) =>
            sub.isActive !== false &&
            doesScheduleIncludeDay(sub.schedule, weekdayName),
        );
        setTodaySubjects(scheduledToday);
      }

      if (sessResult.status === "fulfilled" && sessResult.value.success) {
        const todayStr = getLocalDateStr();
        // Sessions scheduled for today or currently active
        const available = sessResult.value.sessions.filter(
          (s) => s.status === "ACTIVE" || s.sessionDate === todayStr,
        );
        setTodaySessions(available);
      }

      if (annResult.status === "fulfilled" && annResult.value.success) {
        setActiveNotices((annResult.value.announcements || []).slice(0, 3));
      }

      if (holResult.status === "fulfilled" && holResult.value.success) {
        setTodayHoliday(holResult.value.todayHoliday || null);
      }

      if (rejected.length > 0) {
        const primaryErr = (
          attResult.status === "rejected"
            ? attResult.reason
            : rejected[0].reason
        ) as any;
        showToast(
          primaryErr?.message ||
            tr(
              "Failed to load student dashboard",
              "បរាជ័យក្នុងការផ្ទុកផ្ទាំងព័ត៌មាននិស្សិត",
            ),
          "error",
        );
        if (primaryErr?.status === 401 || primaryErr?.status === 403) {
          void refreshUser();
        }
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to load student dashboard",
            "បរាជ័យក្នុងការផ្ទុកផ្ទាំងព័ត៌មាននិស្សិត",
          ),
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  if (isLoading && !stats) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton variant="kpi" />
        <LoadingSkeleton variant="table" rows={4} />
      </div>
    );
  }

  const activeLiveSession = todaySessions.find((s) => s.status === "ACTIVE");

  return (
    <div className="space-y-6">
      {/* Top Page Header */}
      <PageHeader
        title={tr(
          `Welcome back, ${user?.nameEnglish || user?.name}`,
          `សូមស្វាគមន៍ការត្រឡប់មកវិញ, ${user?.nameKhmer || user?.nameEnglish || user?.name}`,
        )}
        subtitle={
          activeSemester
            ? tr(
                `${activeSemester.name} · Student ID: ${user?.studentId || "N/A"} · Major: ${user?.major || "Software Development"}`,
                `${activeSemester.name} · លេខសម្គាល់និស្សិត៖ ${user?.studentId || "N/A"} · ជំនាញ៖ ${user?.major || "Software Development"}`,
              )
            : tr(
                `Student ID: ${user?.studentId || "N/A"} · Major: ${user?.major || "Software Development"} · Group ${user?.classGroup || "ES3"} · Year ${user?.year || 4}`,
                `លេខសម្គាល់និស្សិត៖ ${user?.studentId || "N/A"} · ជំនាញ៖ ${user?.major || "Software Development"} · ក្រុម ${user?.classGroup || "ES3"} · ឆ្នាំទី ${user?.year || 4}`,
              )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                api.invalidateCache();
                loadData();
              }}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              {tr("Refresh", "ផ្ទុកឡើងវិញ")}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate("requests")}
              leftIcon={<ClipboardCheck className="w-3.5 h-3.5" />}
            >
              {tr("Request Leave", "ស្នើសុំច្បាប់")}
            </Button>
            <Button
              variant="accent"
              size="sm"
              onClick={() => onNavigate("scanner")}
              leftIcon={<QrCode className="w-4 h-4" />}
            >
              {tr("Scan Attendance", "ស្កេនវត្តមាន")}
            </Button>
          </div>
        }
      />

      {/* Student Profile Quick Summary (Compact University Style) */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] px-4 py-3 sm:px-5 sm:py-3.5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user?.profilePicture ? (
            <img
              src={user.profilePicture}
              alt={user.nameEnglish || user.name}
              className="w-10 h-10 rounded-full object-cover border border-[#3B82F6] shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#1E293B] border border-[#263247] text-[#3B82F6] flex items-center justify-center font-bold text-sm shrink-0">
              {(
                (user?.nameEnglish || user?.name || "S")[0] || "S"
              ).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xs sm:text-sm font-semibold text-[#F8FAFC]">
                {user?.nameKhmer
                  ? `${user.nameKhmer} (${user?.nameEnglish || user?.name})`
                  : user?.nameEnglish || user?.name}
              </h2>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#1E293B] text-[#3B82F6] border border-[#263247]">
                {user?.studentId || "N/A"}
              </span>
            </div>
            <div className="text-[11px] text-[#94A3B8] mt-0.5 flex flex-wrap items-center gap-1.5">
              <span>{user?.major || "Software Development"}</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>{user?.classGroup || "ES3"}</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                {tr(`Year ${user?.year || 4}`, `ឆ្នាំទី ${user?.year || 4}`)}
              </span>
              {user?.email && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="truncate max-w-[200px]">{user.email}</span>
                </>
              )}
              {user?.phone && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="font-mono tabular-nums">{user.phone}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {activeSemester && (
          <div className="px-3 py-1.5 bg-[#1E293B]/70 border border-[#263247] rounded-lg flex items-center gap-2 text-xs text-[#94A3B8] self-start md:self-auto shrink-0">
            <GraduationCap className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
            <div className="text-[11px]">
              <span className="text-slate-400">{tr("Term: ", "ឆមាស៖ ")}</span>
              <span className="text-[#F8FAFC] font-medium">
                {activeSemester.name}
              </span>
              {activeSemester.startDate && activeSemester.endDate && (
                <span className="text-slate-400 font-mono ml-1.5">
                  ({activeSemester.startDate} → {activeSemester.endDate})
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Live Classroom Attendance Spotlight (If active right now!) */}
      {activeLiveSession && (
        <div className="bg-[#0D1424] text-[#F8FAFC] rounded-xl p-4 border border-[#00C896]/40 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00C896]" />
                {tr("CHECK-IN OPEN NOW", "កំពុងបើកឱ្យចុះឈ្មោះចូលរៀន")}
              </span>
              <span className="text-[#94A3B8] font-mono">
                {activeLiveSession.startTime} - {activeLiveSession.endTime}
              </span>
            </div>
            <h3 className="text-sm font-bold text-[#F8FAFC] tracking-tight">
              {activeLiveSession.subjectCode} · {activeLiveSession.subjectName}
            </h3>
            <p className="text-xs text-[#94A3B8]">
              {tr("Topic:", "ប្រធានបទ៖")}{" "}
              <span className="text-[#F8FAFC]">{activeLiveSession.topic}</span>{" "}
              · {tr("Room:", "បន្ទប់៖")}{" "}
              <span className="text-[#F8FAFC]">{activeLiveSession.room}</span>
            </p>
          </div>

          <Button
            variant="accent"
            size="sm"
            onClick={() => onNavigate("scanner")}
            leftIcon={<QrCode className="w-4 h-4" />}
          >
            {tr("Check In Now", "ចុះវត្តមានឥឡូវនេះ")}
          </Button>
        </div>
      )}

      {/* Class Announcements & Room-Change Spotlight */}
      {activeNotices.length > 0 && (
        <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#3B82F6]" />
              <h2 className="text-xs font-semibold text-[#F8FAFC]">
                {tr(
                  "Class Announcements & Room Notices",
                  "សេចក្តីជូនដំណឹង និងការប្តូរបន្ទប់រៀន",
                )}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("announcements")}
              className="text-xs font-medium text-[#3B82F6] hover:text-blue-400 flex items-center gap-1 cursor-pointer"
            >
              <span>{tr("View All", "មើលទាំងអស់")}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="divide-y divide-[#263247]">
            {activeNotices.map((notice) => (
              <div
                key={notice.id}
                className="py-2.5 first:pt-0 last:pb-0 space-y-1"
              >
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#94A3B8]">
                  <span
                    className={`font-semibold ${
                      notice.category === "ROOM_CHANGE"
                        ? "text-[#60A5FA]"
                        : notice.category === "URGENT" ||
                            notice.category === "CANCELLATION"
                          ? "text-rose-400"
                          : "text-[#00C896]"
                    }`}
                  >
                    {notice.category === "ROOM_CHANGE"
                      ? tr("Room Change", "ប្តូរបន្ទប់")
                      : notice.category === "CANCELLATION"
                        ? tr("Rescheduled", "លើកម៉ោង")
                        : notice.category === "URGENT"
                          ? tr("Urgent", "បន្ទាន់")
                          : notice.category === "EXAM"
                            ? tr("Exam", "ការប្រឡង")
                            : tr("Notice", "ជូនដំណឹង")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-[#F8FAFC]">
                    {notice.subjectCode || tr("ES3 Class", "ថ្នាក់ ES3")}
                  </span>
                  {notice.effectiveDate && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {notice.effectiveDate}
                      </span>
                    </>
                  )}
                  {notice.isPinned && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 text-[#00C896]">
                        <Pin className="w-3 h-3" />
                        {tr("Pinned", "បានខ្ទាស់")}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <p className="text-xs font-semibold text-[#F8FAFC]">
                    {notice.title}
                  </p>
                  {notice.category === "ROOM_CHANGE" && notice.newRoom && (
                    <span className="text-xs font-mono tabular-nums shrink-0">
                      {notice.previousRoom && (
                        <span className="text-[#94A3B8] line-through mr-1.5">
                          {notice.previousRoom}
                        </span>
                      )}
                      <span className="text-[#00C896] font-bold">
                        → {notice.newRoom}
                      </span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#94A3B8] line-clamp-2">
                  {notice.message}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Low Attendance Warning Alert */}
      {stats?.isLowAttendance && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-xl p-3.5 sm:p-4 flex items-start gap-3 shadow-xs">
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-xs font-semibold text-rose-400 uppercase tracking-wider">
              {tr(
                "Academic Attendance Notice (< 80% Requirement)",
                "សេចក្តីជូនដំណឹងអំពីវត្តមានសិក្សា (< លក្ខខណ្ឌ ៨០%)",
              )}
            </h3>
            <p className="text-xs text-[#F8FAFC] leading-relaxed">
              {language === "km" ? (
                <>
                  អត្រាវត្តមានសរុបរបស់អ្នកបច្ចុប្បន្នគឺ{" "}
                  <strong className="font-mono text-rose-400 font-bold tabular-nums">
                    {stats.attendanceRate}%
                  </strong>
                  ។ គោលការណ៍សិក្សា ES3 Portal តម្រូវឱ្យមានវត្តមានយ៉ាងតិច ៨០%
                  ដើម្បីអាចចូលរួមប្រឡងបញ្ចប់ឆមាស។
                  ប្រសិនបើអ្នកមានលិខិតអនុញ្ញាតវេជ្ជសាស្ត្រ ឬលិខិតច្បាប់ផ្លូវការ
                  សូមទាក់ទងប្រធានថ្នាក់របស់អ្នក។
                </>
              ) : (
                <>
                  Your overall attendance is currently{" "}
                  <strong className="font-mono text-rose-400 font-bold tabular-nums">
                    {stats.attendanceRate}%
                  </strong>
                  . ES3 Portal academic guidelines require a minimum of 80%
                  attendance to sit for final examinations. If you have approved
                  medical or university permission slips, please contact your
                  Class Monitor.
                </>
              )}
            </p>
          </div>
        </div>
      )}

      {/* Key Stats Cards (Consistent visual styling without bright colorful top borders) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-3.5">
        <StatCard
          title={tr("Attendance Rate", "អត្រាវត្តមាន")}
          value={`${stats?.attendanceRate || 0}%`}
          subtitle={tr("Required: 80%", "តម្រូវ៖ ៨០%")}
          accentColor={stats?.attendanceRate < 80 ? "danger" : "success"}
        />
        <StatCard
          title={tr("Present (Pr)", "វត្តមាន (Pr)")}
          value={stats?.present || 0}
          subtitle={tr("Verified check-ins", "ការចុះវត្តមានត្រឹមត្រូវ")}
          accentColor="success"
        />
        <StatCard
          title={tr("Permission (P)", "សុំច្បាប់ (P)")}
          value={stats?.permission || 0}
          subtitle={tr("Official leave", "ច្បាប់ផ្លូវការ")}
          accentColor="primary"
        />
        <StatCard
          title={tr("Excused (E)", "លើកលែង (E)")}
          value={stats?.excused || 0}
          subtitle={tr("Medical waivers", "លិខិតពេទ្យ")}
          accentColor="warning"
        />
        <StatCard
          title={tr("Absent (A)", "អវត្តមាន (A)")}
          value={stats?.absent || 0}
          subtitle={tr("Unexcused missed", "អវត្តមានគ្មានច្បាប់")}
          accentColor="danger"
        />
      </div>

      {/* Today's Timetable & Lecture Sessions */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#3B82F6]" />
            <h2 className="text-xs font-semibold text-[#F8FAFC]">
              {tr(
                `Today's Schedule & Sessions (${todaySessions.length > 0 ? todaySessions.length : todayHoliday ? 0 : todaySubjects.length})`,
                `កាលវិភាគ និងវគ្គសិក្សាថ្ងៃនេះ (${todaySessions.length > 0 ? todaySessions.length : todayHoliday ? 0 : todaySubjects.length})`,
              )}
            </h2>
          </div>
          <span className="text-xs text-[#94A3B8] font-mono">
            {new Date().toLocaleDateString(
              language === "km" ? "km-KH" : "en-US",
              {
                weekday: "short",
                month: "short",
                day: "numeric",
                year: "numeric",
              },
            )}
          </span>
        </div>

        {todayHoliday && (
          <div
            className={`p-4 rounded-xl border flex items-start gap-3 ${
              todayHoliday.type === "EXAM_WEEK"
                ? "bg-[#3B82F6]/10 border-[#3B82F6]/40"
                : todayHoliday.type === "BREAK"
                  ? "bg-[#8B5CF6]/10 border-[#8B5CF6]/40"
                  : "bg-[#F59E0B]/10 border-[#F59E0B]/40"
            }`}
          >
            <div
              className={`p-2 rounded-lg shrink-0 ${
                todayHoliday.type === "EXAM_WEEK"
                  ? "bg-[#3B82F6]/20 text-[#93C5FD]"
                  : todayHoliday.type === "BREAK"
                    ? "bg-[#8B5CF6]/20 text-[#C4B5FD]"
                    : "bg-[#F59E0B]/20 text-[#FDE68A]"
              }`}
            >
              <CalendarOff className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#F8FAFC] opacity-90">
                  {todayHoliday.type === "EXAM_WEEK"
                    ? tr("EXAM WEEK", "សប្តាហ៍ប្រឡង")
                    : todayHoliday.type === "BREAK"
                      ? tr("SEMESTER BREAK", "វិស្សមកាល")
                      : tr("UNIVERSITY HOLIDAY", "ថ្ងៃឈប់សម្រាក")}
                </span>
                <span className="text-[10px] font-mono text-[#94A3B8]">
                  {todayHoliday.startDate === todayHoliday.endDate
                    ? todayHoliday.startDate
                    : `${todayHoliday.startDate} → ${todayHoliday.endDate}`}
                </span>
              </div>
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {todayHoliday.title}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {todayHoliday.description ||
                  tr(
                    "No regular QR attendance check-ins scheduled today.",
                    "មិនមានការស្កេន QR វត្តមានធម្មតាថ្ងៃនេះទេ។",
                  )}
              </p>
            </div>
          </div>
        )}

        {/* Weekly Timetable Match for Today */}
        {!todayHoliday && todaySubjects.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {todaySubjects
              .flatMap((sub) => {
                const parsed = parseScheduleSlots(
                  sub.schedule,
                  sub.room,
                  sub.periods,
                );
                const periods =
                  parsed.length > 0
                    ? parsed
                    : [
                        {
                          period: "P1",
                          startTime: "TBA",
                          endTime: "TBA",
                          room: sub.room,
                        },
                      ];
                return periods.map((p: any) => ({
                  period: p.period,
                  time:
                    p.startTime === "TBA"
                      ? sub.schedule || "TBA"
                      : `${p.startTime} – ${p.endTime}`,
                  room: p.room || sub.room,
                  sub,
                }));
              })
              .map(({ period, time, room, sub }) => {
                const matchingLive = todaySessions.find(
                  (s) =>
                    s.subjectId === sub.id &&
                    s.status === "ACTIVE" &&
                    (s.lectureNumber === period || !s.lectureNumber),
                );
                const matchingCancelled = todaySessions.find(
                  (s) =>
                    s.subjectId === sub.id &&
                    s.status === "CANCELLED" &&
                    (s.lectureNumber === period || !s.lectureNumber),
                );
                const matchingClosed = todaySessions.find(
                  (s) =>
                    s.subjectId === sub.id &&
                    s.status === "CLOSED" &&
                    (s.lectureNumber === period || !s.lectureNumber),
                );
                return (
                  <div
                    key={`${sub.id}-${period}`}
                    className={`p-3.5 rounded-lg border flex items-center justify-between gap-3 ${
                      matchingCancelled
                        ? "border-[#F59E0B]/40 bg-[#F59E0B]/5"
                        : "border-[#263247] bg-[#1E293B]/40"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
                          {sub.code} · {period}
                        </span>
                        <span className="text-[11px] font-mono text-[#F8FAFC] font-medium">
                          {time}
                        </span>
                      </div>
                      <h4 className="text-xs font-semibold text-[#F8FAFC] truncate">
                        {sub.name}
                      </h4>
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#3B82F6]" />
                          {tr("Room:", "បន្ទប់៖")}{" "}
                          <strong className="text-[#F8FAFC]">{room}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3 h-3 text-[#8B5CF6]" />
                          {sub.lecturer}
                        </span>
                      </div>
                      {matchingCancelled?.cancellationReason && (
                        <p className="text-[11px] text-[#F59E0B] truncate">
                          {matchingCancelled.cancellationReason}
                        </p>
                      )}
                    </div>
                    {matchingCancelled ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30 shrink-0">
                        <CalendarOff className="w-3 h-3" />
                        {tr("No Class", "ផ្អាករៀន")}
                      </span>
                    ) : matchingLive ? (
                      <Button
                        variant="accent"
                        size="xs"
                        onClick={() => onNavigate("scanner")}
                        leftIcon={<QrCode className="w-3 h-3" />}
                      >
                        {tr("Check In", "ចុះវត្តមាន")}
                      </Button>
                    ) : matchingClosed ? (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#07090D] text-[#94A3B8] border border-[#263247] shrink-0">
                        {tr("Closed", "បានបិទ")}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#07090D] text-[#94A3B8] border border-[#263247] shrink-0">
                        {tr("Scheduled", "តាមកាលវិភាគ")}
                      </span>
                    )}
                  </div>
                );
              })}
          </div>
        )}

        {!todayHoliday &&
        todaySessions.length === 0 &&
        todaySubjects.length === 0 ? (
          <div className="py-6 px-4 text-center text-xs text-[#94A3B8] bg-[#07090D]/60 rounded-lg border border-[#263247] flex items-center justify-center gap-2">
            <Calendar className="w-4 h-4 text-slate-500" />
            <span>
              {tr(
                "No lectures scheduled for today. Check back during scheduled class hours.",
                "មិនមានម៉ោងសិក្សាសម្រាប់ថ្ងៃនេះទេ។ សូមពិនិត្យម្តងទៀតក្នុងម៉ោងសិក្សា។",
              )}
            </span>
          </div>
        ) : (
          todaySessions.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {todaySessions.map((sess) => (
                <div
                  key={sess.id}
                  className={`p-3.5 rounded-lg border transition-colors flex flex-col justify-between ${
                    sess.status === "CANCELLED"
                      ? "border-[#F59E0B]/40 bg-[#F59E0B]/5"
                      : "border-[#263247] bg-[#1E293B]/40 hover:bg-[#1E293B]/70"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono font-bold text-xs text-[#3B82F6]">
                        {sess.subjectCode}
                        {sess.lectureNumber ? ` · ${sess.lectureNumber}` : ""}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                          sess.status === "ACTIVE"
                            ? "bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30"
                            : sess.status === "CANCELLED"
                              ? "bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30"
                              : "bg-[#07090D] text-[#94A3B8] border border-[#263247]"
                        }`}
                      >
                        {sess.status === "ACTIVE"
                          ? tr("ACTIVE", "សកម្ម")
                          : sess.status === "CANCELLED"
                            ? tr("NO CLASS · LEAVE", "ផ្អាកការបង្រៀន")
                            : tr("CLOSED", "បានបិទ")}
                      </span>
                    </div>
                    <h4 className="text-xs font-semibold text-[#F8FAFC] line-clamp-1">
                      {sess.subjectName}
                    </h4>
                    <p
                      className={`text-[11px] mt-0.5 line-clamp-1 ${sess.status === "CANCELLED" ? "text-[#F59E0B]" : "text-[#94A3B8]"}`}
                    >
                      {sess.status === "CANCELLED"
                        ? sess.cancellationReason ||
                          tr(
                            "Lecturer on leave (No class)",
                            "សាស្ត្រាចារ្យសុំច្បាប់ (ផ្អាករៀន)",
                          )
                        : sess.topic}
                    </p>
                  </div>

                  <div className="pt-2.5 mt-2.5 border-t border-[#263247]/60 flex items-center justify-between text-xs">
                    <span className="text-[#94A3B8] font-mono text-[11px]">
                      {sess.startTime} - {sess.endTime} · {sess.room}
                    </span>
                    {sess.status === "ACTIVE" ? (
                      <Button
                        variant="accent"
                        size="xs"
                        onClick={() => onNavigate("scanner")}
                        leftIcon={<QrCode className="w-3 h-3" />}
                      >
                        {tr("Check In", "ចុះវត្តមាន")}
                      </Button>
                    ) : sess.status === "CANCELLED" ? (
                      <span className="text-[11px] font-medium text-[#F59E0B]">
                        {tr("No Class Today", "ផ្អាករៀនថ្ងៃនេះ")}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#94A3B8]">
                        {tr("Closed", "បានបិទ")}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )
        )}
      </div>

      {/* Course-Level Attendance Statistics */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 shadow-xs">
        <h2 className="text-xs font-semibold text-[#F8FAFC] mb-3.5 flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-[#8B5CF6]" />
          <span>
            {tr(
              "Course-Level Attendance Statistics",
              "ស្ថិតិវត្តមានតាមមុខវិជ្ជា",
            )}
          </span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {subjectStats.map((sub, idx) => (
            <div
              key={`${sub.subjectId || sub.code || "sub"}-${idx}`}
              className="p-3.5 rounded-lg border border-[#263247] bg-[#1E293B]/40"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-xs text-[#3B82F6]">
                  {sub.code}
                </span>
                <span
                  className={`font-mono text-xs font-bold tabular-nums ${
                    sub.rate >= 80 ? "text-[#00C896]" : "text-rose-400"
                  }`}
                >
                  {sub.rate}%
                </span>
              </div>
              <div className="text-xs font-medium text-[#F8FAFC] mt-1 truncate">
                {sub.name}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-[#94A3B8] font-mono tabular-nums">
                <span>
                  {tr(
                    `Attended: ${sub.present} / ${sub.totalSessions} Pr`,
                    `បានចូលរៀន៖ ${sub.present} / ${sub.totalSessions} Pr`,
                  )}
                </span>
              </div>
              <div className="mt-1.5 w-full bg-[#07090D] rounded-full h-1.5 overflow-hidden border border-[#263247]/60">
                <div
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    sub.rate >= 80 ? "bg-[#00C896]" : "bg-rose-500"
                  }`}
                  style={{ width: `${sub.rate}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Activity Table */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-xs">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#263247] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#F8FAFC]">
            {tr(
              "Recent Personal Attendance History",
              "ប្រវត្តិវត្តមានផ្ទាល់ខ្លួនថ្មីៗ",
            )}
          </h2>
          <button
            onClick={() => onNavigate("history")}
            className="text-xs font-medium text-[#3B82F6] hover:text-blue-400 flex items-center gap-1 cursor-pointer"
          >
            <span>{tr("View Full History", "មើលប្រវត្តិទាំងអស់")}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#07090D] text-[#94A3B8] font-medium text-[11px] border-b border-[#263247]">
                <th className="py-2.5 px-4">{tr("Date", "កាលបរិច្ឆេទ")}</th>
                <th className="py-2.5 px-4">{tr("Course", "មុខវិជ្ជា")}</th>
                <th className="py-2.5 px-4">
                  {tr("Lecture Topic", "ប្រធានបទមេរៀន")}
                </th>
                <th className="py-2.5 px-4 text-center">
                  {tr("Status", "ស្ថានភាព")}
                </th>
                <th className="py-2.5 px-4">
                  {tr("Check-in Time", "ម៉ោងចុះវត្តមាន")}
                </th>
                <th className="py-2.5 px-4">{tr("Notes", "កំណត់ចំណាំ")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263247]/60">
              {recentHistory.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#94A3B8]">
                    {tr(
                      "No attendance records yet for this term.",
                      "មិនទាន់មានកំណត់ត្រាវត្តមានសម្រាប់ឆមាសនេះទេ។",
                    )}
                  </td>
                </tr>
              ) : (
                recentHistory.map((rec) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-[#1E293B]/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-[#94A3B8] text-[11px]">
                      {rec.sessionDate}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#F8FAFC]">
                      {rec.subjectCode} · {rec.subjectName}
                    </td>
                    <td className="py-3 px-4 text-[#94A3B8] max-w-xs truncate">
                      {rec.topic}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <StatusBadge status={rec.status} showLabel />
                    </td>
                    <td className="py-3 px-4 text-[#94A3B8] font-mono text-[11px] tabular-nums">
                      {rec.checkInTime
                        ? new Date(rec.checkInTime).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "-"}
                    </td>
                    <td className="py-3 px-4 text-[#94A3B8] max-w-xs truncate">
                      {rec.notes || "-"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Scanner Modal */}
      {showScanner && (
        <StudentScannerModal
          onClose={() => setShowScanner(false)}
          onSuccess={() => {
            loadData();
          }}
        />
      )}
    </div>
  );
};
