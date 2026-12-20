import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  Calendar,
  Clock,
  Download,
  LayoutGrid,
  List,
  MapPin,
  RefreshCw,
  User,
} from 'lucide-react';
import { Button, LoadingSkeleton } from '../components/common/index.js';
import {
  SCHEDULE_WEEKDAYS,
  doesScheduleIncludeDay,
  getLocalWeekdayKey,
  parseScheduleSlots,
} from '../utils/schedule.js';

interface SubjectPeriod {
  period: string;
  startTime: string;
  endTime: string;
  room: string;
}

interface TimetableSubject {
  id: string;
  code: string;
  name: string;
  lecturer: string;
  room: string;
  schedule: string;
  periods?: SubjectPeriod[];
  semesterId: string;
  semesterName?: string;
  isActive?: boolean;
}

const DEFAULT_TIME_SLOTS = [
  { period: 'P1', label: '17:30 - 19:00', startTime: '17:30', endTime: '19:00' },
  { period: 'P2', label: '19:00 - 20:30', startTime: '19:00', endTime: '20:30' },
];

function formatAcademicPeriod(startDate?: string, endDate?: string, fallback?: string): string {
  if (!startDate || !endDate) return fallback || 'Oct 19, 2026 - Feb 06, 2027';
  const parse = (val: string) => {
    const d = new Date(`${val}T00:00:00`);
    if (isNaN(d.getTime())) return val;
    return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
  };
  return `${parse(startDate)} - ${parse(endDate)}`;
}

export const StudentTimetableView: React.FC = () => {
  const { user, showToast, language, tr } = useAuth();
  const [subjects, setSubjects] = useState<TimetableSubject[]>([]);
  const [activeSemester, setActiveSemester] = useState<any | null>(null);
  const [viewMode, setViewMode] = useState<'classic' | 'modern'>('classic');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [subRes, semRes] = await Promise.all([api.getSubjects(), api.getSemesters()]);

      if (subRes.success) {
        setSubjects((subRes.subjects || []).filter((s) => s.isActive !== false));
      }
      if (semRes.success) {
        const active = semRes.semesters.find((s) => s.isActive || s.status === 'ACTIVE');
        setActiveSemester(active || semRes.semesters[0] || null);
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to load timetable', 'បរាជ័យក្នុងការផ្ទុកកាលវិភាគសិក្សា'),
        'error'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleExportIcs = () => {
    const startCompact = (activeSemester?.startDate || '2026-10-19').replace(/-/g, '');
    const untilCompact = (activeSemester?.endDate || '2027-02-06').replace(/-/g, '');
    const events: string[] = [];

    const hasSundaySubject = subjects.some((s) => doesScheduleIncludeDay(s.schedule, 'sunday'));
    const exportDays = SCHEDULE_WEEKDAYS.filter((d) => d.key !== 'sunday' || hasSundaySubject);

    const dayOffsets: Record<string, number> = {
      sunday: 0,
      monday: 1,
      tuesday: 2,
      wednesday: 3,
      thursday: 4,
      friday: 5,
      saturday: 6,
    };

    const baseDate = new Date(`${activeSemester?.startDate || '2026-10-19'}T00:00:00`);
    const baseDow = baseDate.getDay();

    exportDays.forEach((day) => {
      const daySubjects = subjects.filter((s) => doesScheduleIncludeDay(s.schedule, day.key));
      daySubjects.forEach((sub) => {
        const targetOffset = (dayOffsets[day.key] - baseDow + 7) % 7;
        const firstDate = new Date(baseDate);
        firstDate.setDate(baseDate.getDate() + targetOffset);
        const ymd = firstDate.toISOString().split('T')[0].replace(/-/g, '');

        const parsedSlots = parseScheduleSlots(sub.schedule, sub.room, sub.periods);
        const slotsToExport = parsedSlots.length > 0 ? parsedSlots : DEFAULT_TIME_SLOTS;

        slotsToExport.forEach((slot) => {
          const room = ('room' in slot ? slot.room : undefined) || sub.room || 'TBA';
          const st = slot.startTime.replace(':', '') + '00';
          const et = slot.endTime.replace(':', '') + '00';

          events.push(
            [
              'BEGIN:VEVENT',
              `UID:${sub.code}-${slot.period}-${day.rrule}@es3-monitor`,
              `DTSTAMP:${startCompact}T000000Z`,
              `DTSTART;TZID=Asia/Phnom_Penh:${ymd}T${st}`,
              `DTEND;TZID=Asia/Phnom_Penh:${ymd}T${et}`,
              `RRULE:FREQ=WEEKLY;BYDAY=${day.rrule};UNTIL=${untilCompact}T235959Z`,
              `SUMMARY:${sub.name} (${sub.code})`,
              `LOCATION:Room ${room}`,
              `DESCRIPTION:Lecturer: ${sub.lecturer} | Group: ${user?.classGroup || 'ES3'}`,
              'END:VEVENT',
            ].join('\r\n')
          );
        });
      });
    });

    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//ES3 Monitor//ES3 Portal Timetable//EN',
      'CALSCALE:GREGORIAN',
      ...events,
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Class_Schedule_${user?.classGroup || 'ES3'}_2026-2027_Sem1.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(tr('Schedule (.ics) exported.', 'បានទាញយកកាលវិភាគ (.ics) ដោយជោគជ័យ។'), 'success');
  };

  if (isLoading && subjects.length === 0) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton variant="kpi" />
        <LoadingSkeleton variant="table" rows={4} />
      </div>
    );
  }

  const todayKey = getLocalWeekdayKey();
  const hasSundaySubject = subjects.some((s) => doesScheduleIncludeDay(s.schedule, 'sunday'));
  const visibleWeekdays = SCHEDULE_WEEKDAYS.filter((d) => d.key !== 'sunday' || hasSundaySubject);

  const dynamicTimeSlots = (() => {
    const slotMap = new Map<string, { period: string; label: string; startTime: string; endTime: string }>();
    subjects.forEach((sub) => {
      const parsed = parseScheduleSlots(sub.schedule, sub.room, sub.periods);
      parsed.forEach((slot) => {
        const key = `${slot.startTime}-${slot.endTime}`;
        if (!slotMap.has(key)) {
          slotMap.set(key, {
            period: slot.period,
            label: `${slot.startTime} - ${slot.endTime}`,
            startTime: slot.startTime,
            endTime: slot.endTime,
          });
        }
      });
    });
    if (slotMap.size === 0) {
      return DEFAULT_TIME_SLOTS;
    }
    return Array.from(slotMap.values()).sort((a, b) => a.startTime.localeCompare(b.startTime));
  })();

  const academicPeriodText = formatAcademicPeriod(
    activeSemester?.startDate,
    activeSemester?.endDate,
    'Oct 19, 2026 - Feb 06, 2027'
  );
  const semesterTitle = activeSemester?.academicYear
    ? `Class Schedule ${activeSemester.academicYear}`
    : 'Class Schedule 2026-2027';

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#F8FAFC] tracking-tight">
            {tr(semesterTitle, 'កាលវិភាគសិក្សា ២០២៦-២០២៧ ឆមាសទី១')}
          </h1>
          <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
            {tr(
              'View your weekly timetable and class information',
              'មើលកាលវិភាគសិក្សាប្រចាំសប្តាហ៍ និងព័ត៌មានថ្នាក់រៀនរបស់អ្នក'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Classic / Modern Toggle */}
          <div className="inline-flex items-center p-1 rounded-lg bg-[#0D1424] border border-[#263247]">
            <button
              type="button"
              onClick={() => setViewMode('modern')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'modern'
                  ? 'bg-[#1E293B] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{tr('Modern', 'បញ្ជី')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('classic')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                viewMode === 'classic'
                  ? 'bg-[#1E293B] text-[#F8FAFC]'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>{tr('Classic', 'តារាង')}</span>
            </button>
          </div>

          {/* Academic Term Pill */}
          <div className="px-3.5 py-2 rounded-lg bg-[#0D1424] border border-[#3B82F6]/60 text-xs font-medium text-[#F8FAFC]">
            {tr(`Year ${user?.year || 4}, Semester 1`, `ឆ្នាំទី ${user?.year || 4}, ឆមាសទី ១`)}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            {tr('Refresh', 'ផ្ទុកឡើងវិញ')}
          </Button>
        </div>
      </div>

      {/* Institutional Metadata Strip */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] px-4 py-3.5 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#94A3B8]">
          <div>
            <span>{tr('Department:', 'ដេប៉ាតឺម៉ង់៖')} </span>
            <strong className="text-[#93C5FD] font-semibold">
              {(user?.department || 'COMPUTER STUDIES').toUpperCase()}
            </strong>
          </div>
          <div>
            <span>{tr('Major:', 'ជំនាញ៖')} </span>
            <strong className="text-[#93C5FD] font-semibold">
              {user?.major || 'Software Development'}
            </strong>
          </div>
          <div>
            <span>{tr('Shift:', 'វេន៖')} </span>
            <strong className="text-[#93C5FD] font-semibold">
              {tr('Evening', 'ពេលល្ងាច')}
            </strong>
          </div>
          <div>
            <span>{tr('Group:', 'ក្រុម៖')} </span>
            <strong className="text-[#93C5FD] font-semibold">
              {user?.classGroup || 'ES3'}
            </strong>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 lg:border-l lg:border-[#263247] lg:pl-5">
          <div className="text-[11px] leading-tight">
            <div className="text-[#94A3B8]">{tr('Academic Period', 'កាលបរិច្ឆេទសិក្សា')}</div>
            <div className="text-[#F8FAFC] font-mono font-medium mt-0.5">{academicPeriodText}</div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={handleExportIcs}
            leftIcon={<Download className="w-3.5 h-3.5" />}
          >
            {tr('Export Schedule (.ics)', 'ទាញយកកាលវិភាគ (.ics)')}
          </Button>
        </div>
      </div>

      {/* Classic Weekly Table View */}
      {viewMode === 'classic' ? (
        <div className="bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B1220] border-b border-[#263247]">
                  <th className="py-3 px-4 font-semibold text-[#F8FAFC] text-center w-32 border-r border-[#263247]">
                    {tr('Time', 'ម៉ោង')}
                  </th>
                  {visibleWeekdays.map((day) => {
                    const isToday = day.key === todayKey;
                    return (
                      <th
                        key={day.key}
                        className={`py-3 px-3 font-semibold text-center border-r last:border-r-0 border-[#263247] ${
                          isToday ? 'text-[#60A5FA] bg-[#3B82F6]/10' : 'text-[#F8FAFC]'
                        }`}
                      >
                        <div className="inline-flex items-center justify-center gap-1.5">
                          <span>{language === 'km' ? day.km : day.en}</span>
                          {isToday && (
                            <span className="px-1.5 py-0.5 rounded text-[9px] font-mono bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/30">
                              {tr('Today', 'ថ្ងៃនេះ')}
                            </span>
                          )}
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263247]">
                {dynamicTimeSlots.map((slot, slotIdx) => (
                  <tr key={`${slot.startTime}-${slot.endTime}`} className="divide-x divide-[#263247]">
                    <td className="py-6 px-4 font-mono text-xs font-medium text-[#94A3B8] text-center whitespace-nowrap align-middle bg-[#0B1220]/40">
                      {slot.label}
                    </td>
                    {visibleWeekdays.map((day) => {
                      const daySubjects = subjects.filter((s) =>
                        doesScheduleIncludeDay(s.schedule, day.key)
                      );
                      const matchedCells = daySubjects
                        .map((sub) => {
                          const parsed = parseScheduleSlots(sub.schedule, sub.room, sub.periods);
                          if (parsed.length === 0) {
                            return slotIdx === 0 ? { sub, room: sub.room || 'TBA' } : null;
                          }
                          const matched = parsed.find(
                            (p) => p.startTime === slot.startTime && p.endTime === slot.endTime
                          );
                          return matched ? { sub, room: matched.room || sub.room || 'TBA' } : null;
                        })
                        .filter(Boolean) as Array<{ sub: TimetableSubject; room: string }>;

                      const isToday = day.key === todayKey;

                      if (matchedCells.length === 0) {
                        return (
                          <td
                            key={`${slot.startTime}-${day.key}`}
                            className={`p-2.5 align-middle text-center text-[#475569] ${
                              isToday ? 'bg-[#3B82F6]/5' : ''
                            }`}
                          >
                            {' '}
                          </td>
                        );
                      }

                      return (
                        <td
                          key={`${slot.startTime}-${day.key}`}
                          className={`p-2 align-top space-y-2 ${isToday ? 'bg-[#3B82F6]/5' : ''}`}
                        >
                          {matchedCells.map(({ sub, room }) => (
                            <div
                              key={`${sub.id}-${slot.startTime}`}
                              className={`p-3 rounded-lg border min-h-[104px] flex flex-col justify-between gap-2 transition-colors ${
                                isToday
                                  ? 'bg-[#0F1B33] border-[#3B82F6]/60'
                                  : 'bg-[#0B1426] border-[#1E3A5F]/70 hover:border-[#3B82F6]/50'
                              }`}
                            >
                              <div className="font-semibold text-xs text-[#F8FAFC] leading-snug">
                                {sub.name}
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex items-center gap-1.5 text-[11px] text-[#94A3B8]">
                                  <span>{tr('Room:', 'បន្ទប់៖')}</span>
                                  <span className="px-1.5 py-0.5 rounded font-mono text-[10px] font-semibold bg-[#1E293B] text-[#E2E8F0] border border-[#334155]">
                                    {room}
                                  </span>
                                </div>
                                <div className="text-[11px] text-[#60A5FA] font-medium">
                                  {sub.lecturer}
                                </div>
                              </div>
                            </div>
                          ))}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Modern Day-by-Day List View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleWeekdays.map((day) => {
            const daySubjects = subjects.filter((s) => doesScheduleIncludeDay(s.schedule, day.key));
            const isToday = day.key === todayKey;
            return (
              <div
                key={day.key}
                className={`rounded-xl border p-4 space-y-3 ${
                  isToday
                    ? 'bg-[#0F1B33] border-[#3B82F6]/60'
                    : 'bg-[#0D1424] border-[#263247]'
                }`}
              >
                <div className="flex items-center justify-between border-b border-[#263247] pb-2.5">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#3B82F6]" />
                    <span className="text-sm font-semibold text-[#F8FAFC]">
                      {language === 'km' ? day.km : day.en}
                    </span>
                  </div>
                  {isToday && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#3B82F6]/20 text-[#93C5FD] border border-[#3B82F6]/30">
                      {tr('Today', 'ថ្ងៃនេះ')}
                    </span>
                  )}
                </div>

                {daySubjects.length === 0 ? (
                  <div className="py-6 text-center text-xs text-[#64748B]">
                    {tr('No classes scheduled', 'មិនមានម៉ោងសិក្សាទេ')}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {daySubjects.flatMap((sub) => {
                      const parsed = parseScheduleSlots(sub.schedule, sub.room, sub.periods);
                      const slots =
                        parsed.length > 0
                          ? parsed
                          : [{ period: 'P1', startTime: 'TBA', endTime: 'TBA', room: sub.room || 'TBA' }];
                      return slots.map((slot) => (
                        <div
                          key={`${sub.id}-${slot.period}`}
                          className="p-3 rounded-lg bg-[#07090D]/60 border border-[#263247] space-y-1.5"
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono">
                            <span className="inline-flex items-center gap-1 text-[#93C5FD]">
                              <Clock className="w-3 h-3" />
                              {slot.startTime === 'TBA'
                                ? sub.schedule || 'TBA'
                                : `${slot.startTime} - ${slot.endTime}`}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-[#1E293B] text-[#E2E8F0] border border-[#334155]">
                              {sub.code} · {slot.period}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-[#F8FAFC]">{sub.name}</div>
                          <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[#3B82F6]" />
                              {tr('Room:', 'បន្ទប់៖')} <strong className="text-[#F8FAFC]">{slot.room || sub.room}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1 text-[#60A5FA]">
                              <User className="w-3 h-3" />
                              {sub.lecturer}
                            </span>
                          </div>
                        </div>
                      ));
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
