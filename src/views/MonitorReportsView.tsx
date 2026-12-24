import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  FileSpreadsheet,
  FileText,
  Download,
  BarChart2,
  AlertTriangle,
  History,
  Search,
  ChevronLeft,
  ChevronRight,
  Sliders,
  CheckCircle2,
  Loader2,
  Calendar,
  RotateCcw,
  Layers,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge.js';

export const MonitorReportsView: React.FC = () => {
  const { showToast, tr } = useAuth();
  const [activeTab, setActiveTab] = useState<'history' | 'statistics' | 'alerts' | 'exports'>('history');

  // Common Academic metadata
  const [semesters, setSemesters] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [selectedSemester, setSelectedSemester] = useState<string>('');
  const [selectedSubject, setSelectedSubject] = useState<string>('');

  // 1. History State
  const [historyRecords, setHistoryRecords] = useState<any[]>([]);
  const [historyPagination, setHistoryPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [historySummary, setHistorySummary] = useState({ total: 0, present: 0, permission: 0, excused: 0, absent: 0, attendanceRate: 100 });
  const [historySearch, setHistorySearch] = useState<string>('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<string>('');
  const [historyStartDate, setHistoryStartDate] = useState<string>('');
  const [historyEndDate, setHistoryEndDate] = useState<string>('');
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);

  // 2. Statistics State
  const [statisticsData, setStatisticsData] = useState<any | null>(null);
  const [, setIsLoadingStats] = useState<boolean>(false);

  // 3. Alerts State
  const [alertThreshold, setAlertThreshold] = useState<number>(75);
  const [alertsData, setAlertsData] = useState<any | null>(null);
  const [isLoadingAlerts, setIsLoadingAlerts] = useState<boolean>(false);

  // 4. Exports & Student Attendance Report State
  const [reportAcademicYear, setReportAcademicYear] = useState<string>('');
  const [reportStartDate, setReportStartDate] = useState<string>('');
  const [reportEndDate, setReportEndDate] = useState<string>('');
  const [studentReport, setStudentReport] = useState<any | null>(null);
  const [isLoadingReport, setIsLoadingReport] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<'excel' | 'pdf' | 'csv' | null>(null);

  // Full Semester Combined Report (All Subjects — Landscape Excel & PDF)
  const [combinedReport, setCombinedReport] = useState<any | null>(null);
  const [isLoadingCombined, setIsLoadingCombined] = useState<boolean>(false);
  const [combinedError, setCombinedError] = useState<string | null>(null);
  const [isExportingCombined, setIsExportingCombined] = useState<'excel' | 'pdf' | null>(null);
  const [showCombinedPreview, setShowCombinedPreview] = useState<boolean>(false);
  const combinedReqIdRef = useRef<number>(0);

  // Legacy Matrix Export State
  const [exportType, setExportType] = useState<'semester' | 'subject' | 'session' | 'monthly'>('semester');
  const [exportSessionId, setExportSessionId] = useState<string>('');
  const [exportMonth, setExportMonth] = useState<string>(new Date().toISOString().slice(0, 7));
  const [allSessions, setAllSessions] = useState<any[]>([]);
  const [matrixData, setMatrixData] = useState<any>(null);
  const [showMatrixPreview, setShowMatrixPreview] = useState<boolean>(false);

  // Initial loads
  useEffect(() => {
    Promise.all([api.getSemesters(), api.getSubjects(), api.getSessions()]).then(([semRes, subRes, sessRes]) => {
      if (semRes.success) {
        setSemesters(semRes.semesters);
        const active = semRes.semesters.find((s) => s.isActive);
        if (active) {
          setSelectedSemester(active.id);
          if (active.academicYear) setReportAcademicYear(active.academicYear);
        } else if (semRes.semesters[0]?.academicYear) {
          setReportAcademicYear(semRes.semesters[0].academicYear);
        }
      }
      if (subRes.success) {
        setSubjects(subRes.subjects);
        if (subRes.subjects.length > 0) {
          const activeSem = semRes?.semesters?.find((s: any) => s.isActive);
          const firstSub = activeSem
            ? subRes.subjects.find((sb: any) => sb.semesterId === activeSem.id)
            : subRes.subjects[0];
          if (firstSub) {
            setSelectedSubject(firstSub.id);
          }
        }
      }
      if (sessRes.success) {
        setAllSessions(sessRes.sessions);
        if (sessRes.sessions.length > 0) setExportSessionId(sessRes.sessions[0].id);
      }
    }).catch(() => {});
  }, []);

  // Sync selected subject when semester changes to ensure it always belongs to that semester
  useEffect(() => {
    if (subjects.length > 0) {
      const validSubs = selectedSemester
        ? subjects.filter((s) => s.semesterId === selectedSemester)
        : subjects;
      if (validSubs.length > 0) {
        const isCurrentValid = validSubs.some((s) => s.id === selectedSubject);
        if (!isCurrentValid) {
          setSelectedSubject(validSubs[0].id);
        }
      } else {
        setSelectedSubject('');
      }
    }
  }, [selectedSemester, subjects]);

  // Fetch History
  const fetchHistory = async (page = 1) => {
    try {
      setIsLoadingHistory(true);
      const res = await api.getAttendanceHistory({
        page,
        limit: 25,
        semesterId: selectedSemester || undefined,
        subjectId: selectedSubject || undefined,
        status: historyStatusFilter || undefined,
        startDate: historyStartDate || undefined,
        endDate: historyEndDate || undefined,
        search: historySearch || undefined,
      });

      if (res.success) {
        setHistoryRecords(res.records);
        setHistoryPagination(res.pagination);
        setHistorySummary(res.summary);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to load attendance history', 'បរាជ័យក្នុងការផ្ទុកប្រវត្តិវត្តមាន'), 'error');
    } finally {
      setIsLoadingHistory(false);
    }
  };

  // Fetch Statistics
  const fetchStatistics = async () => {
    try {
      setIsLoadingStats(true);
      const res = await api.getAttendanceStatistics({
        semesterId: selectedSemester || undefined,
        subjectId: selectedSubject || undefined,
      });
      if (res.success) {
        setStatisticsData(res);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to aggregate statistics', 'បរាជ័យក្នុងការបូកសរុបស្ថិតិ'), 'error');
    } finally {
      setIsLoadingStats(false);
    }
  };

  // Fetch Alerts
  const fetchAlerts = async () => {
    try {
      setIsLoadingAlerts(true);
      const res = await api.getLowAttendanceAlerts({
        threshold: alertThreshold,
        semesterId: selectedSemester || undefined,
      });
      if (res.success) {
        setAlertsData(res);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to fetch low-attendance alerts', 'បរាជ័យក្នុងការទាញយកការជូនដំណឹងវត្តមានទាប'), 'error');
    } finally {
      setIsLoadingAlerts(false);
    }
  };

  // Fetch Student Attendance Report preview
  const fetchStudentReport = async () => {
    if (!selectedSubject) {
      setStudentReport(null);
      return;
    }
    try {
      setIsLoadingReport(true);
      const res = await api.getStudentAttendanceReport({
        academicYear: reportAcademicYear || undefined,
        semesterId: selectedSemester || undefined,
        subjectId: selectedSubject,
        startDate: reportStartDate || undefined,
        endDate: reportEndDate || undefined,
      });
      if (res.success) {
        setStudentReport(res);
      }
    } catch (err: any) {
      console.error('Failed to load student attendance report preview:', err);
    } finally {
      setIsLoadingReport(false);
    }
  };

  // Fetch matrix preview
  const fetchMatrix = async () => {
    try {
      const res = await api.getMatrixData(selectedSemester || undefined);
      if (res.success) {
        setMatrixData(res);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Fetch Full Semester Combined Report preview (All Subjects)
  const fetchCombinedReport = async () => {
    const reqId = ++combinedReqIdRef.current;
    try {
      setIsLoadingCombined(true);
      setCombinedError(null);
      const res = await api.getCombinedSemesterReport({
        academicYear: reportAcademicYear || undefined,
        semesterId: selectedSemester || undefined,
        startDate: reportStartDate || undefined,
        endDate: reportEndDate || undefined,
      });
      if (reqId !== combinedReqIdRef.current) return;
      if (res.success) {
        setCombinedReport(res);
      } else {
        setCombinedReport(null);
        setCombinedError(res.message || tr('Failed to load combined report.', 'បរាជ័យក្នុងការផ្ទុករបាយការណ៍រួម។'));
      }
    } catch (err: any) {
      if (reqId !== combinedReqIdRef.current) return;
      console.error('Failed to load combined semester report preview:', err);
      setCombinedReport(null);
      setShowCombinedPreview(false);
      setCombinedError(
        err?.message ||
          tr(
            'Unable to load combined report for the selected filters.',
            'មិនអាចផ្ទុករបាយការណ៍រួមសម្រាប់តម្រងដែលបានជ្រើសបានទេ។'
          )
      );
    } finally {
      if (reqId === combinedReqIdRef.current) {
        setIsLoadingCombined(false);
      }
    }
  };

  useEffect(() => {
    if (activeTab === 'history') fetchHistory(1);
    if (activeTab === 'statistics') fetchStatistics();
    if (activeTab === 'alerts') fetchAlerts();
    if (activeTab === 'exports') {
      fetchStudentReport();
      fetchCombinedReport();
      fetchMatrix();
    }
  }, [
    activeTab,
    selectedSemester,
    selectedSubject,
    reportAcademicYear,
    reportStartDate,
    reportEndDate,
  ]);

  useEffect(() => {
    if (activeTab === 'alerts') fetchAlerts();
  }, [alertThreshold]);

  // Handle Export for Student Attendance Report (Excel, PDF, CSV)
  const handleExportStudentReport = async (format: 'excel' | 'pdf' | 'csv') => {
    if (isExporting) return;
    if (!selectedSubject) {
      showToast(
        tr(
          'A subject must be selected before exporting. Please choose a subject.',
          'ត្រូវតែជ្រើសរើសមុខវិជ្ជាមុនពេលនាំចេញ។ សូមជ្រើសរើសមុខវិជ្ជាមួយ។'
        ),
        'error'
      );
      return;
    }
    try {
      setIsExporting(format);
      const label = format === 'excel' ? 'Excel (.xlsx)' : format === 'pdf' ? 'PDF (.pdf)' : 'CSV (.csv)';
      const subjectName = studentReport?.subjectName || tr('Subject', 'មុខវិជ្ជា');
      showToast(tr(`Generating ${label} for ${subjectName}...`, `កំពុងបង្កើត ${label} សម្រាប់ ${subjectName}...`), 'info');
      await api.downloadStudentAttendanceReport(format, {
        academicYear: reportAcademicYear || undefined,
        semesterId: selectedSemester || undefined,
        subjectId: selectedSubject,
        startDate: reportStartDate || undefined,
        endDate: reportEndDate || undefined,
      });
      showToast(tr(`Successfully exported ${subjectName} ${label}!`, `បាននាំចេញ ${subjectName} ${label} ដោយជោគជ័យ!`), 'success');
    } catch (err: any) {
      showToast(err.message || tr(`Failed to export ${format.toUpperCase()}`, `បរាជ័យក្នុងការនាំចេញ ${format.toUpperCase()}`), 'error');
    } finally {
      setIsExporting(null);
    }
  };

  const handleExportCombinedReport = async (format: 'excel' | 'pdf') => {
    if (isExportingCombined) return;
    try {
      setIsExportingCombined(format);
      const label = format === 'excel' ? 'Landscape Excel (.xlsx)' : 'Landscape PDF (.pdf)';
      showToast(
        tr(
          `Generating combined all-subjects ${label}...`,
          `កំពុងបង្កើតរបាយការណ៍រួមគ្រប់មុខវិជ្ជា ${label}...`
        ),
        'info'
      );
      await api.downloadCombinedSemesterReport(format, {
        academicYear: reportAcademicYear || undefined,
        semesterId: selectedSemester || undefined,
        startDate: reportStartDate || undefined,
        endDate: reportEndDate || undefined,
      });
      showToast(
        tr(
          `Combined semester ${label} exported successfully!`,
          `បាននាំចេញរបាយការណ៍រួម ${label} ដោយជោគជ័យ!`
        ),
        'success'
      );
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            `Failed to export combined ${format.toUpperCase()}`,
            `បរាជ័យក្នុងការនាំចេញរបាយការណ៍រួម ${format.toUpperCase()}`
          ),
        'error'
      );
    } finally {
      setIsExportingCombined(null);
    }
  };

  // Legacy Export handlers
  const buildExportUrl = (format: 'excel' | 'csv' | 'pdf') => {
    const params = new URLSearchParams();
    params.set('type', exportType);
    if (selectedSemester) params.set('semesterId', selectedSemester);
    if (selectedSubject) params.set('subjectId', selectedSubject);
    if (exportType === 'session' && exportSessionId) params.set('sessionId', exportSessionId);
    if (exportType === 'monthly' && exportMonth) params.set('month', exportMonth);
    return `/api/export/${format}?${params.toString()}`;
  };

  const handleDownloadExcel = async () => {
    try {
      const url = buildExportUrl('excel');
      showToast(tr('Exporting official Excel workbook (.xlsx)...', 'កំពុងនាំចេញឯកសារ Excel ផ្លូវការ (.xlsx)...'), 'info');
      await api.downloadAuthenticatedFile(url, 'Attendance_Report.xlsx');
    } catch (err: any) {
      showToast(err.message || tr('Export failed.', 'ការនាំចេញបានបរាជ័យ។'), 'error');
    }
  };

  const handleDownloadCsv = async () => {
    try {
      const url = buildExportUrl('csv');
      showToast(tr('Exporting UTF-8 CSV register...', 'កំពុងនាំចេញបញ្ជី UTF-8 CSV...'), 'info');
      await api.downloadAuthenticatedFile(url, 'Attendance_Report.csv');
    } catch (err: any) {
      showToast(err.message || tr('Export failed.', 'ការនាំចេញបានបរាជ័យ។'), 'error');
    }
  };

  const handleDownloadPdf = async () => {
    try {
      const url = buildExportUrl('pdf');
      showToast(tr('Generating official PDF register...', 'កំពុងបង្កើតបញ្ជី PDF ផ្លូវការ...'), 'info');
      await api.downloadAuthenticatedFile(url, 'Attendance_Report.pdf');
    } catch (err: any) {
      showToast(err.message || tr('Export failed.', 'ការនាំចេញបានបរាជ័យ។'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Tab Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#263247]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">
            {tr('Attendance Intelligence & Reports', 'ការវិភាគវត្តមាន និងរបាយការណ៍')}
          </h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            {tr(
              'History explorer, backend aggregation analytics, low-attendance early warnings, and official exports',
              'កម្មវិធីមើលប្រវត្តិ ការវិភាគស្ថិតិ ការជូនដំណឹងវត្តមានទាប និងការនាំចេញរបាយការណ៍ផ្លូវការ'
            )}
          </p>
        </div>

        {/* Tab Controls (Enterprise Segmented Controls) */}
        <div className="flex items-center bg-[#07090D] p-1 rounded-lg border border-[#263247]">
          <button
            onClick={() => setActiveTab('history')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
              activeTab === 'history' ? 'bg-[#1E293B] text-[#F8FAFC] font-semibold border border-[#263247] shadow-xs' : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{tr('History', 'ប្រវត្តិ')}</span>
          </button>
          <button
            onClick={() => setActiveTab('statistics')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
              activeTab === 'statistics' ? 'bg-[#1E293B] text-[#F8FAFC] font-semibold border border-[#263247] shadow-xs' : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>{tr('Statistics', 'ស្ថិតិ')}</span>
          </button>
          <button
            onClick={() => setActiveTab('alerts')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
              activeTab === 'alerts' ? 'bg-[#1E293B] text-[#F59E0B] font-semibold border border-[#F59E0B]/30 shadow-xs' : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 text-[#F59E0B]" />
            <span>{tr('Early Alerts', 'ការជូនដំណឹង')}</span>
          </button>
          <button
            onClick={() => setActiveTab('exports')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
              activeTab === 'exports' ? 'bg-[#1E293B] text-[#00C896] font-semibold border border-[#00C896]/30 shadow-xs' : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            <Download className="w-3.5 h-3.5 text-[#00C896]" />
            <span>{tr('Exports', 'នាំចេញ')}</span>
          </button>
        </div>
      </div>

      {/* Global Filter Bar (Semester & Subject) */}
      <div className="bg-[#0D1424] p-3.5 rounded-xl border border-[#263247] shadow-lg grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-[#94A3B8] mb-1">
            {tr('Academic Semester Scope', 'វិសាលភាពឆមាសសិក្សា')}
          </label>
          <select
            value={selectedSemester}
            onChange={(e) => setSelectedSemester(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6] cursor-pointer"
          >
            <option value="">{tr('All Semesters', 'គ្រប់ឆមាស')}</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.isActive ? tr('(Active Term)', '(ឆមាសសកម្ម)') : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-[#94A3B8] mb-1">
            {tr('Course / Subject Scope', 'វិសាលភាពមុខវិជ្ជា')}
          </label>
          <select
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6] cursor-pointer"
          >
            <option value="">{tr('All Courses & Subjects', 'គ្រប់មុខវិជ្ជា')}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ========================================================= */}
      {/* TAB 1: ATTENDANCE HISTORY (FILTERS, SUMMARY, PAGINATION) */}
      {/* ========================================================= */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          {/* Detailed Search & Filter Tools */}
          <div className="bg-[#0D1424] p-3.5 rounded-xl border border-[#263247] shadow-lg space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5 relative">
                <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={tr(
                    'Search student name, ID, course, or topic...',
                    'ស្វែងរកឈ្មោះនិស្សិត អត្តលេខ មុខវិជ្ជា ឬប្រធានបទ...'
                  )}
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] placeholder-[#94A3B8]/60 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  value={historyStatusFilter}
                  onChange={(e) => setHistoryStatusFilter(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6] cursor-pointer"
                >
                  <option value="">{tr('All Statuses (Pr, P, E, A)', 'គ្រប់ស្ថានភាព (Pr, P, E, A)')}</option>
                  <option value="PRESENT">{tr('Pr · Present', 'Pr · វត្តមាន')}</option>
                  <option value="PERMISSION">{tr('P · Permission', 'P · សុំច្បាប់')}</option>
                  <option value="EXCUSED">{tr('E · Excused', 'E · អនុញ្ញាត')}</option>
                  <option value="ABSENT">{tr('A · Absent', 'A · អវត្តមាន')}</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <input
                  type="date"
                  placeholder={tr('Start Date', 'ថ្ងៃចាប់ផ្តើម')}
                  value={historyStartDate}
                  onChange={(e) => setHistoryStartDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                />
              </div>

              <div className="sm:col-span-2">
                <input
                  type="date"
                  placeholder={tr('End Date', 'ថ្ងៃបញ្ចប់')}
                  value={historyEndDate}
                  onChange={(e) => setHistoryEndDate(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#263247]">
              <button
                onClick={() => {
                  setHistorySearch('');
                  setHistoryStatusFilter('');
                  setHistoryStartDate('');
                  setHistoryEndDate('');
                  fetchHistory(1);
                }}
                className="px-3 py-1 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
              >
                {tr('Reset Filters', 'កំណត់តម្រងឡើងវិញ')}
              </button>
              <button
                onClick={() => fetchHistory(1)}
                className="px-4 py-1.5 bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
              >
                {tr('Apply Filters', 'អនុវត្តតម្រង')}
              </button>
            </div>
          </div>

          {/* Filtered Attendance Summary KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 bg-[#0D1424] rounded-xl border border-[#263247]">
              <span className="text-[10px] font-semibold text-[#94A3B8] uppercase">
                {tr('Filtered Records', 'កំណត់ត្រាបានត្រង')}
              </span>
              <div className="text-xl font-bold font-mono text-[#F8FAFC] mt-0.5">{historySummary.total}</div>
            </div>
            <div className="p-3 bg-[#00C896]/10 rounded-xl border border-[#00C896]/30">
              <span className="text-[10px] font-semibold text-[#00C896] uppercase">
                {tr('Present (Pr)', 'វត្តមាន (Pr)')}
              </span>
              <div className="text-xl font-bold font-mono text-[#00C896] mt-0.5">{historySummary.present}</div>
            </div>
            <div className="p-3 bg-[#3B82F6]/10 rounded-xl border border-[#3B82F6]/30">
              <span className="text-[10px] font-semibold text-[#3B82F6] uppercase">
                {tr('Permission (P)', 'សុំច្បាប់ (P)')}
              </span>
              <div className="text-xl font-bold font-mono text-[#3B82F6] mt-0.5">{historySummary.permission}</div>
            </div>
            <div className="p-3 bg-[#F59E0B]/10 rounded-xl border border-[#F59E0B]/30">
              <span className="text-[10px] font-semibold text-[#F59E0B] uppercase">
                {tr('Excused (E)', 'អនុញ្ញាត (E)')}
              </span>
              <div className="text-xl font-bold font-mono text-[#F59E0B] mt-0.5">{historySummary.excused}</div>
            </div>
            <div className="p-3 bg-rose-500/10 rounded-xl border border-rose-500/30">
              <span className="text-[10px] font-semibold text-rose-400 uppercase">
                {tr('Absent (A)', 'អវត្តមាន (A)')}
              </span>
              <div className="text-xl font-bold font-mono text-rose-400 mt-0.5">{historySummary.absent}</div>
            </div>
          </div>

          {/* History Records Table */}
          <div className="bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-lg">
            {isLoadingHistory ? (
              <div className="p-12 text-center text-xs text-[#94A3B8]">
                {tr('Loading attendance history...', 'កំពុងផ្ទុកប្រវត្តិវត្តមាន...')}
              </div>
            ) : historyRecords.length === 0 ? (
              <div className="p-12 text-center text-xs text-[#94A3B8]">
                {tr(
                  'No attendance records found matching the specified filters.',
                  'រកមិនឃើញកំណត់ត្រាវត្តមានដែលត្រូវនឹងតម្រងបានកំណត់ទេ។'
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#07090D] text-[#94A3B8] font-semibold border-b border-[#263247]">
                      <th className="py-2.5 px-3">{tr('Date & Time', 'កាលបរិច្ឆេទ និងម៉ោង')}</th>
                      <th className="py-2.5 px-3">{tr('Student', 'និស្សិត')}</th>
                      <th className="py-2.5 px-3">{tr('Subject', 'មុខវិជ្ជា')}</th>
                      <th className="py-2.5 px-3">{tr('Lecture Topic', 'ប្រធានបទមេរៀន')}</th>
                      <th className="py-2.5 px-3 text-center">{tr('Status', 'ស្ថានភាព')}</th>
                      <th className="py-2.5 px-3">{tr('Method', 'វិធីសាស្ត្រ')}</th>
                      <th className="py-2.5 px-3">{tr('Notes / Audit', 'កំណត់ចំណាំ / សវនកម្ម')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#263247]">
                    {historyRecords.map((r) => (
                      <tr key={r.id} className="hover:bg-[#1E293B]/60 transition-colors">
                        <td className="py-2.5 px-3 font-mono text-[#94A3B8]">
                          <div className="text-[#F8FAFC]">{r.sessionDate}</div>
                          <div className="text-[10px] text-[#94A3B8]">
                            {r.checkInTime ? new Date(r.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : r.startTime}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-[#F8FAFC]">{r.nameEnglish}</div>
                          <div className="font-mono text-[11px] text-[#3B82F6]">
                            {r.studentCode} {r.nameKhmer && `· ${r.nameKhmer}`}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[#F8FAFC]">
                          <span className="font-mono font-bold text-[#3B82F6]">{r.subjectCode}</span>
                          <div className="text-[10px] text-[#94A3B8]">{r.room}</div>
                        </td>
                        <td className="py-2.5 px-3 text-[#F8FAFC] max-w-xs truncate">{r.sessionTopic}</td>
                        <td className="py-2.5 px-3 text-center">
                          <StatusBadge status={r.displayCode} size="sm" showLabel />
                        </td>
                        <td className="py-2.5 px-3 text-[#94A3B8] font-mono text-[11px]">{r.method}</td>
                        <td className="py-2.5 px-3 text-[#94A3B8] italic max-w-xs truncate">
                          {r.notes || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Toolbar */}
            <div className="px-4 py-3 border-t border-[#263247] flex items-center justify-between text-xs text-[#94A3B8] bg-[#07090D]">
              <div>
                {tr('Showing page', 'កំពុងបង្ហាញទំព័រ')} <span className="font-bold text-[#F8FAFC]">{historyPagination.page}</span> {tr('of', 'នៃ')}{' '}
                <span className="font-bold text-[#F8FAFC]">{historyPagination.totalPages}</span> ({historyPagination.total} {tr('records', 'កំណត់ត្រា')})
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={historyPagination.page <= 1}
                  onClick={() => fetchHistory(historyPagination.page - 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#263247] bg-[#1E293B] text-[#F8FAFC] hover:bg-[#263247] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{tr('Previous', 'មុន')}</span>
                </button>
                <button
                  disabled={historyPagination.page >= historyPagination.totalPages}
                  onClick={() => fetchHistory(historyPagination.page + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#263247] bg-[#1E293B] text-[#F8FAFC] hover:bg-[#263247] disabled:opacity-40 cursor-pointer"
                >
                  <span>{tr('Next', 'បន្ទាប់')}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 2: ATTENDANCE STATISTICS (TRENDS, SUBJECTS, MONTHLY)  */}
      {/* ========================================================= */}
      {activeTab === 'statistics' && statisticsData && (
        <div className="space-y-6">
          {/* Top Formula Definition Note */}
          <div className="bg-[#0D1424] border border-[#263247] rounded-xl p-4 text-xs text-[#94A3B8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-[#F8FAFC] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#00C896]" />
                <span>{tr('Standardized Academic Calculation Formula', 'រូបមន្តគណនាវត្តមានសិក្សាស្តង់ដារ')}</span>
              </div>
              <p className="text-[#94A3B8] text-[11px] mt-0.5">
                {tr(
                  'Attendance Rate = Present Records (Pr) / Finalized Eligible Sessions × 100. Open and unfinalized sessions are strictly excluded from denominators.',
                  'អត្រាវត្តមាន = ចំនួនវត្តមាន (Pr) / សម័យប្រជុំដែលបានបញ្ចប់ × 100។ សម័យប្រជុំដែលកំពុងបើក និងមិនទាន់បញ្ចប់ត្រូវបានដកចេញពីភាគបែង។'
                )}
              </p>
            </div>
            <div className="font-mono text-xs font-bold text-[#00C896] bg-[#00C896]/15 border border-[#00C896]/30 px-3 py-1.5 rounded-lg shrink-0">
              {tr('Standard Rate:', 'អត្រាស្តង់ដារ៖')} {statisticsData.metrics.standardAttendanceRate}%
            </div>
          </div>

          {/* High-level KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-[#0D1424] p-4 rounded-xl border border-[#263247] shadow-lg">
              <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider">
                {tr('Finalized Sessions', 'សម័យប្រជុំដែលបានបញ្ចប់')}
              </span>
              <div className="text-2xl font-bold font-mono text-[#F8FAFC] mt-1">
                {statisticsData.metrics.finalizedEligibleSessions}
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1 font-mono">
                {statisticsData.metrics.openUnfinalizedSessions} {tr('open/active', 'កំពុងបើក/សកម្ម')}
              </p>
            </div>

            <div className="bg-[#0D1424] p-4 rounded-xl border border-[#263247] shadow-lg">
              <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider">
                {tr('Present Records (Pr)', 'កំណត់ត្រាវត្តមាន (Pr)')}
              </span>
              <div className="text-2xl font-bold font-mono text-[#00C896] mt-1">
                {statisticsData.metrics.statusCounts.present}
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1 font-mono">
                {tr('Verified in-class', 'បានផ្ទៀងផ្ទាត់ក្នុងថ្នាក់')}
              </p>
            </div>

            <div className="bg-[#0D1424] p-4 rounded-xl border border-[#263247] shadow-lg">
              <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider">
                {tr('Leave & Excused (P/E)', 'ច្បាប់ និងលើកលែង (P/E)')}
              </span>
              <div className="text-2xl font-bold font-mono text-[#3B82F6] mt-1">
                {statisticsData.metrics.statusCounts.permission + statisticsData.metrics.statusCounts.excused}
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1 font-mono">
                {statisticsData.metrics.statusCounts.permission} P · {statisticsData.metrics.statusCounts.excused} E
              </p>
            </div>

            <div className="bg-[#0D1424] p-4 rounded-xl border border-[#263247] shadow-lg">
              <span className="text-[10px] font-bold text-[#94A3B8] uppercase tracking-wider">
                {tr('Absent Records (A)', 'កំណត់ត្រាអវត្តមាន (A)')}
              </span>
              <div className="text-2xl font-bold font-mono text-rose-400 mt-1">
                {statisticsData.metrics.statusCounts.absent}
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-1 font-mono">
                {tr('Unexcused missing', 'អវត្តមានគ្មានច្បាប់')}
              </p>
            </div>
          </div>

          {/* Subject Attendance Breakdown */}
          <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-5 shadow-lg">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC] mb-4">
              {tr('Attendance Performance by Subject', 'លទ្ធផលវត្តមានតាមមុខវិជ្ជា')}
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {statisticsData.subjectBreakdown.map((sub: any) => (
                <div key={sub.subjectId} className="p-4 rounded-xl border border-[#263247] bg-[#07090D] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
                      {sub.code}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#F8FAFC]">{sub.attendanceRate}%</span>
                  </div>
                  <h4 className="font-bold text-sm text-[#F8FAFC] truncate">{sub.name}</h4>
                  <div className="w-full bg-[#1E293B] h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        sub.attendanceRate < 75 ? 'bg-rose-500' : sub.attendanceRate < 85 ? 'bg-[#F59E0B]' : 'bg-[#00C896]'
                      }`}
                      style={{ width: `${sub.attendanceRate}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-4 gap-1 text-center font-mono text-[11px]">
                    <div className="p-1 bg-[#0D1424] rounded border border-[#263247]">
                      <div className="text-[9px] text-[#00C896]">Pr</div>
                      <div className="font-bold text-[#F8FAFC]">{sub.present}</div>
                    </div>
                    <div className="p-1 bg-[#0D1424] rounded border border-[#263247]">
                      <div className="text-[9px] text-[#3B82F6]">P</div>
                      <div className="font-bold text-[#F8FAFC]">{sub.permission}</div>
                    </div>
                    <div className="p-1 bg-[#0D1424] rounded border border-[#263247]">
                      <div className="text-[9px] text-[#F59E0B]">E</div>
                      <div className="font-bold text-[#F8FAFC]">{sub.excused}</div>
                    </div>
                    <div className="p-1 bg-[#0D1424] rounded border border-[#263247]">
                      <div className="text-[9px] text-rose-400">A</div>
                      <div className="font-bold text-[#F8FAFC]">{sub.absent}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Monthly Attendance Breakdown */}
          <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-5 shadow-lg">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC] mb-4">
              {tr('Monthly Attendance Summaries', 'សង្ខេបវត្តមានប្រចាំខែ')}
            </h3>

            <div className="border border-[#263247] rounded-lg overflow-hidden">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#07090D] border-b border-[#263247] font-semibold text-[#94A3B8]">
                  <tr>
                    <th className="py-2.5 px-4">{tr('Month', 'ខែ')}</th>
                    <th className="py-2.5 px-4 text-center">{tr('Sessions Held', 'សម័យប្រជុំបានបង្រៀន')}</th>
                    <th className="py-2.5 px-4 text-center">{tr('Present (Pr)', 'វត្តមាន (Pr)')}</th>
                    <th className="py-2.5 px-4 text-center">{tr('Permission (P)', 'សុំច្បាប់ (P)')}</th>
                    <th className="py-2.5 px-4 text-center">{tr('Excused (E)', 'លើកលែង (E)')}</th>
                    <th className="py-2.5 px-4 text-center">{tr('Absent (A)', 'អវត្តមាន (A)')}</th>
                    <th className="py-2.5 px-4 text-right">{tr('Attendance Rate', 'អត្រាវត្តមាន')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263247]">
                  {statisticsData.monthlySummaries.map((m: any) => (
                    <tr key={m.month} className="hover:bg-[#1E293B]/60">
                      <td className="py-2.5 px-4 font-semibold text-[#F8FAFC]">{m.monthName}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-[#F8FAFC]">{m.sessionCount}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-[#00C896] font-bold">{m.present}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-[#3B82F6]">{m.permission}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-[#F59E0B]">{m.excused}</td>
                      <td className="py-2.5 px-4 text-center font-mono text-rose-400">{m.absent}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-bold">
                        <span className={m.attendanceRate < 75 ? 'text-rose-400' : 'text-[#00C896]'}>
                          {m.attendanceRate}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 3: LOW ATTENDANCE ALERTS (CONFIGURABLE THRESHOLD)     */}
      {/* ========================================================= */}
      {activeTab === 'alerts' && alertsData && (
        <div className="space-y-4">
          {/* Threshold Configurator */}
          <div className="bg-[#0D1424] p-4 rounded-xl border border-[#263247] shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[#F59E0B]">
                <Sliders className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#F8FAFC]">
                  {tr('Attendance Risk Threshold', 'កម្រិតហានិភ័យវត្តមាន')}
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  {tr(
                    'Students below this percentage in finalized sessions are flagged for intervention',
                    'និស្សិតដែលមានភាគរយទាបជាងកម្រិតនេះក្នុងសម័យប្រជុំដែលបានបញ្ចប់នឹងត្រូវបានដាក់សញ្ញាព្រមាន'
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-[#94A3B8]">
                {tr('Alert Threshold:', 'កម្រិតព្រមាន៖')}
              </span>
              {[60, 70, 75, 80, 85].map((val) => (
                <button
                  key={val}
                  onClick={() => setAlertThreshold(val)}
                  className={`px-3 py-1 text-xs font-mono rounded-lg transition-colors cursor-pointer ${
                    alertThreshold === val
                      ? 'bg-[#3B82F6] text-white font-bold shadow-sm'
                      : 'bg-[#1E293B] text-[#94A3B8] hover:text-[#F8FAFC] border border-[#263247]'
                  }`}
                >
                  {val}%
                </button>
              ))}
            </div>
          </div>

          {/* Alerts Listing */}
          {isLoadingAlerts ? (
            <div className="p-12 text-center text-xs text-[#94A3B8]">
              {tr('Evaluating student records...', 'កំពុងវាយតម្លៃកំណត់ត្រានិស្សិត...')}
            </div>
          ) : alertsData.alerts.length === 0 ? (
            <div className="p-12 text-center bg-[#0D1424] rounded-xl border border-[#00C896]/30 text-[#00C896] text-xs">
              <CheckCircle2 className="w-8 h-8 text-[#00C896] mx-auto mb-2" />
              <p className="font-semibold text-sm text-[#F8FAFC]">
                {tr(
                  `Excellent! No students fall below the ${alertThreshold}% threshold.`,
                  `ល្អប្រសើរ! គ្មាននិស្សិតណាធ្លាក់ក្រោមកម្រិត ${alertThreshold}% ទេ។`
                )}
              </p>
              <p className="text-[#94A3B8] mt-1">
                {tr(
                  'All enrolled students maintain compliant university attendance.',
                  'និស្សិតដែលបានចុះឈ្មោះទាំងអស់រក្សាបាននូវវត្តមានសមស្របតាមស្តង់ដារសាកលវិទ្យាល័យ។'
                )}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {alertsData.alerts.map((alt: any, idx: number) => (
                <div
                  key={`${alt.studentId || alt.studentCode || 'alert'}-${idx}`}
                  className={`p-4 rounded-xl border bg-[#0D1424] shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    alt.alertLevel === 'DISCIPLINARY' ? 'border-rose-500/40 ring-1 ring-rose-500/30' : 'border-[#F59E0B]/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded-full ${
                          alt.alertLevel === 'DISCIPLINARY'
                            ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                            : 'bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30'
                        }`}
                      >
                        {alt.alertTitle}
                      </span>
                      <span className="text-xs font-mono text-[#3B82F6]">{alt.studentCode}</span>
                    </div>

                    <div className="text-sm font-bold text-[#F8FAFC]">
                      {alt.nameEnglish} {alt.nameKhmer && `(${alt.nameKhmer})`}
                    </div>

                    <p className="text-xs text-[#94A3B8] font-mono">
                      {tr('Present:', 'វត្តមាន៖')} {alt.presentCount} / {alt.totalFinalizedSessions}{' '}
                      {tr('sessions', 'សម័យប្រជុំ')} · {tr('Absences:', 'អវត្តមាន៖')} {alt.absentCount}
                    </p>

                    <p className="text-[11px] text-[#94A3B8] italic mt-1">{alt.guidance}</p>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <div className="text-[10px] uppercase font-semibold text-[#94A3B8]">
                        {tr('Attendance Rate', 'អត្រាវត្តមាន')}
                      </div>
                      <div className={`text-2xl font-bold font-mono ${alt.alertLevel === 'DISCIPLINARY' ? 'text-rose-400' : 'text-[#F59E0B]'}`}>
                        {alt.attendanceRate}%
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* TAB 4: OFFICIAL EXPORTS (EXCEL, PDF, CSV)                 */}
      {/* ========================================================= */}
      {activeTab === 'exports' && (
        <div className="space-y-6">
          {/* Full Semester All-Subjects Combined Export (Matching Official Norton Landscape Sheet) */}
          <div className="bg-[#0D1424] p-5 rounded-xl border border-[#3B82F6]/35 shadow-lg space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Layers className="w-4 h-4 text-[#00C896]" />
                  <h3 className="text-sm font-bold text-[#F8FAFC]">
                    {tr(
                      'Full Semester Combined Report (All Subjects — Landscape)',
                      'របាយការណ៍រួមពេញឆមាស (គ្រប់មុខវិជ្ជា — ទម្រង់ផ្ដេក)'
                    )}
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                    {tr('OFFICIAL SHEET', 'តារាងផ្លូវការ')}
                  </span>
                </div>
                <p className="text-xs text-[#94A3B8]">
                  {tr(
                    'Combines all finalized subjects onto ONE landscape sheet with Khmer/English names, ✓ / P / E / A, and bottom column totals.',
                    'បញ្ចូលគ្រប់មុខវិជ្ជាដែលបានបញ្ចប់ទៅក្នុងតារាងផ្ដេកតែមួយ ជាមួយឈ្មោះខ្មែរ/អង់គ្លេស, ✓ / P / E / A និងផលបូកសរុបខាងក្រោម។'
                  )}
                </p>
                {isLoadingCombined && (
                  <div className="flex items-center gap-1.5 pt-1 text-[11px] text-[#93C5FD]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{tr('Loading combined semester summary...', 'កំពុងផ្ទុកសង្ខេបរបាយការណ៍រួម...')}</span>
                  </div>
                )}
                {!isLoadingCombined && combinedError && (
                  <div className="flex items-center gap-1.5 pt-1 text-[11px] text-rose-400">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{combinedError}</span>
                  </div>
                )}
                {!isLoadingCombined && !combinedError && combinedReport && combinedReport.totalSessions === 0 && (
                  <p className="pt-1 text-[11px] text-[#F59E0B]">
                    {tr(
                      'No finalized sessions found for the selected semester / date range.',
                      'រកមិនឃើញវគ្គសិក្សាដែលបានបញ្ចប់សម្រាប់ឆមាស ឬចន្លោះកាលបរិច្ឆេទដែលបានជ្រើសទេ។'
                    )}
                  </p>
                )}
                {!isLoadingCombined && !combinedError && combinedReport?.subjectGroups && combinedReport.subjectGroups.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {combinedReport.subjectGroups.map((g: any) => (
                      <span
                        key={g.id}
                        className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#1E293B] text-[#93C5FD] border border-[#263247]"
                      >
                        {g.code}: {g.sessionCount}
                      </span>
                    ))}
                    <span className="text-[11px] font-mono text-[#94A3B8] ml-1">
                      · {combinedReport.totalStudents} {tr('students', 'នាក់')} · {combinedReport.totalSessions} {tr('sessions', 'វគ្គ')} · {combinedReport.summary?.overallAttendanceRate}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleExportCombinedReport('excel')}
                  disabled={isExportingCombined !== null || !combinedReport?.totalSessions}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#00C896] hover:bg-[#00b085] disabled:opacity-40 disabled:cursor-not-allowed text-[#07090D] text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  {isExportingCombined === 'excel' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4" />
                  )}
                  <span>{tr('Combined Excel (.xlsx)', 'Excel រួម (.xlsx)')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportCombinedReport('pdf')}
                  disabled={isExportingCombined !== null || !combinedReport?.totalSessions}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#3B82F6] hover:bg-blue-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  {isExportingCombined === 'pdf' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  <span>{tr('Combined PDF (.pdf)', 'PDF រួម (.pdf)')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCombinedPreview((v) => !v)}
                  disabled={isLoadingCombined || !combinedReport?.totalSessions}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#1E293B] hover:bg-[#263247] disabled:opacity-40 text-[#F8FAFC] border border-[#263247] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <span>{showCombinedPreview ? tr('Hide Preview', 'លាក់តារាង') : tr('Preview Sheet', 'មើលតារាងសាកល្បង')}</span>
                </button>
              </div>
            </div>

            {showCombinedPreview && combinedReport && combinedReport.rows && (
              <div className="pt-3 border-t border-[#263247] overflow-x-auto rounded-lg">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-[#07090D] text-[#F8FAFC] border-b border-[#263247]">
                      <th rowSpan={2} className="py-2 px-2 text-center border-r border-[#263247] sticky left-0 bg-[#07090D] z-10">
                        {tr('No.', 'ល.រ')}
                      </th>
                      <th rowSpan={2} className="py-2 px-2 text-left border-r border-[#263247] whitespace-nowrap">ID</th>
                      <th rowSpan={2} className="py-2 px-2.5 text-left border-r border-[#263247] whitespace-nowrap">
                        {tr('Name (Khmer)', 'ឈ្មោះខ្មែរ')}
                      </th>
                      <th rowSpan={2} className="py-2 px-2.5 text-left border-r border-[#263247] whitespace-nowrap">
                        {tr('Name (English)', 'ឈ្មោះអង់គ្លេស')}
                      </th>
                      <th rowSpan={2} className="py-2 px-1.5 text-center border-r border-[#263247]">Sex</th>
                      {combinedReport.subjectGroups.map((grp: any) => (
                        <th
                          key={grp.id}
                          colSpan={grp.sessionCount}
                          className="py-1.5 px-2 text-center font-mono font-bold text-white border-r border-[#263247]"
                          style={{ backgroundColor: grp.palette?.headerHex || '#1E3A5F' }}
                        >
                          {grp.code}
                        </th>
                      ))}
                      <th colSpan={5} className="py-1.5 px-2 text-center font-bold bg-[#0F172A] text-[#F8FAFC]">
                        {tr('TOTAL', 'សរុប')}
                      </th>
                    </tr>
                    <tr className="bg-[#0F172A] text-[#94A3B8] border-b border-[#263247] font-mono text-[10px]">
                      {combinedReport.sessions.map((ses: any) => (
                        <th key={ses.id} className="py-1 px-1 text-center border-r border-[#263247]/60 whitespace-nowrap">
                          {ses.compactLabel || ses.shortDate}
                        </th>
                      ))}
                      <th className="py-1 px-1.5 text-center text-[#00C896] border-l border-[#263247]">✓</th>
                      <th className="py-1 px-1.5 text-center text-[#3B82F6]">P</th>
                      <th className="py-1 px-1.5 text-center text-[#F59E0B]">E</th>
                      <th className="py-1 px-1.5 text-center text-rose-400">A</th>
                      <th className="py-1 px-2 text-center text-[#38BDF8]">%</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#263247]/70">
                    {combinedReport.rows.map((row: any) => (
                      <tr key={row.id} className="hover:bg-[#1E293B]/50">
                        <td className="py-1.5 px-2 text-center font-mono text-[#94A3B8] border-r border-[#263247]/60 sticky left-0 bg-[#0D1424]">
                          {row.no}
                        </td>
                        <td className="py-1.5 px-2 font-mono text-[#93C5FD] border-r border-[#263247]/60 whitespace-nowrap">
                          {row.studentId}
                        </td>
                        <td className="py-1.5 px-2.5 text-[#F8FAFC] border-r border-[#263247]/60 whitespace-nowrap">
                          {row.nameKhmer || '-'}
                        </td>
                        <td className="py-1.5 px-2.5 text-[#F8FAFC] border-r border-[#263247]/60 whitespace-nowrap">
                          {row.nameEnglish}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-mono text-[#CBD5E1] border-r border-[#263247]">
                          {row.gender}
                        </td>
                        {row.cells.map((sym: string, cIdx: number) => (
                          <td
                            key={cIdx}
                            className={`py-1.5 px-1 text-center font-mono border-r border-[#263247]/40 ${
                              sym === '✓'
                                ? 'text-[#00C896] font-bold'
                                : sym === 'A'
                                ? 'text-rose-400 font-bold bg-rose-500/10'
                                : sym === 'P'
                                ? 'text-[#3B82F6] font-semibold bg-[#3B82F6]/10'
                                : sym === 'E'
                                ? 'text-[#F59E0B] font-semibold bg-[#F59E0B]/10'
                                : 'text-[#64748B]'
                            }`}
                          >
                            {sym}
                          </td>
                        ))}
                        <td className="py-1.5 px-1.5 text-center font-mono font-bold text-[#00C896] border-l border-[#263247]">
                          {row.pr}
                        </td>
                        <td className="py-1.5 px-1.5 text-center font-mono text-[#3B82F6]">{row.p}</td>
                        <td className="py-1.5 px-1.5 text-center font-mono text-[#F59E0B]">{row.e}</td>
                        <td className="py-1.5 px-1.5 text-center font-mono font-bold text-rose-400">{row.a}</td>
                        <td
                          className={`py-1.5 px-2 text-center font-mono font-bold ${
                            row.attendanceRate !== null && row.attendanceRate < 75
                              ? 'text-rose-400 bg-rose-500/10'
                              : 'text-[#F8FAFC]'
                          }`}
                        >
                          {row.attendanceRateFormatted}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="font-mono text-[10px] font-bold border-t-2 border-[#3B82F6]">
                    {[
                      { key: 'pr', label: tr('Total Present (✓)', 'សរុបវត្តមាន (✓)'), color: 'text-[#00C896] bg-[#00C896]/10', grand: combinedReport.summary?.grandTotalPr },
                      { key: 'p', label: tr('Total Permission (P)', 'សរុបសុំច្បាប់ (P)'), color: 'text-[#3B82F6] bg-[#3B82F6]/10', grand: combinedReport.summary?.grandTotalP },
                      { key: 'e', label: tr('Total Excused (E)', 'សរុបលើកលែង (E)'), color: 'text-[#F59E0B] bg-[#F59E0B]/10', grand: combinedReport.summary?.grandTotalE },
                      { key: 'a', label: tr('Total Absent (A)', 'សរុបអវត្តមាន (A)'), color: 'text-rose-400 bg-rose-500/10', grand: combinedReport.summary?.grandTotalA },
                    ].map((trDef, idx) => (
                      <tr key={trDef.key} className={trDef.color}>
                        <td colSpan={5} className="py-1.5 px-2.5 text-right border-r border-[#263247] whitespace-nowrap">
                          {trDef.label}
                        </td>
                        {combinedReport.columnTotals.map((ct: any) => (
                          <td key={ct.sessionId} className="py-1.5 px-1 text-center border-r border-[#263247]/40">
                            {ct[trDef.key] || 0}
                          </td>
                        ))}
                        <td className="py-1.5 px-1.5 text-center border-l border-[#263247]">{idx === 0 ? trDef.grand : ''}</td>
                        <td className="py-1.5 px-1.5 text-center">{idx === 1 ? trDef.grand : ''}</td>
                        <td className="py-1.5 px-1.5 text-center">{idx === 2 ? trDef.grand : ''}</td>
                        <td className="py-1.5 px-1.5 text-center">{idx === 3 ? trDef.grand : ''}</td>
                        <td className="py-1.5 px-2 text-center text-[#F8FAFC]">
                          {idx === 0 ? combinedReport.summary?.overallAttendanceRate : ''}
                        </td>
                      </tr>
                    ))}
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* Report Configuration & Filters */}
          <div className="bg-[#0D1424] p-5 rounded-xl border border-[#263247] shadow-lg space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#263247]">
              <div>
                <h3 className="text-sm font-bold text-[#F8FAFC] flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#3B82F6]" />
                  <span>{tr('Subject Attendance Report Configuration', 'ការកំណត់របាយការណ៍វត្តមានតាមមុខវិជ្ជា')}</span>
                </h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {tr(
                    'Export attendance data separately for ONE subject at a time with Khmer Unicode support',
                    'នាំចេញទិន្នន័យវត្តមានដាច់ដោយឡែកសម្រាប់មុខវិជ្ជាមួយក្នុងពេលតែមួយ ដោយគាំទ្រអក្សរខ្មែរ Unicode'
                  )}
                </p>
              </div>

              {/* Action Buttons: Export Excel, Export PDF, Export CSV */}
              <div className="flex items-center flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => handleExportStudentReport('excel')}
                  disabled={!selectedSubject || isExporting !== null}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#00C896] hover:bg-[#00b085] disabled:opacity-40 disabled:cursor-not-allowed text-[#07090D] text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
                  title={!selectedSubject ? tr('Select a subject first', 'សូមជ្រើសរើសមុខវិជ្ជាជាមុនសិន') : tr('Export Excel workbook', 'នាំចេញឯកសារ Excel')}
                >
                  {isExporting === 'excel' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="w-4 h-4" />
                  )}
                  <span>{tr('Export Excel', 'នាំចេញ Excel')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportStudentReport('pdf')}
                  disabled={!selectedSubject || isExporting !== null}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#3B82F6] hover:bg-blue-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
                  title={!selectedSubject ? tr('Select a subject first', 'សូមជ្រើសរើសមុខវិជ្ជាជាមុនសិន') : tr('Export PDF document', 'នាំចេញឯកសារ PDF')}
                >
                  {isExporting === 'pdf' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  <span>{tr('Export PDF', 'នាំចេញ PDF')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleExportStudentReport('csv')}
                  disabled={!selectedSubject || isExporting !== null}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#1E293B] hover:bg-[#263247] disabled:opacity-40 disabled:cursor-not-allowed text-[#F8FAFC] border border-[#263247] text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                  title={!selectedSubject ? tr('Select a subject first', 'សូមជ្រើសរើសមុខវិជ្ជាជាមុនសិន') : tr('Export CSV document', 'នាំចេញឯកសារ CSV')}
                >
                  {isExporting === 'csv' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4 text-[#94A3B8]" />
                  )}
                  <span>{tr('Export CSV', 'នាំចេញ CSV')}</span>
                </button>
              </div>
            </div>

            {/* Filter Inputs Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* 1. Academic Year */}
              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Academic Year', 'ឆ្នាំសិក្សា')}
                </label>
                <select
                  value={reportAcademicYear}
                  onChange={(e) => setReportAcademicYear(e.target.value)}
                  className="w-full text-xs p-2.5 border border-[#263247] rounded-lg bg-[#1E293B] text-[#F8FAFC] focus:ring-1 focus:ring-[#3B82F6] cursor-pointer"
                >
                  <option value="">{tr('All Academic Years', 'ឆ្នាំសិក្សាទាំងអស់')}</option>
                  {Array.from(new Set(semesters.map((s) => s.academicYear).filter(Boolean))).map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>

              {/* 2. Semester */}
              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Semester', 'ឆមាស')}
                </label>
                <select
                  value={selectedSemester}
                  onChange={(e) => setSelectedSemester(e.target.value)}
                  className="w-full text-xs p-2.5 border border-[#263247] rounded-lg bg-[#1E293B] text-[#F8FAFC] focus:ring-1 focus:ring-[#3B82F6] cursor-pointer"
                >
                  <option value="">{tr('All Semesters', 'ឆមាសទាំងអស់')}</option>
                  {semesters
                    .filter((s) => !reportAcademicYear || s.academicYear === reportAcademicYear)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} {s.isActive ? tr('(Active)', '(សកម្ម)') : ''}
                      </option>
                    ))}
                </select>
              </div>

              {/* 3. Subject (Required - Single Subject Only) */}
              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1 flex items-center justify-between">
                  <span>{tr('Subject *', 'មុខវិជ្ជា *')}</span>
                  <span className="text-[10px] text-[#38BDF8] font-normal">
                    {tr('One subject only', 'មុខវិជ្ជាតែមួយប៉ុណ្ណោះ')}
                  </span>
                </label>
                <select
                  value={selectedSubject}
                  onChange={(e) => setSelectedSubject(e.target.value)}
                  className="w-full text-xs p-2.5 border border-[#3B82F6]/50 rounded-lg bg-[#1E293B] text-[#F8FAFC] focus:ring-1 focus:ring-[#3B82F6] cursor-pointer"
                >
                  <option value="" disabled>{tr('-- Select a Subject (Required) --', '-- ជ្រើសរើសមុខវិជ្ជា (ចាំបាច់) --')}</option>
                  {subjects
                    .filter((s) => !selectedSemester || s.semesterId === selectedSemester)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} · {s.name}
                      </option>
                    ))}
                </select>
              </div>

              {/* 4. Date Range (Optional) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-[#94A3B8]">
                    {tr('Date Range (Optional)', 'ចន្លោះកាលបរិច្ឆេទ (ជាជម្រើស)')}
                  </label>
                  {(reportStartDate || reportEndDate) && (
                    <button
                      type="button"
                      onClick={() => {
                        setReportStartDate('');
                        setReportEndDate('');
                      }}
                      className="text-[10px] text-[#3B82F6] hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span>{tr('Reset Dates', 'កំណត់កាលបរិច្ឆេទឡើងវិញ')}</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={reportStartDate}
                    onChange={(e) => setReportStartDate(e.target.value)}
                    placeholder={tr('Start date', 'ថ្ងៃចាប់ផ្តើម')}
                    className="w-full text-xs p-2 border border-[#263247] rounded-lg bg-[#1E293B] text-[#F8FAFC] focus:ring-1 focus:ring-[#3B82F6]"
                  />
                  <input
                    type="date"
                    value={reportEndDate}
                    onChange={(e) => setReportEndDate(e.target.value)}
                    placeholder={tr('End date', 'ថ្ងៃបញ្ចប់')}
                    className="w-full text-xs p-2 border border-[#263247] rounded-lg bg-[#1E293B] text-[#F8FAFC] focus:ring-1 focus:ring-[#3B82F6]"
                  />
                </div>
              </div>
            </div>
          </div>

          {!selectedSubject ? (
            <div className="bg-[#0D1424] p-8 rounded-xl border border-[#263247] text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-[#F59E0B] mx-auto" />
              <h4 className="text-sm font-bold text-[#F8FAFC]">{tr('Please Select a Subject', 'សូមជ្រើសរើសមុខវិជ្ជា')}</h4>
              <p className="text-xs text-[#94A3B8] max-w-md mx-auto">
                {tr(
                  'Each exported report must contain attendance data for one subject only. Choose a subject from the dropdown above to load records and enable exports.',
                  'របាយការណ៍នីមួយៗដែលនាំចេញត្រូវតែមានទិន្នន័យវត្តមានសម្រាប់មុខវិជ្ជាតែមួយប៉ុណ្ណោះ។ សូមជ្រើសរើសមុខវិជ្ជាពីបញ្ជីខាងលើដើម្បីផ្ទុកទិន្នន័យ និងបើកការនាំចេញ។'
                )}
              </p>
            </div>
          ) : (
            <>
              {/* Top Summary Information Card */}
              <div className="bg-[#0D1424] p-5 rounded-xl border border-[#263247] shadow-lg">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#263247]">
                  <div>
                    <h2 className="text-base font-bold text-[#F8FAFC] tracking-tight">
                      {tr('Student Attendance Report', 'របាយការណ៍វត្តមាននិស្សិត')}
                    </h2>
                    <p className="text-xs text-[#38BDF8] font-medium mt-0.5">
                      {studentReport?.subjectName
                        ? `${studentReport.subjectName} (${studentReport.subjectCode})`
                        : tr('Loading subject...', 'កំពុងផ្ទុកមុខវិជ្ជា...')}
                    </p>
                  </div>

                  {/* Status Code Legend */}
                  <div className="flex items-center flex-wrap gap-3 text-xs bg-[#1E293B] px-3 py-1.5 rounded-lg border border-[#263247]">
                    <span className="text-[#94A3B8] font-semibold text-[11px]">{tr('Legend:', 'សម្គាល់៖')}</span>
                    <span className="text-[#00C896] font-mono font-bold">Pr = {tr('Present', 'វត្តមាន')}</span>
                    <span className="text-[#3B82F6] font-mono font-bold">P = {tr('Permission', 'សុំច្បាប់')}</span>
                    <span className="text-[#F59E0B] font-mono font-bold">E = {tr('Excused', 'លើកលែង')}</span>
                    <span className="text-rose-400 font-mono font-bold">A = {tr('Absent', 'អវត្តមាន')}</span>
                  </div>
                </div>

                {/* Metadata Summary Attributes */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-4">
                  <div className="bg-[#1E293B]/70 p-3 rounded-lg border border-[#263247]">
                    <div className="text-[10px] uppercase font-bold text-[#94A3B8]">{tr('Academic Year', 'ឆ្នាំសិក្សា')}</div>
                    <div className="text-xs font-semibold text-[#F8FAFC] mt-0.5 truncate font-mono">
                      {studentReport?.academicYear || tr('All Academic Years', 'ឆ្នាំសិក្សាទាំងអស់')}
                    </div>
                  </div>

                  <div className="bg-[#1E293B]/70 p-3 rounded-lg border border-[#263247]">
                    <div className="text-[10px] uppercase font-bold text-[#94A3B8]">{tr('Semester', 'ឆមាស')}</div>
                    <div className="text-xs font-semibold text-[#F8FAFC] mt-0.5 truncate">
                      {studentReport?.semester || tr('All Semesters', 'ឆមាសទាំងអស់')}
                    </div>
                  </div>

                  <div className="bg-[#1E293B]/70 p-3 rounded-lg border border-[#263247]">
                    <div className="text-[10px] uppercase font-bold text-[#94A3B8]">{tr('Subject Code', 'កូដមុខវិជ្ជា')}</div>
                    <div className="text-xs font-mono font-bold text-[#38BDF8] mt-0.5 truncate">
                      {studentReport?.subjectCode || tr('N/A', 'មិនមាន')}
                    </div>
                  </div>

                  <div className="bg-[#1E293B]/70 p-3 rounded-lg border border-[#263247]">
                    <div className="text-[10px] uppercase font-bold text-[#94A3B8]">{tr('Enrolled Students', 'និស្សិតបានចុះឈ្មោះ')}</div>
                    <div className="text-xs font-bold text-[#3B82F6] mt-0.5 font-mono">
                      {studentReport?.totalEnrolledStudents ?? 0}
                    </div>
                  </div>

                  <div className="bg-[#1E293B]/70 p-3 rounded-lg border border-[#263247]">
                    <div className="text-[10px] uppercase font-bold text-[#94A3B8]">{tr('Finalized Sessions', 'សម័យប្រជុំបានបញ្ចប់')}</div>
                    <div className="text-xs font-mono font-bold text-[#F8FAFC] mt-0.5">
                      {studentReport?.totalFinalizedSessions ?? 0}
                    </div>
                  </div>

                  <div className="bg-[#1E293B]/70 p-3 rounded-lg border border-[#263247]">
                    <div className="text-[10px] uppercase font-bold text-[#94A3B8]">{tr('Report Date', 'កាលបរិច្ឆេទរបាយការណ៍')}</div>
                    <div className="text-xs font-mono text-[#F8FAFC] mt-0.5 truncate">
                      {studentReport?.generatedAt || new Date().toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Grand Total & Overall Attendance Rate Badges */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3">
                  <div className="bg-[#00C896]/10 border border-[#00C896]/30 p-3 rounded-lg flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-[#00C896]">{tr('Grand Total Pr', 'សរុបរួម Pr')}</div>
                      <div className="text-xl font-bold font-mono text-[#00C896]">
                        {studentReport?.summary?.grandTotalPr ?? 0}
                      </div>
                    </div>
                    <span className="text-xs font-bold bg-[#00C896]/20 text-[#00C896] px-2 py-0.5 rounded">Pr</span>
                  </div>

                  <div className="bg-[#3B82F6]/10 border border-[#3B82F6]/30 p-3 rounded-lg flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-[#3B82F6]">{tr('Grand Total P', 'សរុបរួម P')}</div>
                      <div className="text-xl font-bold font-mono text-[#3B82F6]">
                        {studentReport?.summary?.grandTotalP ?? 0}
                      </div>
                    </div>
                    <span className="text-xs font-bold bg-[#3B82F6]/20 text-[#3B82F6] px-2 py-0.5 rounded">P</span>
                  </div>

                  <div className="bg-[#F59E0B]/10 border border-[#F59E0B]/30 p-3 rounded-lg flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-[#F59E0B]">{tr('Grand Total E', 'សរុបរួម E')}</div>
                      <div className="text-xl font-bold font-mono text-[#F59E0B]">
                        {studentReport?.summary?.grandTotalE ?? 0}
                      </div>
                    </div>
                    <span className="text-xs font-bold bg-[#F59E0B]/20 text-[#F59E0B] px-2 py-0.5 rounded">E</span>
                  </div>

                  <div className="bg-rose-500/10 border border-rose-500/30 p-3 rounded-lg flex items-center justify-between">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-rose-400">{tr('Grand Total A', 'សរុបរួម A')}</div>
                      <div className="text-xl font-bold font-mono text-rose-400">
                        {studentReport?.summary?.grandTotalA ?? 0}
                      </div>
                    </div>
                    <span className="text-xs font-bold bg-rose-500/20 text-rose-400 px-2 py-0.5 rounded">A</span>
                  </div>

                  <div className="bg-[#38BDF8]/10 border border-[#38BDF8]/30 p-3 rounded-lg flex items-center justify-between col-span-2 sm:col-span-1">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-[#38BDF8]">{tr('Overall Rate', 'អត្រារួម')}</div>
                      <div className="text-xl font-bold font-mono text-[#38BDF8]">
                        {studentReport?.overallAttendanceRate || tr('N/A', 'មិនមាន')}
                      </div>
                    </div>
                    <span className="text-xs font-bold bg-[#38BDF8]/20 text-[#38BDF8] px-2 py-0.5 rounded">%</span>
                  </div>
                </div>
              </div>

              {/* Table Preview (Exactly 10 Main Columns in Order) */}
              <div className="bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-lg">
                <div className="p-4 border-b border-[#263247] flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
                    {studentReport?.subjectName || tr('Subject', 'មុខវិជ្ជា')} · {tr('Attendance Table', 'តារាងវត្តមាន')} ({studentReport?.rows?.length ?? 0} {tr('Students', 'និស្សិត')})
                  </h4>
                  <div className="text-xs text-[#94A3B8]">
                    {tr('Formula: (Pr / Total Eligible Sessions) × 100', 'រូបមន្ត៖ (Pr / សម័យប្រជុំសរុបដែលមានសិទ្ធិ) × 100')}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[#07090D] border-b border-[#263247] font-semibold text-[#94A3B8]">
                      <tr>
                        <th className="py-3 px-3 text-center w-12">{tr('No.', 'ល.រ')}</th>
                        <th className="py-3 px-4">{tr('Name in Khmer', 'គោត្តនាម និងនាម (ខ្មែរ)')}</th>
                        <th className="py-3 px-4">{tr('Name in English', 'ឈ្មោះជាអក្សរឡាតាំង')}</th>
                        <th className="py-3 px-3">{tr('ID', 'លេខសម្គាល់')}</th>
                        <th className="py-3 px-3 text-center">{tr('Gender', 'ភេទ')}</th>
                        <th className="py-3 px-3 text-center font-bold text-[#00C896]">Pr</th>
                        <th className="py-3 px-3 text-center font-bold text-[#3B82F6]">P</th>
                        <th className="py-3 px-3 text-center font-bold text-[#F59E0B]">E</th>
                        <th className="py-3 px-3 text-center font-bold text-rose-400">A</th>
                        <th className="py-3 px-4 text-center font-bold text-[#38BDF8]">{tr('Attendance Rate (%)', 'អត្រាវត្តមាន (%)')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#263247]">
                      {isLoadingReport ? (
                        <tr>
                          <td colSpan={10} className="py-12 text-center text-[#94A3B8]">
                            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#3B82F6]" />
                            <span>{tr('Compiling subject attendance report...', 'កំពុងរៀបចំរបាយការណ៍វត្តមានមុខវិជ្ជា...')}</span>
                          </td>
                        </tr>
                      ) : !studentReport?.rows?.length ? (
                        <tr>
                          <td colSpan={10} className="py-12 text-center text-[#94A3B8]">
                            {tr(
                              'No student attendance records or enrollments found for this subject.',
                              'មិនមានកំណត់ត្រាវត្តមាន ឬការចុះឈ្មោះនិស្សិតសម្រាប់មុខវិជ្ជានេះទេ។'
                            )}
                          </td>
                        </tr>
                      ) : (
                        studentReport.rows.map((row: any, idx: number) => (
                          <tr key={`${row.studentId || row.no || 'row'}-${idx}`} className="hover:bg-[#1E293B]/60 transition-colors">
                            <td className="py-2.5 px-3 text-center font-mono text-[#94A3B8]">{row.no}</td>
                            <td className="py-2.5 px-4 font-medium text-[#F8FAFC]">
                              {row.nameKhmer || <span className="text-[#64748B] italic">-</span>}
                            </td>
                            <td className="py-2.5 px-4 font-semibold text-[#F8FAFC]">{row.nameEnglish}</td>
                            <td className="py-2.5 px-3 font-mono text-[#3B82F6] font-semibold">{row.studentId}</td>
                            <td className="py-2.5 px-3 text-center font-mono text-[#F8FAFC]">{row.gender}</td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-[#00C896] bg-[#00C896]/5">
                              {row.pr}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-[#3B82F6] bg-[#3B82F6]/5">
                              {row.p}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-[#F59E0B] bg-[#F59E0B]/5">
                              {row.e}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-bold text-rose-400 bg-rose-500/5">
                              {row.a}
                            </td>
                            <td className="py-2.5 px-4 text-center font-mono font-bold">
                              {row.attendanceRate !== null ? (
                                <span
                                  className={
                                    row.attendanceRate >= 80
                                      ? 'text-[#00C896]'
                                      : row.attendanceRate >= 60
                                      ? 'text-[#F59E0B]'
                                      : 'text-rose-400'
                                  }
                                >
                                  {row.attendanceRateFormatted}
                                </span>
                              ) : (
                                <span className="text-[#64748B] italic">{tr('N/A', 'មិនមាន')}</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {/* Grand Total Row at the Bottom */}
                    {studentReport && studentReport.rows && studentReport.rows.length > 0 && (
                      <tfoot className="bg-[#07090D] border-t-2 border-[#3B82F6] font-bold">
                        <tr>
                          <td colSpan={5} className="py-3 px-4 text-right text-xs uppercase tracking-wider text-[#F8FAFC]">
                            {tr('GRAND TOTAL', 'សរុបរួម')}
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-sm text-[#00C896] bg-[#00C896]/10">
                            {studentReport.summary.grandTotalPr}
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-sm text-[#3B82F6] bg-[#3B82F6]/10">
                            {studentReport.summary.grandTotalP}
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-sm text-[#F59E0B] bg-[#F59E0B]/10">
                            {studentReport.summary.grandTotalE}
                          </td>
                          <td className="py-3 px-3 text-center font-mono text-sm text-rose-400 bg-rose-500/10">
                            {studentReport.summary.grandTotalA}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-sm text-[#38BDF8] bg-[#38BDF8]/10">
                            {studentReport.overallAttendanceRate}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </>
          )}

          {/* Secondary Collapsible: Additional Legacy Export Options */}
          <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-4">
            <button
              type="button"
              onClick={() => setShowMatrixPreview(!showMatrixPreview)}
              className="w-full flex items-center justify-between text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
            >
              <span>{tr('Additional Export Modes (Single Session / Full Matrix Register)', 'របៀបនាំចេញបន្ថែម (សម័យប្រជុំតែមួយ / បញ្ជីម៉ាទ្រីសពេញលេញ)')}</span>
              <span>{showMatrixPreview ? tr('▲ Hide', '▲ លាក់') : tr('▼ Show Options', '▼ បង្ហាញជម្រើស')}</span>
            </button>

            {showMatrixPreview && (
              <div className="mt-4 pt-4 border-t border-[#263247] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                      {tr('Legacy Report Scope', 'វិសាលភាពរបាយការណ៍ចាស់')}
                    </label>
                    <select
                      value={exportType}
                      onChange={(e) => setExportType(e.target.value as any)}
                      className="w-full text-xs p-2 border border-[#263247] rounded-lg bg-[#1E293B] text-[#F8FAFC]"
                    >
                      <option value="semester">{tr('Entire Semester Register (Matrix + Summary)', 'បញ្ជីឆមាសទាំងមូល (ម៉ាទ្រីស + សង្ខេប)')}</option>
                      <option value="subject">{tr('Subject Specific Register', 'បញ្ជីតាមមុខវិជ្ជាជាក់លាក់')}</option>
                      <option value="session">{tr('Individual Daily Lecture Session', 'សម័យប្រជុំបង្រៀនប្រចាំថ្ងៃនីមួយៗ')}</option>
                      <option value="monthly">{tr('Monthly Academic Summary', 'សង្ខេបការសិក្សាប្រចាំខែ')}</option>
                    </select>
                  </div>

                  {exportType === 'session' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                        {tr('Select Session', 'ជ្រើសរើសសម័យប្រជុំ')}
                      </label>
                      <select
                        value={exportSessionId}
                        onChange={(e) => setExportSessionId(e.target.value)}
                        className="w-full text-xs p-2 border border-[#263247] rounded-lg bg-[#1E293B] text-[#F8FAFC]"
                      >
                        {allSessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.sessionDate} · {s.subjectCode} ({s.topic.slice(0, 20)})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {exportType === 'monthly' && (
                    <div>
                      <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                        {tr('Select Month', 'ជ្រើសរើសខែ')}
                      </label>
                      <input
                        type="month"
                        value={exportMonth}
                        onChange={(e) => setExportMonth(e.target.value)}
                        className="w-full text-xs p-2 border border-[#263247] rounded-lg bg-[#1E293B] text-[#F8FAFC]"
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleDownloadExcel}
                    className="px-3 py-1.5 bg-[#00C896] text-[#07090D] text-xs font-bold rounded-lg cursor-pointer"
                  >
                    {tr('Legacy Matrix Excel', 'នាំចេញ Excel ម៉ាទ្រីសចាស់')}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="px-3 py-1.5 bg-[#3B82F6] text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    {tr('Legacy Matrix PDF', 'នាំចេញ PDF ម៉ាទ្រីសចាស់')}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="px-3 py-1.5 bg-[#1E293B] text-[#F8FAFC] border border-[#263247] text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    {tr('Legacy Matrix CSV', 'នាំចេញ CSV ម៉ាទ្រីសចាស់')}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
