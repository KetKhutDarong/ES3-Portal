import React, { useState, useEffect } from "react";
import { api } from "../services/api.js";
import { useAuth } from "../context/AuthContext.js";
import {
  SCHEDULE_WEEKDAYS,
  extractScheduleWeekdays,
  getLocalDateStr,
  getLocalWeekdayKey,
  parseScheduleSlots,
} from "../utils/schedule.js";
import {
  BookOpen,
  Calendar,
  PlusCircle,
  MapPin,
  Users,
  Search,
  Trash2,
  Edit2,
  Eye,
  UserPlus,
  UserMinus,
  X,
  BarChart3,
  Archive,
  GraduationCap,
} from "lucide-react";
import { ConfirmDialog } from "../components/common/index.js";

export const MonitorAcademicView: React.FC = () => {
  const { showToast, tr } = useAuth();
  const [activeTab, setActiveTab] = useState<"subjects" | "semesters">(
    "subjects",
  );
  const [subjects, setSubjects] = useState<any[]>([]);
  const [semesters, setSemesters] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Deletion states
  const [subjectToDelete, setSubjectToDelete] = useState<any | null>(null);
  const [semesterToDelete, setSemesterToDelete] = useState<any | null>(null);
  const [isDeletingSubject, setIsDeletingSubject] = useState<boolean>(false);
  const [isDeletingSemester, setIsDeletingSemester] = useState<boolean>(false);

  // Subject filters
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>("");
  const [selectedSemesterFilter, setSelectedSemesterFilter] =
    useState<string>("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "inactive"
  >("all");

  // Add/Edit Subject Modal
  const [showSubjectModal, setShowSubjectModal] = useState<boolean>(false);
  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [subCode, setSubCode] = useState<string>("");
  const [subName, setSubName] = useState<string>("");
  const [subDescription, setSubDescription] = useState<string>("");
  const [subLecturer, setSubLecturer] = useState<string>("");
  const [subCredits, setSubCredits] = useState<number>(3);
  const [subRoom, setSubRoom] = useState<string>("Lab 402");
  const [subSchedule, setSubSchedule] = useState<string>(
    "Mon & Wed · 08:30 - 10:00",
  );
  const [subDays, setSubDays] = useState<string[]>(["monday", "wednesday"]);
  const [subStartTime, setSubStartTime] = useState<string>("08:30");
  const [subEndTime, setSubEndTime] = useState<string>("10:00");
  const [subPeriodsCustom, setSubPeriodsCustom] = useState<any[] | undefined>(
    undefined,
  );
  const [startSessionTodayOnSave, setStartSessionTodayOnSave] =
    useState<boolean>(false);
  const [subSemesterId, setSubSemesterId] = useState<string>("");

  // Subject Detail / History Modal
  const [selectedSubjectDetail, setSelectedSubjectDetail] = useState<
    any | null
  >(null);
  const [, setIsLoadingDetail] = useState<boolean>(false);

  // Enrollment Manager Modal
  const [enrollmentSubject, setEnrollmentSubject] = useState<any | null>(null);
  const [enrolledStudents, setEnrolledStudents] = useState<any[]>([]);
  const [availableStudents, setAvailableStudents] = useState<any[]>([]);
  const [selectedStudentIdsToEnroll, setSelectedStudentIdsToEnroll] = useState<
    string[]
  >([]);
  const [isSubmittingEnrollment, setIsSubmittingEnrollment] =
    useState<boolean>(false);

  // Add/Edit Semester Modal
  const [showSemesterModal, setShowSemesterModal] = useState<boolean>(false);
  const [editingSemesterId, setEditingSemesterId] = useState<string | null>(
    null,
  );
  const [semName, setSemName] = useState<string>("");
  const [semAcademicYear, setSemAcademicYear] = useState<string>("2025-2026");
  const [semStartDate, setSemStartDate] = useState<string>("2025-10-01");
  const [semEndDate, setSemEndDate] = useState<string>("2026-03-31");
  const [semIsActive, setSemIsActive] = useState<boolean>(false);

  // Semester Stats Modal
  const [selectedSemesterStats, setSelectedSemesterStats] = useState<
    any | null
  >(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearchQuery(searchQuery), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadData = async () => {
    try {
      setIsLoading(true);
      const [subRes, semRes] = await Promise.all([
        api.getSubjects({
          search: debouncedSearchQuery || undefined,
          semesterId: selectedSemesterFilter || undefined,
          status: statusFilter !== "all" ? statusFilter : undefined,
        }),
        api.getSemesters(),
      ]);

      if (subRes.success) setSubjects(subRes.subjects);
      if (semRes.success) {
        setSemesters(semRes.semesters);
        const active = semRes.semesters.find((s) => s.isActive);
        if (active && !subSemesterId) setSubSemesterId(active.id);
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to load academic records",
            "បរាជ័យក្នុងការផ្ទុកកំណត់ត្រាសិក្សា",
          ),
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [debouncedSearchQuery, selectedSemesterFilter, statusFilter]);

  const buildFormattedSchedule = (
    days: string[],
    startTime: string,
    endTime: string,
  ) => {
    const dayLabels = SCHEDULE_WEEKDAYS.filter((d) => days.includes(d.key)).map(
      (d) => d.short,
    );
    const dayPart = dayLabels.length > 0 ? dayLabels.join(" & ") : "TBA";
    return `${dayPart} · ${startTime} - ${endTime}`;
  };

  // Subject Actions
  const handleOpenCreateSubject = () => {
    const todayKey = getLocalWeekdayKey();
    setEditingSubjectId(null);
    setSubCode("");
    setSubName("");
    setSubDescription("");
    setSubLecturer("");
    setSubCredits(3);
    setSubRoom("Lab 402");
    setSubDays([todayKey]);
    setSubStartTime("18:00");
    setSubEndTime("20:00");
    setSubPeriodsCustom(undefined);
    setStartSessionTodayOnSave(false);
    setSubSchedule(buildFormattedSchedule([todayKey], "18:00", "20:00"));
    setSubSemesterId(
      semesters.find((s) => s.isActive)?.id || semesters[0]?.id || "",
    );
    setShowSubjectModal(true);
  };

  const handleOpenEditSubject = (sub: any) => {
    const parsedDays = extractScheduleWeekdays(sub.schedule);
    const parsedSlots = parseScheduleSlots(sub.schedule, sub.room, sub.periods);
    setEditingSubjectId(sub.id);
    setSubCode(sub.code);
    setSubName(sub.name);
    setSubDescription(sub.description || "");
    setSubLecturer(sub.lecturer || "");
    setSubCredits(sub.credits || 3);
    setSubRoom(sub.room || "");
    setSubSchedule(sub.schedule || "");
    setSubDays(parsedDays);
    setSubStartTime(parsedSlots[0]?.startTime || "17:30");
    setSubEndTime(parsedSlots[0]?.endTime || "19:00");
    setSubPeriodsCustom(
      Array.isArray(sub.periods) && sub.periods.length > 1
        ? sub.periods
        : undefined,
    );
    setStartSessionTodayOnSave(false);
    setSubSemesterId(sub.semesterId);
    setShowSubjectModal(true);
  };

  const handleToggleDay = (dayKey: string) => {
    const nextDays = subDays.includes(dayKey)
      ? subDays.filter((d) => d !== dayKey)
      : [...subDays, dayKey];
    setSubDays(nextDays);
    setSubPeriodsCustom(undefined);
    setSubSchedule(buildFormattedSchedule(nextDays, subStartTime, subEndTime));
  };

  const handlePickerTimeChange = (nextStart: string, nextEnd: string) => {
    setSubStartTime(nextStart);
    setSubEndTime(nextEnd);
    setSubPeriodsCustom(undefined);
    setSubSchedule(buildFormattedSchedule(subDays, nextStart, nextEnd));
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subCode || !subName || !subLecturer || !subSemesterId) {
      showToast(
        tr(
          "Please fill in required fields (Code, Name, Lecturer, Semester).",
          "សូមបំពេញព័ត៌មានចាំបាច់ (កូដ ឈ្មោះ គ្រូបង្រៀន ឆមាស)។",
        ),
        "error",
      );
      return;
    }

    const periodsPayload =
      subPeriodsCustom && subPeriodsCustom.length > 0
        ? subPeriodsCustom
        : subStartTime && subEndTime
          ? [
              {
                period: "P1",
                startTime: subStartTime,
                endTime: subEndTime,
                room: subRoom.trim() || "Room 101",
              },
            ]
          : undefined;

    try {
      let savedSubjectId = editingSubjectId;
      if (editingSubjectId) {
        const res = await api.updateSubject(editingSubjectId, {
          code: subCode.trim().toUpperCase(),
          name: subName.trim(),
          description: subDescription.trim(),
          lecturer: subLecturer.trim(),
          credits: Number(subCredits) || 3,
          room: subRoom.trim(),
          schedule: subSchedule.trim(),
          periods: periodsPayload,
          semesterId: subSemesterId,
        });
        if (res.success) {
          savedSubjectId = res.subject?.id || editingSubjectId;
          showToast(
            tr("Subject updated successfully.", "បានកែប្រែមុខវិជ្ជាដោយជោគជ័យ។"),
            "success",
          );
        }
      } else {
        const res = await api.createSubject({
          code: subCode.trim().toUpperCase(),
          name: subName.trim(),
          description: subDescription.trim(),
          lecturer: subLecturer.trim(),
          credits: Number(subCredits) || 3,
          room: subRoom.trim() || "Room 101",
          schedule: subSchedule.trim() || "TBA",
          periods: periodsPayload,
          semesterId: subSemesterId,
        });
        if (res.success) {
          savedSubjectId = res.subject?.id || null;
          showToast(
            tr("Subject created successfully.", "បានបង្កើតមុខវិជ្ជាដោយជោគជ័យ។"),
            "success",
          );
        }
      }

      if (
        startSessionTodayOnSave &&
        savedSubjectId &&
        subStartTime &&
        subEndTime
      ) {
        let sEnd = subEndTime;
        if (subStartTime >= sEnd) {
          const [h, m] = subStartTime.split(":").map(Number);
          const total = Math.min(23 * 60 + 59, (h || 0) * 60 + (m || 0) + 90);
          sEnd = `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
        }
        try {
          await api.createSession({
            subjectId: savedSubjectId,
            semesterId: subSemesterId,
            sessionDate: getLocalDateStr(),
            startTime: subStartTime,
            endTime: sEnd,
            room: subRoom.trim() || "Room 101",
            topic: `${subName.trim()} — Today's Lecture`,
            rotationIntervalSeconds: 45,
          });
          showToast(
            tr(
              "Today's live attendance session was also started.",
              "វគ្គវត្តមានផ្ទាល់សម្រាប់ថ្ងៃនេះក៏ត្រូវបានបើកផងដែរ។",
            ),
            "success",
          );
        } catch (sessErr: any) {
          showToast(
            sessErr.message ||
              tr(
                "Subject saved, but could not start session automatically.",
                "បានរក្សាទុកមុខវិជ្ជា ប៉ុន្តែមិនអាចបើកវគ្គដោយស្វ័យប្រវត្តិបានទេ។",
              ),
            "info",
          );
        }
      }

      setShowSubjectModal(false);
      loadData();
    } catch (err: any) {
      showToast(
        err.message || tr("Operation failed", "ប្រតិបត្តិការបានបរាជ័យ"),
        "error",
      );
    }
  };

  const handleToggleSubjectActive = async (id: string) => {
    try {
      const res = await api.toggleSubjectActive(id);
      if (res.success) {
        showToast(res.message, "success");
        loadData();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to update subject status",
            "បរាជ័យក្នុងការធ្វើបច្ចុប្បន្នភាពស្ថានភាពមុខវិជ្ជា",
          ),
        "error",
      );
    }
  };

  const handleConfirmDeleteSubject = async () => {
    if (!subjectToDelete) return;
    try {
      setIsDeletingSubject(true);
      const res = await api.deleteSubject(subjectToDelete.id);
      if (res.success) {
        showToast(
          res.message ||
            tr("Subject deleted successfully.", "បានលុបមុខវិជ្ជាដោយជោគជ័យ។"),
          "success",
        );
        setSubjectToDelete(null);
        loadData();
      }
    } catch (err: any) {
      showToast(
        err.message || tr("Cannot delete subject", "មិនអាចលុបមុខវិជ្ជាបានទេ"),
        "error",
      );
    } finally {
      setIsDeletingSubject(false);
    }
  };

  const handleViewSubjectDetail = async (id: string) => {
    try {
      setIsLoadingDetail(true);
      const res = await api.getSubjectDetail(id);
      if (res.success) {
        setSelectedSubjectDetail(res);
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to load subject details",
            "បរាជ័យក្នុងការផ្ទុកព័ត៌មានលម្អិតមុខវិជ្ជា",
          ),
        "error",
      );
    } finally {
      setIsLoadingDetail(false);
    }
  };

  // Enrollment Actions
  const handleOpenEnrollmentManager = async (sub: any) => {
    try {
      setEnrollmentSubject(sub);
      const res = await api.getSubjectEnrollments(sub.id);
      if (res.success) {
        setEnrolledStudents(res.enrolled);
        setAvailableStudents(res.availableStudents);
        setSelectedStudentIdsToEnroll([]);
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to load enrollments",
            "បរាជ័យក្នុងការផ្ទុកបញ្ជីចុះឈ្មោះសិក្សា",
          ),
        "error",
      );
    }
  };

  const handleToggleSelectStudent = (id: string) => {
    setSelectedStudentIdsToEnroll((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSelectAllStudents = () => {
    if (selectedStudentIdsToEnroll.length === availableStudents.length) {
      setSelectedStudentIdsToEnroll([]);
    } else {
      setSelectedStudentIdsToEnroll(availableStudents.map((s) => s.id));
    }
  };

  const handleBatchEnroll = async () => {
    if (selectedStudentIdsToEnroll.length === 0 || !enrollmentSubject) return;
    try {
      setIsSubmittingEnrollment(true);
      const res = await api.batchEnrollStudents(
        enrollmentSubject.id,
        selectedStudentIdsToEnroll,
      );
      if (res.success) {
        showToast(res.message, "success");
        handleOpenEnrollmentManager(enrollmentSubject);
        loadData();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr("Batch enrollment failed", "ការចុះឈ្មោះជាក្រុមបានបរាជ័យ"),
        "error",
      );
    } finally {
      setIsSubmittingEnrollment(false);
    }
  };

  const handleDropStudent = async (studentId: string, studentName: string) => {
    if (!enrollmentSubject) return;
    if (
      !confirm(
        tr(
          `Drop ${studentName} from this course? Historical attendance records will be strictly preserved.`,
          `ដក ${studentName} ចេញពីមុខវិជ្ជានេះ? កំណត់ត្រាវត្តមានប្រវត្តិសាស្ត្រនឹងត្រូវបានរក្សាទុកយ៉ាងតឹងរ៉ឹង។`,
        ),
      )
    ) {
      return;
    }
    try {
      const res = await api.dropStudentEnrollment(
        enrollmentSubject.id,
        studentId,
      );
      if (res.success) {
        showToast(res.message, "success");
        handleOpenEnrollmentManager(enrollmentSubject);
        loadData();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr("Failed to drop student", "បរាជ័យក្នុងការដកនិស្សិតចេញ"),
        "error",
      );
    }
  };

  // Semester Actions
  const handleOpenCreateSemester = () => {
    setEditingSemesterId(null);
    setSemName("");
    setSemAcademicYear("2025-2026");
    setSemStartDate("2025-10-01");
    setSemEndDate("2026-03-31");
    setSemIsActive(false);
    setShowSemesterModal(true);
  };

  const handleOpenEditSemester = (sem: any) => {
    setEditingSemesterId(sem.id);
    setSemName(sem.name || "");
    setSemAcademicYear(sem.academicYear || "");
    setSemStartDate(sem.startDate || "");
    setSemEndDate(sem.endDate || "");
    setSemIsActive(Boolean(sem.isActive));
    setShowSemesterModal(true);
  };

  const handleConfirmDeleteSemester = async () => {
    if (!semesterToDelete) return;
    try {
      setIsDeletingSemester(true);
      const res = await api.deleteSemester(semesterToDelete.id);
      if (res.success) {
        showToast(
          res.message ||
            tr("Semester deleted successfully.", "បានលុបឆមាសដោយជោគជ័យ។"),
          "success",
        );
        setSemesterToDelete(null);
        loadData();
      }
    } catch (err: any) {
      showToast(
        err.message || tr("Cannot delete semester", "មិនអាចលុបឆមាសបានទេ"),
        "error",
      );
    } finally {
      setIsDeletingSemester(false);
    }
  };

  const handleSaveSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!semName || !semStartDate || !semEndDate) {
      showToast(
        tr(
          "Name, start date, and end date are required.",
          "ឈ្មោះ កាលបរិច្ឆេទចាប់ផ្តើម និងកាលបរិច្ឆេទបញ្ចប់គឺត្រូវការជាចាំបាច់។",
        ),
        "error",
      );
      return;
    }

    try {
      if (editingSemesterId) {
        const res = await api.updateSemester(editingSemesterId, {
          name: semName.trim(),
          academicYear: semAcademicYear.trim(),
          startDate: semStartDate,
          endDate: semEndDate,
        });
        if (res.success) {
          showToast(
            tr("Semester updated successfully.", "បានកែប្រែឆមាសដោយជោគជ័យ។"),
            "success",
          );
          setShowSemesterModal(false);
          loadData();
        }
      } else {
        const res = await api.createSemester({
          name: semName.trim(),
          academicYear: semAcademicYear.trim(),
          startDate: semStartDate,
          endDate: semEndDate,
          isActive: semIsActive,
        });
        if (res.success) {
          showToast(
            tr("Semester created successfully.", "បានបង្កើតឆមាសដោយជោគជ័យ។"),
            "success",
          );
          setShowSemesterModal(false);
          loadData();
        }
      }
    } catch (err: any) {
      showToast(
        err.message || tr("Operation failed", "ប្រតិបត្តិការបានបរាជ័យ"),
        "error",
      );
    }
  };

  const handleActivateSemester = async (id: string, name: string) => {
    if (
      !confirm(
        tr(
          `Set "${name}" as the active academic term?`,
          `កំណត់ "${name}" ជាឆមាសសិក្សាសកម្ម?`,
        ),
      )
    )
      return;
    try {
      const res = await api.activateSemester(id);
      if (res.success) {
        showToast(res.message, "success");
        loadData();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to activate semester",
            "បរាជ័យក្នុងការដាក់ឱ្យដំណើរការឆមាស",
          ),
        "error",
      );
    }
  };

  const handleCompleteSemester = async (id: string, name: string) => {
    if (
      !confirm(
        tr(
          `Mark semester "${name}" as COMPLETED? This locks normal creation of new sessions while strictly preserving all historical records.`,
          `សម្គាល់ឆមាស "${name}" ថាបានបញ្ចប់? វានឹងចាក់សោការបង្កើតវគ្គថ្មីធម្មតា ខណៈរក្សាទុកកំណត់ត្រាប្រវត្តិសាស្ត្រទាំងអស់។`,
        ),
      )
    ) {
      return;
    }
    try {
      const res = await api.completeSemester(id);
      if (res.success) {
        showToast(res.message, "success");
        loadData();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr("Failed to complete semester", "បរាជ័យក្នុងការបញ្ចប់ឆមាស"),
        "error",
      );
    }
  };

  const handleViewSemesterStats = async (id: string) => {
    try {
      const res = await api.getSemesterStats(id);
      if (res.success) {
        setSelectedSemesterStats(res.stats);
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to load semester statistics",
            "បរាជ័យក្នុងការផ្ទុកស្ថិតិឆមាស",
          ),
        "error",
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Navigation Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#263247]">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#F8FAFC]">
            {tr(
              "Academic Operations & Catalog",
              "ប្រតិបត្តិការសិក្សា និងបញ្ជីមុខវិជ្ជា",
            )}
          </h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            {tr(
              "Manage course subjects, university semesters, student enrollment rosters, and historical records",
              "គ្រប់គ្រងមុខវិជ្ជា ឆមាសសាកលវិទ្យាល័យ បញ្ជីចុះឈ្មោះនិស្សិត និងកំណត់ត្រាប្រវត្តិសាស្ត្រ",
            )}
          </p>
        </div>

        {/* Tab Switcher & Primary Action */}
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-[#0D1424] p-1 rounded-lg border border-[#263247]">
            <button
              onClick={() => setActiveTab("subjects")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === "subjects"
                  ? "bg-[#3B82F6] text-white shadow-sm"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>
                {tr("Courses", "មុខវិជ្ជា")} ({subjects.length})
              </span>
            </button>
            <button
              onClick={() => setActiveTab("semesters")}
              className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === "semesters"
                  ? "bg-[#3B82F6] text-white shadow-sm"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>
                {tr("Semesters", "ឆមាស")} ({semesters.length})
              </span>
            </button>
          </div>

          {activeTab === "subjects" ? (
            <button
              onClick={handleOpenCreateSubject}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{tr("Add Subject", "បន្ថែមមុខវិជ្ជា")}</span>
            </button>
          ) : (
            <button
              onClick={handleOpenCreateSemester}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>{tr("Add Semester", "បន្ថែមឆមាស")}</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: SUBJECTS VIEW */}
      {activeTab === "subjects" && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-[#0D1424] p-3.5 rounded-xl border border-[#263247] shadow-lg">
            <div className="sm:col-span-6 relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder={tr(
                  "Search by code (e.g. CS301), name, or lecturer...",
                  "ស្វែងរកតាមកូដ (ឧ. CS301) ឈ្មោះ ឬគ្រូបង្រៀន...",
                )}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] placeholder-[#94A3B8]/60 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6] transition-colors"
              />
            </div>

            <div className="sm:col-span-3">
              <select
                value={selectedSemesterFilter}
                onChange={(e) => setSelectedSemesterFilter(e.target.value)}
                className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6] cursor-pointer"
              >
                <option value="">{tr("All Semesters", "គ្រប់ឆមាស")}</option>
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.isActive ? tr("(Active)", "(សកម្ម)") : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6] cursor-pointer"
              >
                <option value="all">
                  {tr("All Statuses", "គ្រប់ស្ថានភាព")}
                </option>
                <option value="active">
                  {tr("Active Only", "តែមុខវិជ្ជាសកម្ម")}
                </option>
                <option value="inactive">
                  {tr("Inactive Only", "តែមុខវិជ្ជាអសកម្ម")}
                </option>
              </select>
            </div>
          </div>

          {/* Subjects Grid */}
          {isLoading ? (
            <div className="py-12 text-center text-xs text-[#94A3B8]">
              {tr("Loading catalog...", "កំពុងផ្ទុកបញ្ជីមុខវិជ្ជា...")}
            </div>
          ) : subjects.length === 0 ? (
            <div className="p-12 text-center bg-[#0D1424] rounded-xl border border-dashed border-[#263247] text-xs text-[#94A3B8]">
              {tr(
                "No subjects found matching your criteria.",
                "រកមិនឃើញមុខវិជ្ជាដែលត្រូវនឹងលក្ខខណ្ឌរបស់អ្នកទេ។",
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {subjects.map((sub) => (
                <div
                  key={sub.id}
                  className={`bg-[#0D1424] rounded-xl border p-4 shadow-lg flex flex-col justify-between transition-all hover:border-[#3B82F6]/50 ${
                    sub.isActive
                      ? "border-[#263247]"
                      : "border-[#263247] bg-[#07090D]/80 opacity-80"
                  }`}
                >
                  <div>
                    {/* Top status bar */}
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#263247]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#3B82F6]/15 text-[#3B82F6] border border-[#3B82F6]/30">
                          {sub.code}
                        </span>
                        <span className="text-[11px] font-medium text-[#94A3B8]">
                          {sub.credits} {tr("Credits", "ក្រេឌីត")}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded-full ${
                            sub.isActive
                              ? "bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30"
                              : "bg-[#1E293B] text-[#94A3B8] border border-[#263247]"
                          }`}
                        >
                          {sub.isActive
                            ? tr("ACTIVE", "សកម្ម")
                            : tr("INACTIVE", "អសកម្ម")}
                        </span>
                      </div>
                    </div>

                    {/* Subject title & description */}
                    <div className="mt-3">
                      <h3 className="font-bold text-sm text-[#F8FAFC] leading-snug">
                        {sub.name}
                      </h3>
                      {sub.description && (
                        <p className="text-xs text-[#94A3B8] line-clamp-2 mt-1">
                          {sub.description}
                        </p>
                      )}
                    </div>

                    {/* Details list */}
                    <div className="mt-3.5 space-y-1.5 text-xs text-[#94A3B8]">
                      <div className="flex items-center gap-2">
                        <GraduationCap className="w-3.5 h-3.5 text-[#8B5CF6] shrink-0" />
                        <span className="font-medium text-[#F8FAFC]">
                          {sub.lecturer}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] text-[#94A3B8]">
                        <MapPin className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                        <span>
                          {sub.room || tr("Room TBA", "បន្ទប់មិនទាន់កំណត់")}
                        </span>
                        <span>·</span>
                        <span>
                          {sub.schedule ||
                            tr("Schedule TBA", "កាលវិភាគមិនទាន់កំណត់")}
                        </span>
                      </div>
                    </div>

                    {/* Stats pills */}
                    <div className="mt-4 pt-3 border-t border-[#263247] grid grid-cols-3 gap-2 text-center text-xs font-mono">
                      <div className="p-1.5 bg-[#07090D] rounded-lg border border-[#263247]">
                        <div className="text-[10px] text-[#94A3B8]">
                          {tr("Enrolled", "បានចុះឈ្មោះ")}
                        </div>
                        <div className="font-bold text-[#F8FAFC]">
                          {sub.enrolledCount || 0}
                        </div>
                      </div>
                      <div className="p-1.5 bg-[#07090D] rounded-lg border border-[#263247]">
                        <div className="text-[10px] text-[#94A3B8]">
                          {tr("Sessions", "វគ្គសិក្សា")}
                        </div>
                        <div className="font-bold text-[#F8FAFC]">
                          {sub.sessionCount || 0}
                        </div>
                      </div>
                      <div className="p-1.5 bg-[#07090D] rounded-lg border border-[#263247]">
                        <div className="text-[10px] text-[#94A3B8]">
                          {tr("Rate", "អត្រា")}
                        </div>
                        <div className="font-bold text-[#00C896]">
                          {sub.attendanceRate || 100}%
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Actions Footer */}
                  <div className="mt-4 pt-3 border-t border-[#263247] flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleOpenEnrollmentManager(sub)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#F8FAFC] bg-[#1E293B] hover:bg-[#263247] border border-[#263247] rounded-lg transition-colors cursor-pointer"
                    >
                      <Users className="w-3 h-3 text-[#3B82F6]" />
                      <span>
                        {tr("Roster", "បញ្ជីឈ្មោះ")} ({sub.enrolledCount || 0})
                      </span>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => handleViewSubjectDetail(sub.id)}
                        className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                        title={tr(
                          "View Attendance History & Details",
                          "មើលប្រវត្តិវត្តមាន និងព័ត៌មានលម្អិត",
                        )}
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleOpenEditSubject(sub)}
                        className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                        title={tr("Edit Subject", "កែប្រែមុខវិជ្ជា")}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleToggleSubjectActive(sub.id)}
                        className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                        title={
                          sub.isActive
                            ? tr("Deactivate Subject", "បិទដំណើរការមុខវិជ្ជា")
                            : tr("Activate Subject", "បើកដំណើរការមុខវិជ្ជា")
                        }
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setSubjectToDelete(sub)}
                        className="p-1.5 text-[#94A3B8] hover:text-rose-400 hover:bg-rose-500/10 rounded-md transition-colors cursor-pointer"
                        title={tr(
                          "Delete (Blocked if historical records exist)",
                          "លុប (ត្រូវបានរារាំងប្រសិនបើមានកំណត់ត្រាប្រវត្តិសាស្ត្រ)",
                        )}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SEMESTERS VIEW */}
      {activeTab === "semesters" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {semesters.map((sem) => (
              <div
                key={sem.id}
                className={`bg-[#0D1424] rounded-xl border p-5 shadow-lg flex flex-col justify-between transition-all ${
                  sem.isActive
                    ? "border-[#3B82F6] ring-1 ring-[#3B82F6]/30"
                    : sem.status === "COMPLETED"
                      ? "border-[#263247] bg-[#07090D]/70"
                      : "border-[#263247]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between pb-3 border-b border-[#263247]">
                    <span className="font-bold text-base text-[#F8FAFC]">
                      {sem.name}
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                        sem.isActive
                          ? "bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30"
                          : sem.status === "COMPLETED"
                            ? "bg-[#1E293B] text-[#94A3B8] border border-[#263247]"
                            : "bg-[#F59E0B]/15 text-[#F59E0B] border border-[#F59E0B]/30"
                      }`}
                    >
                      {sem.status === "COMPLETED"
                        ? tr("COMPLETED", "បានបញ្ចប់")
                        : sem.isActive
                          ? tr("ACTIVE", "សកម្ម")
                          : tr("UPCOMING", "ជិតមកដល់")}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-[#94A3B8] font-mono">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-[#3B82F6]" />
                      <span className="text-[#F8FAFC]">
                        {tr("Academic Year:", "ឆ្នាំសិក្សា៖")}{" "}
                        {sem.academicYear || "2025-2026"}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-[#94A3B8]">
                      <span>
                        {tr("Start:", "ចាប់ផ្តើម៖")} {sem.startDate}
                      </span>
                      <span>·</span>
                      <span>
                        {tr("End:", "បញ្ចប់៖")} {sem.endDate}
                      </span>
                    </div>
                  </div>

                  {/* Summary metrics */}
                  <div className="mt-4 grid grid-cols-2 gap-3 text-xs font-mono">
                    <div className="p-2.5 rounded-lg bg-[#07090D] border border-[#263247]">
                      <div className="text-[#94A3B8] text-[10px]">
                        {tr("Active Subjects", "មុខវិជ្ជាសកម្ម")}
                      </div>
                      <div className="text-base font-bold text-[#F8FAFC]">
                        {sem.subjectCount || 0}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-[#07090D] border border-[#263247]">
                      <div className="text-[#94A3B8] text-[10px]">
                        {tr("Held Sessions", "វគ្គបានរៀន")}
                      </div>
                      <div className="text-base font-bold text-[#F8FAFC]">
                        {sem.sessionCount || 0}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Semester actions */}
                <div className="mt-5 pt-3 border-t border-[#263247] flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleViewSemesterStats(sem.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] bg-[#1E293B] hover:bg-[#263247] border border-[#263247] rounded-lg transition-colors cursor-pointer"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-[#3B82F6]" />
                    <span>{tr("View Statistics", "មើលស្ថិតិ")}</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    {!sem.isActive && sem.status !== "COMPLETED" && (
                      <button
                        onClick={() => handleActivateSemester(sem.id, sem.name)}
                        className="px-2.5 py-1 text-xs font-semibold text-[#00C896] bg-[#00C896]/15 hover:bg-[#00C896]/25 border border-[#00C896]/30 rounded-lg transition-colors cursor-pointer"
                      >
                        {tr("Activate Term", "ដាក់ដំណើរការ")}
                      </button>
                    )}

                    {sem.status !== "COMPLETED" && (
                      <button
                        onClick={() => handleCompleteSemester(sem.id, sem.name)}
                        className="px-2.5 py-1 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] bg-[#1E293B] hover:bg-[#263247] border border-[#263247] rounded-lg transition-colors cursor-pointer"
                      >
                        {tr("Complete Term", "បញ្ចប់ឆមាស")}
                      </button>
                    )}

                    <button
                      onClick={() => handleOpenEditSemester(sem)}
                      className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg border border-[#263247] transition-colors cursor-pointer"
                      title={tr("Edit Semester", "កែប្រែឆមាស")}
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => setSemesterToDelete(sem)}
                      className="p-1.5 text-[#94A3B8] hover:text-rose-400 hover:bg-rose-500/10 rounded-lg border border-[#263247] transition-colors cursor-pointer"
                      title={tr(
                        "Delete Semester (Blocked if courses or sessions exist)",
                        "លុបឆមាស (ត្រូវបានរារាំងប្រសិនបើមានមុខវិជ្ជា ឬវគ្គសិក្សា)",
                      )}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL 1: ADD / EDIT SUBJECT */}
      {showSubjectModal && (
        <div className="fixed inset-0 z-50 bg-[#07090D]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0D1424] rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-[#263247]">
            <div className="px-6 py-4 bg-[#07090D] border-b border-[#263247] text-[#F8FAFC] flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingSubjectId
                  ? tr("Edit Subject Details", "កែប្រែព័ត៌មានលម្អិតមុខវិជ្ជា")
                  : tr("Create Course / Subject", "បង្កើតមុខវិជ្ជា")}
              </h3>
              <button
                onClick={() => setShowSubjectModal(false)}
                className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSubject} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr("Course Code *", "កូដមុខវិជ្ជា *")}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={tr("e.g. CS301", "ឧ. CS301")}
                    value={subCode}
                    onChange={(e) => setSubCode(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono uppercase bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr("Credits", "ចំនួនក្រេឌីត")}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={subCredits}
                    onChange={(e) => setSubCredits(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr("Subject Name *", "ឈ្មោះមុខវិជ្ជា *")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={tr(
                    "e.g. Advanced Web Engineering",
                    "ឧ. វិស្វកម្មវ៉ិបកម្រិតខ្ពស់",
                  )}
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr("Description", "ការពិពណ៌នា")}
                </label>
                <textarea
                  rows={2}
                  placeholder={tr(
                    "Course overview, syllabus focus, and prerequisites...",
                    "ទិដ្ឋភាពទូទៅមុខវិជ្ជា កម្មវិធីសិក្សា និងលក្ខខណ្ឌតម្រូវ...",
                  )}
                  value={subDescription}
                  onChange={(e) => setSubDescription(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr(
                      "Instructor / Lecturer *",
                      "សាស្ត្រាចារ្យ / គ្រូបង្រៀន *",
                    )}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={tr(
                      "e.g. Dr. Aris Thorne",
                      "ឧ. បណ្ឌិត សុខ តារា",
                    )}
                    value={subLecturer}
                    onChange={(e) => setSubLecturer(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr("Assigned Semester *", "ឆមាសសិក្សា *")}
                  </label>
                  <select
                    value={subSemesterId}
                    onChange={(e) => setSubSemesterId(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                  >
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr("Room / Lab", "បន្ទប់ / មន្ទីរពិសោធន៍")}
                </label>
                <input
                  type="text"
                  placeholder={tr("e.g. Lab 402", "ឧ. Lab 402")}
                  value={subRoom}
                  onChange={(e) => setSubRoom(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                />
              </div>

              <div className="space-y-3 p-3 rounded-lg bg-[#07090D]/70 border border-[#263247]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[#94A3B8]">
                    {tr("Schedule Days & Class Time", "ថ្ងៃសិក្សា និងម៉ោងរៀន")}
                  </label>
                  <span className="text-[10px] font-mono text-[#64748B]">
                    {tr("24h / AM-PM Time Picker", "ជ្រើសរើសម៉ោង AM/PM")}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {SCHEDULE_WEEKDAYS.map((day) => {
                    const selected = subDays.includes(day.key);
                    return (
                      <button
                        key={day.key}
                        type="button"
                        onClick={() => handleToggleDay(day.key)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                          selected
                            ? "bg-[#3B82F6] text-white border-[#3B82F6]"
                            : "bg-[#1E293B] text-[#94A3B8] border-[#263247] hover:text-[#F8FAFC]"
                        }`}
                      >
                        {day.short}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-[#94A3B8] mb-1">
                      {tr("Start Time", "ម៉ោងចាប់ផ្តើម")}
                    </label>
                    <input
                      type="time"
                      value={subStartTime}
                      onChange={(e) =>
                        handlePickerTimeChange(e.target.value, subEndTime)
                      }
                      className="w-full px-3 py-1.5 text-xs font-mono bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[#94A3B8] mb-1">
                      {tr("End Time", "ម៉ោងបញ្ចប់")}
                    </label>
                    <input
                      type="time"
                      value={subEndTime}
                      onChange={(e) =>
                        handlePickerTimeChange(subStartTime, e.target.value)
                      }
                      className="w-full px-3 py-1.5 text-xs font-mono bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-[#94A3B8] mb-1">
                    {tr("Schedule Summary", "សង្ខេបកាលវិភាគ")}
                  </label>
                  <input
                    type="text"
                    placeholder={tr(
                      "e.g. Sun · 18:28 - 20:00",
                      "ឧ. អាទិត្យ · 18:28 - 20:00",
                    )}
                    value={subSchedule}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSubSchedule(val);
                      setSubDays(extractScheduleWeekdays(val));
                      const slots = parseScheduleSlots(val, subRoom);
                      if (slots.length > 0) {
                        setSubStartTime(slots[0].startTime);
                        setSubEndTime(slots[0].endTime);
                      }
                    }}
                    className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                  />
                </div>

                {subDays.includes(getLocalWeekdayKey()) && (
                  <label className="flex items-center gap-2 pt-1 text-xs text-[#93C5FD] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={startSessionTodayOnSave}
                      onChange={(e) =>
                        setStartSessionTodayOnSave(e.target.checked)
                      }
                      className="w-4 h-4 rounded accent-[#00C896] cursor-pointer"
                    />
                    <span>
                      {tr(
                        "Start live QR attendance session for today immediately after saving",
                        "បើកវគ្គវត្តមាន QR ផ្ទាល់សម្រាប់ថ្ងៃនេះភ្លាមៗបន្ទាប់ពីរក្សាទុក",
                      )}
                    </span>
                  </label>
                )}
              </div>

              <div className="pt-4 border-t border-[#263247] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubjectModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg cursor-pointer"
                >
                  {tr("Cancel", "បោះបង់")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-bold rounded-lg shadow-sm cursor-pointer"
                >
                  {editingSubjectId
                    ? tr("Save Changes", "រក្សាទុកការផ្លាស់ប្តូរ")
                    : tr("Create Subject", "បង្កើតមុខវិជ្ជា")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ENROLLMENT ROSTER MANAGER */}
      {enrollmentSubject && (
        <div className="fixed inset-0 z-50 bg-[#07090D]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0D1424] rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden border border-[#263247]">
            <div className="px-6 py-4 bg-[#07090D] border-b border-[#263247] text-[#F8FAFC] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <span>
                    {tr(
                      "Student Enrollment Roster",
                      "បញ្ជីឈ្មោះនិស្សិតចុះឈ្មោះសិក្សា",
                    )}
                  </span>
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-[#1E293B] text-[#00C896] border border-[#00C896]/30">
                    {enrollmentSubject.code}
                  </span>
                </h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {enrollmentSubject.name}
                </p>
              </div>
              <button
                onClick={() => setEnrollmentSubject(null)}
                className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* Currently Enrolled Students */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
                    {tr("Enrolled Students", "និស្សិតបានចុះឈ្មោះ")} (
                    {enrolledStudents.length})
                  </h4>
                  <span className="text-[11px] text-[#94A3B8] font-mono">
                    {tr(
                      "Only enrolled students can scan QR",
                      "មានតែនិស្សិតបានចុះឈ្មោះទេទើបអាចស្កេន QR បាន",
                    )}
                  </span>
                </div>

                {enrolledStudents.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] italic p-3 bg-[#07090D] rounded-lg border border-dashed border-[#263247]">
                    {tr(
                      "No students currently enrolled in this subject. Select students below to enroll.",
                      "មិនទាន់មាននិស្សិតចុះឈ្មោះក្នុងមុខវិជ្ជានេះនៅឡើយទេ។ សូមជ្រើសរើសនិស្សិតខាងក្រោមដើម្បីចុះឈ្មោះ។",
                    )}
                  </p>
                ) : (
                  <div className="border border-[#263247] rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-[#07090D] border-b border-[#263247] font-semibold text-[#94A3B8]">
                        <tr>
                          <th className="py-2 px-3 text-left">
                            {tr("Student ID", "អត្តលេខនិស្សិត")}
                          </th>
                          <th className="py-2 px-3 text-left">
                            {tr("Name", "ឈ្មោះ")}
                          </th>
                          <th className="py-2 px-3 text-left">
                            {tr("Email", "អ៊ីមែល")}
                          </th>
                          <th className="py-2 px-3 text-right">
                            {tr("Action", "សកម្មភាព")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#263247]">
                        {enrolledStudents.map((stu, idx) => (
                          <tr
                            key={`${stu.studentId || stu.studentCode || "stu"}-${idx}`}
                            className="hover:bg-[#1E293B]/60"
                          >
                            <td className="py-2 px-3 font-mono text-[#3B82F6]">
                              {stu.studentCode}
                            </td>
                            <td className="py-2 px-3 font-semibold text-[#F8FAFC]">
                              {stu.name}
                            </td>
                            <td className="py-2 px-3 text-[#94A3B8] font-mono text-[11px]">
                              {stu.email}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <button
                                onClick={() =>
                                  handleDropStudent(stu.studentId, stu.name)
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
                              >
                                <UserMinus className="w-3 h-3" />
                                <span>{tr("Drop", "ដកចេញ")}</span>
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Batch Enrollment for Available Students */}
              <div className="pt-4 border-t border-[#263247]">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC]">
                      {tr(
                        "Available Class Students",
                        "និស្សិតក្នុងថ្នាក់ដែលអាចចុះឈ្មោះបាន",
                      )}{" "}
                      ({availableStudents.length})
                    </h4>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">
                      {tr(
                        `Select students from university class roster to enroll into ${enrollmentSubject.code}`,
                        `ជ្រើសរើសនិស្សិតពីបញ្ជីថ្នាក់សាកលវិទ្យាល័យដើម្បីចុះឈ្មោះចូល ${enrollmentSubject.code}`,
                      )}
                    </p>
                  </div>

                  {availableStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={handleSelectAllStudents}
                      className="text-xs font-semibold text-[#3B82F6] hover:text-blue-400 cursor-pointer underline"
                    >
                      {selectedStudentIdsToEnroll.length ===
                      availableStudents.length
                        ? tr("Deselect All", "ដកការជ្រើសរើសទាំងអស់")
                        : tr("Select All", "ជ្រើសរើសទាំងអស់")}
                    </button>
                  )}
                </div>

                {availableStudents.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] italic p-3 bg-[#07090D] rounded-lg border border-[#263247]">
                    {tr(
                      "All registered class students are already enrolled in this course.",
                      "និស្សិតដែលបានចុះបញ្ជីទាំងអស់ត្រូវបានចុះឈ្មោះក្នុងមុខវិជ្ជានេះរួចហើយ។",
                    )}
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="max-h-48 overflow-y-auto border border-[#263247] rounded-lg divide-y divide-[#263247]">
                      {availableStudents.map((s) => (
                        <label
                          key={s.id}
                          className="flex items-center justify-between p-2.5 hover:bg-[#1E293B]/60 cursor-pointer text-xs"
                        >
                          <div className="flex items-center gap-2.5">
                            <input
                              type="checkbox"
                              checked={selectedStudentIdsToEnroll.includes(
                                s.id,
                              )}
                              onChange={() => handleToggleSelectStudent(s.id)}
                              className="w-4 h-4 rounded accent-[#3B82F6] cursor-pointer"
                            />
                            <div>
                              <span className="font-semibold text-[#F8FAFC]">
                                {s.name}
                              </span>
                              <span className="ml-2 font-mono text-[11px] text-[#3B82F6]">
                                {s.studentCode}
                              </span>
                            </div>
                          </div>
                          <span className="text-[11px] font-mono text-[#94A3B8]">
                            {s.email}
                          </span>
                        </label>
                      ))}
                    </div>

                    <div className="flex justify-end">
                      <button
                        onClick={handleBatchEnroll}
                        disabled={
                          selectedStudentIdsToEnroll.length === 0 ||
                          isSubmittingEnrollment
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#00C896] hover:bg-[#00b085] text-[#07090D] text-xs font-bold rounded-lg shadow-sm disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>
                          {isSubmittingEnrollment
                            ? tr("Enrolling...", "កំពុងចុះឈ្មោះ...")
                            : tr(
                                `Enroll ${selectedStudentIdsToEnroll.length} Selected Student(s)`,
                                `ចុះឈ្មោះនិស្សិតដែលបានជ្រើស ${selectedStudentIdsToEnroll.length} នាក់`,
                              )}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: SUBJECT ATTENDANCE HISTORY & DETAILS */}
      {selectedSubjectDetail && (
        <div className="fixed inset-0 z-50 bg-[#07090D]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0D1424] rounded-xl shadow-2xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden border border-[#263247]">
            <div className="px-6 py-4 bg-[#07090D] border-b border-[#263247] text-[#F8FAFC] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <span>
                    {selectedSubjectDetail.subject.code} ·{" "}
                    {selectedSubjectDetail.subject.name}
                  </span>
                  <span className="text-xs font-normal text-[#94A3B8]">
                    ({selectedSubjectDetail.subject.semesterName})
                  </span>
                </h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {tr("Instructor:", "គ្រូបង្រៀន៖")}{" "}
                  {selectedSubjectDetail.subject.lecturer} ·{" "}
                  {selectedSubjectDetail.subject.credits}{" "}
                  {tr("Credits", "ក្រេឌីត")} ·{" "}
                  {selectedSubjectDetail.subject.room}
                </p>
              </div>
              <button
                onClick={() => setSelectedSubjectDetail(null)}
                className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {/* Attendance Sessions History */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC] mb-3">
                  {tr("Historical Lecture Sessions", "ប្រវត្តិវគ្គសិក្សា")} (
                  {selectedSubjectDetail.sessionHistory.length})
                </h4>

                {selectedSubjectDetail.sessionHistory.length === 0 ? (
                  <p className="text-xs text-[#94A3B8] italic p-4 bg-[#07090D] rounded-lg border border-[#263247]">
                    {tr(
                      "No attendance sessions have been created for this course yet.",
                      "មិនទាន់មានវគ្គវត្តមានត្រូវបានបង្កើតសម្រាប់មុខវិជ្ជានេះនៅឡើយទេ។",
                    )}
                  </p>
                ) : (
                  <div className="border border-[#263247] rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-[#07090D] border-b border-[#263247] font-semibold text-[#94A3B8]">
                        <tr>
                          <th className="py-2 px-3 text-left">
                            {tr("Date", "កាលបរិច្ឆេទ")}
                          </th>
                          <th className="py-2 px-3 text-left">
                            {tr("Topic", "ប្រធានបទ")}
                          </th>
                          <th className="py-2 px-3 text-center">
                            {tr("Status", "ស្ថានភាព")}
                          </th>
                          <th className="py-2 px-3 text-center">Pr</th>
                          <th className="py-2 px-3 text-center">P</th>
                          <th className="py-2 px-3 text-center">E</th>
                          <th className="py-2 px-3 text-center">A</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#263247]">
                        {selectedSubjectDetail.sessionHistory.map((s: any) => (
                          <tr key={s.id} className="hover:bg-[#1E293B]/60">
                            <td className="py-2 px-3 font-mono text-[#94A3B8]">
                              {s.sessionDate}
                            </td>
                            <td className="py-2 px-3 font-medium text-[#F8FAFC]">
                              {s.topic}
                            </td>
                            <td className="py-2 px-3 text-center">
                              <span
                                className={`text-[10px] font-mono px-2 py-0.5 rounded ${s.status === "ACTIVE" ? "bg-[#00C896]/15 text-[#00C896]" : "bg-[#1E293B] text-[#94A3B8]"}`}
                              >
                                {s.status === "ACTIVE"
                                  ? tr("ACTIVE", "កំពុងបើក")
                                  : s.status === "CLOSED"
                                    ? tr("CLOSED", "បានបិទ")
                                    : s.status}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-center font-mono font-bold text-[#00C896]">
                              {s.presentCount}
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-[#3B82F6]">
                              {s.permissionCount}
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-[#F59E0B]">
                              {s.excusedCount}
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-rose-400">
                              {s.absentCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Enrolled Students Breakdown */}
              <div className="pt-4 border-t border-[#263247]">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#F8FAFC] mb-3">
                  {tr(
                    "Enrolled Students Performance",
                    "លទ្ធផលវត្តមាននិស្សិតចុះឈ្មោះ",
                  )}{" "}
                  ({selectedSubjectDetail.enrolledStudents.length})
                </h4>

                <div className="border border-[#263247] rounded-lg overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-[#07090D] border-b border-[#263247] font-semibold text-[#94A3B8]">
                      <tr>
                        <th className="py-2 px-3 text-left">
                          {tr("Student", "និស្សិត")}
                        </th>
                        <th className="py-2 px-3 text-left">
                          {tr("Major", "ជំនាញ")}
                        </th>
                        <th className="py-2 px-3 text-center">
                          {tr("Sessions", "វគ្គសិក្សា")}
                        </th>
                        <th className="py-2 px-3 text-right">
                          {tr("Attendance Rate", "អត្រាវត្តមាន")}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#263247]">
                      {selectedSubjectDetail.enrolledStudents.map(
                        (stu: any, idx: number) => (
                          <tr
                            key={`${stu.id || stu.studentId || "stu"}-${idx}`}
                            className="hover:bg-[#1E293B]/60"
                          >
                            <td className="py-2 px-3">
                              <div className="font-semibold text-[#F8FAFC]">
                                {stu.name}
                              </div>
                              <div className="font-mono text-[11px] text-[#3B82F6]">
                                {stu.studentId}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-[#94A3B8]">
                              {stu.major}
                            </td>
                            <td className="py-2 px-3 text-center font-mono text-[#F8FAFC]">
                              {stu.totalRecorded}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold">
                              <span
                                className={
                                  stu.attendanceRate < 80
                                    ? "text-rose-400"
                                    : "text-[#00C896]"
                                }
                              >
                                {stu.attendanceRate}%
                              </span>
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: CREATE SEMESTER */}
      {showSemesterModal && (
        <div className="fixed inset-0 z-50 bg-[#07090D]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0D1424] rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-[#263247]">
            <div className="px-6 py-4 bg-[#07090D] border-b border-[#263247] text-[#F8FAFC] flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingSemesterId
                  ? tr("Edit University Semester", "កែប្រែឆមាសសាកលវិទ្យាល័យ")
                  : tr("Create University Semester", "បង្កើតឆមាសសាកលវិទ្យាល័យ")}
              </h3>
              <button
                onClick={() => setShowSemesterModal(false)}
                className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSemester} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr("Semester Title *", "ចំណងជើងឆមាស *")}
                </label>
                <input
                  type="text"
                  required
                  placeholder={tr(
                    "e.g. Academic Year 2026-2027 · Semester 1",
                    "ឧ. ឆ្នាំសិក្សា ២០២៦-២០២៧ · ឆមាសទី ១",
                  )}
                  value={semName}
                  onChange={(e) => setSemName(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                  {tr("Academic Year", "ឆ្នាំសិក្សា")}
                </label>
                <input
                  type="text"
                  placeholder={tr("e.g. 2026-2027", "ឧ. 2026-2027")}
                  value={semAcademicYear}
                  onChange={(e) => setSemAcademicYear(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr("Start Date *", "កាលបរិច្ឆេទចាប់ផ្តើម *")}
                  </label>
                  <input
                    type="date"
                    required
                    value={semStartDate}
                    onChange={(e) => setSemStartDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#94A3B8] mb-1">
                    {tr("End Date *", "កាលបរិច្ឆេទបញ្ចប់ *")}
                  </label>
                  <input
                    type="date"
                    required
                    value={semEndDate}
                    onChange={(e) => setSemEndDate(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-[#1E293B] border border-[#263247] text-[#F8FAFC] rounded-lg focus:outline-hidden focus:ring-1 focus:ring-[#3B82F6]"
                  />
                </div>
              </div>

              {!editingSemesterId && (
                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="semIsActive"
                    checked={semIsActive}
                    onChange={(e) => setSemIsActive(e.target.checked)}
                    className="w-4 h-4 rounded accent-[#3B82F6] cursor-pointer"
                  />
                  <label
                    htmlFor="semIsActive"
                    className="text-xs text-[#F8FAFC] cursor-pointer"
                  >
                    {tr(
                      "Set as current active semester immediately",
                      "កំណត់ជាឆមាសសកម្មបច្ចុប្បន្នភ្លាមៗ",
                    )}
                  </label>
                </div>
              )}

              <div className="pt-4 border-t border-[#263247] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSemesterModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg cursor-pointer"
                >
                  {tr("Cancel", "បោះបង់")}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#3B82F6] hover:bg-blue-600 text-white text-xs font-bold rounded-lg shadow-sm cursor-pointer"
                >
                  {editingSemesterId
                    ? tr("Save Changes", "រក្សាទុកការផ្លាស់ប្តូរ")
                    : tr("Create Semester", "បង្កើតឆមាស")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5: SEMESTER STATS */}
      {selectedSemesterStats && (
        <div className="fixed inset-0 z-50 bg-[#07090D]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#0D1424] rounded-xl shadow-2xl max-w-lg w-full overflow-hidden border border-[#263247]">
            <div className="px-6 py-4 bg-[#07090D] border-b border-[#263247] text-[#F8FAFC] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold">
                  {tr("Semester Statistical Overview", "ទិដ្ឋភាពស្ថិតិឆមាស")}
                </h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  {selectedSemesterStats.semester.name}
                </p>
              </div>
              <button
                onClick={() => setSelectedSemesterStats(null)}
                className="p-1 text-[#94A3B8] hover:text-[#F8FAFC] rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 font-mono">
                <div className="p-3 rounded-lg bg-[#07090D] border border-[#263247]">
                  <div className="text-[#94A3B8] text-[10px]">
                    {tr("Total Courses", "មុខវិជ្ជាសរុប")}
                  </div>
                  <div className="text-xl font-bold text-[#F8FAFC]">
                    {selectedSemesterStats.totalSubjects}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#07090D] border border-[#263247]">
                  <div className="text-[#94A3B8] text-[10px]">
                    {tr("Held Sessions", "វគ្គបានរៀន")}
                  </div>
                  <div className="text-xl font-bold text-[#F8FAFC]">
                    {selectedSemesterStats.totalSessions}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#07090D] border border-[#263247]">
                  <div className="text-[#94A3B8] text-[10px]">
                    {tr("Attendance Records", "កំណត់ត្រាវត្តមាន")}
                  </div>
                  <div className="text-xl font-bold text-[#F8FAFC]">
                    {selectedSemesterStats.totalRecords}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-[#00C896]/10 border border-[#00C896]/30">
                  <div className="text-[#00C896] text-[10px]">
                    {tr("Overall Attendance", "វត្តមានសរុប")}
                  </div>
                  <div className="text-xl font-bold text-[#00C896]">
                    {selectedSemesterStats.overallAttendanceRate}%
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-[#07090D] border border-[#263247] text-[#94A3B8] space-y-1">
                <div>
                  {tr("Academic Term Status:", "ស្ថានភាពឆមាសសិក្សា៖")}{" "}
                  <strong className="text-[#F8FAFC] font-mono">
                    {selectedSemesterStats.semester.status}
                  </strong>
                </div>
                <div>
                  {tr("Dates:", "កាលបរិច្ឆេទ៖")}{" "}
                  {selectedSemesterStats.semester.startDate} {tr("to", "ដល់")}{" "}
                  {selectedSemesterStats.semester.endDate}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Delete Subject */}
      <ConfirmDialog
        isOpen={!!subjectToDelete}
        title={tr("Delete Course / Subject?", "លុបមុខវិជ្ជានេះ?")}
        message={tr(
          `Are you sure you want to permanently delete course "${subjectToDelete?.code} - ${subjectToDelete?.name}"? This action cannot be undone.`,
          `តើអ្នកប្រាកដថាចង់លុបមុខវិជ្ជា "${subjectToDelete?.code} - ${subjectToDelete?.name}" ជាអចិន្ត្រៃយ៍មែនទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។`,
        )}
        consequence={tr(
          "If attendance session records exist under this subject, deletion will be blocked to maintain historical student attendance records.",
          "ប្រសិនបើមានកំណត់ត្រាវគ្គវត្តមានក្រោមមុខវិជ្ជានេះ ការលុបនឹងត្រូវបានរារាំងដើម្បីរក្សាទុកកំណត់ត្រាវត្តមានប្រវត្តិសាស្ត្ររបស់និស្សិត។",
        )}
        confirmLabel={tr("Delete Subject", "លុបមុខវិជ្ជា")}
        cancelLabel={tr("Cancel", "បោះបង់")}
        variant="danger"
        isLoading={isDeletingSubject}
        onConfirm={handleConfirmDeleteSubject}
        onCancel={() => setSubjectToDelete(null)}
      />

      {/* Confirmation Dialog: Delete Semester */}
      <ConfirmDialog
        isOpen={!!semesterToDelete}
        title={tr("Delete Academic Semester?", "លុបឆមាសសិក្សា?")}
        message={tr(
          `Are you sure you want to delete semester "${semesterToDelete?.name}"? This action cannot be undone.`,
          `តើអ្នកប្រាកដថាចង់លុបឆមាស "${semesterToDelete?.name}" មែនទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។`,
        )}
        consequence={tr(
          "Semesters containing active or historical courses and lecture sessions cannot be deleted to preserve academic catalog records.",
          "ឆមាសដែលមានមុខវិជ្ជា និងវគ្គសិក្សាសកម្ម ឬប្រវត្តិសាស្ត្រមិនអាចលុបបានទេ ដើម្បីរក្សាទុកកំណត់ត្រាសិក្សា។",
        )}
        confirmLabel={tr("Delete Semester", "លុបឆមាស")}
        cancelLabel={tr("Cancel", "បោះបង់")}
        variant="danger"
        isLoading={isDeletingSemester}
        onConfirm={handleConfirmDeleteSemester}
        onCancel={() => setSemesterToDelete(null)}
      />
    </div>
  );
};
