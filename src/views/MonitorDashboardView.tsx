import React, { useState, useEffect } from 'react';
import { api, SessionItem } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { getLocalDateStr } from '../utils/schedule.js';
import {
  Users,
  Calendar,
  Percent,
  AlertTriangle,
  QrCode,
  PlusCircle,
  BookOpen,
  Clock,
  ArrowUpRight,
  Activity,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  KeyRound,
  ClipboardCheck,
  Megaphone,
  RefreshCw,
  CalendarOff,
  RotateCcw,
  CalendarPlus,
  Link2,
  X,
} from 'lucide-react';
import {
  Button,
  PageHeader,
  StatCard,
  ExportMenu,
  LoadingSkeleton,
  EmptyState,
} from '../components/common/index.js';
import { ProjectorQrModal } from '../components/ProjectorQrModal.js';
import { ScheduleMakeUpModal } from '../components/ScheduleMakeUpModal.js';
import { generateAttendancePdf } from '../utils/exportPdf.js';

interface MonitorDashboardViewProps {
  onNavigate: (tab: string, contextId?: string) => void;
  onOpenCreateSession: () => void;
}

export const MonitorDashboardView: React.FC<MonitorDashboardViewProps> = ({
  onNavigate,
  onOpenCreateSession,
}) => {
  const { showToast, language, tr } = useAuth();
  const [overviewData, setOverviewData] = useState<any | null>(null);
  const [activeSessions, setActiveSessions] = useState<SessionItem[]>([]);
  const [projectorSessionId, setProjectorSessionId] = useState<string | null>(null);
  const [startingSubjectId, setStartingSubjectId] = useState<string | null>(null);
  const [cancelTargetSub, setCancelTargetSub] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [cancelBothPeriods, setCancelBothPeriods] = useState<boolean>(true);
  const [cancelPostAnnouncement, setCancelPostAnnouncement] = useState<boolean>(true);
  const [isCancellingSubject, setIsCancellingSubject] = useState<boolean>(false);
  const [restoringSessionId, setRestoringSessionId] = useState<string | null>(null);
  const [makeUpTarget, setMakeUpTarget] = useState<SessionItem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [overviewRes, sessionsRes] = await Promise.all([
        api.getOverview(),
        api.getSessions(),
      ]);

      if (overviewRes.success) {
        setOverviewData(overviewRes);
      }

      if (sessionsRes.success) {
        const active = sessionsRes.sessions.filter((s) => s.status === 'ACTIVE');
        setActiveSessions(active);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to load dashboard overview', 'បរាជ័យក្នុងការផ្ទុកទិដ្ឋភាពទូទៅផ្ទាំងគ្រប់គ្រង'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadData();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  const handleExport = async (format: 'xlsx' | 'pdf' | 'csv') => {
    try {
      if (format === 'xlsx') {
        showToast(tr('Downloading official Excel workbook...', 'កំពុងទាញយកឯកសារ Excel ផ្លូវការ...'), 'info');
        await api.downloadAuthenticatedFile('/api/export/excel?type=semester', 'Attendance_Semester.xlsx');
      } else if (format === 'csv') {
        showToast(tr('Downloading class roster CSV...', 'កំពុងទាញយកបញ្ជីឈ្មោះនិស្សិត CSV...'), 'info');
        await api.downloadAuthenticatedFile('/api/export/csv?type=semester', 'Attendance_Semester.csv');
      } else {
        showToast(tr('Generating official PDF report...', 'កំពុងបង្កើតរបាយការណ៍ PDF ផ្លូវការ...'), 'info');
        const res = await api.getMatrixData();
        if (res.success) {
          generateAttendancePdf({
            sessionHeaders: res.sessionHeaders || [],
            matrix: res.matrix || [],
          });
          showToast(tr('PDF downloaded successfully.', 'ទាញយកឯកសារ PDF បានជោគជ័យ។'), 'success');
        }
      }
    } catch (err: any) {
      showToast(err.message || tr('Export failed.', 'ការនាំចេញបានបរាជ័យ។'), 'error');
    }
  };

  const lowAttendanceStudents = React.useMemo(() => {
    const rawLowAttendance = overviewData?.lowAttendanceStudents || [];
    const seen = new Set<string>();
    return rawLowAttendance.filter((stu: any) => {
      const key = String(stu.id || stu.studentId || stu.studentCode || '');
      if (key && seen.has(key)) return false;
      if (key) seen.add(key);
      return true;
    });
  }, [overviewData?.lowAttendanceStudents]);

  if (isLoading && !overviewData) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton variant="kpi" />
        <LoadingSkeleton variant="table" rows={5} />
      </div>
    );
  }

  const kpis = overviewData?.kpis;
  const activeSemester = overviewData?.activeSemester;
  const todaySessions = overviewData?.todaySessions || [];
  const todayScheduledSubjects = overviewData?.todayScheduledSubjects || [];
  const todayHoliday = overviewData?.todayHoliday || null;
  const upcomingHolidays = overviewData?.upcomingHolidays || [];
  const skippedScheduledSubjectsCount = overviewData?.skippedScheduledSubjectsCount || 0;
  const nextHoliday = upcomingHolidays.find((h: any) => !todayHoliday || h.id !== todayHoliday.id) || null;
  const unstartedScheduledToday = todayScheduledSubjects.filter(
    (sub: any) => !sub.hasSessionToday
  );
  const todayTotalCount = todaySessions.length + unstartedScheduledToday.length;
  const recentSessions = overviewData?.recentSessions || [];
  const recentActivity = overviewData?.recentActivity || [];
  const subjectAttendance = overviewData?.subjectAttendance || [];

  const handleQuickStartScheduledSubject = async (sub: any) => {
    try {
      setStartingSubjectId(sub.id);
      const slots = Array.isArray(sub.slots) ? sub.slots : [];
      const firstSlot = slots.length > 0 ? slots[0] : null;
      const hasMultipleSlots = slots.length >= 2;
      const startTime = firstSlot?.startTime || '17:30';
      let endTime = firstSlot?.endTime || '19:00';
      if (startTime >= endTime) {
        const [h, m] = startTime.split(':').map(Number);
        const endTotal = Math.min(23 * 60 + 59, (h || 0) * 60 + (m || 0) + 90);
        endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;
      }

      const res = await api.createSession({
        subjectId: sub.id,
        semesterId: sub.semesterId,
        sessionDate: overviewData?.todayDate || getLocalDateStr(),
        startTime,
        endTime,
        room: firstSlot?.room || sub.room || 'TBA',
        topic: `${sub.name} — Scheduled Lecture`,
        rotationIntervalSeconds: 45,
        createBothPeriods: hasMultipleSlots,
        autoSyncLinkedSessions: hasMultipleSlots,
      });

      if (res.success && res.session?.id) {
        showToast(
          hasMultipleSlots
            ? tr(
                `Live P1 & P2 sessions started for ${sub.code}. 1 QR scan marks both Present.`,
                `បានបើកវគ្គ P1 និង P2 សម្រាប់ ${sub.code}។ ស្កេន QR ១ ដងកត់ទាំងពីរជាវត្តមាន។`
              )
            : tr(`Live attendance session started for ${sub.code}.`, `បានបើកវគ្គវត្តមានផ្ទាល់សម្រាប់ ${sub.code} ដោយជោគជ័យ។`),
          'success'
        );
        await loadData();
        setProjectorSessionId(res.session.id);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to start session.', 'បរាជ័យក្នុងការបើកវគ្គសិក្សា។'), 'error');
    } finally {
      setStartingSubjectId(null);
    }
  };

  const handleOpenCancelSubject = (sub: any) => {
    const slots = Array.isArray(sub.slots) ? sub.slots : [];
    const lecturerLabel = sub.lecturer && sub.lecturer !== 'TBA' ? sub.lecturer : tr('Lecturer', 'សាស្ត្រាចារ្យ');
    setCancelTargetSub(sub);
    setCancelReason(`${lecturerLabel} took leave (សុំច្បាប់មិនបានមកបង្រៀន)`);
    setCancelBothPeriods(slots.length >= 2);
    setCancelPostAnnouncement(true);
  };

  const handleConfirmCancelSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetSub || isCancellingSubject) return;
    try {
      setIsCancellingSubject(true);
      const slots = Array.isArray(cancelTargetSub.slots) ? cancelTargetSub.slots : [];
      const firstSlot = slots.length > 0 ? slots[0] : null;
      const startTime = firstSlot?.startTime || '17:30';
      let endTime = firstSlot?.endTime || '19:00';
      if (startTime >= endTime) {
        const [h, m] = startTime.split(':').map(Number);
        const endTotal = Math.min(23 * 60 + 59, (h || 0) * 60 + (m || 0) + 90);
        endTime = `${String(Math.floor(endTotal / 60)).padStart(2, '0')}:${String(endTotal % 60).padStart(2, '0')}`;
      }

      const res = await api.createSession({
        subjectId: cancelTargetSub.id,
        semesterId: cancelTargetSub.semesterId,
        sessionDate: overviewData?.todayDate || getLocalDateStr(),
        startTime,
        endTime,
        room: firstSlot?.room || cancelTargetSub.room || 'TBA',
        topic: `${cancelTargetSub.name} — No Class`,
        createBothPeriods: cancelBothPeriods && slots.length >= 2,
        autoSyncLinkedSessions: false,
        status: 'CANCELLED',
        cancellationReason: cancelReason.trim() || 'Lecturer on leave (No class)',
        postAnnouncement: cancelPostAnnouncement,
      });

      if (res.success) {
        showToast(
          tr(
            `${cancelTargetSub.code} marked as No Class (Lecturer Leave). Student attendance rates are unaffected.`,
            `បានកត់ត្រា ${cancelTargetSub.code} ថាផ្អាកការបង្រៀន (សាស្ត្រាចារ្យសុំច្បាប់)។ អត្រាវត្តមាននិស្សិតមិនប៉ះពាល់ទេ។`
          ),
          'success'
        );
        setCancelTargetSub(null);
        await loadData();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to cancel class session.', 'បរាជ័យក្នុងការកត់ត្រាផ្អាកម៉ោងសិក្សា។'), 'error');
    } finally {
      setIsCancellingSubject(false);
    }
  };

  const handleRestoreCancelledSession = async (sess: SessionItem) => {
    if (restoringSessionId) return;
    try {
      setRestoringSessionId(sess.id);
      const res = await api.restoreSession(sess.id, {
        restoreLinked: true,
        removeCancellationAnnouncement: true,
      });
      if (res.success) {
        showToast(
          res.message || tr('Session restored and QR check-in is now active!', 'បានស្ដារវគ្គសិក្សា និងបើក QR ឡើងវិញ!'),
          'success'
        );
        await loadData();
        setProjectorSessionId(sess.id);
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to restore cancelled session.', 'បរាជ័យក្នុងការស្ដារវគ្គសិក្សាដែលបានផ្អាក។'),
        'error'
      );
    } finally {
      setRestoringSessionId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <PageHeader
        title={tr('Class Monitor Dashboard', 'ផ្ទាំងគ្រប់គ្រងប្រធានថ្នាក់')}
        subtitle={
          activeSemester
            ? tr(
                `${activeSemester.name} · Academic Term ${activeSemester.academicYear || '2026–2027'} · Faculty of Computer Science`,
                `${activeSemester.name} · ឆ្នាំសិក្សា ${activeSemester.academicYear || '2026–2027'} · មហាវិទ្យាល័យវិទ្យាសាស្ត្រកុំព្យូទ័រ`
              )
            : tr(
                'ES3 Portal · Academic Term 2026–2027 · Faculty of Computer Science',
                'ផតថល ES3 · ឆ្នាំសិក្សា 2026–2027 · មហាវិទ្យាល័យវិទ្យាសាស្ត្រកុំព្យូទ័រ'
              )
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={loadData}
              leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            >
              {tr('Refresh', 'ផ្ទុកឡើងវិញ')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onNavigate('announcements')}
              leftIcon={<Megaphone className="w-4 h-4" />}
            >
              {tr('Post Notice', 'ផ្សាយសេចក្តីជូនដំណឹង')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={onOpenCreateSession}
              leftIcon={<PlusCircle className="w-4 h-4" />}
            >
              {tr('New Session', 'បង្កើតវគ្គថ្មី')}
            </Button>
            <ExportMenu onExport={handleExport} />
          </div>
        }
      />

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <StatCard
          title={tr('Enrolled Students', 'និស្សិតក្នុងបញ្ជី')}
          value={overviewData?.totalActiveStudents ?? kpis?.totalStudents ?? 0}
          subtitle={
            typeof overviewData?.activatedStudentsCount === 'number'
              ? tr(
                  `${overviewData.activatedStudentsCount} activated · ${overviewData.pendingActivationCount ?? 0} pending`,
                  `បានដំណើរការ ${overviewData.activatedStudentsCount} · កំពុងរង់ចាំ ${overviewData.pendingActivationCount ?? 0}`
                )
              : tr('Enrolled in class roster', 'បានចុះឈ្មោះក្នុងបញ្ជីថ្នាក់')
          }
          icon={<Users className="w-4 h-4" />}
          accentColor="primary"
        />
        <StatCard
          title={tr('Conducted Sessions', 'វគ្គសិក្សាដែលបានរៀបចំ')}
          value={overviewData?.sessionsHeld ?? kpis?.totalSessions ?? 0}
          subtitle={tr(
            `Total scheduled: ${overviewData?.totalSessions || 0}`,
            `កាលវិភាគសរុប៖ ${overviewData?.totalSessions || 0}`
          )}
          icon={<Calendar className="w-4 h-4" />}
          accentColor="secondary"
        />
        <StatCard
          title={tr('Attendance Rate', 'អត្រាវត្តមាន')}
          value={`${overviewData?.avgAttendanceRate ?? kpis?.avgAttendance ?? 0}%`}
          subtitle={tr('Held lecture present rate', 'អត្រាវត្តមានម៉ោងសិក្សា')}
          icon={<Percent className="w-4 h-4" />}
          accentColor="success"
        />
        <StatCard
          title={tr('At-Risk Students', 'និស្សិតប្រឈមហានិភ័យ')}
          value={lowAttendanceStudents.length}
          subtitle={tr('Below 80% threshold', 'ក្រោមកម្រិត ៨០%')}
          icon={<AlertTriangle className="w-4 h-4" />}
          accentColor={lowAttendanceStudents.length > 0 ? 'warning' : 'primary'}
        />
      </div>

      {/* Active Session Spotlights (All currently active sessions, newest first) */}
      {activeSessions.length > 0 && (
        <div className="space-y-3">
          {activeSessions.map((activeSession) => (
            <div
              key={activeSession.id}
              className="bg-[#0D1424] text-[#F8FAFC] rounded-xl p-4 sm:p-5 border border-[#3B82F6]/40 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#00C896]" />
                    {tr('LIVE SESSION IN PROGRESS', 'វគ្គសិក្សាកំពុងដំណើរការផ្ទាល់')}
                  </span>
                  {activeSession.lectureNumber && (
                    <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30">
                      {activeSession.lectureNumber}
                    </span>
                  )}
                  {activeSession.autoSyncLinkedSessions && (activeSession.linkedSessionIds?.length || 0) > 0 && (
                    <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-semibold bg-[#8B5CF6]/15 text-[#C4B5FD] border border-[#8B5CF6]/30">
                      {tr('1 Scan = P1 + P2', 'ស្កេន ១ = P1 + P2')}
                    </span>
                  )}
                  <span className="text-[#94A3B8] font-mono">
                    {activeSession.sessionDate} · {activeSession.startTime} - {activeSession.endTime}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#F8FAFC] tracking-tight">
                  {activeSession.subjectCode} · {activeSession.subjectName}
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  {tr('Topic:', 'ប្រធានបទ៖')} <span className="text-[#F8FAFC] font-medium">{activeSession.topic}</span> ·{' '}
                  {tr('Room:', 'បន្ទប់៖')}{' '}
                  <span className="text-[#F8FAFC] font-medium">{activeSession.room}</span>
                  {activeSession.secretCode && (
                    <span className="ml-2 font-mono font-semibold text-[#00C896] bg-[#07090D] px-2 py-0.5 rounded border border-[#263247]">
                      {tr('Code:', 'លេខកូដ៖')} {activeSession.secretCode}
                    </span>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                <Button
                  variant="accent"
                  size="sm"
                  onClick={() => setProjectorSessionId(activeSession.id)}
                  leftIcon={<QrCode className="w-4 h-4" />}
                >
                  {tr('Projector Screen', 'អេក្រង់បញ្ចាំង QR')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onNavigate('sessions', activeSession.id)}
                  rightIcon={<ArrowUpRight className="w-4 h-4" />}
                >
                  {tr('Live Roster', 'បញ្ជីវត្តមានផ្ទាល់')}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pending Leave & Excuse Requests Notice */}
      {(overviewData?.pendingLeaveRequestsCount || 0) > 0 && (
        <div className="bg-[#0D1424] rounded-xl p-4 border border-[#F59E0B]/40 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B] shrink-0">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-[#F8FAFC]">
                {tr(
                  `${overviewData.pendingLeaveRequestsCount} Pending Permission / Excuse Request${overviewData.pendingLeaveRequestsCount > 1 ? 's' : ''}`,
                  `មានសំណើសុំច្បាប់ / លើកលែងចំនួន ${overviewData.pendingLeaveRequestsCount} កំពុងរង់ចាំពិនិត្យ`
                )}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {tr(
                  'Review student submissions and proof attachments to update attendance records.',
                  'ពិនិត្យសំណើ និងរូបភាពបញ្ជាក់របស់និស្សិត ដើម្បីធ្វើបច្ចុប្បន្នភាពវត្តមាន។'
                )}
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate('requests')}
            rightIcon={<ChevronRight className="w-4 h-4" />}
          >
            {tr('Review Requests', 'ពិនិត្យសំណើ')}
          </Button>
        </div>
      )}

      {/* Today's Sessions Section */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3.5">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#3B82F6]" />
            <h2 className="text-xs font-semibold text-[#F8FAFC]">
              {tr(
                `Today's Lectures & Sessions (${todayTotalCount})`,
                `ម៉ោងសិក្សា និងវគ្គថ្ងៃនេះ (${todayTotalCount})`
              )}
            </h2>
          </div>
          <span className="text-xs text-[#94A3B8] font-mono">
            {new Date().toLocaleDateString(language === 'km' ? 'km-KH' : 'en-US', {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            })}
          </span>
        </div>

        {todayHoliday && (
          <div
            className={`mb-3.5 p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              todayHoliday.type === 'EXAM_WEEK'
                ? 'bg-[#3B82F6]/10 border-[#3B82F6]/40'
                : todayHoliday.type === 'BREAK'
                ? 'bg-[#8B5CF6]/10 border-[#8B5CF6]/40'
                : 'bg-[#F59E0B]/10 border-[#F59E0B]/40'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-lg shrink-0 ${
                  todayHoliday.type === 'EXAM_WEEK'
                    ? 'bg-[#3B82F6]/20 text-[#93C5FD]'
                    : todayHoliday.type === 'BREAK'
                    ? 'bg-[#8B5CF6]/20 text-[#C4B5FD]'
                    : 'bg-[#F59E0B]/20 text-[#FDE68A]'
                }`}
              >
                <CalendarOff className="w-4 h-4" />
              </div>
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#F8FAFC] opacity-90">
                    {todayHoliday.type === 'EXAM_WEEK'
                      ? tr('EXAM WEEK — REGULAR CLASSES SKIPPED', 'សប្តាហ៍ប្រឡង — រំលងម៉ោងរៀនធម្មតា')
                      : todayHoliday.type === 'BREAK'
                      ? tr('SEMESTER BREAK — NO CLASSES', 'វិស្សមកាល — គ្មានម៉ោងរៀន')
                      : tr('UNIVERSITY HOLIDAY — NO CLASSES', 'ថ្ងៃឈប់សម្រាក — គ្មានម៉ោងរៀន')}
                  </span>
                  <span className="text-[10px] font-mono text-[#94A3B8]">
                    {todayHoliday.startDate === todayHoliday.endDate
                      ? todayHoliday.startDate
                      : `${todayHoliday.startDate} → ${todayHoliday.endDate}`}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-[#F8FAFC]">{todayHoliday.title}</h3>
                <p className="text-xs text-[#94A3B8]">
                  {todayHoliday.description ||
                    tr(
                      'No need to click Lecturer Leave or Start QR today.',
                      'មិនចាំបាច់ចុច សាស្ត្រាចារ្យសុំច្បាប់ ឬ បើក QR ថ្ងៃនេះទេ។'
                    )}
                  {skippedScheduledSubjectsCount > 0 &&
                    ` · ${tr(
                      `${skippedScheduledSubjectsCount} scheduled class${skippedScheduledSubjectsCount > 1 ? 'es' : ''} skipped automatically.`,
                      `បានរំលងម៉ោងរៀន ${skippedScheduledSubjectsCount} ដោយស្វ័យប្រវត្តិ។`
                    )}`}
                </p>
              </div>
            </div>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => onNavigate('academic', 'holidays')}
              rightIcon={<ChevronRight className="w-3.5 h-3.5" />}
            >
              {tr('Manage Calendar', 'គ្រប់គ្រងប្រតិទិន')}
            </Button>
          </div>
        )}

        {todayTotalCount === 0 ? (
          !todayHoliday && (
            <div className="py-6 px-4 text-center text-xs text-[#94A3B8] bg-[#07090D]/60 rounded-lg border border-[#263247] flex items-center justify-center gap-2">
              <Calendar className="w-4 h-4 text-slate-500" />
              <span>
                {tr(
                  'No class sessions scheduled for today. Click "New Session" to schedule a lecture.',
                  'មិនមានវគ្គសិក្សាកំណត់សម្រាប់ថ្ងៃនេះទេ។ ចុច "បង្កើតវគ្គថ្មី" ដើម្បីកំណត់កាលវិភាគម៉ោងរៀន។'
                )}
              </span>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {todaySessions.map((sess: any) => (
              <div
                key={sess.id}
                className="p-3.5 rounded-lg border border-[#263247] bg-[#1E293B]/40 hover:bg-[#1E293B]/70 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-xs text-[#3B82F6]">
                        {sess.subjectCode}
                      </span>
                      {sess.lectureNumber && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30">
                          {sess.lectureNumber}
                        </span>
                      )}
                      {sess.isMakeUp && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30">
                          {tr('MAKE-UP', 'បង្រៀនសង')}
                        </span>
                      )}
                    </div>
                    <span
                      className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                        sess.status === 'ACTIVE'
                          ? 'bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30'
                          : sess.status === 'CANCELLED'
                          ? 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
                          : 'bg-[#07090D] text-[#94A3B8] border border-[#263247]'
                      }`}
                    >
                      {sess.status === 'ACTIVE'
                        ? tr('ACTIVE', 'សកម្ម')
                        : sess.status === 'CANCELLED'
                        ? tr('NO CLASS', 'ផ្អាកការបង្រៀន')
                        : tr('CLOSED', 'បានបិទ')}
                    </span>
                  </div>
                  <h4 className="text-xs font-semibold text-[#F8FAFC] line-clamp-1">
                    {sess.subjectName}
                  </h4>
                  <p className="text-[11px] text-[#94A3B8] mt-0.5 line-clamp-1">
                    {sess.status === 'CANCELLED' && sess.cancellationReason
                      ? sess.cancellationReason
                      : sess.topic}
                  </p>
                </div>

                <div className="pt-2.5 mt-2.5 border-t border-[#263247]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-[#94A3B8] font-mono text-[11px] truncate">
                    {sess.startTime} - {sess.endTime} · {sess.room}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 shrink-0">
                    {sess.status === 'ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => setProjectorSessionId(sess.id)}
                        className="text-[11px] font-medium text-[#00C896] hover:text-emerald-300 cursor-pointer inline-flex items-center gap-1"
                      >
                        <QrCode className="w-3 h-3" />
                        <span>QR</span>
                      </button>
                    )}
                    {sess.status === 'CANCELLED' && (
                      sess.makeUpSession ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('sessions', sess.makeUpSession.id)}
                          className="text-[11px] font-medium text-[#93C5FD] hover:text-blue-300 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Link2 className="w-3 h-3" />
                          <span>{tr('Make-Up:', 'ម៉ោងសង៖')} {sess.makeUpSession.sessionDate}</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setMakeUpTarget(sess)}
                            className="text-[11px] font-semibold text-[#93C5FD] hover:text-blue-300 cursor-pointer inline-flex items-center gap-1"
                          >
                            <CalendarPlus className="w-3 h-3" />
                            <span>{tr('Make-Up', 'បង្រៀនសង')}</span>
                          </button>
                          <button
                            type="button"
                            disabled={restoringSessionId === sess.id}
                            onClick={() => handleRestoreCancelledSession(sess)}
                            className="text-[11px] font-semibold text-[#00C896] hover:text-emerald-300 cursor-pointer inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <RotateCcw className={`w-3 h-3 ${restoringSessionId === sess.id ? 'animate-spin' : ''}`} />
                            <span>{tr('Restore & Start QR', 'ស្ដារ និងបើក QR')}</span>
                          </button>
                        </>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('sessions', sess.id)}
                      className="text-xs font-medium text-[#3B82F6] hover:text-blue-400 cursor-pointer flex items-center gap-0.5"
                    >
                      <span>{tr('Roster', 'បញ្ជីវត្តមាន')}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {unstartedScheduledToday.map((sub: any) => {
              const firstSlot = Array.isArray(sub.slots) && sub.slots.length > 0 ? sub.slots[0] : null;
              const timeLabel =
                sub.slots && sub.slots.length > 0
                  ? sub.slots.map((sl: any) => `${sl.startTime}-${sl.endTime}`).join(' & ')
                  : sub.schedule || tr('Scheduled Today', 'តាមកាលវិភាគថ្ងៃនេះ');
              return (
                <div
                  key={`scheduled-${sub.id}`}
                  className="p-3.5 rounded-lg border border-[#3B82F6]/35 bg-[#0F1B33]/70 hover:bg-[#1E293B]/60 transition-colors flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono font-bold text-xs text-[#3B82F6]">
                        {sub.code}
                      </span>
                      <span className="inline-flex px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#93C5FD] border border-[#3B82F6]/30">
                        {tr('SCHEDULED TODAY', 'កាលវិភាគថ្ងៃនេះ')}
                      </span>
                    </div>
                    <h4 className="text-xs font-semibold text-[#F8FAFC] line-clamp-1">
                      {sub.name}
                    </h4>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5 line-clamp-1">
                      {sub.lecturer} · {sub.enrolledCount || 0} {tr('enrolled', 'នាក់')}
                    </p>
                  </div>

                  <div className="pt-2.5 mt-2.5 border-t border-[#263247]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#94A3B8] font-mono text-[11px] truncate">
                      {timeLabel} · {firstSlot?.room || sub.room}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => handleOpenCancelSubject(sub)}
                        leftIcon={<CalendarOff className="w-3 h-3" />}
                      >
                        {tr('Lecturer Leave', 'សាស្ត្រាចារ្យសុំច្បាប់')}
                      </Button>
                      <Button
                        variant="accent"
                        size="xs"
                        isLoading={startingSubjectId === sub.id}
                        onClick={() => handleQuickStartScheduledSubject(sub)}
                        leftIcon={<QrCode className="w-3 h-3" />}
                      >
                        {tr('Start QR', 'បើក QR')}
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!todayHoliday && nextHoliday && (
          <div className="mt-3 pt-2.5 border-t border-[#263247]/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
            <span className="inline-flex items-center gap-1.5">
              <CalendarOff className="w-3.5 h-3.5 text-[#F59E0B]" />
              <span>
                {tr('Next scheduled break:', 'ថ្ងៃឈប់សម្រាកបន្ទាប់៖')}{' '}
                <strong className="text-[#F8FAFC]">{nextHoliday.title}</strong> ({nextHoliday.startDate}
                {nextHoliday.endDate !== nextHoliday.startDate ? ` → ${nextHoliday.endDate}` : ''})
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('academic', 'holidays')}
              className="text-[#3B82F6] hover:text-blue-400 font-medium cursor-pointer"
            >
              {tr('Manage Calendar', 'គ្រប់គ្រងប្រតិទិន')}
            </button>
          </div>
        )}
      </div>

      {/* Grid: At-Risk Students Warning Table + Course Attendance Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* At-Risk Students Warning (Compact Professional Table) */}
        <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#F59E0B]" />
                <h2 className="text-xs font-semibold text-[#F8FAFC]">
                  {tr('Low Attendance Warning (<80% Threshold)', 'ការព្រមានវត្តមានទាប (ក្រោម ៨០%)')}
                </h2>
              </div>
              <button
                onClick={() => onNavigate('students')}
                className="text-xs font-medium text-[#3B82F6] hover:text-blue-400 cursor-pointer"
              >
                {tr('View Directory', 'មើលបញ្ជីនិស្សិត')}
              </button>
            </div>

            {lowAttendanceStudents.length === 0 ? (
              <div className="py-6 px-4 text-center text-xs text-[#00C896] bg-[#00C896]/10 border border-[#00C896]/20 rounded-lg flex items-center justify-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00C896]" />
                <span>
                  {tr(
                    'All enrolled students maintain good academic standing (≥ 80%).',
                    'និស្សិតដែលបានចុះឈ្មោះទាំងអស់រក្សាបានកម្រិតវត្តមានល្អ (≥ ៨០%)។'
                  )}
                </span>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#263247] bg-[#07090D]/40">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#263247] bg-[#07090D] text-[#94A3B8] font-medium text-[11px]">
                      <th className="py-2.5 px-3">{tr('Student Name', 'ឈ្មោះនិស្សិត')}</th>
                      <th className="py-2.5 px-3">{tr('Student ID', 'លេខសម្គាល់')}</th>
                      <th className="py-2.5 px-3 text-center">{tr('Rate', 'អត្រា')}</th>
                      <th className="py-2.5 px-3 text-center">{tr('Absences', 'អវត្តមាន')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Action', 'សកម្មភាព')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#263247]/60">
                    {lowAttendanceStudents.slice(0, 5).map((stu: any, idx: number) => (
                      <tr key={`${stu.id || stu.studentId || stu.studentCode || 'stu'}-${idx}`} className="hover:bg-[#1E293B]/40 transition-colors">
                        <td className="py-2 px-3">
                          <div className="font-medium text-[#F8FAFC] truncate max-w-[140px]">
                            {language === 'km' && stu.nameKhmer ? stu.nameKhmer : stu.nameEnglish || stu.name}
                          </div>
                          {stu.nameKhmer && language !== 'km' && (
                            <div className="text-[10px] text-[#94A3B8] truncate max-w-[140px]">
                              {stu.nameKhmer}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 font-mono text-[11px] text-[#3B82F6]">
                          {stu.studentCode || stu.studentId}
                        </td>
                        <td className="py-2 px-3 text-center font-mono font-bold text-rose-400 tabular-nums">
                          {stu.attendanceRate}%
                        </td>
                        <td className="py-2 px-3 text-center font-mono text-[#94A3B8] tabular-nums">
                          {stu.absentCount}
                        </td>
                        <td className="py-2 px-3 text-right">
                          <button
                            onClick={() => onNavigate('students')}
                            className="text-[11px] text-[#3B82F6] hover:text-blue-400 font-medium cursor-pointer"
                          >
                            {tr('Details', 'ព័ត៌មានលម្អិត')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {lowAttendanceStudents.length > 5 && (
            <p className="text-[11px] text-[#94A3B8] text-center pt-2.5 mt-2 border-t border-[#263247]/60">
              {tr(
                `+${lowAttendanceStudents.length - 5} additional students below 80% threshold.`,
                `+${lowAttendanceStudents.length - 5} និស្សិតបន្ថែមទៀតស្ថិតក្រោមកម្រិត ៨០%។`
              )}
            </p>
          )}
        </div>

        {/* Course Attendance Breakdown */}
        <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#8B5CF6]" />
              <h2 className="text-xs font-semibold text-[#F8FAFC]">
                {tr('Course Attendance Breakdown', 'ការបែងចែកវត្តមានតាមមុខវិជ្ជា')}
              </h2>
            </div>
            <button
              onClick={() => onNavigate('academic')}
              className="text-xs font-medium text-[#3B82F6] hover:text-blue-400 cursor-pointer"
            >
              {tr('Manage Subjects', 'គ្រប់គ្រងមុខវិជ្ជា')}
            </button>
          </div>

          {subjectAttendance.length === 0 ? (
            <div className="py-6 px-4 text-center text-xs text-[#94A3B8] bg-[#07090D]/60 rounded-lg border border-[#263247]">
              {tr('No course attendance records recorded yet.', 'មិនទាន់មានកំណត់ត្រាវត្តមានមុខវិជ្ជានៅឡើយទេ។')}
            </div>
          ) : (
            <div className="space-y-3">
              {subjectAttendance.map((sub: any) => (
                <div key={sub.subjectId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#F8FAFC] truncate max-w-[280px]">
                      <span className="font-mono text-[#3B82F6] mr-1.5">{sub.code}</span> {sub.name}
                    </span>
                    <span className="font-mono font-semibold text-xs tabular-nums text-[#F8FAFC]">
                      {sub.attendanceRate}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#1E293B] rounded-full overflow-hidden border border-[#263247]/60">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        sub.attendanceRate >= 80 ? 'bg-[#00C896]' : 'bg-[#F59E0B]'
                      }`}
                      style={{ width: `${Math.min(100, sub.attendanceRate)}%` }}
                    />
                  </div>
                  <div className="text-[10px] text-[#94A3B8] text-right font-mono tabular-nums">
                    {tr(`${sub.sessionsCount} sessions held`, `បានរៀបចំ ${sub.sessionsCount} វគ្គ`)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Sessions Table */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] shadow-xs overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[#263247] flex items-center justify-between">
          <h2 className="text-xs font-semibold text-[#F8FAFC]">
            {tr('Recent Attendance Sessions', 'វគ្គវត្តមានថ្មីៗ')}
          </h2>
          <button
            onClick={() => onNavigate('sessions')}
            className="text-xs font-medium text-[#3B82F6] hover:text-blue-400 flex items-center gap-1 cursor-pointer"
          >
            <span>{tr('View All Sessions', 'មើលវគ្គទាំងអស់')}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#07090D] border-b border-[#263247] text-[#94A3B8] font-medium text-[11px]">
                <th className="py-2.5 px-4">{tr('Subject', 'មុខវិជ្ជា')}</th>
                <th className="py-2.5 px-4">{tr('Topic', 'ប្រធានបទ')}</th>
                <th className="py-2.5 px-4">{tr('Date', 'កាលបរិច្ឆេទ')}</th>
                <th className="py-2.5 px-4">{tr('Status', 'ស្ថានភាព')}</th>
                <th className="py-2.5 px-4 text-center">{tr('Attendance', 'វត្តមាន')}</th>
                <th className="py-2.5 px-4 text-right">{tr('Actions', 'សកម្មភាព')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263247]/60">
              {recentSessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-[#94A3B8]">
                    {tr('No sessions created yet. Click "New Session" to start.', 'មិនទាន់មានវគ្គសិក្សាទេ។ ចុច "បង្កើតវគ្គថ្មី" ដើម្បីចាប់ផ្តើម។')}
                  </td>
                </tr>
              ) : (
                recentSessions.map((s: any) => (
                  <tr key={s.id} className="hover:bg-[#1E293B]/40 transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-[#3B82F6]">
                      {s.subjectCode}
                    </td>
                    <td className="py-3 px-4 text-[#F8FAFC] font-medium max-w-xs truncate">
                      {s.topic}
                    </td>
                    <td className="py-3 px-4 text-[#94A3B8] font-mono text-[11px]">
                      {s.date}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                          s.status === 'ACTIVE'
                            ? 'bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30'
                            : s.status === 'CANCELLED'
                            ? 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
                            : 'bg-[#1E293B] text-[#94A3B8] border border-[#263247]'
                        }`}
                      >
                        {s.status === 'ACTIVE'
                          ? tr('ACTIVE', 'សកម្ម')
                          : s.status === 'CANCELLED'
                          ? tr('NO CLASS', 'ផ្អាករៀន')
                          : tr('CLOSED', 'បានបិទ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono tabular-nums">
                      {s.status === 'CANCELLED' ? (
                        <span className="text-[11px] text-[#F59E0B]">{tr('Excluded', 'មិនរាប់បញ្ចូល')}</span>
                      ) : (
                        <>
                          <span className="font-semibold text-[#F8FAFC]">{s.presentCount}</span>
                          <span className="text-[#94A3B8]"> / {s.totalCount || kpis?.totalStudents || 0} Pr</span>
                        </>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        variant="secondary"
                        size="xs"
                        onClick={() => onNavigate('sessions', s.id)}
                      >
                        {tr('Details & Roster', 'ព័ត៌មាន និងបញ្ជីឈ្មោះ')}
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Attendance Activity & Audit Feed */}
      {recentActivity.length > 0 && (
        <div className="bg-[#0D1424] rounded-xl border border-[#263247] shadow-xs p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#00C896]" />
              <h2 className="text-xs font-semibold text-[#F8FAFC]">
                {tr('Recent Attendance & Audit Activity', 'សកម្មភាពវត្តមាន និងកំណត់ត្រាសវនកម្មថ្មីៗ')}
              </h2>
            </div>
            <button
              onClick={() => onNavigate('audit-logs')}
              className="text-xs font-medium text-[#3B82F6] hover:text-blue-400 cursor-pointer"
            >
              {tr('Full Audit Trail', 'កំណត់ត្រាសវនកម្មពេញលេញ')}
            </button>
          </div>

          <div className="divide-y divide-[#263247]">
            {recentActivity.slice(0, 5).map((log: any) => (
              <div key={log.id} className="py-2.5 flex items-start justify-between text-xs gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[#F8FAFC]">{log.action}</span>
                    <span className="text-[#94A3B8]">·</span>
                    <span className="text-[#94A3B8]">
                      {tr(`By ${log.actorName}`, `ដោយ ${log.actorName}`)}
                    </span>
                  </div>
                  {log.reason && (
                    <p className="text-[11px] text-[#94A3B8] mt-0.5 truncate italic">
                      "{log.reason}"
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <span className="text-[10px] text-[#94A3B8] font-mono">
                    {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  {log.previousStatus && log.newStatus && (
                    <div className="text-[10px] font-mono font-semibold text-[#3B82F6] mt-0.5">
                      {log.previousStatus} → {log.newStatus}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Projector Modal */}
      {projectorSessionId && (
        <ProjectorQrModal
          sessionId={projectorSessionId}
          onClose={() => setProjectorSessionId(null)}
          onSessionUpdated={loadData}
        />
      )}

      {/* Lecturer Leave / Mark No Class Modal */}
      {cancelTargetSub && (
        <div className="fixed inset-0 z-50 bg-[#07090D]/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-[#263247]">
            <div className="px-5 py-4 bg-[#07090D] text-[#F8FAFC] flex items-center justify-between border-b border-[#263247]">
              <div>
                <h3 className="text-sm font-bold text-[#F8FAFC]">
                  {tr('Mark Class as No Class (Lecturer Leave)', 'កត់ត្រាផ្អាកការបង្រៀន (សាស្ត្រាចារ្យសុំច្បាប់)')}
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  {cancelTargetSub.code} · {cancelTargetSub.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTargetSub(null)}
                className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded-lg hover:bg-[#1E293B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancelSubject} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-xs text-[#F8FAFC] leading-relaxed">
                {tr(
                  'No QR check-in will open and no Absent (A) records will be generated. This cancelled day is automatically excluded from attendance percentages and official reports.',
                  'នឹងមិនបើក QR ស្កេន និងមិនកត់ត្រាអវត្តមាន (A) ទេ។ ថ្ងៃផ្អាកការបង្រៀននេះត្រូវបានដកចេញពីការគណនាអត្រាវត្តមាន និងរបាយការណ៍ផ្លូវការដោយស្វ័យប្រវត្តិ។'
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Reason / Leave Note', 'មូលហេតុ / កំណត់ចំណាំ')}
                </label>
                <input
                  type="text"
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#F59E0B] focus:outline-none"
                />
              </div>

              {Array.isArray(cancelTargetSub.slots) && cancelTargetSub.slots.length >= 2 && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#1E293B]/60 border border-[#263247] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cancelBothPeriods}
                    onChange={(e) => setCancelBothPeriods(e.target.checked)}
                    className="mt-0.5 rounded border-[#263247] bg-[#07090D] text-[#F59E0B] focus:ring-0"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-[#F8FAFC] block">
                      {tr('Cancel both P1 & P2 sessions today', 'ផ្អាកទាំងវគ្គ P1 និង P2 ថ្ងៃនេះ')}
                    </span>
                    <span className="text-[11px] text-[#94A3B8]">
                      {tr('Applies lecturer leave to both evening periods.', 'អនុវត្តការសុំច្បាប់របស់សាស្ត្រាចារ្យសម្រាប់ម៉ោងទាំងពីរ។')}
                    </span>
                  </div>
                </label>
              )}

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#1E293B]/60 border border-[#263247] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cancelPostAnnouncement}
                  onChange={(e) => setCancelPostAnnouncement(e.target.checked)}
                  className="mt-0.5 rounded border-[#263247] bg-[#07090D] text-[#3B82F6] focus:ring-0"
                />
                <div className="text-xs">
                  <span className="font-semibold text-[#F8FAFC] block">
                    {tr('Post class announcement automatically', 'បង្ហោះសេចក្តីជូនដំណឹងថ្នាក់ដោយស្វ័យប្រវត្តិ')}
                  </span>
                  <span className="text-[11px] text-[#94A3B8]">
                    {tr('Notifies all ES3 students on their dashboard notice board.', 'ជូនដំណឹងដល់និស្សិត ES3 ទាំងអស់នៅលើផ្ទាំងសេចក្តីជូនដំណឹង។')}
                  </span>
                </div>
              </label>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#263247]">
                <Button variant="secondary" size="sm" onClick={() => setCancelTargetSub(null)}>
                  {tr('Back', 'ត្រឡប់')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isCancellingSubject}
                  leftIcon={<CalendarOff className="w-4 h-4" />}
                >
                  {tr('Confirm No Class', 'បញ្ជាក់ផ្អាកការបង្រៀន')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ScheduleMakeUpModal
        session={makeUpTarget}
        allSessions={overviewData?.todaySessions || []}
        onClose={() => setMakeUpTarget(null)}
        onScheduled={async () => {
          await loadData();
        }}
      />
    </div>
  );
};
