import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  Users,
  Search,
  Filter,
  Eye,
  Edit2,
  Power,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  ArrowUpDown,
  GraduationCap,
  UserPlus,
  Trash2,
  Upload,
  Send,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  PageHeader,
  Button,
  Pagination,
  EmptyState,
  LoadingSkeleton,
  StatusBadge,
  ConfirmDialog,
} from '../components/common/index.js';
import { StudentProfileModal } from '../components/StudentProfileModal.js';
import { StudentEditModal } from '../components/StudentEditModal.js';
import { StudentCreateModal } from '../components/StudentCreateModal.js';
import { StudentImportModal } from '../components/StudentImportModal.js';
import { TemporaryPasswordModal } from '../components/TemporaryPasswordModal.js';

export const MonitorStudentsView: React.FC = () => {
  const { showToast, language, tr } = useAuth();
  const [students, setStudents] = useState<any[]>([]);
  const [totalStudents, setTotalStudents] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(15);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filters & Search
  const [search, setSearch] = useState<string>('');
  const [debouncedSearch, setDebouncedSearch] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'pending' | 'invited' | 'at_risk'>('all');
  const [majorFilter, setMajorFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('name');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Modals & Actions
  const [viewingStudentId, setViewingStudentId] = useState<string | null>(null);
  const [editingStudent, setEditingStudent] = useState<any | null>(null);
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [showImportModal, setShowImportModal] = useState<boolean>(false);
  const [resendingId, setResendingId] = useState<string | null>(null);
  const [resettingStudentId, setResettingStudentId] = useState<string | null>(null);
  const [tempPasswordResult, setTempPasswordResult] = useState<{
    temporaryPassword: string;
    student: any;
  } | null>(null);
  const [studentToDelete, setStudentToDelete] = useState<any | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const handleResendInvitation = async (student: any) => {
    try {
      setResendingId(student.id);
      const res = await api.resendStudentInvitation(student.id);
      if (res.success) {
        showToast(res.message || tr('Invitation resent successfully.', 'បានផ្ញើការអញ្ជើញឡើងវិញដោយជោគជ័យ។'), 'success');
        fetchStudents();
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to resend activation invitation.', 'បរាជ័យក្នុងការផ្ញើការអញ្ជើញបើកដំណើរការឡើងវិញ។'),
        'error'
      );
    } finally {
      setResendingId(null);
    }
  };

  const handleResetPassword = async (student: any) => {
    try {
      setResettingStudentId(student.id);
      const res = await api.resetStudentTemporaryPassword(student.id);
      if (res.success) {
        showToast(
          tr(
            `Temporary password generated for ${student.nameEnglish || student.name}.`,
            `បានបង្កើតពាក្យសម្ងាត់បណ្តោះអាសន្នសម្រាប់ ${student.nameKhmer || student.nameEnglish || student.name}។`
          ),
          'success'
        );
        setTempPasswordResult({
          temporaryPassword: res.temporaryPassword,
          student: res.student || student,
        });
        fetchStudents();
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to generate temporary password.', 'បរាជ័យក្នុងការបង្កើតពាក្យសម្ងាត់បណ្តោះអាសន្ន។'),
        'error'
      );
    } finally {
      setResettingStudentId(null);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchStudents = async () => {
    try {
      setIsLoading(true);
      const res = await api.getStudentsDirectory({
        page: currentPage,
        limit: pageSize,
        search: debouncedSearch.trim() || undefined,
        sortBy,
        sortOrder,
        status:
          statusFilter === 'all' || statusFilter === 'at_risk'
            ? undefined
            : statusFilter === 'pending' || statusFilter === 'invited'
            ? 'pending_activation'
            : statusFilter,
        major: majorFilter !== 'all' ? majorFilter : undefined,
        year: yearFilter !== 'all' ? Number(yearFilter) : undefined,
      });

      if (res.success) {
        let list = res.students;
        if (statusFilter === 'at_risk') {
          list = list.filter((s: any) => s.isLowAttendance);
        }
        setStudents(list);
        setTotalStudents(res.totalStudents);
        setTotalPages(res.totalPages);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to fetch student directory', 'បរាជ័យក្នុងការទាញយកបញ្ជីនិស្សិត'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchStudents();
  }, [currentPage, pageSize, debouncedSearch, statusFilter, majorFilter, yearFilter, sortBy, sortOrder]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        api.invalidateCache('/students');
        fetchStudents();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [currentPage, pageSize, debouncedSearch, statusFilter, majorFilter, yearFilter, sortBy, sortOrder]);

  const handleToggleSort = (field: string) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortOrder('asc');
    }
  };

  const handleToggleStatus = async (student: any) => {
    try {
      const res = await api.toggleStudentStatus(student.id);
      if (res.success) {
        showToast(res.message || tr('Student status updated.', 'ស្ថានភាពនិស្សិតត្រូវបានធ្វើបច្ចុប្បន្នភាព។'), 'success');
        fetchStudents();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to update student status', 'បរាជ័យក្នុងការធ្វើបច្ចុប្បន្នភាពស្ថានភាពនិស្សិត'), 'error');
    }
  };

  const handleToggleSubMonitor = async (student: any) => {
    try {
      const res = await api.toggleStudentSubMonitor(student.id, !Boolean(student.isSubMonitor));
      if (res.success) {
        showToast(res.message || tr('Sub-Monitor access updated.', 'សិទ្ធិអនុប្រធានថ្នាក់ត្រូវបានកែប្រែ។'), 'success');
        fetchStudents();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to update Sub-Monitor access', 'បរាជ័យក្នុងការកែប្រែសិទ្ធិអនុប្រធានថ្នាក់'), 'error');
    }
  };

  const handleConfirmDelete = async () => {
    if (!studentToDelete) return;
    try {
      setIsDeleting(true);
      const res = await api.deleteStudent(studentToDelete.id);
      if (res.success) {
        showToast(res.message || tr('Student record deleted successfully.', 'បានលុបកំណត់ត្រានិស្សិតដោយជោគជ័យ។'), 'success');
        setStudentToDelete(null);
        fetchStudents();
      }
    } catch (err: any) {
      showToast(err.message || tr('Cannot delete student record.', 'មិនអាចលុបកំណត់ត្រានិស្សិតបានទេ។'), 'error');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title={tr('Class Roster & Student Management', 'បញ្ជីឈ្មោះថ្នាក់ និងការគ្រប់គ្រងនិស្សិត')}
        subtitle={tr(
          `Directory of all ${totalStudents} enrolled students · ES3 Portal Academic Year 2026-2027`,
          `បញ្ជីនិស្សិតដែលបានចុះឈ្មោះសរុប ${totalStudents} នាក់ · ឆ្នាំសិក្សា 2025-2026`
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                api.invalidateCache('/students');
                fetchStudents();
              }}
              leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
            >
              {tr('Refresh', 'ផ្ទុកឡើងវិញ')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowCreateModal(true)}
              leftIcon={<UserPlus className="w-4 h-4" />}
            >
              {tr('Add Student', 'បន្ថែមនិស្សិត')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowImportModal(true)}
              leftIcon={<Upload className="w-4 h-4 text-[#3B82F6]" />}
            >
              {tr('Import Students', 'នាំចូលនិស្សិត')}
            </Button>
            <button
              type="button"
              onClick={async () => {
                try {
                  showToast(tr('Exporting class roster (.xlsx)...', 'កំពុងនាំចេញបញ្ជីនិស្សិត (.xlsx)...'), 'info');
                  await api.downloadAuthenticatedFile('/api/export/excel?type=semester', 'Class_Roster.xlsx');
                } catch (err: any) {
                  showToast(err.message || tr('Export failed.', 'ការនាំចេញបានបរាជ័យ។'), 'error');
                }
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#1E293B] hover:bg-[#263247] text-[#F8FAFC] border border-[#263247] text-xs font-semibold rounded-xl shadow-sm transition-all cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#00C896]" />
              <span>{tr('Export Roster (.xlsx)', 'នាំចេញបញ្ជី (.xlsx)')}</span>
            </button>
          </div>
        }
      />

      {/* Filter and Search Bar */}
      <div className="bg-[#0D1424] p-4 sm:p-5 rounded-2xl border border-[#263247] shadow-sm space-y-3.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          {/* Status Quick Tabs (Refined Enterprise Segmented Controls) */}
          <div className="flex items-center gap-1 p-1 bg-[#07090D] border border-[#263247] rounded-lg shrink-0 overflow-x-auto">
            <button
              onClick={() => {
                setStatusFilter('all');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-[#1E293B] text-[#F8FAFC] font-semibold border border-[#263247] shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
              }`}
            >
              {tr('All Students', 'និស្សិតទាំងអស់')}
            </button>
            <button
              onClick={() => {
                setStatusFilter('active');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                statusFilter === 'active'
                  ? 'bg-[#1E293B] text-[#00C896] font-semibold border border-[#00C896]/30 shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
              }`}
            >
              {tr('Active', 'សកម្ម')}
            </button>
            <button
              onClick={() => {
                setStatusFilter('pending');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                statusFilter === 'pending' || statusFilter === 'invited'
                  ? 'bg-[#1E293B] text-[#F59E0B] font-semibold border border-[#F59E0B]/30 shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
              }`}
            >
              {tr('Pending Activation', 'រង់ចាំការបើកដំណើរការ')}
            </button>
            <button
              onClick={() => {
                setStatusFilter('inactive');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                statusFilter === 'inactive'
                  ? 'bg-[#1E293B] text-[#94A3B8] font-semibold border border-[#263247] shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
              }`}
            >
              {tr('Deactivated', 'បានបិទ')}
            </button>
            <button
              onClick={() => {
                setStatusFilter('at_risk');
                setCurrentPage(1);
              }}
              className={`px-3 py-1.5 text-xs rounded-md transition-colors cursor-pointer ${
                statusFilter === 'at_risk'
                  ? 'bg-[#1E293B] text-rose-400 font-semibold border border-rose-500/30 shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
              }`}
            >
              {tr('At-Risk (<80%)', 'ប្រឈម (<៨០%)')}
            </button>
          </div>

          {/* Search Box */}
          <div className="relative max-w-sm w-full">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder={tr('Search by name, ID, email, or phone...', 'ស្វែងរកតាមឈ្មោះ លេខសម្គាល់ អ៊ីមែល ឬលេខទូរស័ព្ទ...')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full text-xs pl-9 pr-3 py-2 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] placeholder-slate-500 rounded-xl focus:border-[#3B82F6] focus:outline-none"
            />
          </div>
        </div>

        {/* Secondary filters: Major, Year, Sorting */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#263247] text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[#94A3B8]">{tr('Major:', 'ជំនាញ៖')}</span>
            <select
              value={majorFilter}
              onChange={(e) => {
                setMajorFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs px-2.5 py-1.5 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-none focus:border-[#3B82F6]"
            >
              <option value="all">{tr('All Majors', 'ជំនាញទាំងអស់')}</option>
              <option value="Computer Science">{tr('Computer Science', 'វិទ្យាសាស្ត្រកុំព្យូទ័រ')}</option>
              <option value="Software Engineering">{tr('Software Engineering', 'វិស្វកម្មសូហ្វវែរ')}</option>
              <option value="Data Science">{tr('Data Science', 'វិទ្យាសាស្ត្រទិន្នន័យ')}</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[#94A3B8]">{tr('Year:', 'ឆ្នាំទី៖')}</span>
            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="text-xs px-2.5 py-1.5 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-none focus:border-[#3B82F6]"
            >
              <option value="all">{tr('All Years', 'គ្រប់ឆ្នាំ')}</option>
              <option value="1">{tr('Year 1', 'ឆ្នាំទី ១')}</option>
              <option value="2">{tr('Year 2', 'ឆ្នាំទី ២')}</option>
              <option value="3">{tr('Year 3', 'ឆ្នាំទី ៣')}</option>
              <option value="4">{tr('Year 4', 'ឆ្នាំទី ៤')}</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            <span className="text-[#94A3B8]">{tr('Sort by:', 'តម្រៀបតាម៖')}</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="text-xs px-2.5 py-1.5 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-none focus:border-[#3B82F6]"
            >
              <option value="name">{tr('Name', 'ឈ្មោះ')}</option>
              <option value="studentId">{tr('Student ID', 'លេខសម្គាល់')}</option>
              <option value="attendanceRate">{tr('Attendance Rate', 'អត្រាវត្តមាន')}</option>
              <option value="year">{tr('Year', 'ឆ្នាំសិក្សា')}</option>
            </select>
            <button
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] bg-[#1E293B] border border-[#263247] rounded-lg transition-colors cursor-pointer"
              title={tr('Toggle sort direction', 'ប្តូរទិសដៅតម្រៀប')}
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Students Data Table */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] shadow-xs overflow-hidden">
        {isLoading ? (
          <div className="p-5">
            <LoadingSkeleton variant="table" rows={6} />
          </div>
        ) : students.length === 0 ? (
          <EmptyState
            title={tr('No students found', 'រកមិនឃើញនិស្សិត')}
            message={
              search
                ? tr(
                    `No students matching "${search}" were found. Try adjusting your search query or filters.`,
                    `រកមិនឃើញនិស្សិតដែលត្រូវគ្នានឹង "${search}" ទេ។ សូមសាកល្បងកែប្រែពាក្យស្វែងរក ឬតម្រង។`
                  )
                : tr('No student profiles registered in the system yet.', 'មិនទាន់មានប្រវត្តិរូបនិស្សិតចុះឈ្មោះក្នុងប្រព័ន្ធនៅឡើយទេ។')
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#07090D] border-b border-[#263247] text-[#94A3B8] font-medium text-[11px]">
                  <th className="py-2.5 px-4">{tr('Student', 'និស្សិត')}</th>
                  <th className="py-2.5 px-4">{tr('Student ID', 'លេខសម្គាល់')}</th>
                  <th className="py-2.5 px-4">{tr('Program / Year', 'ជំនាញ / ឆ្នាំទី')}</th>
                  <th className="py-2.5 px-4">{tr('Contact', 'ទំនាក់ទំនង')}</th>
                  <th className="py-2.5 px-4 text-center">{tr('Status', 'ស្ថានភាព')}</th>
                  <th className="py-2.5 px-4 text-center">{tr('Attendance Rate', 'អត្រាវត្តមាន')}</th>
                  <th className="py-2.5 px-4 text-right">{tr('Actions', 'សកម្មភាព')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#263247]/60">
                {students.map((stu, idx) => (
                  <tr key={`${stu.id || stu.studentId || 'stu'}-${idx}`} className="hover:bg-[#1E293B]/50 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        {stu.profilePicture ? (
                          <img
                            src={stu.profilePicture}
                            alt={stu.nameEnglish || stu.name}
                            className="w-8 h-8 rounded-full object-cover border border-[#3B82F6] shrink-0 shadow-sm"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#3B82F6] to-[#8B5CF6] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
                            {(stu.nameEnglish || stu.name || 'S')[0].toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-[#F8FAFC] flex flex-wrap items-center gap-1.5">
                            <span>
                              {language === 'km' && stu.nameKhmer ? stu.nameKhmer : stu.nameEnglish || stu.name}
                            </span>
                            {stu.isSubMonitor && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                                <ShieldCheck className="w-3 h-3" />
                                {tr('Sub-Monitor', 'អនុប្រធាន')}
                              </span>
                            )}
                          </div>
                          {stu.nameKhmer && language !== 'km' && (
                            <div className="text-[11px] text-[#94A3B8] font-khmer">
                              {stu.nameKhmer}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-mono font-semibold text-[#3B82F6]">{stu.studentId}</div>
                      {stu.joinedDate && (
                        <div className="text-[10px] font-mono text-[#94A3B8] mt-0.5">
                          {tr('Joined', 'ចូលរៀន')} {stu.joinedDate}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-[#F8FAFC]">
                      <div>{stu.major || tr('Computer Science', 'វិទ្យាសាស្ត្រកុំព្យូទ័រ')}</div>
                      <div className="text-[11px] text-[#94A3B8]">{tr(`Year ${stu.year || 3}`, `ឆ្នាំទី ${stu.year || 3}`)}</div>
                    </td>

                    <td className="py-3.5 px-4 text-[#94A3B8]">
                      <div>{stu.email}</div>
                      <div className="font-mono text-[11px]">{stu.phone || 'N/A'}</div>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      {stu.accountStatus === 'PENDING_ACTIVATION' || stu.accountStatus === 'INVITED' ? (
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          {tr('Pending Activation', 'រង់ចាំបើកដំណើរការ')}
                        </span>
                      ) : stu.accountStatus === 'DEACTIVATED' || stu.isActive === false ? (
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                          {tr('Deactivated', 'បានបិទ')}
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                          {tr('Active', 'សកម្ម')}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="flex flex-col items-center">
                        <span
                          className={`font-mono font-bold text-sm ${
                            stu.attendanceRate < 80 ? 'text-rose-400' : 'text-[#00C896]'
                          }`}
                        >
                          {stu.attendanceRate}%
                        </span>
                        <span className="text-[10px] text-[#94A3B8]">
                          {stu.presentCount} / {stu.totalSessions} Pr
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleResetPassword(stu)}
                          isLoading={resettingStudentId === stu.id}
                          title={tr('Generate temporary password reset for this student', 'បង្កើតពាក្យសម្ងាត់បណ្តោះអាសន្នសម្រាប់និស្សិតនេះ')}
                          className="text-amber-400 border-amber-500/40 hover:bg-amber-500/10"
                          leftIcon={<KeyRound className="w-3.5 h-3.5" />}
                        >
                          {tr('Reset', 'កំណត់ឡើងវិញ')}
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => setViewingStudentId(stu.id)}
                          title={tr('View detailed student profile and courses', 'មើលប្រវត្តិរូបលម្អិត និងមុខវិជ្ជារបស់និស្សិត')}
                          leftIcon={<Eye className="w-3.5 h-3.5 text-[#3B82F6]" />}
                        >
                          {tr('Profile', 'ប្រវត្តិរូប')}
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleToggleSubMonitor(stu)}
                          disabled={stu.isActive === false && !stu.isSubMonitor}
                          title={
                            stu.isSubMonitor
                              ? tr('Remove Sub-Monitor classroom-duty access', 'ដកសិទ្ធិអនុប្រធានថ្នាក់')
                              : tr('Assign as Sub-Monitor (QR, Roster, Override, Finalize)', 'តែងតាំងជាអនុប្រធានថ្នាក់ (QR បញ្ជីវត្តមាន កែប្រែ និងបិទវគ្គ)')
                          }
                          className={
                            stu.isSubMonitor
                              ? 'text-[#00C896] border-[#00C896]/40 hover:bg-[#00C896]/10'
                              : 'text-[#94A3B8]'
                          }
                          leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
                        >
                          {stu.isSubMonitor ? tr('Sub-Mon', 'អនុប្រធាន') : tr('Make Sub', 'តែងតាំង')}
                        </Button>
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => setEditingStudent(stu)}
                          title={tr('Edit credentials (name, email, phone, ID)', 'កែប្រែព័ត៌មាន (ឈ្មោះ អ៊ីមែល ទូរស័ព្ទ លេខសម្គាល់)')}
                          leftIcon={<Edit2 className="w-3.5 h-3.5 text-[#8B5CF6]" />}
                        >
                          {tr('Edit', 'កែប្រែ')}
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          onClick={() => handleToggleStatus(stu)}
                          title={stu.isActive !== false ? tr('Deactivate student', 'បិទគណនីនិស្សិត') : tr('Activate student', 'បើកគណនីនិស្សិត')}
                          className={stu.isActive === false ? 'text-[#00C896] border-[#00C896]/40' : 'text-[#94A3B8]'}
                          leftIcon={<Power className="w-3.5 h-3.5" />}
                        >
                          {stu.isActive !== false ? tr('Disable', 'បិទ') : tr('Enable', 'បើក')}
                        </Button>
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => setStudentToDelete(stu)}
                          title={tr('Delete student (blocked if attendance records exist)', 'លុបនិស្សិត (មិនអាចលុបបានប្រសិនបើមានកំណត់ត្រាវត្តមាន)')}
                          leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                        >
                          {tr('Delete', 'លុប')}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination bar */}
        {!isLoading && students.length > 0 && (
          <div className="p-4 border-t border-[#263247] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0D1424]">
            <div className="text-xs text-[#94A3B8]">
              {language === 'km' ? (
                <>
                  បង្ហាញ <span className="font-semibold text-[#F8FAFC]">{students.length}</span> និស្សិត (សរុប៖ {totalStudents})
                </>
              ) : (
                <>
                  Showing <span className="font-semibold text-[#F8FAFC]">{students.length}</span> students (Total: {totalStudents})
                </>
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

      {/* Modals */}
      <StudentCreateModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreated={fetchStudents}
      />

      <StudentImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImported={fetchStudents}
      />

      <ConfirmDialog
        isOpen={!!studentToDelete}
        title={tr('Delete Student Record?', 'លុបកំណត់ត្រានិស្សិតមែនទេ?')}
        message={tr(
          `Are you sure you want to permanently delete student ${studentToDelete?.nameEnglish || studentToDelete?.name || ''} (${studentToDelete?.studentId || ''})? This action cannot be undone.`,
          `តើអ្នកប្រាកដជាចង់លុបនិស្សិត ${studentToDelete?.nameKhmer || studentToDelete?.nameEnglish || studentToDelete?.name || ''} (${studentToDelete?.studentId || ''}) ជាអចិន្ត្រៃយ៍មែនទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។`
        )}
        consequence={tr(
          'If this student has historical attendance records, deletion will be securely rejected by the system. Use Deactivate/Disable to revoke access while preserving academic records.',
          'ប្រសិនបើនិស្សិតនេះមានកំណត់ត្រាវត្តមានពីមុន ប្រព័ន្ធនឹងបដិសេធការលុបដោយស្វ័យប្រវត្តិ។ សូមប្រើមុខងារ "បិទ" ដើម្បីដកសិទ្ធិចូលប្រើដោយរក្សាទុកកំណត់ត្រាសិក្សា។'
        )}
        confirmLabel={tr('Delete Student', 'លុបនិស្សិត')}
        cancelLabel={tr('Cancel', 'បោះបង់')}
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setStudentToDelete(null)}
      />

      {viewingStudentId && (
        <StudentProfileModal
          studentId={viewingStudentId}
          onClose={() => setViewingStudentId(null)}
          onEdit={(s) => setEditingStudent(s)}
          onStatusChanged={fetchStudents}
        />
      )}

      {editingStudent && (
        <StudentEditModal
          student={editingStudent}
          onClose={() => setEditingStudent(null)}
          onUpdated={fetchStudents}
        />
      )}

      {tempPasswordResult && (
        <TemporaryPasswordModal
          student={tempPasswordResult.student}
          temporaryPassword={tempPasswordResult.temporaryPassword}
          onClose={() => setTempPasswordResult(null)}
        />
      )}
    </div>
  );
};
