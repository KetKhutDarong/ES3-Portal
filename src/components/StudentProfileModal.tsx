import React, { useState, useEffect } from "react";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.js";
import {
  X,
  Mail,
  Phone,
  GraduationCap,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Edit2,
  Power,
  BookOpen,
  KeyRound,
} from "lucide-react";
import { Button, LoadingSkeleton } from "./common/index.js";
import { TemporaryPasswordModal } from "./TemporaryPasswordModal.js";

interface StudentProfileModalProps {
  studentId: string;
  onClose: () => void;
  onEdit: (student: any) => void;
  onStatusChanged: () => void;
}

export const StudentProfileModal: React.FC<StudentProfileModalProps> = ({
  studentId,
  onClose,
  onEdit,
  onStatusChanged,
}) => {
  const { showToast, tr } = useAuth();
  const [data, setData] = useState<{
    student: any;
    stats: any;
    enrolledSubjects: any[];
  } | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isTogglingStatus, setIsTogglingStatus] = useState<boolean>(false);
  const [isResettingPassword, setIsResettingPassword] =
    useState<boolean>(false);
  const [tempPasswordResult, setTempPasswordResult] = useState<{
    temporaryPassword: string;
    student: any;
  } | null>(null);

  const loadStudent = async () => {
    try {
      setIsLoading(true);
      const res = await api.getStudentById(studentId);
      if (res.success) {
        setData(res);
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to load student profile",
            "មិនអាចផ្ទុកប្រវត្តិរូបនិស្សិតបានទេ",
          ),
        "error",
      );
      onClose();
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStudent();
  }, [studentId]);

  const handleToggleStatus = async () => {
    if (!data?.student) return;
    try {
      setIsTogglingStatus(true);
      const res = await api.toggleStudentStatus(data.student.id);
      if (res.success) {
        showToast(res.message, "success");
        setData((prev) =>
          prev
            ? {
                ...prev,
                student: {
                  ...prev.student,
                  isActive: res.isActive,
                  accountStatus:
                    res.accountStatus ?? prev.student.accountStatus,
                },
              }
            : null,
        );
        onStatusChanged();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to update student account status",
            "មិនអាចកែប្រែស្ថានភាពគណនីនិស្សិតបានទេ",
          ),
        "error",
      );
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const handleResetPassword = async () => {
    if (!data?.student) return;
    try {
      setIsResettingPassword(true);
      const res = await api.resetStudentTemporaryPassword(data.student.id);
      if (res.success) {
        showToast(
          tr(
            "Temporary password generated successfully.",
            "ពាក្យសម្ងាត់បណ្តោះអាសន្នត្រូវបានបង្កើតដោយជោគជ័យ។",
          ),
          "success",
        );
        setTempPasswordResult({
          temporaryPassword: res.temporaryPassword,
          student: res.student || data.student,
        });
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to generate temporary password.",
            "មិនអាចបង្កើតពាក្យសម្ងាត់បណ្តោះអាសន្នបានទេ។",
          ),
        "error",
      );
    } finally {
      setIsResettingPassword(false);
    }
  };

  const student = data?.student;
  const stats = data?.stats;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090D]/90 backdrop-blur-md">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl border border-[#263247] max-w-2xl w-full max-h-[92vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#263247] bg-[#07090D]">
          <div className="flex items-center gap-3.5">
            {student?.profilePicture ? (
              <img
                src={student.profilePicture}
                alt={student.nameEnglish || student.name}
                className="w-11 h-11 rounded-full object-cover border-2 border-[#3B82F6] shadow-sm shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-[#3B82F6] to-[#8B5CF6] text-white flex items-center justify-center font-bold text-base shadow-sm shrink-0">
                {(student?.nameEnglish ||
                  student?.name ||
                  "S")[0].toUpperCase()}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#F8FAFC]">
                  {student?.nameEnglish || student?.name}
                </h2>
                {student?.nameKhmer && (
                  <span className="text-xs text-[#94A3B8] font-medium font-khmer">
                    ({student.nameKhmer})
                  </span>
                )}
                <span
                  className={`inline-flex px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    student?.accountStatus === "PENDING_ACTIVATION" ||
                    student?.accountStatus === "INVITED"
                      ? "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                      : student?.isActive !== false
                        ? "bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30"
                        : "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                  }`}
                >
                  {student?.accountStatus === "PENDING_ACTIVATION" ||
                  student?.accountStatus === "INVITED"
                    ? tr("Pending Activation", "រង់ចាំការធ្វើឱ្យសកម្ម")
                    : student?.isActive !== false
                      ? tr("Active", "សកម្ម")
                      : tr("Deactivated", "បានបិទដំណើរការ")}
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] font-mono mt-0.5">
                {tr("ID:", "លេខសម្គាល់៖")}{" "}
                <span className="text-[#3B82F6] font-semibold">
                  {student?.studentId}
                </span>{" "}
                · {student?.major || "Computer Science"}
                {student?.classGroup ? ` · ${student.classGroup}` : ""} ·{" "}
                {tr("Year", "ឆ្នាំទី")} {student?.year || 3}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-6">
          {isLoading || !data ? (
            <div className="space-y-4 py-6">
              <LoadingSkeleton variant="cards" />
              <LoadingSkeleton variant="table" rows={3} />
            </div>
          ) : (
            <>
              {/* Critical Alert if < 80% */}
              {stats.attendanceRate < 80 && (
                <div className="p-3.5 bg-rose-500/10 border border-rose-500/30 rounded-xl flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-bold text-rose-400 uppercase tracking-wide">
                      {tr(
                        "Attendance Eligibility Alert (< 80%)",
                        "ការព្រមានសិទ្ធិប្រឡង (< 80%)",
                      )}
                    </h3>
                    <p className="text-xs text-[#F8FAFC] mt-0.5">
                      {tr(
                        "Overall attendance is currently",
                        "វត្តមានសរុបបច្ចុប្បន្នគឺ",
                      )}{" "}
                      <strong className="font-mono text-rose-400">
                        {stats.attendanceRate}%
                      </strong>
                      .{" "}
                      {tr(
                        "Official exam policy requires at least 80% attendance.",
                        "គោលការណ៍ប្រឡងផ្លូវការតម្រូវឱ្យមានវត្តមានយ៉ាងតិច ៨០%។",
                      )}
                    </p>
                  </div>
                </div>
              )}

              {/* Stats KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="p-3 bg-[#1E293B] border border-[#263247] rounded-xl text-center">
                  <span className="text-[10px] text-[#94A3B8] font-semibold uppercase block">
                    {tr("Attendance", "វត្តមាន")}
                  </span>
                  <span
                    className={`text-xl font-bold font-mono mt-0.5 block ${
                      stats.attendanceRate < 80
                        ? "text-rose-400"
                        : "text-[#00C896]"
                    }`}
                  >
                    {stats.attendanceRate}%
                  </span>
                  <span className="text-[10px] text-[#94A3B8] block mt-0.5">
                    {stats.totalRecords} {tr("Sessions", "សម័យប្រជុំ")}
                  </span>
                </div>

                <div className="p-3 bg-[#00C896]/10 border border-[#00C896]/30 rounded-xl text-center">
                  <span className="text-[10px] text-[#00C896] font-semibold uppercase block">
                    {tr("Present (Pr)", "វត្តមាន (Pr)")}
                  </span>
                  <span className="text-xl font-bold font-mono text-[#00C896] mt-0.5 block">
                    {stats.presentCount}
                  </span>
                  <span className="text-[10px] text-[#94A3B8] block mt-0.5">
                    {tr("Checked In", "បានចូលរៀន")}
                  </span>
                </div>

                <div className="p-3 bg-[#3B82F6]/10 border border-[#3B82F6]/30 rounded-xl text-center">
                  <span className="text-[10px] text-[#3B82F6] font-semibold uppercase block">
                    {tr("Permission (P)", "សុំច្បាប់ (P)")}
                  </span>
                  <span className="text-xl font-bold font-mono text-[#3B82F6] mt-0.5 block">
                    {stats.permissionCount}
                  </span>
                  <span className="text-[10px] text-[#94A3B8] block mt-0.5">
                    {tr("Notices", "លិខិតជូនដំណឹង")}
                  </span>
                </div>

                <div className="p-3 bg-[#F59E0B]/10 border border-[#F59E0B]/30 rounded-xl text-center">
                  <span className="text-[10px] text-[#F59E0B] font-semibold uppercase block">
                    {tr("Excused (E)", "លើកលែង (E)")}
                  </span>
                  <span className="text-xl font-bold font-mono text-[#F59E0B] mt-0.5 block">
                    {stats.excusedCount}
                  </span>
                  <span className="text-[10px] text-[#94A3B8] block mt-0.5">
                    {tr("Medical", "សុខភាព")}
                  </span>
                </div>

                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-center col-span-2 sm:col-span-1">
                  <span className="text-[10px] text-rose-400 font-semibold uppercase block">
                    {tr("Absent (A)", "អវត្តមាន (A)")}
                  </span>
                  <span className="text-xl font-bold font-mono text-rose-400 mt-0.5 block">
                    {stats.absentCount}
                  </span>
                  <span className="text-[10px] text-[#94A3B8] block mt-0.5">
                    {tr("Unexcused", "គ្មានច្បាប់")}
                  </span>
                </div>
              </div>

              {/* Student Credentials & Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 bg-[#1E293B] border border-[#263247] rounded-xl flex items-center gap-3">
                  <Calendar className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] text-[#94A3B8] block">
                      {tr("Date of Birth", "ថ្ងៃខែឆ្នាំកំណើត")}
                    </span>
                    <span className="text-xs font-semibold text-[#F8FAFC] truncate block font-mono">
                      {student.dateOfBirth ||
                        tr("Not specified", "មិនបានបញ្ជាក់")}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#1E293B] border border-[#263247] rounded-xl flex items-center gap-3">
                  <Mail className="w-4 h-4 text-[#3B82F6] shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] text-[#94A3B8] block">
                      {tr("Email Address", "អាសយដ្ឋានអ៊ីមែល")}
                    </span>
                    <span className="text-xs font-semibold text-[#F8FAFC] truncate block">
                      {student.email || tr("N/A", "មិនមាន")}
                    </span>
                  </div>
                </div>

                <div className="p-3.5 bg-[#1E293B] border border-[#263247] rounded-xl flex items-center gap-3">
                  <Phone className="w-4 h-4 text-[#00C896] shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] text-[#94A3B8] block">
                      {tr("Phone Number", "លេខទូរស័ព្ទ")}
                    </span>
                    <span className="text-xs font-semibold text-[#F8FAFC] truncate block font-mono">
                      {student.phone || tr("N/A", "មិនមាន")}
                    </span>
                  </div>
                </div>
              </div>

              {/* Enrolled Subjects & Attendance breakdown */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC] mb-2.5 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#8B5CF6]" />
                  <span>
                    {tr(
                      "Enrolled Courses & Attendance Rate",
                      "មុខវិជ្ជាដែលបានចុះឈ្មោះ និងអត្រាវត្តមាន",
                    )}
                  </span>
                </h3>

                {data.enrolledSubjects.length === 0 ? (
                  <div className="p-4 bg-[#1E293B] border border-[#263247] rounded-xl text-center text-xs text-[#94A3B8]">
                    {tr(
                      "Student is not currently enrolled in any courses for the active term.",
                      "និស្សិតមិនទាន់បានចុះឈ្មោះក្នុងមុខវិជ្ជាណាមួយសម្រាប់ឆមាសសកម្មនេះទេ។",
                    )}
                  </div>
                ) : (
                  <div className="border border-[#263247] rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#07090D] border-b border-[#263247] text-[#94A3B8]">
                          <th className="py-2.5 px-3 font-semibold">
                            {tr("Course", "មុខវិជ្ជា")}
                          </th>
                          <th className="py-2.5 px-3 font-semibold">
                            {tr("Room / Lecturer", "បន្ទប់ / សាស្ត្រាចារ្យ")}
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-center">
                            {tr("Sessions Held", "សម័យប្រជុំបានបង្រៀន")}
                          </th>
                          <th className="py-2.5 px-3 font-semibold text-right">
                            {tr("Attendance Rate", "អត្រាវត្តមាន")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#263247]">
                        {data.enrolledSubjects.map((sub, idx) => (
                          <tr
                            key={`${sub.subjectId || "sub"}-${idx}`}
                            className="hover:bg-[#1E293B]/60"
                          >
                            <td className="py-2.5 px-3 font-semibold text-[#F8FAFC]">
                              <span className="font-mono text-[#3B82F6] mr-1.5">
                                {sub.subjectCode}
                              </span>
                              <span className="text-[#94A3B8]">
                                {sub.subjectName}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-[#94A3B8]">
                              {sub.room} · {sub.lecturer}
                            </td>
                            <td className="py-2.5 px-3 text-center font-mono font-medium text-[#F8FAFC]">
                              {sub.presentCount} / {sub.totalHeldSessions}
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <span
                                className={`font-mono font-bold ${
                                  sub.attendanceRate < 80
                                    ? "text-rose-400"
                                    : "text-[#00C896]"
                                }`}
                              >
                                {sub.attendanceRate}%
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Modal Footer with Actions */}
        <div className="p-4 border-t border-[#263247] bg-[#07090D] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button
              variant={student?.isActive !== false ? "danger" : "accent"}
              size="sm"
              onClick={handleToggleStatus}
              isLoading={isTogglingStatus}
              leftIcon={<Power className="w-3.5 h-3.5" />}
            >
              {student?.isActive !== false
                ? tr("Deactivate Account", "បិទដំណើរការគណនី")
                : tr("Activate Account", "បើកដំណើរការគណនី")}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handleResetPassword}
              isLoading={isResettingPassword}
              className="text-amber-400 border-amber-500/40 hover:bg-amber-500/10"
              leftIcon={<KeyRound className="w-3.5 h-3.5" />}
              title={tr(
                "Issue a temporary password for this student",
                "ផ្តល់ពាក្យសម្ងាត់បណ្តោះអាសន្នសម្រាប់និស្សិតនេះ",
              )}
            >
              {tr("Reset Password", "កំណត់ពាក្យសម្ងាត់ឡើងវិញ")}
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              {tr("Close", "បិទ")}
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                onClose();
                if (student) onEdit(student);
              }}
              leftIcon={<Edit2 className="w-3.5 h-3.5" />}
            >
              {tr("Edit Profile", "កែប្រែប្រវត្តិរូប")}
            </Button>
          </div>
        </div>
      </div>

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
