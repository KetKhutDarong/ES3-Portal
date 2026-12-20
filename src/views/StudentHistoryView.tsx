import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  Search,
  FileSpreadsheet,
  FileText,
  FileCode,
  Receipt,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  Pagination,
  EmptyState,
  LoadingSkeleton,
  StatusBadge,
} from '../components/common/index.js';
import { CheckinReceiptModal, CheckinReceiptData } from '../components/CheckinReceiptCard.js';

export const StudentHistoryView: React.FC = () => {
  const { user, showToast, language, tr } = useAuth();
  const [history, setHistory] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [subjectStats, setSubjectStats] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedReceipt, setSelectedReceipt] = useState<CheckinReceiptData | null>(null);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pr' | 'P' | 'E' | 'A'>('ALL');
  const [selectedSubject, setSelectedSubject] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 12;

  const fetchHistory = async () => {
    try {
      setIsLoading(true);
      const res = await api.getMyAttendance();
      if (res.success) {
        setHistory(res.history);
        setStats(res.stats);
        setSubjectStats(res.subjectStats);
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to fetch personal attendance history', 'បរាជ័យក្នុងការទាញយកប្រវត្តិវត្តមានផ្ទាល់ខ្លួន'),
        'error'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const filteredHistory = history.filter((item) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.subjectCode.toLowerCase().includes(q) ||
      item.subjectName.toLowerCase().includes(q) ||
      item.topic.toLowerCase().includes(q) ||
      item.sessionDate.includes(q);

    if (!matchesSearch) return false;
    if (statusFilter !== 'ALL' && item.displayCode !== statusFilter) return false;
    if (selectedSubject !== 'ALL' && item.subjectId !== selectedSubject && item.subjectCode !== selectedSubject) {
      return false;
    }
    if (startDate && item.sessionDate < startDate) return false;
    if (endDate && item.sessionDate > endDate) return false;
    return true;
  });

  const totalPages = Math.ceil(filteredHistory.length / pageSize) || 1;
  const paginatedList = filteredHistory.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleExport = async (format: 'xlsx' | 'pdf' | 'csv') => {
    try {
      if (format === 'xlsx') {
        showToast(tr('Exporting official attendance transcript (.xlsx)...', 'កំពុងនាំចេញរបាយការណ៍វត្តមានផ្លូវការ (.xlsx)...'), 'info');
        await api.downloadAuthenticatedFile('/api/export/excel?type=student', 'My_Attendance_Transcript.xlsx');
      } else if (format === 'pdf') {
        showToast(tr('Generating signed PDF attendance transcript...', 'កំពុងបង្កើតរបាយការណ៍វត្តមាន PDF...'), 'info');
        await api.downloadAuthenticatedFile('/api/export/pdf?type=student', 'My_Attendance_Transcript.pdf');
      } else {
        showToast(tr('Downloading CSV record ledger...', 'កំពុងទាញយកកំណត់ត្រា CSV...'), 'info');
        await api.downloadAuthenticatedFile('/api/export/csv?type=student', 'My_Attendance_Transcript.csv');
      }
    } catch (err: any) {
      showToast(err.message || tr('Export failed.', 'ការនាំចេញបានបរាជ័យ។'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title={tr('Personal Attendance History & Transcripts', 'ប្រវត្តិវត្តមានផ្ទាល់ខ្លួន និងរបាយការណ៍')}
        subtitle={tr(
          `Verified academic records for ${user?.nameEnglish || user?.name} (${user?.studentId || 'Student'})`,
          `កំណត់ត្រាសិក្សាដែលបានផ្ទៀងផ្ទាត់សម្រាប់ ${user?.nameKhmer || user?.nameEnglish || user?.name} (${user?.studentId || 'និស្សិត'})`
        )}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleExport('xlsx')}
              leftIcon={<FileSpreadsheet className="w-3.5 h-3.5 text-[#00C896]" />}
            >
              Excel
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => handleExport('pdf')}
              leftIcon={<FileText className="w-3.5 h-3.5 text-rose-400" />}
            >
              PDF
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => handleExport('csv')}
              leftIcon={<FileCode className="w-3.5 h-3.5 text-[#3B82F6]" />}
            >
              CSV
            </Button>
          </div>
        }
      />

      {/* Stats Summary Strip */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="p-3.5 sm:p-4 bg-[#0D1424] border border-[#263247] rounded-xl text-center shadow-xs">
            <span className="text-[11px] text-[#94A3B8] font-medium block">
              {tr('Attendance Rate', 'អត្រាវត្តមាន')}
            </span>
            <span
              className={`text-2xl font-bold font-mono tabular-nums mt-0.5 block ${
                stats.attendanceRate < 80 ? 'text-rose-400' : 'text-[#00C896]'
              }`}
            >
              {stats.attendanceRate}%
            </span>
            <span className="text-[10px] text-[#94A3B8] mt-0.5 block">
              {tr(`${stats.total} Finalized Lectures`, `ម៉ោងសិក្សាសរុប ${stats.total}`)}
            </span>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#0D1424] border border-[#263247] rounded-xl text-center shadow-xs">
            <span className="text-[11px] text-[#94A3B8] font-medium block">
              {tr('Present (Pr)', 'វត្តមាន (Pr)')}
            </span>
            <span className="text-2xl font-bold font-mono tabular-nums text-[#00C896] mt-0.5 block">
              {stats.present}
            </span>
            <span className="text-[10px] text-[#94A3B8] mt-0.5 block">{tr('Verified', 'បានផ្ទៀងផ្ទាត់')}</span>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#0D1424] border border-[#263247] rounded-xl text-center shadow-xs">
            <span className="text-[11px] text-[#94A3B8] font-medium block">
              {tr('Permission (P)', 'សុំច្បាប់ (P)')}
            </span>
            <span className="text-2xl font-bold font-mono tabular-nums text-[#3B82F6] mt-0.5 block">
              {stats.permission}
            </span>
            <span className="text-[10px] text-[#94A3B8] mt-0.5 block">{tr('Official Leave', 'ច្បាប់ផ្លូវការ')}</span>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#0D1424] border border-[#263247] rounded-xl text-center shadow-xs">
            <span className="text-[11px] text-[#94A3B8] font-medium block">
              {tr('Excused (E)', 'លើកលែង (E)')}
            </span>
            <span className="text-2xl font-bold font-mono tabular-nums text-[#F59E0B] mt-0.5 block">
              {stats.excused}
            </span>
            <span className="text-[10px] text-[#94A3B8] mt-0.5 block">{tr('Medical Waiver', 'លិខិតពេទ្យ')}</span>
          </div>

          <div className="p-3.5 sm:p-4 bg-[#0D1424] border border-[#263247] rounded-xl text-center shadow-xs col-span-2 sm:col-span-1">
            <span className="text-[11px] text-[#94A3B8] font-medium block">
              {tr('Absent (A)', 'អវត្តមាន (A)')}
            </span>
            <span className="text-2xl font-bold font-mono tabular-nums text-rose-400 mt-0.5 block">
              {stats.absent}
            </span>
            <span className="text-[10px] text-[#94A3B8] mt-0.5 block">{tr('Unexcused', 'គ្មានច្បាប់')}</span>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-[#0D1424] p-4 sm:p-5 rounded-xl border border-[#263247] shadow-xs space-y-3.5">
        {/* Status Filter Tabs (Refined Enterprise Segmented Controls) */}
        <div className="flex items-center gap-1 p-1 bg-[#07090D] border border-[#263247] rounded-lg overflow-x-auto">
          <button
            onClick={() => {
              setStatusFilter('ALL');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer shrink-0 ${
              statusFilter === 'ALL'
                ? 'bg-[#1E293B] text-[#F8FAFC] font-semibold border border-[#263247] shadow-xs'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            {tr(`All Records (${history.length})`, `កំណត់ត្រាទាំងអស់ (${history.length})`)}
          </button>
          <button
            onClick={() => {
              setStatusFilter('Pr');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer shrink-0 ${
              statusFilter === 'Pr'
                ? 'bg-[#1E293B] text-[#00C896] font-semibold border border-[#00C896]/30 shadow-xs'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            {tr('Present (Pr)', 'វត្តមាន (Pr)')}
          </button>
          <button
            onClick={() => {
              setStatusFilter('P');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer shrink-0 ${
              statusFilter === 'P'
                ? 'bg-[#1E293B] text-[#3B82F6] font-semibold border border-[#3B82F6]/30 shadow-xs'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            {tr('Permission (P)', 'សុំច្បាប់ (P)')}
          </button>
          <button
            onClick={() => {
              setStatusFilter('E');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer shrink-0 ${
              statusFilter === 'E'
                ? 'bg-[#1E293B] text-[#F59E0B] font-semibold border border-[#F59E0B]/30 shadow-xs'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            {tr('Excused (E)', 'លើកលែង (E)')}
          </button>
          <button
            onClick={() => {
              setStatusFilter('A');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer shrink-0 ${
              statusFilter === 'A'
                ? 'bg-[#1E293B] text-rose-400 font-semibold border border-rose-500/30 shadow-xs'
                : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
            }`}
          >
            {tr('Absent (A)', 'អវត្តមាន (A)')}
          </button>
        </div>

        {/* Search & Subject dropdown & Date range */}
        <div className="flex flex-col md:flex-row md:items-center gap-3 pt-3 border-t border-[#263247] text-xs">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder={tr(
                'Search by lecture topic, course code, or date...',
                'ស្វែងរកតាមប្រធានបទមេរៀន កូដមុខវិជ្ជា ឬកាលបរិច្ឆេទ...'
              )}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full text-xs pl-9 pr-3 py-2 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] placeholder-slate-500 rounded-xl focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <span className="text-[#94A3B8]">{tr('Course:', 'មុខវិជ្ជា៖')}</span>
              <select
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs px-2.5 py-2 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-xl focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="ALL">{tr('All Enrolled Courses', 'មុខវិជ្ជាដែលបានចុះឈ្មោះទាំងអស់')}</option>
                {subjectStats.map((s) => (
                  <option key={s.subjectId} value={s.code}>
                    {s.code} - {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[#94A3B8]">{tr('From:', 'ពី៖')}</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs px-2.5 py-2 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-xl focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-[#94A3B8]">{tr('To:', 'ដល់៖')}</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setCurrentPage(1);
                }}
                className="text-xs px-2.5 py-2 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-xl focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* History Table */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-xs">
        {isLoading ? (
          <div className="p-5">
            <LoadingSkeleton variant="table" rows={6} />
          </div>
        ) : paginatedList.length === 0 ? (
          <EmptyState
            title={tr('No matching records', 'រកមិនឃើញកំណត់ត្រាដែលត្រូវគ្នា')}
            message={
              search || statusFilter !== 'ALL' || selectedSubject !== 'ALL' || startDate || endDate
                ? tr(
                    'No attendance records match your current filter criteria.',
                    'មិនមានកំណត់ត្រាវត្តមានត្រូវគ្នានឹងលក្ខខណ្ឌតម្រងបច្ចុប្បន្នរបស់អ្នកទេ។'
                  )
                : tr(
                    'No attendance records have been registered for your account yet.',
                    'មិនទាន់មានកំណត់ត្រាវត្តមានត្រូវបានចុះបញ្ជីសម្រាប់គណនីរបស់អ្នកនៅឡើយទេ។'
                  )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#07090D] text-[#94A3B8] font-medium text-[11px] border-b border-[#263247]">
                  <th className="py-2.5 px-4">{tr('Date', 'កាលបរិច្ឆេទ')}</th>
                  <th className="py-2.5 px-4">{tr('Course', 'មុខវិជ្ជា')}</th>
                  <th className="py-2.5 px-4">{tr('Topic / Session', 'ប្រធានបទ / វគ្គសិក្សា')}</th>
                  <th className="py-2.5 px-4 text-center">{tr('Status', 'ស្ថានភាព')}</th>
                  <th className="py-2.5 px-4">{tr('Check-In Time', 'ម៉ោងចុះវត្តមាន')}</th>
                  <th className="py-2.5 px-4">{tr('Method', 'វិធីសាស្ត្រ')}</th>
                  <th className="py-2.5 px-4">{tr('Notes', 'កំណត់ចំណាំ')}</th>
                  <th className="py-2.5 px-4 text-right">{tr('Receipt', 'បង្កាន់ដៃ')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263247]/60">
                {paginatedList.map((rec, idx) => (
                  <tr key={`${rec.id || 'rec'}-${idx}`} className="hover:bg-[#1E293B]/40 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-medium text-[#94A3B8]">
                      {rec.sessionDate}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#F8FAFC]">
                      <span className="text-[#3B82F6] font-mono">{rec.subjectCode}</span>
                      <span className="block text-[11px] font-normal text-[#94A3B8]">
                        {rec.subjectName}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#F8FAFC] max-w-xs truncate">
                      {rec.topic}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <StatusBadge status={rec.status} showLabel />
                    </td>
                    <td className="py-3.5 px-4 text-[#94A3B8] font-mono">
                      {rec.checkInTime
                        ? new Date(rec.checkInTime).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '-'}
                    </td>
                    <td className="py-3.5 px-4 text-[#94A3B8]">
                      <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono bg-[#1E293B] text-[#3B82F6] border border-[#263247]">
                        {rec.method || 'QR_SCAN'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-[#94A3B8] italic max-w-xs truncate">
                      {rec.notes || '-'}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {rec.status !== 'ABSENT' && rec.receiptCode ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedReceipt({
                              receiptCode: rec.receiptCode,
                              status: rec.status,
                              studentName:
                                language === 'km'
                                  ? user?.nameKhmer || user?.nameEnglish || user?.name || 'Student'
                                  : user?.nameEnglish || user?.name || 'Student',
                              studentId: user?.studentId,
                              subjectCode: rec.subjectCode,
                              subjectName: rec.subjectName,
                              topic: rec.topic,
                              room: rec.room,
                              sessionDate: rec.sessionDate,
                              startTime: rec.startTime,
                              endTime: rec.endTime,
                              lecturer: rec.lecturer,
                              checkInTime: rec.checkInTime || rec.sessionDate,
                              method: rec.method,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1E293B] hover:bg-[#263247] border border-[#263247] text-[11px] font-semibold text-[#F8FAFC] transition-colors cursor-pointer"
                        >
                          <Receipt className="w-3.5 h-3.5 text-[#00C896]" />
                          <span>{tr('Receipt', 'បង្កាន់ដៃ')}</span>
                        </button>
                      ) : (
                        <span className="text-[#64748B] font-mono">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {!isLoading && filteredHistory.length > pageSize && (
          <div className="p-4 border-t border-[#263247] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0D1424]">
            <div className="text-xs text-[#94A3B8]">
              {tr(
                `Showing ${paginatedList.length} of ${filteredHistory.length} records`,
                `បង្ហាញ ${paginatedList.length} នៃកំណត់ត្រាសរុប ${filteredHistory.length}`
              )}
            </div>
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={(p) => setCurrentPage(p)}
            />
          </div>
        )}
      </div>

      {selectedReceipt && (
        <CheckinReceiptModal
          receipt={selectedReceipt}
          onClose={() => setSelectedReceipt(null)}
        />
      )}
    </div>
  );
};
