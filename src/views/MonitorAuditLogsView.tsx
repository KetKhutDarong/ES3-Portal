import React, { useState, useEffect } from 'react';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  ShieldCheck,
  ArrowRight,
  Search,
  ChevronLeft,
  ChevronRight,
  Shield,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge.js';
import { Button, PageHeader } from '../components/common/index.js';

export const MonitorAuditLogsView: React.FC = () => {
  const { showToast, language, tr } = useAuth();
  const [logs, setLogs] = useState<any[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 1 });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  const fetchLogs = async (page = 1) => {
    try {
      setIsLoading(true);
      const res = await api.getAuditLogs({
        page,
        limit: 25,
        search: search || undefined,
        action: actionFilter || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });

      if (res.success) {
        setLogs(res.logs);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to fetch audit logs', 'បរាជ័យក្នុងការទាញយកកំណត់ត្រាសវនកម្ម'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs(1);
  }, [actionFilter]);

  const handleApplyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    if (startDate && endDate && startDate > endDate) {
      showToast(
        tr(
          'End date cannot be before start date.',
          'កាលបរិច្ឆេទបញ្ចប់មិនអាចមុនកាលបរិច្ឆេទចាប់ផ្តើមបានទេ។'
        ),
        'error'
      );
      return;
    }
    fetchLogs(1);
  };

  const handleResetFilters = () => {
    setSearch('');
    setActionFilter('');
    setStartDate('');
    setEndDate('');
    fetchLogs(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Attendance & System Audit Logs', 'កំណត់ត្រាសវនកម្មវត្តមាន និងប្រព័ន្ធ')}
        subtitle={tr(
          'Tamper-evident immutable ledger tracking all status overrides, manual modifications, and session finalizations',
          'កំណត់ត្រាត្រួតពិនិត្យសុវត្ថិភាពដែលតាមដានរាល់ការកែប្រែស្ថានភាព ការកែសម្រួលដោយដៃ និងការបញ្ចប់វគ្គសិក្សា'
        )}
      />

      {/* Filter Toolbar */}
      <form
        onSubmit={handleApplyFilters}
        className="bg-[#0D1424] p-4 sm:p-5 rounded-2xl border border-[#263247] shadow-sm space-y-3.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5 relative">
            <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={tr(
                'Search by student, actor name, course, or reason...',
                'ស្វែងរកតាមនិស្សិត អ្នកអនុវត្ត មុខវិជ្ជា ឬមូលហេតុ...'
              )}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] placeholder-slate-500 rounded-xl focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-xl focus:outline-none focus:border-[#3B82F6] cursor-pointer"
            >
              <option value="">{tr('All Audited Actions', 'សកម្មភាពសវនកម្មទាំងអស់')}</option>
              <option value="ATTENDANCE_OVERRIDE">{tr('Attendance Overrides', 'ការកែប្រែវត្តមានដោយដៃ')}</option>
              <option value="ATTENDANCE_FINALIZED">{tr('Session Finalizations', 'ការបញ្ចប់វគ្គសិក្សា')}</option>
              <option value="SESSION_CREATED">{tr('Session Created', 'ការបង្កើតវគ្គសិក្សា')}</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-xl focus:outline-none focus:border-[#3B82F6]"
            />
          </div>

          <div className="sm:col-span-2">
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-2.5 py-2 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-xl focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2.5 pt-3 border-t border-[#263247]">
          <Button type="button" variant="secondary" size="xs" onClick={handleResetFilters}>
            {tr('Reset', 'កំណត់ឡើងវិញ')}
          </Button>
          <Button type="submit" variant="primary" size="xs">
            {tr('Filter Logs', 'ត្រងកំណត់ត្រា')}
          </Button>
        </div>
      </form>

      {/* Audit Log Table */}
      <div className="bg-[#0D1424] rounded-2xl border border-[#263247] overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#07090D] text-[#94A3B8] font-semibold border-b border-[#263247]">
                <th className="py-3 px-4">{tr('Timestamp', 'ពេលវេលា')}</th>
                <th className="py-3 px-4">{tr('Student Affected', 'និស្សិតពាក់ព័ន្ធ')}</th>
                <th className="py-3 px-4">{tr('Session & Course', 'វគ្គ និងមុខវិជ្ជា')}</th>
                <th className="py-3 px-4 text-center">{tr('Status Transition', 'ការផ្លាស់ប្តូរស្ថានភាព')}</th>
                <th className="py-3 px-4">{tr('Audited Justification', 'មូលហេតុសវនកម្ម')}</th>
                <th className="py-3 px-4">{tr('Authorized By', 'អនុញ្ញាតដោយ')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#263247]">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#94A3B8]">
                    {tr('Loading audit trail...', 'កំពុងផ្ទុកកំណត់ត្រាសវនកម្ម...')}
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-[#94A3B8]">
                    {tr('No matching audit records found.', 'រកមិនឃើញកំណត់ត្រាសវនកម្មដែលត្រូវគ្នាទេ។')}
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#1E293B]/50 transition-colors">
                    <td className="py-3.5 px-4 text-[#94A3B8] font-mono whitespace-nowrap">
                      <div className="text-[#F8FAFC]">{new Date(log.timestamp).toLocaleDateString()}</div>
                      <div className="text-[10px] text-[#94A3B8]">
                        {new Date(log.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-[#F8FAFC]">
                      {log.studentName || log.studentId || tr('Multiple Enrolled', 'និស្សិតច្រើននាក់')}
                    </td>
                    <td className="py-3.5 px-4 text-[#94A3B8]">
                      <div className="font-mono font-bold text-[#3B82F6]">
                        {log.subjectCode || tr('Class Session', 'វគ្គសិក្សា')}
                      </div>
                      <div className="text-[11px] text-[#94A3B8] font-mono">
                        {log.sessionDate || tr('Session', 'វគ្គ')}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5 font-mono">
                        <StatusBadge status={log.prevDisplayCode || '-'} size="sm" />
                        <ArrowRight className="w-3 h-3 text-[#94A3B8]" />
                        <StatusBadge status={log.newDisplayCode || 'A'} size="sm" />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[#94A3B8] italic max-w-sm">
                      "{log.reason}"
                    </td>
                    <td className="py-3.5 px-4 text-[#94A3B8] whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#8B5CF6]" />
                        <span className="font-medium text-[#F8FAFC]">
                          {log.changedByName || tr('System Monitor', 'ប្រធានថ្នាក់ប្រព័ន្ធ')}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Toolbar */}
        <div className="px-4 py-3.5 border-t border-[#263247] flex items-center justify-between text-xs text-[#94A3B8] bg-[#0D1424]">
          <div>
            {language === 'km' ? (
              <>
                បង្ហាញទំព័រ <span className="font-bold text-[#F8FAFC]">{pagination.page}</span> នៃ{' '}
                <span className="font-bold text-[#F8FAFC]">{pagination.totalPages}</span> ({pagination.total} កំណត់ត្រា)
              </>
            ) : (
              <>
                Showing page <span className="font-bold text-[#F8FAFC]">{pagination.page}</span> of{' '}
                <span className="font-bold text-[#F8FAFC]">{pagination.totalPages}</span> ({pagination.total} entries)
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              disabled={pagination.page <= 1}
              onClick={() => fetchLogs(pagination.page - 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#263247] bg-[#1E293B] text-[#F8FAFC] hover:bg-[#263247] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>{tr('Previous', 'មុន')}</span>
            </button>
            <button
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => fetchLogs(pagination.page + 1)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#263247] bg-[#1E293B] text-[#F8FAFC] hover:bg-[#263247] disabled:opacity-40 cursor-pointer"
            >
              <span>{tr('Next', 'បន្ទាប់')}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
