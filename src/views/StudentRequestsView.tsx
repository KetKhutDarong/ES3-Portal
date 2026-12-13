import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  api,
  LeaveRequestItem,
  LeaveRequestSummary,
  SessionItem,
} from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import { getLocalDateStr } from '../utils/schedule.js';
import {
  ClipboardCheck,
  Plus,
  RefreshCw,
  FileText,
  Image as ImageIcon,
  Calendar,
  BookOpen,
  Clock,
  CheckCircle2,
  XCircle,
  Hourglass,
  Trash2,
  X,
  Upload,
  Eye,
  MessageSquare,
} from 'lucide-react';
import {
  Button,
  PageHeader,
  StatCard,
  LoadingSkeleton,
  EmptyState,
  ConfirmDialog,
} from '../components/common/index.js';

interface SubjectOption {
  id: string;
  code: string;
  name: string;
  schedule?: string;
  room?: string;
  isActive?: boolean;
}

function compressProofImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file.'));
    reader.onload = () => {
      const rawDataUrl = reader.result as string;
      const img = new Image();
      img.onerror = () => {
        if (file.size <= 1_000_000 && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(rawDataUrl)) {
          resolve(rawDataUrl);
        } else {
          reject(new Error('Unsupported or unreadable image format. Please choose a JPG, PNG, or WebP image.'));
        }
      };
      img.onload = () => {
        const maxDim = 1024;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, width);
        canvas.height = Math.max(1, height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export const StudentRequestsView: React.FC = () => {
  const { showToast, language, tr } = useAuth();
  const [requests, setRequests] = useState<LeaveRequestItem[]>([]);
  const [summary, setSummary] = useState<LeaveRequestSummary>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');

  // Form modal / panel state
  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [requestType, setRequestType] = useState<'PERMISSION' | 'EXCUSED'>('PERMISSION');
  const [subjectId, setSubjectId] = useState<string>('');
  const [targetDate, setTargetDate] = useState<string>(getLocalDateStr());
  const [sessionId, setSessionId] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Proof viewer & withdraw dialog
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<LeaveRequestItem | null>(null);
  const [isWithdrawing, setIsWithdrawing] = useState<boolean>(false);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [reqRes, subRes, sessRes] = await Promise.all([
        api.getLeaveRequests(),
        api.getSubjects({ status: 'active' }),
        api.getSessions(),
      ]);

      if (reqRes.success) {
        setRequests(reqRes.requests || []);
        setSummary(
          reqRes.summary || {
            total: 0,
            pending: 0,
            approved: 0,
            rejected: 0,
          }
        );
      }

      if (subRes.success) {
        const list = subRes.subjects || [];
        setSubjects(list);
        if (!subjectId && list.length > 0) {
          setSubjectId(list[0].id);
        }
      }

      if (sessRes.success) {
        setSessions(sessRes.sessions || []);
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to load leave requests.', 'បរាជ័យក្នុងការផ្ទុកសំណើសុំច្បាប់។'),
        'error'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const matchingSessions = useMemo(() => {
    if (!subjectId || !targetDate) return [];
    return sessions.filter(
      (s) => s.subjectId === subjectId && s.sessionDate === targetDate
    );
  }, [sessions, subjectId, targetDate]);

  useEffect(() => {
    setSessionId('');
  }, [subjectId, targetDate]);

  const filteredRequests = useMemo(() => {
    if (statusFilter === 'ALL') return requests;
    return requests.filter((r) => r.status === statusFilter);
  }, [requests, statusFilter]);

  const handleAttachmentPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/') && !/\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name)) {
      showToast(
        tr('Please select an image file (JPG, PNG, or WebP).', 'សូមជ្រើសរើសឯកសាររូបភាព (JPG, PNG ឬ WebP)។'),
        'error'
      );
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      showToast(
        tr('Image file must be under 15MB.', 'ទំហំឯកសាររូបភាពត្រូវតែតូចជាង ១៥ មេកាបៃ។'),
        'error'
      );
      return;
    }

    try {
      const compressed = await compressProofImage(file);
      setAttachmentUrl(compressed);
      setAttachmentName(file.name);
    } catch (err: any) {
      showToast(err.message || tr('Could not process image attachment.', 'មិនអាចដំណើរការរូបភាពភ្ជាប់បានទេ។'), 'error');
    }
  };

  const resetForm = () => {
    setRequestType('PERMISSION');
    if (subjects.length > 0 && !subjectId) {
      setSubjectId(subjects[0].id);
    }
    setTargetDate(getLocalDateStr());
    setSessionId('');
    setReason('');
    setAttachmentUrl(null);
    setAttachmentName('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectId) {
      showToast(tr('Please select a subject.', 'សូមជ្រើសរើសមុខវិជ្ជា។'), 'error');
      return;
    }
    if (!targetDate) {
      showToast(tr('Please select the class date.', 'សូមជ្រើសរើសកាលបរិច្ឆេទសិក្សា។'), 'error');
      return;
    }
    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      showToast(
        tr('Please enter a clear reason (at least 5 characters).', 'សូមបញ្ចូលមូលហេតុឱ្យបានច្បាស់លាស់ (យ៉ាងតិច ៥ តួអក្សរ)។'),
        'error'
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await api.createLeaveRequest({
        subjectId,
        sessionId: sessionId || null,
        requestType,
        targetDate,
        reason: trimmedReason,
        attachmentUrl,
      });

      if (res.success) {
        showToast(
          tr(
            'Your request has been submitted to the Class Monitor.',
            'សំណើរបស់អ្នកត្រូវបានបញ្ជូនទៅប្រធានថ្នាក់ដោយជោគជ័យ។'
          ),
          'success'
        );
        resetForm();
        setShowCreateForm(false);
        await loadData();
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to submit request.', 'បរាជ័យក្នុងការបញ្ជូនសំណើ។'),
        'error'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    if (!withdrawTarget) return;
    try {
      setIsWithdrawing(true);
      const res = await api.deleteLeaveRequest(withdrawTarget.id);
      if (res.success) {
        showToast(tr('Request withdrawn.', 'បានដកសំណើវិញដោយជោគជ័យ។'), 'success');
        setWithdrawTarget(null);
        await loadData();
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to withdraw request.', 'បរាជ័យក្នុងការដកសំណើ។'),
        'error'
      );
    } finally {
      setIsWithdrawing(false);
    }
  };

  const getStatusBadge = (status: LeaveRequestItem['status']) => {
    if (status === 'APPROVED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
          <CheckCircle2 className="w-3 h-3" />
          {tr('APPROVED', 'បានអនុម័ត')}
        </span>
      );
    }
    if (status === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
          <XCircle className="w-3 h-3" />
          {tr('REJECTED', 'បានបដិសេធ')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
        <Hourglass className="w-3 h-3" />
        {tr('PENDING', 'រង់ចាំពិនិត្យ')}
      </span>
    );
  };

  const getTypeBadge = (type: LeaveRequestItem['requestType']) => {
    if (type === 'EXCUSED') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30">
          E · {tr('Excused', 'លើកលែង')}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#3B82F6]/15 text-[#60A5FA] border border-[#3B82F6]/30">
        P · {tr('Permission', 'សុំច្បាប់')}
      </span>
    );
  };

  if (isLoading && requests.length === 0) {
    return (
      <div className="space-y-6">
        <LoadingSkeleton variant="kpi" />
        <LoadingSkeleton variant="table" rows={4} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Permission & Excuse Requests', 'សំណើសុំច្បាប់ និងលើកលែង')}
        subtitle={tr(
          'Submit prior leave permissions (P) or documented medical excuses (E) with optional photo proof.',
          'ដាក់សំណើសុំច្បាប់ជាមុន (P) ឬលិខិតលើកលែងវេជ្ជសាស្ត្រ (E) ដោយភ្ជាប់រូបភាពបញ្ជាក់បន្ថែម។'
        )}
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={loadData}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            >
              {tr('Refresh', 'ផ្ទុកឡើងវិញ')}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setShowCreateForm((v) => !v)}
              leftIcon={showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            >
              {showCreateForm
                ? tr('Close Form', 'បិទទម្រង់')
                : tr('New Request', 'ស្នើសុំច្បាប់ថ្មី')}
            </Button>
          </div>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          title={tr('Total Requests', 'សំណើសរុប')}
          value={summary.total}
          subtitle={tr('Submitted this term', 'បានដាក់ក្នុងឆមាសនេះ')}
          icon={<ClipboardCheck className="w-4 h-4" />}
          accentColor="primary"
        />
        <StatCard
          title={tr('Pending Review', 'រង់ចាំពិនិត្យ')}
          value={summary.pending}
          subtitle={tr('Awaiting Class Monitor', 'រង់ចាំប្រធានថ្នាក់អនុម័ត')}
          icon={<Hourglass className="w-4 h-4" />}
          accentColor="warning"
        />
        <StatCard
          title={tr('Approved', 'បានអនុម័ត')}
          value={summary.approved}
          subtitle={tr('Applied as P / E', 'បានកត់ត្រាជា P / E')}
          icon={<CheckCircle2 className="w-4 h-4" />}
          accentColor="success"
        />
        <StatCard
          title={tr('Rejected', 'បានបដិសេធ')}
          value={summary.rejected}
          subtitle={tr('Not approved', 'មិនត្រូវបានអនុម័ត')}
          icon={<XCircle className="w-4 h-4" />}
          accentColor="danger"
        />
      </div>

      {/* Create Request Form */}
      {showCreateForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#0D1424] rounded-xl border border-[#3B82F6]/40 p-4 sm:p-6 shadow-xs space-y-5"
        >
          <div className="flex items-center justify-between border-b border-[#263247] pb-3">
            <div>
              <h2 className="text-sm font-bold text-[#F8FAFC]">
                {tr('Submit Permission or Excuse Request', 'ដាក់សំណើសុំច្បាប់ ឬលិខិតលើកលែង')}
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {tr(
                  'Once approved by your Class Monitor, matching sessions on that date will automatically record P or E.',
                  'នៅពេលប្រធានថ្នាក់អនុម័ត វគ្គសិក្សានៅថ្ងៃនោះនឹងកត់ត្រា P ឬ E ដោយស្វ័យប្រវត្តិ។'
                )}
              </p>
            </div>
          </div>

          {/* Request Type Toggle */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#94A3B8]">
              {tr('Request Category', 'ប្រភេទសំណើ')}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRequestType('PERMISSION')}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  requestType === 'PERMISSION'
                    ? 'bg-[#3B82F6]/15 border-[#3B82F6] text-[#F8FAFC]'
                    : 'bg-[#07090D] border-[#263247] text-[#94A3B8] hover:border-[#3B82F6]/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#60A5FA]">
                    P · {tr('Permission Leave', 'សុំច្បាប់ (P)')}
                  </span>
                  {requestType === 'PERMISSION' && (
                    <CheckCircle2 className="w-4 h-4 text-[#3B82F6]" />
                  )}
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-1">
                  {tr(
                    'Prior notification for planned personal, family, or academic obligations.',
                    'ការជូនដំណឹងជាមុនសម្រាប់ធុរៈផ្ទាល់ខ្លួន គ្រួសារ ឬភារកិច្ចសិក្សា។'
                  )}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRequestType('EXCUSED')}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  requestType === 'EXCUSED'
                    ? 'bg-[#F59E0B]/15 border-[#F59E0B] text-[#F8FAFC]'
                    : 'bg-[#07090D] border-[#263247] text-[#94A3B8] hover:border-[#F59E0B]/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#F59E0B]">
                    E · {tr('Medical / Documented Excuse', 'លិខិតពេទ្យ / លើកលែង (E)')}
                  </span>
                  {requestType === 'EXCUSED' && (
                    <CheckCircle2 className="w-4 h-4 text-[#F59E0B]" />
                  )}
                </div>
                <p className="text-[11px] text-[#94A3B8] mt-1">
                  {tr(
                    'Illness, hospital visit, or documented emergency with supporting photo.',
                    'ជំងឺ ការទៅមន្ទីរពេទ្យ ឬករណីបន្ទាន់ដែលមានរូបភាពឯកសារបញ្ជាក់។'
                  )}
                </p>
              </button>
            </div>
          </div>

          {/* Subject, Date & Optional Session */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#94A3B8]">
                {tr('Subject', 'មុខវិជ្ជា')} *
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
              >
                {subjects.length === 0 ? (
                  <option value="">{tr('No active subjects found', 'មិនមានមុខវិជ្ជាសកម្មទេ')}</option>
                ) : (
                  subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.code} — {sub.name}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#94A3B8]">
                {tr('Class Date', 'កាលបរិច្ឆេទសិក្សា')} *
              </label>
              <input
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] font-mono focus:outline-none focus:border-[#3B82F6]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#94A3B8]">
                {tr('Specific Session (Optional)', 'វគ្គសិក្សាជាក់លាក់ (ស្រេចចិត្ត)')}
              </label>
              <select
                value={sessionId}
                onChange={(e) => setSessionId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
              >
                <option value="">
                  {matchingSessions.length > 0
                    ? tr(
                        `All sessions on ${targetDate} (${matchingSessions.length})`,
                        `គ្រប់វគ្គនៅថ្ងៃ ${targetDate} (${matchingSessions.length})`
                      )
                    : tr('Apply to all sessions on this date', 'អនុវត្តសម្រាប់គ្រប់វគ្គនៅថ្ងៃនេះ')}
                </option>
                {matchingSessions.map((sess) => (
                  <option key={sess.id} value={sess.id}>
                    {sess.startTime}–{sess.endTime} · {sess.topic}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Reason */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-[#94A3B8]">
                {tr('Reason / Explanation', 'មូលហេតុ និងការពន្យល់')} *
              </label>
              <span className="text-[11px] font-mono text-[#94A3B8] tabular-nums">
                {reason.trim().length}/600
              </span>
            </div>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 600))}
              rows={3}
              required
              placeholder={tr(
                'Briefly explain why you cannot attend class (e.g., medical appointment, family emergency, official duty)...',
                'សូមពន្យល់ដោយសង្ខេបអំពីមូលហេតុដែលមិនអាចចូលរៀនបាន (ឧ. ណាត់ជួបពេទ្យ ធុរៈគ្រួសារ)...'
              )}
              className="w-full px-3 py-2.5 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6] resize-y"
            />
          </div>

          {/* Optional Proof Photo */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-[#94A3B8]">
              {tr('Supporting Proof Image (Optional)', 'រូបភាពឯកសារបញ្ជាក់ (ស្រេចចិត្ត)')}
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleAttachmentPick}
              className="hidden"
            />
            {attachmentUrl ? (
              <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#07090D] border border-[#263247]">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={attachmentUrl}
                    alt={tr('Proof attachment preview', 'រូបភាពបញ្ជាក់')}
                    className="w-14 h-14 rounded-lg object-cover border border-[#263247] shrink-0 cursor-pointer"
                    onClick={() =>
                      setPreviewImage({
                        url: attachmentUrl,
                        title: attachmentName || tr('Attachment Preview', 'មើលរូបភាពភ្ជាប់'),
                      })
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#F8FAFC] truncate">
                      {attachmentName || tr('Proof photo attached', 'បានភ្ជាប់រូបភាពបញ្ជាក់')}
                    </p>
                    <p className="text-[11px] text-[#00C896] mt-0.5">
                      {tr('Ready to upload with request', 'រួចរាល់សម្រាប់បញ្ជូនជាមួយសំណើ')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() =>
                      setPreviewImage({
                        url: attachmentUrl,
                        title: attachmentName || tr('Attachment Preview', 'មើលរូបភាពភ្ជាប់'),
                      })
                    }
                    leftIcon={<Eye className="w-3.5 h-3.5" />}
                  >
                    {tr('View', 'មើល')}
                  </Button>
                  <Button
                    type="button"
                    variant="danger"
                    size="xs"
                    onClick={() => {
                      setAttachmentUrl(null);
                      setAttachmentName('');
                    }}
                    leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  >
                    {tr('Remove', 'លុប')}
                  </Button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-4 px-4 rounded-lg border border-dashed border-[#263247] hover:border-[#3B82F6]/60 bg-[#07090D]/60 hover:bg-[#1E293B]/30 transition-colors flex items-center justify-center gap-2 text-xs text-[#94A3B8] cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[#3B82F6]" />
                <span>
                  {tr(
                    'Upload medical certificate, permission letter, or screenshot (JPG, PNG, WebP)',
                    'បញ្ជូនលិខិតពេទ្យ លិខិតសុំច្បាប់ ឬរូបភាពបញ្ជាក់ (JPG, PNG, WebP)'
                  )}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-[#263247]">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                resetForm();
                setShowCreateForm(false);
              }}
            >
              {tr('Cancel', 'បោះបង់')}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              leftIcon={<ClipboardCheck className="w-4 h-4" />}
            >
              {tr('Submit Request', 'បញ្ជូនសំណើ')}
            </Button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-[#0D1424] p-1 rounded-lg border border-[#263247]">
          {(
            [
              { id: 'ALL', label: tr(`All (${summary.total})`, `ទាំងអស់ (${summary.total})`) },
              { id: 'PENDING', label: tr(`Pending (${summary.pending})`, `រង់ចាំ (${summary.pending})`) },
              { id: 'APPROVED', label: tr(`Approved (${summary.approved})`, `បានអនុម័ត (${summary.approved})`) },
              { id: 'REJECTED', label: tr(`Rejected (${summary.rejected})`, `បានបដិសេធ (${summary.rejected})`) },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#1E293B] text-[#F8FAFC] border border-[#3B82F6]/40'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Requests List */}
      {filteredRequests.length === 0 ? (
        <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-8">
          <EmptyState
            icon={<ClipboardCheck className="w-8 h-8 text-[#3B82F6]" />}
            title={tr('No requests found', 'មិនមានសំណើសុំច្បាប់ទេ')}
            message={tr(
              'Need to miss a scheduled lecture? Submit a Permission (P) or Excuse (E) request for your Class Monitor to review.',
              'ត្រូវការអវត្តមានម៉ោងសិក្សា? ដាក់សំណើសុំច្បាប់ (P) ឬលើកលែង (E) ដើម្បីឱ្យប្រធានថ្នាក់ពិនិត្យ។'
            )}
            action={
              !showCreateForm ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setShowCreateForm(true)}
                  leftIcon={<Plus className="w-4 h-4" />}
                >
                  {tr('New Request', 'ស្នើសុំច្បាប់ថ្មី')}
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((req) => (
            <div
              key={req.id}
              className="bg-[#0D1424] rounded-xl border border-[#263247] p-4 sm:p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {getTypeBadge(req.requestType)}
                    {getStatusBadge(req.status)}
                    <span className="text-xs font-mono font-bold text-[#3B82F6]">
                      {req.subjectCode}
                    </span>
                    <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                      {req.subjectName}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8]">
                    <span className="inline-flex items-center gap-1 font-mono text-[#F8FAFC]">
                      <Calendar className="w-3.5 h-3.5 text-[#3B82F6]" />
                      {req.targetDate}
                    </span>
                    {req.sessionTopic && (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#8B5CF6]" />
                        {req.sessionStartTime}–{req.sessionEndTime} · {req.sessionTopic}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 font-mono">
                      <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                      {tr('Submitted:', 'បានដាក់៖')}{' '}
                      {new Date(req.createdAt).toLocaleDateString(
                        language === 'km' ? 'km-KH' : 'en-US',
                        { month: 'short', day: 'numeric', year: 'numeric' }
                      )}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {req.attachmentUrl && (
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() =>
                        setPreviewImage({
                          url: req.attachmentUrl!,
                          title: `${req.subjectCode} · ${req.targetDate}`,
                        })
                      }
                      leftIcon={<ImageIcon className="w-3.5 h-3.5" />}
                    >
                      {tr('View Proof', 'មើលរូបភាព')}
                    </Button>
                  )}
                  {req.status === 'PENDING' && (
                    <Button
                      variant="danger"
                      size="xs"
                      onClick={() => setWithdrawTarget(req)}
                      leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                    >
                      {tr('Withdraw', 'ដកសំណើ')}
                    </Button>
                  )}
                </div>
              </div>

              {/* Reason */}
              <div className="p-3 rounded-lg bg-[#07090D]/70 border border-[#263247]/80 text-xs text-[#F8FAFC] leading-relaxed flex items-start gap-2">
                <FileText className="w-3.5 h-3.5 text-[#94A3B8] shrink-0 mt-0.5" />
                <p className="whitespace-pre-wrap break-words">{req.reason}</p>
              </div>

              {/* Monitor Review Note */}
              {(req.reviewNote || req.reviewedAt) && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                    req.status === 'APPROVED'
                      ? 'bg-[#00C896]/10 border-[#00C896]/25 text-[#F8FAFC]'
                      : 'bg-rose-500/10 border-rose-500/25 text-[#F8FAFC]'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#94A3B8]" />
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[11px] text-[#94A3B8]">
                      {tr('Reviewed by', 'ពិនិត្យដោយ')}{' '}
                      <strong className="text-[#F8FAFC]">{req.reviewerName || tr('Class Monitor', 'ប្រធានថ្នាក់')}</strong>
                      {req.reviewedAt && (
                        <span className="font-mono ml-1.5">
                          · {new Date(req.reviewedAt).toLocaleString()}
                        </span>
                      )}
                    </div>
                    {req.reviewNote && <p className="text-xs text-[#F8FAFC]">{req.reviewNote}</p>}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Image Preview Modal */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 bg-[#07090D]/90 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setPreviewImage(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="max-w-3xl w-full bg-[#0D1424] border border-[#263247] rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-[#263247] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F8FAFC] truncate">
                {previewImage.title}
              </span>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg hover:bg-[#1E293B] cursor-pointer"
                aria-label={tr('Close preview', 'បិទ')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#07090D] flex items-center justify-center max-h-[75vh] overflow-auto">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-w-full max-h-[68vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Withdraw Confirmation */}
      <ConfirmDialog
        isOpen={!!withdrawTarget}
        title={tr('Withdraw Leave Request', 'ដកសំណើសុំច្បាប់វិញ')}
        message={
          withdrawTarget
            ? tr(
                `Withdraw your pending ${withdrawTarget.requestType} request for ${withdrawTarget.subjectCode} on ${withdrawTarget.targetDate}?`,
                `តើអ្នកចង់ដកសំណើ ${withdrawTarget.requestType} សម្រាប់មុខវិជ្ជា ${withdrawTarget.subjectCode} នៅថ្ងៃ ${withdrawTarget.targetDate} វិញមែនទេ?`
              )
            : ''
        }
        confirmLabel={tr('Withdraw Request', 'ដកសំណើ')}
        variant="danger"
        isLoading={isWithdrawing}
        onConfirm={handleWithdraw}
        onCancel={() => setWithdrawTarget(null)}
      />
    </div>
  );
};
