import React, { useState, useEffect } from 'react';
import { api, SessionItem, SessionDetailResponse, RosterMember } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { getLocalDateStr, parseScheduleSlots } from '../utils/schedule.js';
import {
  PlusCircle,
  QrCode,
  CheckCircle,
  Filter,
  ArrowLeft,
  RefreshCw,
  Clock,
  UserCheck,
  Search,
  Users,
  Check,
  X,
  Calendar,
  Edit2,
  Trash2,
} from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge.js';
import { ProjectorQrModal } from '../components/ProjectorQrModal.js';
import { ManualCorrectionModal } from '../components/ManualCorrectionModal.js';
import { Button, PageHeader, ConfirmDialog } from '../components/common/index.js';

interface MonitorSessionsViewProps {
  initialSessionId?: string | null;
  onClearInitialSession?: () => void;
}

export const MonitorSessionsView: React.FC<MonitorSessionsViewProps> = ({
  initialSessionId,
  onClearInitialSession,
}) => {
  const { showToast, tr } = useAuth();
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(initialSessionId || null);
  const [sessionDetail, setSessionDetail] = useState<SessionDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'CLOSED'>('ALL');
  const [rosterSearch, setRosterSearch] = useState<string>('');
  const [rosterStatusFilter, setRosterStatusFilter] = useState<'ALL' | 'PRESENT' | 'PERMISSION' | 'EXCUSED' | 'ABSENT' | 'UNMARKED'>('ALL');

  // Modals & CRUD
  const [projectorSessionId, setProjectorSessionId] = useState<string | null>(null);
  const [correctionTarget, setCorrectionTarget] = useState<RosterMember | null>(null);
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [editingSession, setEditingSession] = useState<SessionItem | null>(null);
  const [sessionToDelete, setSessionToDelete] = useState<SessionItem | null>(null);
  const [isDeletingSession, setIsDeletingSession] = useState<boolean>(false);
  const [isUpdatingSession, setIsUpdatingSession] = useState<boolean>(false);

  // Edit Session Form
  const [editTopic, setEditTopic] = useState<string>('');
  const [editLectureNumber, setEditLectureNumber] = useState<string>('');
  const [editRoom, setEditRoom] = useState<string>('');
  const [editCheckinOpen, setEditCheckinOpen] = useState<string>('');
  const [editCheckinClose, setEditCheckinClose] = useState<string>('');

  // New Session Form
  const [subjects, setSubjects] = useState<any[]>([]);
  const [semesters, setSemesters] = useState<any[]>([]);
  const [newSubId, setNewSubId] = useState<string>('');
  const [newSemId, setNewSemId] = useState<string>('');
  const [newDate, setNewDate] = useState<string>(() => getLocalDateStr());
  const [newStartTime, setNewStartTime] = useState<string>('08:30');
  const [newEndTime, setNewEndTime] = useState<string>('10:00');
  const [newCheckinOpen, setNewCheckinOpen] = useState<string>('08:30');
  const [newCheckinClose, setNewCheckinClose] = useState<string>('10:00');
  const [newTopic, setNewTopic] = useState<string>('');
  const [newLectureNumber, setNewLectureNumber] = useState<string>('');
  const [newRotationInterval, setNewRotationInterval] = useState<number>(45);
  const [isCreating, setIsCreating] = useState<boolean>(false);

  const fetchSessions = async () => {
    try {
      setIsLoading(true);
      const [sessRes, subRes, semRes] = await Promise.all([
        api.getSessions(),
        api.getSubjects(),
        api.getSemesters(),
      ]);

      if (sessRes.success) setSessions(sessRes.sessions);
      if (subRes.success) {
        setSubjects(subRes.subjects);
        if (subRes.subjects.length > 0 && !newSubId) {
          const first = subRes.subjects[0];
          setNewSubId(first.id);
          const slots = parseScheduleSlots(first.schedule, first.room, first.periods);
          if (slots.length > 0 && slots[0].startTime < slots[0].endTime) {
            setNewStartTime(slots[0].startTime);
            setNewEndTime(slots[0].endTime);
            setNewCheckinOpen(slots[0].startTime);
            setNewCheckinClose(slots[0].endTime);
          }
        }
      }
      if (semRes.success) {
        setSemesters(semRes.semesters);
        const activeSem = semRes.semesters.find((s) => s.isActive);
        if (activeSem && !newSemId) setNewSemId(activeSem.id);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to load sessions', 'បរាជ័យក្នុងការផ្ទុកវគ្គសិក្សា'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSessionDetail = async (id: string) => {
    try {
      setIsLoading(true);
      const res = await api.getSessionDetail(id);
      if (res.success) {
        setSessionDetail(res);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to fetch session detail', 'បរាជ័យក្នុងការទាញយកព័ត៌មានលម្អិតវគ្គសិក្សា'), 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  useEffect(() => {
    if (selectedSessionId) {
      fetchSessionDetail(selectedSessionId);
    } else {
      setSessionDetail(null);
    }
  }, [selectedSessionId]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubId || !newDate || !newStartTime || !newEndTime) {
      showToast(tr('Please fill in required fields.', 'សូមបំពេញប្រអប់ដែលតម្រូវ។'), 'error');
      return;
    }

    try {
      setIsCreating(true);
      const res = await api.createSession({
        subjectId: newSubId,
        semesterId: newSemId,
        sessionDate: newDate,
        startTime: newStartTime,
        endTime: newEndTime,
        checkinOpenTime: newCheckinOpen || newStartTime,
        checkinCloseTime: newCheckinClose || newEndTime,
        topic: newTopic.trim() || (newLectureNumber ? `Lecture ${newLectureNumber}` : 'Class Session & Attendance'),
        lectureNumber: newLectureNumber ? newLectureNumber.trim() : undefined,
        rotationIntervalSeconds: newRotationInterval,
      } as any);

      if (res.success) {
        showToast(tr('New attendance session created successfully!', 'បានបង្កើតវគ្គវត្តមានថ្មីដោយជោគជ័យ!'), 'success');
        setShowCreateModal(false);
        await fetchSessions();
        setSelectedSessionId(res.session.id);
        setProjectorSessionId(res.session.id);
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to create session', 'បរាជ័យក្នុងការបង្កើតវគ្គសិក្សា'), 'error');
    } finally {
      setIsCreating(false);
    }
  };

  const handleFinalize = async (id: string) => {
    if (
      !confirm(
        tr(
          'Finalize and close this session? All unmarked enrolled students will be marked Absent (A).',
          'បញ្ចប់ និងបិទវគ្គសិក្សានេះមែនទេ? និស្សិតដែលមិនបានចុះឈ្មោះទាំងអស់នឹងត្រូវកត់ត្រាថា អវត្តមាន (A)។'
        )
      )
    ) {
      return;
    }
    try {
      const res = await api.finalizeSession(id);
      if (res.success) {
        showToast(res.message || tr('Session finalized.', 'វគ្គសិក្សាត្រូវបានបញ្ចប់។'), 'success');
        fetchSessions();
        if (selectedSessionId === id) {
          fetchSessionDetail(id);
        }
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to finalize session', 'បរាជ័យក្នុងការបញ្ចប់វគ្គសិក្សា'), 'error');
    }
  };

  const handleOpenEditSession = (s: SessionItem) => {
    setEditingSession(s);
    setEditTopic(s.topic || '');
    setEditLectureNumber(s.lectureNumber || '');
    setEditRoom(s.room || '');
    setEditCheckinOpen(s.checkinOpenTime || s.startTime || '');
    setEditCheckinClose(s.checkinCloseTime || s.endTime || '');
  };

  const handleSaveEditSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSession) return;
    try {
      setIsUpdatingSession(true);
      const res = await api.updateSession(editingSession.id, {
        topic: editTopic.trim(),
        lectureNumber: editLectureNumber.trim() || undefined,
        room: editRoom.trim() || undefined,
        checkinOpenTime: editCheckinOpen || undefined,
        checkinCloseTime: editCheckinClose || undefined,
      });
      if (res.success) {
        showToast(tr('Session updated successfully.', 'បានធ្វើបច្ចុប្បន្នភាពវគ្គសិក្សាដោយជោគជ័យ។'), 'success');
        setEditingSession(null);
        await fetchSessions();
        if (selectedSessionId === editingSession.id) {
          await fetchSessionDetail(editingSession.id);
        }
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to update session.', 'បរាជ័យក្នុងការធ្វើបច្ចុប្បន្នភាពវគ្គសិក្សា។'), 'error');
    } finally {
      setIsUpdatingSession(false);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (!sessionToDelete) return;
    try {
      setIsDeletingSession(true);
      const res = await api.deleteSession(sessionToDelete.id);
      if (res.success) {
        showToast(res.message || tr('Session deleted successfully.', 'បានលុបវគ្គសិក្សាដោយជោគជ័យ។'), 'success');
        if (selectedSessionId === sessionToDelete.id) {
          setSelectedSessionId(null);
        }
        setSessionToDelete(null);
        await fetchSessions();
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to delete session.', 'បរាជ័យក្នុងការលុបវគ្គសិក្សា។'), 'error');
    } finally {
      setIsDeletingSession(false);
    }
  };

  const filteredSessions = sessions.filter((s) => {
    if (filterStatus === 'ACTIVE') return s.status === 'ACTIVE';
    if (filterStatus === 'CLOSED') return s.status === 'CLOSED';
    return true;
  });

  // Roster filtering in detail view by search and status tab
  const filteredRoster = (sessionDetail?.roster || []).filter((r) => {
    const q = rosterSearch.toLowerCase();
    const matchesSearch =
      r.name.toLowerCase().includes(q) ||
      (r.studentCode || '').toLowerCase().includes(q) ||
      r.status.toLowerCase().includes(q);

    const matchesStatus =
      rosterStatusFilter === 'ALL' ? true : r.status === rosterStatusFilter;

    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      {/* Detail View of a specific session */}
      {selectedSessionId && sessionDetail ? (
        <div className="space-y-6">
          {/* Header & Back Button */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#263247]">
            <div className="flex items-center gap-3.5">
              <button
                onClick={() => {
                  setSelectedSessionId(null);
                  if (onClearInitialSession) onClearInitialSession();
                }}
                className="p-2 rounded-xl bg-[#1E293B] border border-[#263247] text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#263247] transition-colors cursor-pointer"
                title={tr('Back to Sessions List', 'ត្រឡប់ទៅបញ្ជីវគ្គសិក្សា')}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono font-bold text-[#94A3B8]">
                    {sessionDetail.session.sessionDate} · {sessionDetail.session.startTime} - {sessionDetail.session.endTime}
                  </span>
                  <span
                    className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      sessionDetail.session.status === 'ACTIVE'
                        ? 'bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30'
                        : 'bg-[#1E293B] text-[#94A3B8] border border-[#263247]'
                    }`}
                  >
                    {sessionDetail.session.status === 'ACTIVE' ? tr('ACTIVE', 'សកម្ម') : tr('CLOSED', 'បានបិទ')}
                  </span>
                </div>
                <h1 className="text-xl font-bold text-[#F8FAFC] tracking-tight mt-0.5">
                  {sessionDetail.session.subjectCode} · {sessionDetail.session.subjectName}
                </h1>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {tr('Topic:', 'ប្រធានបទ៖')} <span className="text-[#F8FAFC]">{sessionDetail.session.topic}</span> ·{' '}
                  {tr('Lecturer:', 'សាស្ត្រាចារ្យ៖')} <span className="text-[#F8FAFC]">{sessionDetail.session.lecturer}</span> ·{' '}
                  {tr('Room:', 'បន្ទប់៖')} <span className="text-[#F8FAFC]">{sessionDetail.session.room}</span>
                  {sessionDetail.session.secretCode && (
                    <span className="ml-2 font-mono font-bold text-[#00C896] bg-[#07090D] px-2 py-0.5 rounded border border-[#263247]">
                      {tr('Secret Code:', 'លេខកូដសម្ងាត់៖')} {sessionDetail.session.secretCode}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="accent"
                size="sm"
                onClick={() => setProjectorSessionId(selectedSessionId)}
                leftIcon={<QrCode className="w-3.5 h-3.5" />}
              >
                {tr('Projector QR', 'QR អេក្រង់បញ្ចាំង')}
              </Button>

              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleOpenEditSession(sessionDetail.session)}
                leftIcon={<Edit2 className="w-3.5 h-3.5" />}
              >
                {tr('Edit', 'កែប្រែ')}
              </Button>

              <Button
                variant="danger"
                size="sm"
                onClick={() => setSessionToDelete(sessionDetail.session)}
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
              >
                {tr('Delete', 'លុប')}
              </Button>

              {sessionDetail.session.status === 'ACTIVE' && (
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleFinalize(selectedSessionId)}
                  leftIcon={<CheckCircle className="w-3.5 h-3.5" />}
                >
                  {tr('Finalize', 'បញ្ចប់វគ្គ')}
                </Button>
              )}
            </div>
          </div>

          {/* Session Summary Counts */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-4 bg-[#0D1424] rounded-xl border border-[#263247]">
              <span className="text-[11px] text-[#94A3B8] uppercase font-semibold">
                {tr('Total Enrolled', 'ចុះឈ្មោះសរុប')}
              </span>
              <div className="text-2xl font-bold font-mono text-[#F8FAFC] tabular-nums mt-1">
                {sessionDetail.summary.totalStudents}
              </div>
            </div>
            <div className="p-4 bg-[#0D1424] rounded-xl border border-[#00C896]/30 bg-[#00C896]/10">
              <span className="text-[11px] text-[#00C896] uppercase font-semibold">
                {tr('Pr · Present', 'Pr · វត្តមាន')}
              </span>
              <div className="text-2xl font-bold font-mono text-[#00C896] tabular-nums mt-1">
                {sessionDetail.summary.present}
              </div>
            </div>
            <div className="p-4 bg-[#0D1424] rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/10">
              <span className="text-[11px] text-[#3B82F6] uppercase font-semibold">
                {tr('P · Permission', 'P · សុំច្បាប់')}
              </span>
              <div className="text-2xl font-bold font-mono text-[#3B82F6] tabular-nums mt-1">
                {sessionDetail.summary.permission}
              </div>
            </div>
            <div className="p-4 bg-[#0D1424] rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10">
              <span className="text-[11px] text-[#F59E0B] uppercase font-semibold">
                {tr('E · Excused', 'E · លើកលែង')}
              </span>
              <div className="text-2xl font-bold font-mono text-[#F59E0B] tabular-nums mt-1">
                {sessionDetail.summary.excused}
              </div>
            </div>
            <div className="p-4 bg-[#0D1424] rounded-xl border border-rose-500/30 bg-rose-500/10 col-span-2 sm:col-span-1">
              <span className="text-[11px] text-rose-400 uppercase font-semibold">
                {tr('A · Absent', 'A · អវត្តមាន')}
              </span>
              <div className="text-2xl font-bold font-mono text-rose-400 tabular-nums mt-1">
                {sessionDetail.summary.absent + sessionDetail.summary.unmarked}
              </div>
            </div>
          </div>

          {/* Student Roster Table */}
          <div className="bg-[#0D1424] rounded-2xl border border-[#263247] overflow-hidden shadow-sm">
            <div className="p-4 sm:p-5 border-b border-[#263247] flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
                  {tr('Student Attendance Roster', 'បញ្ជីវត្តមាននិស្សិត')}
                </h3>
                <p className="text-[11px] text-[#94A3B8] mt-0.5">
                  {tr(
                    "Click any student's status badge to record manual permission, excused note, or override.",
                    'ចុចលើស្លាកស្ថានភាពរបស់និស្សិតណាមួយ ដើម្បីកត់ត្រាការសុំច្បាប់ លើកលែង ឬកែប្រែដោយដៃ។'
                  )}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Status Filter Tabs */}
                <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#07090D] rounded-xl border border-[#263247]">
                  {(
                    [
                      { key: 'ALL', label: tr('All Roster', 'បញ្ជីទាំងអស់') },
                      { key: 'PRESENT', label: tr('Pr · Present', 'Pr · វត្តមាន') },
                      { key: 'PERMISSION', label: tr('P · Permission', 'P · សុំច្បាប់') },
                      { key: 'EXCUSED', label: tr('E · Excused', 'E · លើកលែង') },
                      { key: 'ABSENT', label: tr('A · Absent', 'A · អវត្តមាន') },
                      { key: 'UNMARKED', label: tr('Unmarked', 'មិនទាន់កត់ត្រា') },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setRosterStatusFilter(tab.key)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                        rosterStatusFilter === tab.key
                          ? 'bg-[#3B82F6] text-white shadow-sm font-bold'
                          : 'text-[#94A3B8] hover:text-[#F8FAFC]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative max-w-xs w-full">
                  <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder={tr('Search student or ID...', 'ស្វែងរកឈ្មោះ ឬលេខសម្គាល់និស្សិត...')}
                    value={rosterSearch}
                    onChange={(e) => setRosterSearch(e.target.value)}
                    className="w-full text-xs pl-9 pr-3 py-1.5 bg-[#1E293B] border border-[#263247] text-[#F8FAFC] placeholder-slate-500 rounded-xl focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#07090D] text-[#94A3B8] font-medium text-[11px] border-b border-[#263247]">
                    <th className="py-2.5 px-4">{tr('Student ID', 'លេខសម្គាល់')}</th>
                    <th className="py-2.5 px-4">{tr('Full Name', 'ឈ្មោះពេញ')}</th>
                    <th className="py-2.5 px-4 text-center">{tr('Status', 'ស្ថានភាព')}</th>
                    <th className="py-2.5 px-4">{tr('Check-in Time', 'ម៉ោងចុះវត្តមាន')}</th>
                    <th className="py-2.5 px-4">{tr('Method', 'វិធីសាស្ត្រ')}</th>
                    <th className="py-2.5 px-4">{tr('Notes / Reason', 'កំណត់ចំណាំ / មូលហេតុ')}</th>
                    <th className="py-2.5 px-4 text-right">{tr('Action', 'សកម្មភាព')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263247]/60">
                  {filteredRoster.map((stu, idx) => (
                    <tr key={`${stu.studentId || stu.studentCode || 'stu'}-${idx}`} className="hover:bg-[#1E293B]/40 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-semibold text-[#3B82F6]">
                        {stu.studentCode || stu.studentId}
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[#F8FAFC]">
                        {stu.name}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <StatusBadge
                          status={stu.status}
                          showLabel
                          interactive
                          onClick={() => setCorrectionTarget(stu)}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-[#94A3B8] font-mono">
                        {stu.checkInTime
                          ? new Date(stu.checkInTime).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })
                          : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-[#94A3B8]">
                        {stu.method === 'QR_SCAN' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#00C896] font-medium">
                            <QrCode className="w-3 h-3" /> {tr('QR Scan', 'ស្កេន QR')}
                          </span>
                        ) : stu.method === 'MANUAL_MONITOR' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] text-[#8B5CF6] font-medium">
                            <UserCheck className="w-3 h-3" /> {tr('Manual Override', 'កែប្រែដោយដៃ')}
                          </span>
                        ) : (
                          <span className="text-[#94A3B8]">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[#94A3B8] italic max-w-xs truncate">
                        {stu.notes || '-'}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => setCorrectionTarget(stu)}
                        >
                          {tr('Change Status', 'ផ្លាស់ប្តូរស្ថានភាព')}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* Sessions List Table View */
        <div className="space-y-6">
          <PageHeader
            title={tr('Attendance Sessions', 'វគ្គវត្តមាន')}
            subtitle={tr(
              'Scheduled, active, and finalized lecture sessions organized by subject and date',
              'វគ្គសិក្សាដែលបានកំណត់ សកម្ម និងបានបញ្ចប់ រៀបចំតាមមុខវិជ្ជា និងកាលបរិច្ឆេទ'
            )}
            actions={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowCreateModal(true)}
                leftIcon={<PlusCircle className="w-4 h-4" />}
              >
                {tr('Create Session', 'បង្កើតវគ្គថ្មី')}
              </Button>
            }
          />

          {/* Filter Bar */}
          <div className="flex items-center gap-1 p-1 bg-[#07090D] border border-[#263247] rounded-lg max-w-xs">
            <button
              onClick={() => setFilterStatus('ALL')}
              className={`flex-1 py-1.5 px-3 text-xs rounded-md transition-colors cursor-pointer ${
                filterStatus === 'ALL'
                  ? 'bg-[#1E293B] text-[#F8FAFC] font-semibold border border-[#263247] shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
              }`}
            >
              {tr(`All (${sessions.length})`, `ទាំងអស់ (${sessions.length})`)}
            </button>
            <button
              onClick={() => setFilterStatus('ACTIVE')}
              className={`flex-1 py-1.5 px-3 text-xs rounded-md transition-colors cursor-pointer ${
                filterStatus === 'ACTIVE'
                  ? 'bg-[#1E293B] text-[#00C896] font-semibold border border-[#00C896]/30 shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
              }`}
            >
              {tr('Active', 'សកម្ម')}
            </button>
            <button
              onClick={() => setFilterStatus('CLOSED')}
              className={`flex-1 py-1.5 px-3 text-xs rounded-md transition-colors cursor-pointer ${
                filterStatus === 'CLOSED'
                  ? 'bg-[#1E293B] text-[#94A3B8] font-semibold border border-[#263247] shadow-xs'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] font-medium'
              }`}
            >
              {tr('Closed', 'បានបិទ')}
            </button>
          </div>

          {/* Sessions List */}
          <div className="bg-[#0D1424] rounded-xl border border-[#263247] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#07090D] text-[#94A3B8] font-medium text-[11px] border-b border-[#263247]">
                    <th className="py-2.5 px-4">{tr('Subject', 'មុខវិជ្ជា')}</th>
                    <th className="py-3 px-4">{tr('Topic', 'ប្រធានបទ')}</th>
                    <th className="py-3 px-4">{tr('Date & Time', 'កាលបរិច្ឆេទ និងម៉ោង')}</th>
                    <th className="py-3 px-4">{tr('Status', 'ស្ថានភាព')}</th>
                    <th className="py-3 px-4 text-center">{tr('Attendance Breakdown (Pr / P / E / A)', 'ការបែងចែកវត្តមាន (Pr / P / E / A)')}</th>
                    <th className="py-3 px-4 text-right">{tr('Actions', 'សកម្មភាព')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#263247]">
                  {filteredSessions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#94A3B8]">
                        {tr('No sessions found for this filter.', 'រកមិនឃើញវគ្គសិក្សាសម្រាប់តម្រងនេះទេ។')}
                      </td>
                    </tr>
                  ) : (
                    filteredSessions.map((s) => (
                      <tr key={s.id} className="hover:bg-[#1E293B]/50 transition-colors">
                        <td className="py-3.5 px-4 font-semibold text-[#F8FAFC]">
                          <div className="text-[#3B82F6] font-mono">{s.subjectCode}</div>
                          <div className="text-[11px] font-normal text-[#94A3B8]">{s.subjectName}</div>
                        </td>
                        <td className="py-3.5 px-4 text-[#F8FAFC] max-w-xs truncate">
                          {s.topic}
                        </td>
                        <td className="py-3.5 px-4 text-[#94A3B8] font-mono">
                          <div>{s.sessionDate}</div>
                          <div className="text-[11px] text-[#94A3B8]/70">
                            {s.startTime} - {s.endTime}
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              s.status === 'ACTIVE'
                                ? 'bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30'
                                : 'bg-[#1E293B] text-[#94A3B8] border border-[#263247]'
                            }`}
                          >
                            {s.status === 'ACTIVE' ? tr('ACTIVE', 'សកម្ម') : tr('CLOSED', 'បានបិទ')}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center gap-2 font-mono text-[11px] tabular-nums">
                            <span className="text-[#00C896] font-bold">{s.presentCount} Pr</span>
                            <span className="text-[#263247]">/</span>
                            <span className="text-[#3B82F6]">{s.permissionCount} P</span>
                            <span className="text-[#263247]">/</span>
                            <span className="text-[#F59E0B]">{s.excusedCount} E</span>
                            <span className="text-[#263247]">/</span>
                            <span className="text-rose-400">{s.absentCount} A</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => setProjectorSessionId(s.id)}
                              className="p-1.5 text-[#94A3B8] hover:text-[#00C896] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
                              title={tr('Projector QR & Secret Code', 'QR អេក្រង់បញ្ចាំង និងលេខកូដសម្ងាត់')}
                            >
                              <QrCode className="w-4 h-4" />
                            </button>
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => setSelectedSessionId(s.id)}
                            >
                              {tr('Roster', 'បញ្ជីវត្តមាន')}
                            </Button>
                            <button
                              onClick={() => handleOpenEditSession(s)}
                              className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
                              title={tr('Edit Session Details', 'កែប្រែព័ត៌មានវគ្គ')}
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setSessionToDelete(s)}
                              className="p-1.5 text-[#94A3B8] hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                              title={tr('Delete Session', 'លុបវគ្គសិក្សា')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Create Session Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-[#07090D]/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-[#263247]">
            <div className="px-5 py-4 bg-[#07090D] text-[#F8FAFC] flex items-center justify-between border-b border-[#263247]">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {tr('Create Attendance Session', 'បង្កើតវគ្គវត្តមាន')}
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded-lg hover:bg-[#1E293B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Subject / Course', 'មុខវិជ្ជា / វគ្គសិក្សា')} <span className="text-rose-400">*</span>
                </label>
                <select
                  required
                  value={newSubId}
                  onChange={(e) => {
                    const selectedId = e.target.value;
                    setNewSubId(selectedId);
                    const sub = subjects.find((s) => s.id === selectedId);
                    if (sub) {
                      const slots = parseScheduleSlots(sub.schedule, sub.room, sub.periods);
                      if (slots.length > 0 && slots[0].startTime < slots[0].endTime) {
                        setNewStartTime(slots[0].startTime);
                        setNewEndTime(slots[0].endTime);
                        setNewCheckinOpen(slots[0].startTime);
                        setNewCheckinClose(slots[0].endTime);
                      }
                    }
                  }}
                  className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                >
                  {subjects
                    .filter((s) => s.isActive !== false)
                    .map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.code} · {sub.name} ({sub.room || 'TBA'})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Academic Semester', 'ឆមាសសិក្សា')}
                </label>
                <select
                  value={newSemId}
                  onChange={(e) => setNewSemId(e.target.value)}
                  className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                >
                  {semesters.map((sem) => (
                    <option key={sem.id} value={sem.id}>
                      {sem.name} {sem.isActive ? tr('(Active Term)', '(ឆមាសសកម្ម)') : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Session Date', 'កាលបរិច្ឆេទវគ្គ')} <span className="text-rose-400">*</span>
                </label>
                <input
                  type="date"
                  required
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr('Start Time', 'ម៉ោងចាប់ផ្តើម')}
                  </label>
                  <input
                    type="time"
                    required
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr('End Time', 'ម៉ោងបញ្ចប់')}
                  </label>
                  <input
                    type="time"
                    required
                    value={newEndTime}
                    onChange={(e) => setNewEndTime(e.target.value)}
                    className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Lecture Topic / Title', 'ប្រធានបទ / ចំណងជើងមេរៀន')}
                </label>
                <input
                  type="text"
                  placeholder={tr('e.g. Distributed Database Sharding', 'ឧ. ប្រព័ន្ធទិន្នន័យចែកចាយ')}
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none placeholder-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Token Rotation Interval', 'រយៈពេលបង្វិលកូដ QR')}
                </label>
                <select
                  value={newRotationInterval}
                  onChange={(e) => setNewRotationInterval(Number(e.target.value))}
                  className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                >
                  <option value={30}>{tr('30 Seconds (Strict Security)', '៣០ វិនាទី (សុវត្ថិភាពតឹងរ៉ឹង)')}</option>
                  <option value={45}>{tr('45 Seconds (Standard Recommended)', '៤៥ វិនាទី (ស្តង់ដារណែនាំ)')}</option>
                  <option value={60}>{tr('60 Seconds (Large Auditoriums)', '៦០ វិនាទី (សាលធំ)')}</option>
                </select>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#263247]">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowCreateModal(false)}
                >
                  {tr('Cancel', 'បោះបង់')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isCreating}
                  leftIcon={<PlusCircle className="w-4 h-4" />}
                >
                  {tr('Create & Launch Projector', 'បង្កើត និងបើកអេក្រង់បញ្ចាំង')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Projector View Modal */}
      {projectorSessionId && (
        <ProjectorQrModal
          sessionId={projectorSessionId}
          onClose={() => setProjectorSessionId(null)}
          onSessionUpdated={fetchSessions}
        />
      )}

      {/* Manual Status Override Modal */}
      {correctionTarget && selectedSessionId && (
        <ManualCorrectionModal
          sessionId={selectedSessionId}
          studentId={correctionTarget.studentId}
          studentName={correctionTarget.name}
          studentCode={correctionTarget.studentCode}
          currentStatus={correctionTarget.status}
          onClose={() => setCorrectionTarget(null)}
          onSuccess={() => {
            fetchSessionDetail(selectedSessionId);
            fetchSessions();
          }}
        />
      )}

      {/* Edit Session Modal */}
      {editingSession && (
        <div className="fixed inset-0 z-50 bg-[#07090D]/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-[#263247]">
            <div className="px-5 py-4 bg-[#07090D] text-[#F8FAFC] flex items-center justify-between border-b border-[#263247]">
              <div>
                <h3 className="text-sm font-bold text-[#F8FAFC]">
                  {tr('Edit Attendance Session', 'កែប្រែវគ្គវត្តមាន')}
                </h3>
                <p className="text-[11px] text-[#94A3B8]">
                  {editingSession.subjectCode} · {editingSession.sessionDate}
                </p>
              </div>
              <button
                onClick={() => setEditingSession(null)}
                className="text-[#94A3B8] hover:text-[#F8FAFC] p-1 rounded-lg hover:bg-[#1E293B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditSession} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr('Topic / Title *', 'ប្រធានបទ / ចំណងជើង *')}
                </label>
                <input
                  type="text"
                  required
                  value={editTopic}
                  onChange={(e) => setEditTopic(e.target.value)}
                  placeholder={tr('e.g. Distributed Database Systems', 'ឧ. ប្រព័ន្ធទិន្នន័យចែកចាយ')}
                  className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr('Lecture Number', 'លេខមេរៀន')}
                  </label>
                  <input
                    type="text"
                    value={editLectureNumber}
                    onChange={(e) => setEditLectureNumber(e.target.value)}
                    placeholder={tr('e.g. 5', 'ឧ. ៥')}
                    className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr('Room / Lab', 'បន្ទប់ / មន្ទីរពិសោធន៍')}
                  </label>
                  <input
                    type="text"
                    value={editRoom}
                    onChange={(e) => setEditRoom(e.target.value)}
                    placeholder={tr('e.g. Lab 402', 'ឧ. Lab 402')}
                    className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr('Check-in Open Time', 'ម៉ោងបើកចុះវត្តមាន')}
                  </label>
                  <input
                    type="time"
                    value={editCheckinOpen}
                    onChange={(e) => setEditCheckinOpen(e.target.value)}
                    className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr('Check-in Close Time', 'ម៉ោងបិទចុះវត្តមាន')}
                  </label>
                  <input
                    type="time"
                    value={editCheckinClose}
                    onChange={(e) => setEditCheckinClose(e.target.value)}
                    className="w-full text-xs p-2.5 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] focus:border-[#3B82F6] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#263247]">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditingSession(null)}
                >
                  {tr('Cancel', 'បោះបង់')}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  isLoading={isUpdatingSession}
                  leftIcon={<Check className="w-4 h-4" />}
                >
                  {tr('Save Changes', 'រក្សាទុកការផ្លាស់ប្តូរ')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Session Confirmation Dialog */}
      <ConfirmDialog
        isOpen={!!sessionToDelete}
        title={tr('Delete Attendance Session?', 'លុបវគ្គវត្តមានមែនទេ?')}
        message={tr(
          `Are you sure you want to permanently delete the session "${sessionToDelete?.topic || 'Class Session'}" scheduled for ${sessionToDelete?.sessionDate || ''}?`,
          `តើអ្នកប្រាកដជាចង់លុបវគ្គសិក្សា "${sessionToDelete?.topic || 'វគ្គសិក្សា'}" ដែលបានកំណត់សម្រាប់ថ្ងៃទី ${sessionToDelete?.sessionDate || ''} ជាអចិន្ត្រៃយ៍មែនទេ?`
        )}
        consequence={tr(
          'All student attendance records, check-in timestamps, and QR codes associated with this session will also be removed.',
          'កំណត់ត្រាវត្តមាននិស្សិតទាំងអស់ ម៉ោងចុះវត្តមាន និងកូដ QR ដែលពាក់ព័ន្ធនឹងវគ្គនេះក៏នឹងត្រូវលុបផងដែរ។'
        )}
        confirmLabel={tr('Delete Session', 'លុបវគ្គសិក្សា')}
        cancelLabel={tr('Cancel', 'បោះបង់')}
        variant="danger"
        isLoading={isDeletingSession}
        onConfirm={handleConfirmDeleteSession}
        onCancel={() => setSessionToDelete(null)}
      />
    </div>
  );
};
