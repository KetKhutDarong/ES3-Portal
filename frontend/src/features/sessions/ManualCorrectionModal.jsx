import React, { useState } from 'react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { X, ShieldAlert } from 'lucide-react';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';

export const ManualCorrectionModal = ({
  sessionId,
  studentId,
  studentName,
  studentCode,
  currentStatus,
  onClose,
  onSuccess,
}) => {
  const { showToast } = useAuth();
  const [selectedStatus, setSelectedStatus] = useState(
    currentStatus === 'UNMARKED' ? 'PRESENT' : currentStatus
  );
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      showToast('Please provide an audit reason or note for this correction.', 'error');
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await api.manualOverrideStatus(sessionId, {
        studentId,
        status: selectedStatus,
        reason: reason.trim(),
      });
      if (res.success) {
        showToast(res.message, 'success');
        onSuccess?.();
        onClose();
      }
    } catch (err) {
      showToast(err.message || 'Failed to update attendance status.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusOptions = [
    { value: 'PRESENT', code: 'Pr', title: 'Present (Pr)', desc: 'Verified physically in class.' },
    { value: 'PERMISSION', code: 'P', title: 'Permission (P)', desc: 'Prior authorized leave granted.' },
    { value: 'EXCUSED', code: 'E', title: 'Excused (E)', desc: 'Medical cert or waiver submitted.' },
    { value: 'ABSENT', code: 'A', title: 'Absent (A)', desc: 'Unexcused non-attendance.' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-[#17324D]/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden border border-[#E2E8F0]">
        <div className="px-5 py-4 bg-[#17324D] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Manual Attendance Correction</h3>
          </div>
          <button onClick={onClose} className="p-1 text-slate-300 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-[#F5F7FA] p-3 rounded-lg border border-[#E2E8F0] flex items-center justify-between text-xs">
            <div>
              <p className="font-semibold text-[#202B38]">{studentName}</p>
              <p className="text-[#64748B] font-mono mt-0.5">{studentCode || studentId}</p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#64748B]">Current:</span>
              <StatusBadge status={currentStatus} size="sm" showLabel />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202B38] mb-2">
              Select Corrected Status
            </label>
            <div className="grid grid-cols-2 gap-2">
              {statusOptions.map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => setSelectedStatus(opt.value)}
                  className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                    selectedStatus === opt.value
                      ? 'border-[#17324D] bg-slate-50 ring-1 ring-[#17324D]'
                      : 'border-[#E2E8F0] hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-xs text-[#202B38]">{opt.title}</span>
                    <StatusBadge status={opt.code} size="sm" />
                  </div>
                  <p className="text-[11px] text-[#64748B] leading-tight">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#202B38] mb-1">
              Audit Reason & Justification <span className="text-rose-600">*</span>
            </label>
            <textarea
              rows={2}
              required
              placeholder="e.g., Medical cert presented, Late arrival approved by lecturer, etc."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full text-xs p-2.5 border border-[#E2E8F0] rounded-md focus:ring-1 focus:ring-[#17324D] focus:outline-none"
            />
            <p className="text-[10px] text-[#64748B] mt-1">
              Recorded permanently in the Class Monitor Audit Log.
            </p>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-[#17324D] hover:bg-[#356A9A] rounded-md transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Apply Correction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
