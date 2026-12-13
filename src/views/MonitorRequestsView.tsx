import React, { useState, useEffect, useMemo } from 'react';
import {
  api,
  LeaveRequestItem,
  LeaveRequestSummary,
} from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  ClipboardCheck,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Hourglass,
  Calendar,
  Clock,
  FileText,
  Image as ImageIcon,
  Search,
  MessageSquare,
  X,
  Check,
} from 'lucide-react';
import {
  Button,
  PageHeader,
  StatCard,
  LoadingSkeleton,
  EmptyState,
} from '../components/common/index.js';

interface SubjectOption {
  id: string;
  code: string;
  name: string;
}

export const MonitorRequestsView: React.FC = () => {
  const { showToast, language, tr } = useAuth();
  const [requests, setRequests] = useState<LeaveRequestItem[]>([]);
  const [summary, setSummary] = useState<LeaveRequestSummary>({
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  });
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PERMISSION' | 'EXCUSED'>('ALL');
  const [subjectFilter, setSubjectFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Proof preview & Review modal
  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [reviewModal, setReviewModal] = useState<{
    request: LeaveRequestItem;
    decision: 'APPROVED' | 'REJECTED';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState<string>('');
  const [isReviewing, setIsReviewing] = useState<boolean>(false);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [reqRes, subRes] = await Promise.all([
        api.getLeaveRequests(),
        api.getSubjects(),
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
        setSubjects(subRes.subjects || []);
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

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && r.requestType !== typeFilter) return false;
      if (subjectFilter && r.subjectId !== subjectFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = [
          r.studentName,
          r.studentNameKhmer || '',
          r.studentCode,
          r.subjectCode,
          r.subjectName,
          r.reason,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [requests, statusFilter, typeFilter, subjectFilter, searchQuery]);

  const openReviewModal = (request: LeaveRequestItem, decision: 'APPROVED' | 'REJECTED') => {
    setReviewModal({ request, decision });
    setReviewNote('');
  };

  const handleConfirmReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal) return;

    try {
      setIsReviewing(true);
      const res = await api.reviewLeaveRequest(reviewModal.request.id, {
        decision: reviewModal.decision,
        reviewNote: reviewNote.trim(),
      });

      if (res.success) {
        showToast(
          res.message ||
            (reviewModal.decision === 'APPROVED'
              ? tr('Request approved.', 'បានអនុម័តសំណើដោយជោគជ័យ។')
              : tr('Request rejected.', 'បានបដិសេធសំណើ។')),
          'success'
        );
        setReviewModal(null);
        setReviewNote('');
        await loadData();
      }
    } catch (err: any) {
      showToast(
        err.message || tr('Failed to submit review.', 'បរាជ័យក្នុងការពិនិត្យសំណើ។'),
        'error'
      );
    } finally {
      setIsReviewing(false);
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
        <LoadingSkeleton variant="table" rows={5} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={tr('Student Leave & Excuse Requests', 'សំណើសុំច្បាប់ និងលើកលែងរបស់និស្សិត')}
        subtitle={tr(
          'Review student permission (P) and medical excuse (E) requests. Approvals sync directly to attendance rosters and audit logs.',
          'ពិនិត្យសំណើសុំច្បាប់ (P) និងលិខិតលើកលែង (E)។ ការអនុម័តនឹងធ្វើបច្ចុប្បន្នភាពវត្តមាន និងកំណត់ត្រាសវនកម្មដោយស្វ័យប្រវត្តិ។'
        )}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            {tr('Refresh', 'ផ្ទុកឡើងវិញ')}
          </Button>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <StatCard
          title={tr('Pending Review', 'រង់ចាំពិនិត្យ')}
          value={summary.pending}
          subtitle={tr('Requires Monitor decision', 'ត្រូវការការសម្រេចពីប្រធានថ្នាក់')}
          icon={<Hourglass className="w-4 h-4" />}
          accentColor={summary.pending > 0 ? 'warning' : 'primary'}
        />
        <StatCard
          title={tr('Approved', 'បានអនុម័ត')}
          value={summary.approved}
          subtitle={tr('Marked as P / E', 'បានកត់ត្រាជា P / E')}
          icon={<CheckCircle2 className="w-4 h-4" />}
          accentColor="success"
        />
        <StatCard
          title={tr('Rejected', 'បានបដិសេធ')}
          value={summary.rejected}
          subtitle={tr('Declined requests', 'សំណើដែលបានបដិសេធ')}
          icon={<XCircle className="w-4 h-4" />}
          accentColor="danger"
        />
        <StatCard
          title={tr('Total Requests', 'សំណើសរុប')}
          value={summary.total}
          subtitle={tr('All submitted requests', 'សំណើទាំងអស់')}
          icon={<ClipboardCheck className="w-4 h-4" />}
          accentColor="secondary"
        />
      </div>

      {/* Filters Bar */}
      <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'PENDING', label: tr(`Pending (${summary.pending})`, `រង់ចាំ (${summary.pending})`) },
              { id: 'ALL', label: tr(`All (${summary.total})`, `ទាំងអស់ (${summary.total})`) },
              { id: 'APPROVED', label: tr(`Approved (${summary.approved})`, `បានអនុម័ត (${summary.approved})`) },
              { id: 'REJECTED', label: tr(`Rejected (${summary.rejected})`, `បានបដិសេធ (${summary.rejected})`) },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-[#1E293B] text-[#F8FAFC] border border-[#3B82F6]/40'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B]/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            aria-label={tr('Filter by type', 'តម្រងតាមប្រភេទ')}
            className="px-2.5 py-1.5 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="ALL">{tr('All Types (P & E)', 'គ្រប់ប្រភេទ (P & E)')}</option>
            <option value="PERMISSION">P · {tr('Permission', 'សុំច្បាប់')}</option>
            <option value="EXCUSED">E · {tr('Excused', 'លើកលែង')}</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label={tr('Filter by subject', 'តម្រងតាមមុខវិជ្ជា')}
            className="px-2.5 py-1.5 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] max-w-[200px] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="">{tr('All Subjects', 'គ្រប់មុខវិជ្ជា')}</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.code} — {sub.name}
              </option>
            ))}
          </select>

          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Search student, ID, reason...', 'ស្វែងរកនិស្សិត លេខសម្គាល់ មូលហេតុ...')}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>
      </div>

      {/* Queue List */}
      {filteredRequests.length === 0 ? (
        <div className="bg-[#0D1424] rounded-xl border border-[#263247] p-8">
          <EmptyState
            icon={<ClipboardCheck className="w-8 h-8 text-[#3B82F6]" />}
            title={
              statusFilter === 'PENDING'
                ? tr('No pending requests in queue', 'មិនមានសំណើរង់ចាំពិនិត្យទេ')
                : tr('No matching requests', 'មិនមានសំណើត្រូវនឹងការស្វែងរកទេ')
            }
            message={tr(
              'Student Permission (P) and Excuse (E) submissions will appear here for approval.',
              'សំណើសុំច្បាប់ (P) និងលើកលែង (E) របស់និស្សិតនឹងបង្ហាញនៅទីនេះដើម្បីអនុម័ត។'
            )}
          />
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredRequests.map((req) => (
            <div
              key={req.id}
              className={`bg-[#0D1424] rounded-xl border p-4 sm:p-5 shadow-xs space-y-3 ${
                req.status === 'PENDING' ? 'border-[#F59E0B]/35' : 'border-[#263247]'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                {/* Student + Subject Header */}
                <div className="flex items-start gap-3 min-w-0">
                  {req.studentProfilePicture ? (
                    <img
                      src={req.studentProfilePicture}
                      alt={req.studentName}
                      className="w-10 h-10 rounded-full object-cover border border-[#3B82F6]/50 shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-[#1E293B] border border-[#263247] text-[#3B82F6] flex items-center justify-center font-bold text-sm shrink-0">
                      {(req.studentName[0] || 'S').toUpperCase()}
                    </div>
                  )}

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xs sm:text-sm font-bold text-[#F8FAFC]">
                        {language === 'km' && req.studentNameKhmer
                          ? `${req.studentNameKhmer} (${req.studentName})`
                          : req.studentName}
                      </h3>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-[#1E293B] text-[#3B82F6] border border-[#263247]">
                        {req.studentCode}
                      </span>
                      {getTypeBadge(req.requestType)}
                      {getStatusBadge(req.status)}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8]">
                      <span className="font-mono font-semibold text-[#3B82F6]">
                        {req.subjectCode}
                      </span>
                      <span className="text-[#F8FAFC] font-medium">{req.subjectName}</span>
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Calendar className="w-3.5 h-3.5 text-[#3B82F6]" />
                        {req.targetDate}
                      </span>
                      {req.sessionTopic && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-[#8B5CF6]" />
                          {req.sessionStartTime}–{req.sessionEndTime} · {req.sessionTopic}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {req.attachmentUrl && (
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() =>
                        setPreviewImage({
                          url: req.attachmentUrl!,
                          title: `${req.studentName} (${req.studentCode}) · ${req.subjectCode} · ${req.targetDate}`,
                        })
                      }
                      leftIcon={<ImageIcon className="w-3.5 h-3.5" />}
                    >
                      {tr('View Proof', 'មើលរូបភាព')}
                    </Button>
                  )}

                  {req.status === 'PENDING' && (
                    <>
                      <Button
                        variant="accent"
                        size="xs"
                        onClick={() => openReviewModal(req, 'APPROVED')}
                        leftIcon={<Check className="w-3.5 h-3.5" />}
                      >
                        {tr('Approve', 'អនុម័ត')}
                      </Button>
                      <Button
                        variant="danger"
                        size="xs"
                        onClick={() => openReviewModal(req, 'REJECTED')}
                        leftIcon={<X className="w-3.5 h-3.5" />}
                      >
                        {tr('Reject', 'បដិសេធ')}
                      </Button>
                    </>
                  )}
                </div>
              </div>

              {/* Reason Box */}
              <div className="p-3 rounded-lg bg-[#07090D]/70 border border-[#263247]/80 text-xs text-[#F8FAFC] leading-relaxed flex items-start gap-2">
                <FileText className="w-3.5 h-3.5 text-[#94A3B8] shrink-0 mt-0.5" />
                <p className="whitespace-pre-wrap break-words flex-1">{req.reason}</p>
                {req.attachmentUrl && (
                  <img
                    src={req.attachmentUrl}
                    alt={tr('Proof thumbnail', 'រូបភាពភ្ជាប់')}
                    onClick={() =>
                      setPreviewImage({
                        url: req.attachmentUrl!,
                        title: `${req.studentName} (${req.studentCode}) · ${req.subjectCode} · ${req.targetDate}`,
                      })
                    }
                    className="w-12 h-12 rounded-md object-cover border border-[#263247] shrink-0 cursor-pointer hover:border-[#3B82F6] transition-colors"
                  />
                )}
              </div>

              {/* Review Outcome Box */}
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

      {/* Proof Lightbox Modal */}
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

      {/* Review Decision Modal */}
      {reviewModal && (
        <div
          className="fixed inset-0 z-50 bg-[#07090D]/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => !isReviewing && setReviewModal(null)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmReview}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#0D1424] rounded-2xl border border-[#263247] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#263247] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F8FAFC]">
                {reviewModal.decision === 'APPROVED'
                  ? tr('Approve Leave Request', 'អនុម័តសំណើសុំច្បាប់')
                  : tr('Reject Leave Request', 'បដិសេធសំណើសុំច្បាប់')}
              </h3>
              <button
                type="button"
                disabled={isReviewing}
                onClick={() => setReviewModal(null)}
                className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg hover:bg-[#1E293B] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 rounded-lg bg-[#07090D] border border-[#263247] space-y-1 text-xs">
                <div className="font-semibold text-[#F8FAFC]">
                  {reviewModal.request.studentName} ({reviewModal.request.studentCode})
                </div>
                <div className="text-[#94A3B8]">
                  {reviewModal.request.subjectCode} · {reviewModal.request.targetDate} ·{' '}
                  <strong className="text-[#F8FAFC]">
                    {reviewModal.request.requestType === 'EXCUSED' ? 'E (Excused)' : 'P (Permission)'}
                  </strong>
                </div>
              </div>

              <p className="text-xs text-[#94A3B8] leading-relaxed">
                {reviewModal.decision === 'APPROVED'
                  ? tr(
                      'Approving marks matching sessions on this date as P / E (preserving any existing Pr check-in) and records an entry in the Audit Trail.',
                      'ការអនុម័តនឹងកត់ត្រា P / E លើវគ្គសិក្សានៅថ្ងៃនោះ (ដោយរក្សាទុក Pr បើនិស្សិតបានស្កេនចូលរៀន) និងកត់ត្រាក្នុងកំណត់ត្រាសវនកម្ម។'
                    )
                  : tr(
                      'Rejecting leaves attendance unchanged and displays your feedback note to the student.',
                      'ការបដិសេធមិនកែប្រែវត្តមានទេ ហើយនឹងបង្ហាញមតិយោបល់របស់អ្នកទៅកាន់និស្សិត។'
                    )}
              </p>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#94A3B8]">
                  {tr('Monitor Review Note (Optional)', 'កំណត់ចំណាំប្រធានថ្នាក់ (ស្រេចចិត្ត)')}
                </label>
                <textarea
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value.slice(0, 300))}
                  rows={3}
                  placeholder={
                    reviewModal.decision === 'APPROVED'
                      ? tr('e.g., Medical note verified.', 'ឧ. បានផ្ទៀងផ្ទាត់លិខិតពេទ្យរួចរាល់។')
                      : tr('e.g., Missing supporting proof.', 'ឧ. ខ្វះឯកសារបញ្ជាក់។')
                  }
                  className="w-full px-3 py-2 text-xs bg-[#07090D] border border-[#263247] rounded-lg text-[#F8FAFC] placeholder:text-slate-500 focus:outline-none focus:border-[#3B82F6] resize-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#07090D] border-t border-[#263247] flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isReviewing}
                onClick={() => setReviewModal(null)}
              >
                {tr('Cancel', 'បោះបង់')}
              </Button>
              <Button
                type="submit"
                variant={reviewModal.decision === 'APPROVED' ? 'accent' : 'danger'}
                size="sm"
                isLoading={isReviewing}
              >
                {reviewModal.decision === 'APPROVED'
                  ? tr('Confirm Approval', 'បញ្ជាក់ការអនុម័ត')
                  : tr('Confirm Rejection', 'បញ្ជាក់ការបដិសេធ')}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
