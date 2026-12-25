import React, { useState } from "react";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.js";
import { X, ShieldAlert, Check } from "lucide-react";
import { StatusBadge } from "./StatusBadge.js";
import { Button } from "./common/Button.js";

interface ManualCorrectionModalProps {
  sessionId: string;
  studentId: string;
  studentName: string;
  studentCode?: string;
  currentStatus: "PRESENT" | "PERMISSION" | "EXCUSED" | "ABSENT" | "UNMARKED";
  linkedSessionLabel?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const ManualCorrectionModal: React.FC<ManualCorrectionModalProps> = ({
  sessionId,
  studentId,
  studentName,
  studentCode,
  currentStatus,
  linkedSessionLabel,
  onClose,
  onSuccess,
}) => {
  const { showToast, tr } = useAuth();
  const [selectedStatus, setSelectedStatus] = useState<
    "PRESENT" | "PERMISSION" | "EXCUSED" | "ABSENT"
  >(currentStatus === "UNMARKED" ? "PRESENT" : currentStatus);
  const [reason, setReason] = useState<string>("");
  const [applyToLinked, setApplyToLinked] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      showToast(
        tr(
          "Please provide a brief reason or justification for this correction.",
          "សូមបញ្ចូលមូលហេតុ ឬការបញ្ជាក់សង្ខេបសម្រាប់ការកែតម្រូវនេះ។",
        ),
        "error",
      );
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await api.manualOverrideStatus(sessionId, {
        studentId,
        status: selectedStatus,
        reason: reason.trim(),
        applyToLinked: Boolean(linkedSessionLabel && applyToLinked),
      });
      if (res.success) {
        showToast(res.message, "success");
        onSuccess();
        onClose();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to update attendance status.",
            "មិនអាចកែប្រែស្ថានភាពវត្តមានបានទេ។",
          ),
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusOptions: Array<{
    value: "PRESENT" | "PERMISSION" | "EXCUSED" | "ABSENT";
    code: "Pr" | "P" | "E" | "A";
    title: string;
    desc: string;
  }> = [
    {
      value: "PRESENT",
      code: "Pr",
      title: tr("Present (Pr)", "វត្តមាន (Pr)"),
      desc: tr(
        "Student verified physically present in lecture.",
        "និស្សិតត្រូវបានផ្ទៀងផ្ទាត់ថាមានវត្តមានផ្ទាល់ក្នុងថ្នាក់។",
      ),
    },
    {
      value: "PERMISSION",
      code: "P",
      title: tr("Permission (P)", "សុំច្បាប់ (P)"),
      desc: tr(
        "Official advance leave granted.",
        "មានច្បាប់អនុញ្ញាតជាផ្លូវការជាមុន។",
      ),
    },
    {
      value: "EXCUSED",
      code: "E",
      title: tr("Excused (E)", "លើកលែង (E)"),
      desc: tr(
        "Documented medical or administrative note.",
        "មានលិខិតបញ្ជាក់ពេទ្យ ឬលិខិតរដ្ឋបាល។",
      ),
    },
    {
      value: "ABSENT",
      code: "A",
      title: tr("Absent (A)", "អវត្តមាន (A)"),
      desc: tr(
        "Unexcused absence without prior permission.",
        "អវត្តមានដោយគ្មានការអនុញ្ញាតជាមុន។",
      ),
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-[#07090D]/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-[#263247]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#07090D] text-[#F8FAFC] flex items-center justify-between border-b border-[#263247]">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#F59E0B]" />
            <h3 className="text-sm font-bold text-[#F8FAFC]">
              {tr("Manual Attendance Correction", "ការកែតម្រូវវត្តមានដោយដៃ")}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-[#1E293B] p-3 rounded-xl border border-[#263247] flex items-center justify-between text-xs">
            <div>
              <p className="font-semibold text-[#F8FAFC]">{studentName}</p>
              <p className="text-[#3B82F6] font-mono mt-0.5">
                {studentCode || studentId}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] text-[#94A3B8]">
                {tr("Current:", "បច្ចុប្បន្ន៖")}
              </span>
              <StatusBadge status={currentStatus} size="sm" showLabel />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] uppercase tracking-wider mb-2">
              {tr(
                "Select Corrected Status",
                "ជ្រើសរើសស្ថានភាពដែលត្រូវកែតម្រូវ",
              )}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {statusOptions.map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => setSelectedStatus(opt.value)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    selectedStatus === opt.value
                      ? "border-[#3B82F6] bg-[#3B82F6]/10 ring-1 ring-[#3B82F6]"
                      : "border-[#263247] hover:border-slate-500 bg-[#1E293B]/70"
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold text-xs text-[#F8FAFC]">
                      {opt.title}
                    </span>
                    <StatusBadge status={opt.code} size="sm" />
                  </div>
                  <p className="text-[10px] text-[#94A3B8] leading-tight">
                    {opt.desc}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#94A3B8] uppercase tracking-wider mb-1.5">
              {tr("Reason / Justification", "មូលហេតុ / ការបញ្ជាក់")}{" "}
              <span className="text-rose-400">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={tr(
                "e.g. Present in classroom, camera scan failure; or Dean-approved sports tournament permission",
                "ឧ. មានវត្តមានក្នុងថ្នាក់ ប៉ុន្តែកាមេរ៉ាមិនអាចស្កេនបាន ឬមានច្បាប់អនុញ្ញាតចូលរួមប្រកួតកីឡា",
              )}
              className="w-full text-xs p-3 bg-[#1E293B] border border-[#263247] rounded-xl text-[#F8FAFC] placeholder-slate-500 focus:border-[#3B82F6] focus:outline-none"
            />
            <p className="text-[10px] text-[#94A3B8] mt-1">
              {tr(
                "This reason will be permanently recorded in the immutable audit ledger.",
                "មូលហេតុនេះនឹងត្រូវបានកត់ត្រាជាអចិន្ត្រៃយ៍ក្នុងកំណត់ត្រាសវនកម្ម។",
              )}
            </p>
          </div>

          {linkedSessionLabel && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#1E293B]/70 border border-[#3B82F6]/30 cursor-pointer hover:border-[#3B82F6]/60 transition-colors">
              <input
                type="checkbox"
                checked={applyToLinked}
                onChange={(e) => setApplyToLinked(e.target.checked)}
                className="mt-0.5 rounded border-[#263247] bg-[#0D1424] text-[#3B82F6] focus:ring-[#3B82F6]"
              />
              <span className="text-xs text-[#E2E8F0] leading-snug">
                <span className="font-semibold block">
                  {tr(
                    `Also apply this status to ${linkedSessionLabel}`,
                    `អនុវត្តស្ថានភាពនេះទៅ ${linkedSessionLabel} ដែរ`,
                  )}
                </span>
                <span className="text-[10px] text-[#94A3B8]">
                  {tr(
                    "Updates both sessions in one step and records both in the Audit Trail.",
                    "ធ្វើបច្ចុប្បន្នភាពវគ្គទាំងពីរក្នុងជំហានតែមួយ និងកត់ត្រាក្នុងកំណត់ត្រាសវនកម្ម។",
                  )}
                </span>
              </span>
            </label>
          )}

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[#263247]">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {tr("Cancel", "បោះបង់")}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmitting}
              leftIcon={<Check className="w-4 h-4" />}
            >
              {tr("Confirm Correction", "បញ្ជាក់ការកែតម្រូវ")}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
