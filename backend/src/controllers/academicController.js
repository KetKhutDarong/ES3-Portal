import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import { db } from '../config/db.js';
import { ROLES } from '../constants/roles.js';
import { ATTENDANCE_STATUS, STATUS_CODE_MAP } from '../constants/status.js';
import { generateSecureToken, hashToken, hashPassword } from '../utils/hash.js';
import { sendStudentInvitationEmail } from '../services/emailService.js';
import { ENV, resolvePublicAppUrl } from '../config/env.js';

function normalizeJoinedDate(value) {
  if (value === undefined) return { provided: false, value: undefined };
  if (value === null) return { provided: true, value: null };
  const trimmed = String(value).trim();
  if (!trimmed) return { provided: true, value: null };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return { provided: true, error: 'Join date must be formatted as YYYY-MM-DD.' };
  }
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    return { provided: true, error: 'Join date is not a valid calendar date.' };
  }
  return { provided: true, value: trimmed };
}

// ==========================================
// SEMESTER CONTROLLERS
// ==========================================

export async function getSemesters(req, res) {
  try {
    const semesters = db.getSemesters();
    const subjects = db.getSubjects();
    const sessions = db.getSessions();

    const enriched = semesters.map((sem) => {
      const semSubjects = subjects.filter((s) => s.semesterId === sem.id);
      const semSessions = sessions.filter((s) => s.semesterId === sem.id);
      return {
        ...sem,
        subjectCount: semSubjects.length,
        sessionCount: semSessions.length,
      };
    });

    res.json({ success: true, semesters: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createSemester(req, res) {
  try {
    const { name, academicYear, startDate, endDate, isActive } = req.body;

    if (!name || !startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: 'Semester name, start date, and end date are required.',
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      return res.status(400).json({ success: false, message: 'Invalid start or end date format.' });
    }

    if (start >= end) {
      return res.status(400).json({
        success: false,
        message: 'Start date must be strictly before end date.',
      });
    }

    const newSemester = {
      id: `sem-${Date.now()}`,
      name: name.trim(),
      academicYear: academicYear?.trim() || `${start.getFullYear()}-${end.getFullYear()}`,
      startDate,
      endDate,
      status: isActive ? 'ACTIVE' : 'UPCOMING',
      isActive: Boolean(isActive),
      createdAt: new Date().toISOString(),
    };

    if (newSemester.isActive) {
      // Deactivate other semesters
      db.getSemesters().forEach((s) => {
        s.isActive = false;
        if (s.status === 'ACTIVE') s.status = 'UPCOMING';
      });
    }

    db.addSemester(newSemester);
    res.status(201).json({
      success: true,
      message: 'Semester created successfully.',
      semester: newSemester,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateSemester(req, res) {
  try {
    const { id } = req.params;
    const { name, academicYear, startDate, endDate } = req.body;

    const sem = db.findSemesterById(id);
    if (!sem) {
      return res.status(404).json({ success: false, message: 'Semester not found.' });
    }

    if (startDate && endDate) {
      if (new Date(startDate) >= new Date(endDate)) {
        return res.status(400).json({
          success: false,
          message: 'Start date must be strictly before end date.',
        });
      }
    }

    const updates = {};
    if (name) updates.name = name.trim();
    if (academicYear) updates.academicYear = academicYear.trim();
    if (startDate) updates.startDate = startDate;
    if (endDate) updates.endDate = endDate;

    const updated = db.updateSemester(id, updates);
    res.json({ success: true, message: 'Semester updated successfully.', semester: updated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

export async function deleteSemester(req, res) {
  try {
    const { id } = req.params;
    const success = db.deleteSemester(id);
    if (!success) {
      return res.status(404).json({ success: false, message: 'Semester not found.' });
    }
    res.json({ success: true, message: 'Semester deleted successfully.' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

export async function activateSemester(req, res) {
  try {
    const { id } = req.params;
    const sem = db.activateSemester(id);
    res.json({
      success: true,
      message: `Semester "${sem.name}" is now the active academic term.`,
      semester: sem,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

export async function completeSemester(req, res) {
  try {
    const { id } = req.params;
    const sem = db.completeSemester(id);
    res.json({
      success: true,
      message: `Semester "${sem.name}" marked as COMPLETED. Historical data is preserved and locked for ordinary operations.`,
      semester: sem,
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

export async function getSemesterStats(req, res) {
  try {
    const { id } = req.params;
    const stats = db.getSemesterStats(id);
    if (!stats) {
      return res.status(404).json({ success: false, message: 'Semester not found.' });
    }
    res.json({ success: true, stats });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ==========================================
// SUBJECT CONTROLLERS
// ==========================================

export async function getSubjects(req, res) {
  try {
    const { search, semesterId, status } = req.query;
    let subjects = db.getSubjects();
    const semesters = db.getSemesters();
    const enrollments = db.getEnrollments();
    const sessions = db.getSessions();
    const records = db.getAttendanceRecords();

    if (semesterId) {
      subjects = subjects.filter((s) => s.semesterId === semesterId);
    }

    if (status === 'active') {
      subjects = subjects.filter((s) => s.isActive);
    } else if (status === 'inactive') {
      subjects = subjects.filter((s) => !s.isActive);
    }

    if (search) {
      const q = search.toLowerCase();
      subjects = subjects.filter(
        (s) =>
          s.code.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          (s.lecturer && s.lecturer.toLowerCase().includes(q))
      );
    }

    const semesterMap = new Map(semesters.map((s) => [s.id, s]));
    const enrolledCountBySub = new Map();
    for (const e of enrollments) {
      if (e.status === 'ENROLLED') {
        enrolledCountBySub.set(e.subjectId, (enrolledCountBySub.get(e.subjectId) || 0) + 1);
      }
    }

    const sessionSubjectMap = new Map();
    const sessionCountBySub = new Map();
    for (const s of sessions) {
      sessionSubjectMap.set(s.id, s.subjectId);
      sessionCountBySub.set(s.subjectId, (sessionCountBySub.get(s.subjectId) || 0) + 1);
    }

    const recStatsBySub = new Map();
    for (const r of records) {
      const subId = sessionSubjectMap.get(r.sessionId);
      if (!subId) continue;
      let st = recStatsBySub.get(subId);
      if (!st) {
        st = { total: 0, present: 0 };
        recStatsBySub.set(subId, st);
      }
      st.total++;
      if (r.status === ATTENDANCE_STATUS.PRESENT) st.present++;
    }

    const enriched = subjects.map((sub) => {
      const sem = semesterMap.get(sub.semesterId);
      const enrolledCount = enrolledCountBySub.get(sub.id) || 0;
      const sessionCount = sessionCountBySub.get(sub.id) || 0;
      const recStats = recStatsBySub.get(sub.id);
      const attendanceRate =
        recStats && recStats.total > 0 ? Math.round((recStats.present / recStats.total) * 100) : 100;

      return {
        ...sub,
        semesterName: sem ? sem.name : 'Unknown Term',
        enrolledCount,
        sessionCount,
        attendanceRate,
      };
    });

    res.json({ success: true, subjects: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getSubjectDetail(req, res) {
  try {
    const { id } = req.params;
    const subject = db.findSubjectById(id);
    if (!subject) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    const semester = db.findSemesterById(subject.semesterId);
    const enrollments = db.getEnrollmentsBySubject(subject.id);
    const users = db.getUsers();
    const sessions = db.getSessions().filter((s) => s.subjectId === subject.id);
    const records = db.getAttendanceRecords();

    // Map enrolled students with attendance rates for this subject
    const enrolledStudents = enrollments.map((enr) => {
      const student = users.find((u) => u.id === enr.studentId);
      const studentSubRecords = records.filter(
        (r) => r.studentId === enr.studentId && sessions.some((s) => s.id === r.sessionId)
      );
      const present = studentSubRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      const rate =
        studentSubRecords.length > 0 ? Math.round((present / studentSubRecords.length) * 100) : 100;

      return {
        id: student?.id || enr.studentId,
        studentId: student?.studentId || 'N/A',
        name: student?.name || 'Unknown Student',
        email: student?.email || 'N/A',
        phone: student?.phone || 'N/A',
        major: student?.major || 'N/A',
        enrolledAt: enr.enrolledAt,
        status: enr.status,
        attendanceRate: rate,
        totalRecorded: studentSubRecords.length,
      };
    });

    // Sessions history
    const sessionHistory = sessions.map((s) => {
      const sRecords = records.filter((r) => r.sessionId === s.id);
      return {
        id: s.id,
        sessionDate: s.sessionDate,
        startTime: s.startTime,
        endTime: s.endTime,
        topic: s.topic,
        status: s.status,
        presentCount: sRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length,
        permissionCount: sRecords.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length,
        excusedCount: sRecords.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length,
        absentCount: sRecords.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length,
      };
    });

    res.json({
      success: true,
      subject: {
        ...subject,
        semesterName: semester?.name || 'Academic Term',
      },
      enrolledStudents,
      sessionHistory,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createSubject(req, res) {
  try {
    const { code, name, description, lecturer, credits, room, schedule, periods, semesterId } = req.body;
    if (!code || !name || !lecturer || !semesterId) {
      return res.status(400).json({
        success: false,
        message: 'Subject code, name, lecturer, and semesterId are required.',
      });
    }

    const cleanCode = code.trim().toUpperCase();
    const existing = db.getSubjects().find(
      (s) => s.code.toUpperCase() === cleanCode && s.semesterId === semesterId
    );
    if (existing) {
      return res.status(400).json({
        success: false,
        message: `Subject code "${cleanCode}" already exists in the selected semester.`,
      });
    }

    const sanitizedPeriods = Array.isArray(periods)
      ? periods
          .filter((p) => p && p.startTime && p.endTime)
          .map((p, idx) => ({
            period: p.period || `P${idx + 1}`,
            startTime: String(p.startTime).trim(),
            endTime: String(p.endTime).trim(),
            room: String(p.room || room || 'Room 101').trim(),
          }))
      : undefined;

    const newSubject = {
      id: `sub-${Date.now()}`,
      code: cleanCode,
      name: name.trim(),
      description: description?.trim() || '',
      lecturer: lecturer.trim(),
      credits: Number(credits) || 3,
      room: room?.trim() || 'Room 101',
      schedule: schedule?.trim() || 'TBA',
      ...(sanitizedPeriods && sanitizedPeriods.length > 0 ? { periods: sanitizedPeriods } : {}),
      semesterId,
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    db.addSubject(newSubject);
    res.status(201).json({
      success: true,
      message: 'Subject created successfully.',
      subject: newSubject,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateSubject(req, res) {
  try {
    const { id } = req.params;
    const { code, name, description, lecturer, credits, room, schedule, periods, semesterId } = req.body;

    const subject = db.findSubjectById(id);
    if (!subject) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    const cleanCode = code ? code.trim().toUpperCase() : subject.code;
    const targetSem = semesterId || subject.semesterId;

    // Check duplicate code within semester
    const duplicate = db.getSubjects().find(
      (s) => s.id !== id && s.code.toUpperCase() === cleanCode && s.semesterId === targetSem
    );
    if (duplicate) {
      return res.status(400).json({
        success: false,
        message: `Subject code "${cleanCode}" is already in use by another subject in this semester.`,
      });
    }

    const sanitizedPeriods = Array.isArray(periods)
      ? periods
          .filter((p) => p && p.startTime && p.endTime)
          .map((p, idx) => ({
            period: p.period || `P${idx + 1}`,
            startTime: String(p.startTime).trim(),
            endTime: String(p.endTime).trim(),
            room: String(p.room || room || subject.room || 'Room 101').trim(),
          }))
      : undefined;

    const updates = {
      code: cleanCode,
      name: name ? name.trim() : subject.name,
      description: description !== undefined ? description.trim() : subject.description,
      lecturer: lecturer ? lecturer.trim() : subject.lecturer,
      credits: credits !== undefined ? Number(credits) : subject.credits,
      room: room ? room.trim() : subject.room,
      schedule: schedule ? schedule.trim() : subject.schedule,
      ...(sanitizedPeriods !== undefined ? { periods: sanitizedPeriods } : {}),
      semesterId: targetSem,
      updatedAt: new Date().toISOString(),
    };

    const updated = db.updateSubject(id, updates);
    res.json({ success: true, message: 'Subject updated successfully.', subject: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function toggleSubjectActive(req, res) {
  try {
    const { id } = req.params;
    const sub = db.toggleSubjectActive(id);
    if (!sub) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }
    res.json({
      success: true,
      message: `Subject is now ${sub.isActive ? 'Active' : 'Deactivated'}.`,
      subject: sub,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteSubject(req, res) {
  try {
    const { id } = req.params;
    // Calling db.deleteSubject will throw if historical sessions exist
    const success = db.deleteSubject(id);
    if (!success) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }
    res.json({ success: true, message: 'Subject deleted successfully.' });
  } catch (err) {
    // Graceful error handling for historical preservation rule
    res.status(400).json({ success: false, message: err.message });
  }
}

// ==========================================
// ENROLLMENT CONTROLLERS
// ==========================================

export async function getSubjectEnrollments(req, res) {
  try {
    const { id } = req.params;
    const subject = db.findSubjectById(id);
    if (!subject) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    const enrollments = db.getEnrollmentsBySubject(id);
    const users = db.getUsers();
    const allStudents = users.filter((u) => u.role === ROLES.STUDENT);

    const enrolledStudentIds = new Set(enrollments.map((e) => e.studentId));

    const enrolledList = enrollments.map((e) => {
      const student = users.find((u) => u.id === e.studentId);
      return {
        enrollmentId: e.id,
        studentId: e.studentId,
        studentCode: student?.studentId || 'N/A',
        name: student?.name || 'Unknown Student',
        email: student?.email || 'N/A',
        phone: student?.phone || 'N/A',
        major: student?.major || 'N/A',
        enrolledAt: e.enrolledAt,
        status: e.status,
      };
    });

    const notEnrolledList = allStudents
      .filter((s) => !enrolledStudentIds.has(s.id))
      .map((s) => ({
        id: s.id,
        studentCode: s.studentId,
        name: s.name,
        email: s.email,
        phone: s.phone,
        major: s.major,
      }));

    res.json({
      success: true,
      subjectCode: subject.code,
      subjectName: subject.name,
      enrolled: enrolledList,
      availableStudents: notEnrolledList,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function batchEnrollStudents(req, res) {
  try {
    const { id } = req.params; // subjectId
    const { studentIds } = req.body;

    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'studentIds must be a non-empty array of student IDs.',
      });
    }

    const subject = db.findSubjectById(id);
    if (!subject) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    const results = db.batchEnrollStudents(studentIds, id, subject.semesterId);

    res.json({
      success: true,
      message: `Successfully enrolled ${results.length} student(s) into ${subject.code}.`,
      enrolledCount: results.length,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function dropStudentEnrollment(req, res) {
  try {
    const { id } = req.params; // subjectId
    const { studentId } = req.body;

    if (!studentId) {
      return res.status(400).json({ success: false, message: 'studentId is required.' });
    }

    const subject = db.findSubjectById(id);
    if (!subject) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    const dropped = db.dropStudentEnrollment(studentId, id, subject.semesterId);
    if (!dropped) {
      return res.status(404).json({ success: false, message: 'Enrollment record not found.' });
    }

    res.json({
      success: true,
      message: 'Student enrollment updated to DROPPED. Historical attendance records are preserved.',
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ==========================================
// STUDENT DIRECTORY & MANAGEMENT
// ==========================================

export async function getStudentsDirectory(req, res) {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      sortBy = 'name',
      sortOrder = 'asc',
      status: statusFilter,
      major: majorFilter,
      year: yearFilter,
      subjectId: subjectFilter,
    } = req.query;

    let students = db.getUsers().filter((u) => u.role === ROLES.STUDENT);
    const records = db.getAttendanceRecords();
    const sessions = db.getSessions();
    const enrollments = db.getEnrollments();

    // 1. Filter by Enrollment in Subject if specified
    if (subjectFilter) {
      const enrolledStudentIds = new Set(
        enrollments.filter((e) => e.subjectId === subjectFilter && e.status === 'ENROLLED').map((e) => e.studentId)
      );
      students = students.filter((s) => enrolledStudentIds.has(s.id));
    }

    // 2. Filter by Active / Inactive / Pending Activation
    if (statusFilter === 'active') {
      students = students.filter((s) => s.isActive !== false && s.accountStatus === 'ACTIVE');
    } else if (statusFilter === 'inactive' || statusFilter === 'deactivated') {
      students = students.filter((s) => s.isActive === false || s.accountStatus === 'DEACTIVATED');
    } else if (statusFilter === 'invited' || statusFilter === 'pending' || statusFilter === 'pending_activation') {
      students = students.filter((s) => s.accountStatus === 'PENDING_ACTIVATION' || s.accountStatus === 'INVITED');
    }

    // 3. Filter by Major
    if (majorFilter) {
      students = students.filter((s) => s.major?.toLowerCase() === majorFilter.toLowerCase());
    }

    // 4. Filter by Academic Year
    if (yearFilter) {
      students = students.filter((s) => String(s.year) === String(yearFilter));
    }

    // 5. Search query (name, English/Khmer name, student ID, email, phone)
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      students = students.filter(
        (s) =>
          (s.name && s.name.toLowerCase().includes(q)) ||
          (s.nameEnglish && s.nameEnglish.toLowerCase().includes(q)) ||
          (s.nameKhmer && s.nameKhmer.toLowerCase().includes(q)) ||
          (s.studentId && s.studentId.toLowerCase().includes(q)) ||
          (s.email && s.email.toLowerCase().includes(q)) ||
          (s.phone && s.phone.toLowerCase().includes(q))
      );
    }

    // 6. Pre-group attendance counts per student in O(R) instead of O(S * R)
    const statsByStudent = new Map();
    for (const r of records) {
      let st = statsByStudent.get(r.studentId);
      if (!st) {
        st = { present: 0, permission: 0, excused: 0, absent: 0, total: 0 };
        statsByStudent.set(r.studentId, st);
      }
      st.total++;
      if (r.status === ATTENDANCE_STATUS.PRESENT) st.present++;
      else if (r.status === ATTENDANCE_STATUS.PERMISSION) st.permission++;
      else if (r.status === ATTENDANCE_STATUS.EXCUSED) st.excused++;
      else if (r.status === ATTENDANCE_STATUS.ABSENT) st.absent++;
    }

    let studentStats = students.map((stu) => {
      const st = statsByStudent.get(stu.id) || { present: 0, permission: 0, excused: 0, absent: 0, total: 0 };
      const presentCount = st.present;
      const permissionCount = st.permission;
      const excusedCount = st.excused;
      const absentCount = st.absent;
      const totalRecorded = st.total;

      const attendanceRate = totalRecorded > 0 ? Math.round((presentCount / totalRecorded) * 100) : 100;
      const isLowAttendance = totalRecorded >= 2 && attendanceRate < 80;

      // Never expose password or passwordHash
      return {
        id: stu.id,
        nameEnglish: stu.nameEnglish || stu.name,
        nameKhmer: stu.nameKhmer || '',
        name: stu.nameEnglish || stu.name,
        studentId: stu.studentId || 'N/A',
        dateOfBirth: stu.dateOfBirth || null,
        joinedDate: stu.joinedDate || null,
        email: stu.email || '',
        phone: stu.phone || '',
        gender: stu.gender || 'PREFER_NOT_TO_SAY',
        major: stu.major || 'Computer Science',
        department: stu.department || stu.major || 'Computer Science & Engineering',
        year: stu.year || 3,
        classGroup: stu.classGroup || '',
        profilePicture: stu.profilePicture || null,
        accountStatus: stu.accountStatus || (stu.isActive === false ? 'DEACTIVATED' : (stu.passwordHash ? 'ACTIVE' : 'PENDING_ACTIVATION')),
        isActive: stu.isActive !== false,
        isSubMonitor: Boolean(stu.isSubMonitor),
        mustChangePassword: Boolean(stu.mustChangePassword),
        activatedAt: stu.activatedAt || null,
        invitationDeliveryStatus: stu.invitationDeliveryStatus || 'NONE',
        invitationSentAt: stu.invitationSentAt || null,
        invitationExpiresAt: stu.invitationExpiresAt || null,
        totalSessions: totalRecorded,
        presentCount,
        permissionCount,
        excusedCount,
        absentCount,
        attendanceRate,
        isLowAttendance,
        createdAt: stu.createdAt,
      };
    });

    // 7. Sort
    studentStats.sort((a, b) => {
      let valA = a[sortBy] ?? '';
      let valB = b[sortBy] ?? '';
      if (typeof valA === 'string') valA = valA.toLowerCase();
      if (typeof valB === 'string') valB = valB.toLowerCase();
      if (valA < valB) return sortOrder === 'desc' ? 1 : -1;
      if (valA > valB) return sortOrder === 'desc' ? -1 : 1;
      return 0;
    });

    // 8. Paginate
    const totalRecords = studentStats.length;
    const pageNum = Math.max(1, parseInt(String(page), 10) || 1);
    const limitNum = Math.max(1, parseInt(String(limit), 10) || 20);
    const totalPages = Math.ceil(totalRecords / limitNum) || 1;
    const startIndex = (pageNum - 1) * limitNum;
    const paginatedStudents = studentStats.slice(startIndex, startIndex + limitNum);

    res.json({
      success: true,
      totalStudents: totalRecords,
      totalSessions: sessions.length,
      page: pageNum,
      limit: limitNum,
      totalPages,
      students: paginatedStudents,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getStudentById(req, res) {
  try {
    const { id } = req.params;
    const student = db.findUserById(id);
    if (!student || student.role !== ROLES.STUDENT) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    const records = db.getAttendanceRecords().filter((r) => r.studentId === student.id);
    const sessions = db.getSessions();
    const subjects = db.getSubjects();
    const enrollments = db.getEnrollments().filter((e) => e.studentId === student.id && e.status === 'ENROLLED');

    // Subject breakdown for this student
    const subjectBreakdown = enrollments.map((e) => {
      const sub = subjects.find((s) => s.id === e.subjectId);
      const subSessions = sessions.filter(
        (s) =>
          s.subjectId === e.subjectId &&
          s.status === 'CLOSED' &&
          (!student.joinedDate || s.sessionDate >= student.joinedDate)
      );
      const subSessionIds = subSessions.map((s) => s.id);
      const subRecords = records.filter((r) => subSessionIds.includes(r.sessionId));
      const presentCount = subRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      const rate = subRecords.length > 0 ? Math.round((presentCount / subRecords.length) * 100) : 100;
      return {
        subjectId: e.subjectId,
        subjectCode: sub?.code || 'N/A',
        subjectName: sub?.name || 'Course',
        room: sub?.room || 'TBA',
        lecturer: sub?.lecturer || 'TBA',
        totalHeldSessions: subSessions.length,
        presentCount,
        attendanceRate: rate,
      };
    });

    const presentCount = records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
    const permissionCount = records.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
    const excusedCount = records.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
    const absentCount = records.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
    const overallRate = records.length > 0 ? Math.round((presentCount / records.length) * 100) : 100;

    res.json({
      success: true,
      student: {
        id: student.id,
        nameEnglish: student.nameEnglish || student.name,
        nameKhmer: student.nameKhmer || '',
        name: student.nameEnglish || student.name,
        studentId: student.studentId || 'N/A',
        dateOfBirth: student.dateOfBirth || null,
        joinedDate: student.joinedDate || null,
        email: student.email || '',
        phone: student.phone || '',
        gender: student.gender || 'PREFER_NOT_TO_SAY',
        major: student.major || 'Computer Science',
        department: student.department || student.major || 'Computer Science & Engineering',
        classGroup: student.classGroup || '',
        year: student.year || 4,
        profilePicture: student.profilePicture || null,
        accountStatus: student.accountStatus || (student.isActive === false ? 'DEACTIVATED' : (student.passwordHash ? 'ACTIVE' : 'PENDING_ACTIVATION')),
        isActive: student.isActive !== false,
        mustChangePassword: Boolean(student.mustChangePassword),
        activatedAt: student.activatedAt || null,
        invitationDeliveryStatus: student.invitationDeliveryStatus || 'NONE',
        invitationSentAt: student.invitationSentAt || null,
        invitationExpiresAt: student.invitationExpiresAt || null,
        createdAt: student.createdAt,
      },
      stats: {
        totalRecords: records.length,
        presentCount,
        permissionCount,
        excusedCount,
        absentCount,
        attendanceRate: overallRate,
      },
      enrolledSubjects: subjectBreakdown,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateStudent(req, res) {
  try {
    const { id } = req.params;
    const {
      nameEnglish,
      nameKhmer,
      dateOfBirth,
      joinedDate,
      email,
      phone,
      studentId,
      gender,
      major,
      department,
      year,
      classGroup,
      isActive,
      accountStatus,
    } = req.body;

    const student = db.findUserById(id);
    if (!student || student.role !== ROLES.STUDENT) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    const parsedJoinedDate = normalizeJoinedDate(joinedDate);
    if (parsedJoinedDate.error) {
      return res.status(400).json({ success: false, message: parsedJoinedDate.error });
    }

    const allUsers = db.getUsers();

    // 1. Validate unique email (excluding self) if provided
    if (email && email.trim()) {
      const cleanEmail = email.trim().toLowerCase();
      const duplicateEmail = allUsers.find((u) => u.id !== id && u.email && u.email.toLowerCase() === cleanEmail);
      if (duplicateEmail) {
        return res.status(400).json({
          success: false,
          message: `Email "${cleanEmail}" is already registered to another user.`,
        });
      }
    }

    // 2. Validate unique phone (excluding self) if provided
    if (phone && phone.trim()) {
      const cleanPhone = phone.trim();
      const duplicatePhone = allUsers.find((u) => u.id !== id && u.phone && u.phone.trim() === cleanPhone);
      if (duplicatePhone) {
        return res.status(400).json({
          success: false,
          message: `Phone number "${cleanPhone}" is already registered to another user.`,
        });
      }
    }

    // 3. Validate unique studentId (excluding self)
    if (studentId) {
      const cleanCode = studentId.trim().toUpperCase();
      const duplicateCode = allUsers.find(
        (u) => u.id !== id && u.studentId && u.studentId.trim().toUpperCase() === cleanCode
      );
      if (duplicateCode) {
        return res.status(400).json({
          success: false,
          message: `Student ID "${cleanCode}" is already assigned to another student.`,
        });
      }
    }

    // Determine active status based on accountStatus if supplied
    let newIsActive = student.isActive !== false;
    let newAccountStatus = student.accountStatus || (student.passwordHash && student.activatedAt ? 'ACTIVE' : 'PENDING_ACTIVATION');

    if (accountStatus) {
      newAccountStatus = accountStatus === 'INVITED' ? 'PENDING_ACTIVATION' : accountStatus;
      if (newAccountStatus === 'DEACTIVATED') {
        newIsActive = false;
      } else if (newAccountStatus === 'ACTIVE' || newAccountStatus === 'PENDING_ACTIVATION') {
        newIsActive = true;
      }
    } else if (isActive !== undefined) {
      newIsActive = Boolean(isActive);
      newAccountStatus = newIsActive
        ? (student.accountStatus || (student.passwordHash && student.activatedAt ? 'ACTIVE' : 'PENDING_ACTIVATION'))
        : 'DEACTIVATED';
    }

    const isResettingToPending =
      newAccountStatus === 'PENDING_ACTIVATION' &&
      (student.accountStatus !== 'PENDING_ACTIVATION' ||
        Boolean(student.passwordHash) ||
        Boolean(student.activatedAt));

    const updates = {
      nameEnglish: nameEnglish ? nameEnglish.trim() : student.nameEnglish || student.name,
      name: nameEnglish ? nameEnglish.trim() : student.name,
      nameKhmer: nameKhmer !== undefined ? nameKhmer.trim() : student.nameKhmer,
      dateOfBirth: dateOfBirth !== undefined ? (dateOfBirth ? dateOfBirth.trim() : null) : student.dateOfBirth,
      joinedDate: parsedJoinedDate.provided ? parsedJoinedDate.value : student.joinedDate || null,
      email: email !== undefined ? (email ? email.trim().toLowerCase() : '') : student.email,
      phone: phone !== undefined ? phone.trim() : student.phone,
      studentId: studentId ? studentId.trim().toUpperCase() : student.studentId,
      gender: gender || student.gender || 'PREFER_NOT_TO_SAY',
      major: major ? major.trim() : student.major,
      department: department ? department.trim() : student.department || student.major,
      year: year !== undefined ? Number(year) : student.year,
      classGroup: classGroup !== undefined ? classGroup.trim() : student.classGroup || '',
      isActive: newIsActive,
      accountStatus: newAccountStatus,
      ...(isResettingToPending
        ? {
            passwordHash: null,
            activatedAt: null,
            emailVerified: false,
            pendingEmail: null,
            activationTokenHash: null,
            activationTokenExpires: null,
            activationTokenExpiresAt: null,
            invitationTokenHash: null,
            invitationExpiresAt: null,
            mustChangePassword: false,
            failedActivationAttempts: 0,
            activationLockedUntil: null,
            failedLoginAttempts: 0,
            loginLockedUntil: null,
            tokenVersion: (student.tokenVersion || 1) + 1,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    const updated = db.updateUser(id, updates);

    // Create Audit Log
    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: 'STUDENT_PROFILE_UPDATED',
      actorId: req.user.id,
      targetStudentId: id,
      previousStatus: student.accountStatus || 'ACTIVE',
      newStatus: updated.accountStatus,
      reason: `Class Monitor updated student profile (ID: ${updated.studentId})`,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: 'Student profile updated successfully. Historical records preserved.',
      student: {
        id: updated.id,
        nameEnglish: updated.nameEnglish,
        nameKhmer: updated.nameKhmer,
        name: updated.nameEnglish,
        studentId: updated.studentId,
        dateOfBirth: updated.dateOfBirth,
        joinedDate: updated.joinedDate || null,
        email: updated.email,
        phone: updated.phone,
        gender: updated.gender,
        major: updated.major,
        department: updated.department,
        year: updated.year,
        classGroup: updated.classGroup,
        isActive: updated.isActive,
        accountStatus: updated.accountStatus,
        mustChangePassword: Boolean(updated.mustChangePassword),
        activatedAt: updated.activatedAt || null,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function toggleStudentStatus(req, res) {
  try {
    const { id } = req.params;
    const student = db.findUserById(id);
    if (!student || student.role !== ROLES.STUDENT) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    const currentlyActive = student.isActive !== false && student.accountStatus !== 'DEACTIVATED';
    const newIsActive = !currentlyActive;
    const newAccountStatus = newIsActive
      ? (student.accountStatus === 'PENDING_ACTIVATION' || !student.passwordHash || !student.activatedAt
          ? 'PENDING_ACTIVATION'
          : 'ACTIVE')
      : 'DEACTIVATED';

    const updated = db.updateUser(id, {
      isActive: newIsActive,
      accountStatus: newAccountStatus,
      updatedAt: new Date().toISOString(),
    });

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: newIsActive ? 'STUDENT_ACTIVATED' : 'STUDENT_DEACTIVATED',
      actorId: req.user.id,
      targetStudentId: id,
      previousStatus: student.accountStatus || (currentlyActive ? 'ACTIVE' : 'DEACTIVATED'),
      newStatus: newAccountStatus,
      reason: `Account status changed by Class Monitor to ${newAccountStatus}`,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: `Student account is now ${newAccountStatus === 'DEACTIVATED' ? 'Deactivated' : 'Active'}.`,
      isActive: newIsActive,
      accountStatus: newAccountStatus,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function toggleStudentSubMonitor(req, res) {
  try {
    const { id } = req.params;
    const student = db.findUserById(id);
    if (!student || student.role !== ROLES.STUDENT) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    const nextVal =
      typeof req.body?.isSubMonitor === 'boolean'
        ? req.body.isSubMonitor
        : !Boolean(student.isSubMonitor);

    if (nextVal && (student.isActive === false || student.accountStatus === 'DEACTIVATED' || student.accountStatus === 'SUSPENDED')) {
      return res.status(400).json({
        success: false,
        message: 'Cannot assign Sub-Monitor access to a deactivated or suspended student account.',
      });
    }

    db.updateUser(id, {
      isSubMonitor: nextVal,
      updatedAt: new Date().toISOString(),
    });
    await db.flush();

    db.addAuditLog({
      id: `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: nextVal ? 'SUB_MONITOR_GRANTED' : 'SUB_MONITOR_REVOKED',
      actorId: req.user.id,
      changedById: req.user.id,
      changedByName: req.user.name,
      targetStudentId: id,
      studentId: id,
      studentName: student.nameEnglish || student.name || id,
      previousStatus: Boolean(student.isSubMonitor) ? 'SUB_MONITOR' : 'STUDENT',
      newStatus: nextVal ? 'SUB_MONITOR' : 'STUDENT',
      reason: nextVal
        ? 'Granted Sub-Monitor classroom-duty access (QR, Live Roster, Manual Override, Flag Review, Finalize) by Class Monitor.'
        : 'Revoked Sub-Monitor classroom-duty access by Class Monitor.',
      timestamp: new Date().toISOString(),
    });
    await db.flush();

    res.json({
      success: true,
      message: nextVal
        ? `${student.nameEnglish || student.name} is now assigned as Sub-Monitor.`
        : `Sub-Monitor access removed for ${student.nameEnglish || student.name}.`,
      isSubMonitor: nextVal,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * Class Monitor Creates Student Record & Corresponding Student Login Account
 * Required: studentId, nameEnglish, gender, dateOfBirth
 * Email and phone are strictly optional!
 * Initial status: PENDING_ACTIVATION
 */
export async function createStudent(req, res) {
  try {
    const {
      studentId,
      nameKhmer,
      nameEnglish,
      gender,
      dateOfBirth,
      joinedDate,
      email,
      phone,
      department,
      major,
      year,
      classGroup,
    } = req.body;

    // 1. Validate required fields
    if (!studentId || !studentId.trim()) {
      return res.status(400).json({ success: false, message: 'Student ID is required.' });
    }
    if (!nameEnglish || !nameEnglish.trim()) {
      return res.status(400).json({ success: false, message: 'English Full Name is required.' });
    }
    const cleanDob = dateOfBirth && typeof dateOfBirth === 'string' && dateOfBirth.trim() ? dateOfBirth.trim() : null;
    const parsedJoinedDate = normalizeJoinedDate(joinedDate);
    if (parsedJoinedDate.error) {
      return res.status(400).json({ success: false, message: parsedJoinedDate.error });
    }
    const cleanJoinedDate = parsedJoinedDate.provided ? parsedJoinedDate.value : null;
    const cleanStudentId = studentId.trim().toUpperCase();
    const cleanEnglish = nameEnglish.trim();
    const cleanKhmer = (nameKhmer || '').trim();
    const cleanEmail = email ? email.trim().toLowerCase() : '';
    const cleanPhone = phone ? phone.trim() : '';

    // Validate email format ONLY IF provided
    if (cleanEmail) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(cleanEmail)) {
        return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
      }
    }

    const allUsers = db.getUsers();

    // 2. Uniqueness checks
    if (allUsers.some((u) => u.studentId && u.studentId.trim().toUpperCase() === cleanStudentId)) {
      return res.status(409).json({
        success: false,
        message: `Student ID "${cleanStudentId}" is already assigned to an existing student.`,
      });
    }

    if (cleanEmail && allUsers.some((u) => u.email && u.email.trim().toLowerCase() === cleanEmail)) {
      return res.status(409).json({
        success: false,
        message: `Email "${cleanEmail}" is already registered to another user account.`,
      });
    }

    if (cleanPhone && allUsers.some((u) => u.phone && u.phone.trim() === cleanPhone)) {
      return res.status(409).json({
        success: false,
        message: `Phone number "${cleanPhone}" is already registered to another user account.`,
      });
    }

    const rawActivationToken = generateSecureToken(32);
    const hashedActivationToken = hashToken(rawActivationToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000); // 48 hours
    const origin = resolvePublicAppUrl(req);
    const activationLink = `${origin}/?activate=1&token=${rawActivationToken}`;

    // 3. Construct student record with status PENDING_ACTIVATION
    const newStudent = {
      id: `usr-stu-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      studentId: cleanStudentId,
      nameEnglish: cleanEnglish,
      name: cleanEnglish,
      nameKhmer: cleanKhmer,
      gender: gender || 'PREFER_NOT_TO_SAY',
      dateOfBirth: cleanDob,
      joinedDate: cleanJoinedDate,
      email: cleanEmail,
      phone: cleanPhone,
      major: (major || 'Computer Science').trim(),
      department: (department || major || 'Computer Science & Engineering').trim(),
      year: year ? Number(year) : 3,
      classGroup: (classGroup || '').trim(),
      role: ROLES.STUDENT,
      accountStatus: 'PENDING_ACTIVATION',
      isActive: true,
      emailVerified: false,
      passwordHash: null,
      failedActivationAttempts: 0,
      activationLockedUntil: null,
      activationTokenHash: hashedActivationToken,
      invitationTokenHash: hashedActivationToken,
      activationTokenExpiresAt: expiresAt.toISOString(),
      invitationExpiresAt: expiresAt.toISOString(),
      mustChangePassword: false,
      tokenVersion: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 4. Save in database
    db.addUser(newStudent);

    // 5. Audit log
    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: 'STUDENT_ACCOUNT_CREATED',
      actorId: req.user.id,
      targetStudentId: newStudent.id,
      previousStatus: 'NONE',
      newStatus: 'PENDING_ACTIVATION',
      reason: `Class Monitor created student account (${newStudent.studentId} - ${newStudent.nameEnglish}) with initial status PENDING_ACTIVATION.`,
      timestamp: new Date().toISOString(),
    });

    return res.status(201).json({
      success: true,
      message: `Student account for "${cleanEnglish}" (${cleanStudentId}) created successfully with initial status PENDING_ACTIVATION. The student can now activate their account using their Student ID and Date of Birth.`,
      student: {
        id: newStudent.id,
        studentId: newStudent.studentId,
        nameEnglish: newStudent.nameEnglish,
        nameKhmer: newStudent.nameKhmer,
        name: newStudent.nameEnglish,
        gender: newStudent.gender,
        dateOfBirth: newStudent.dateOfBirth,
        joinedDate: newStudent.joinedDate || null,
        email: newStudent.email,
        phone: newStudent.phone,
        major: newStudent.major,
        department: newStudent.department,
        year: newStudent.year,
        classGroup: newStudent.classGroup,
        role: newStudent.role,
        accountStatus: newStudent.accountStatus,
        isActive: newStudent.isActive,
        createdAt: newStudent.createdAt,
      },
      activationLink: ENV.NODE_ENV === 'test' || ENV.ENABLE_DEV_AUTH_PREVIEW ? activationLink : undefined,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * Class Monitor Generates Secure Temporary Password for Student (>=12 chars)
 * In response to Forgot Password / Password Reset request
 */
export async function resetStudentTemporaryPassword(req, res) {
  try {
    const { id } = req.params;
    const student = db.findUserById(id);

    if (!student || student.role !== ROLES.STUDENT) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    // Generate secure temporary password >= 12 chars (e.g. Temp# + 12 hex chars = 17 chars)
    const randomSuffix = crypto.randomBytes(6).toString('hex').toUpperCase();
    const tempPassword = `Temp#${randomSuffix}`;

    const newPasswordHash = hashPassword(tempPassword);

    const updated = db.updateUser(student.id, {
      passwordHash: newPasswordHash,
      mustChangePassword: true,
      accountStatus: 'ACTIVE',
      isActive: true,
      tokenVersion: (student.tokenVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    });

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: 'STUDENT_PASSWORD_RESET_BY_MONITOR',
      actorId: req.user.id,
      targetStudentId: student.id,
      previousStatus: student.accountStatus || 'ACTIVE',
      newStatus: 'ACTIVE',
      reason: `Class Monitor generated temporary password for student (${student.studentId} - ${student.nameEnglish || student.name}). Mandatory change required upon next login.`,
      timestamp: new Date().toISOString(),
    });

    return res.json({
      success: true,
      message: 'Temporary password generated successfully. Please provide this temporary password to the student securely. They will be required to change it upon first login.',
      temporaryPassword: tempPassword,
      student: {
        id: updated.id,
        studentId: updated.studentId,
        nameEnglish: updated.nameEnglish || updated.name,
        nameKhmer: updated.nameKhmer || '',
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * Delete student record (blocked if historical attendance records exist)
 */
export async function deleteStudent(req, res) {
  try {
    const { id } = req.params;
    const student = db.findUserById(id);
    if (!student || student.role !== ROLES.STUDENT) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    const success = db.deleteUser(id);
    if (!success) {
      return res.status(404).json({ success: false, message: 'Student record could not be deleted.' });
    }

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: 'STUDENT_ACCOUNT_DELETED',
      actorId: req.user.id,
      targetStudentId: id,
      previousStatus: student.accountStatus || 'ACTIVE',
      newStatus: 'DELETED',
      reason: `Class Monitor deleted student record (${student.studentId} - ${student.nameEnglish || student.name})`,
      timestamp: new Date().toISOString(),
    });

    return res.json({
      success: true,
      message: `Student record "${student.nameEnglish || student.name}" (${student.studentId}) was deleted successfully.`,
    });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message });
  }
}

/**
 * Resend Invitation Email to a Student
 */
export async function resendInvitation(req, res) {
  try {
    const { id } = req.params;
    const student = db.findUserById(id);
    if (!student || student.role !== ROLES.STUDENT) {
      return res.status(404).json({ success: false, message: 'Student account not found.' });
    }

    // Generate fresh single-use invitation token
    const rawInvitationToken = generateSecureToken(32);
    const hashedInvitationToken = hashToken(rawInvitationToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);

    const origin = resolvePublicAppUrl(req);
    const activationLink = `${origin}/?activate=1&token=${rawInvitationToken}`;

    let emailResult = { sent: false, simulated: false };
    let deliveryStatus = 'SIMULATED';
    let deliveryError = null;

    try {
      emailResult = await sendStudentInvitationEmail(
        student.email,
        student.nameEnglish || student.name,
        activationLink,
        48
      );
      deliveryStatus = emailResult.sent ? 'DELIVERED' : 'SIMULATED';
    } catch (mailErr) {
      deliveryStatus = 'FAILED';
      deliveryError = mailErr.message;
    }

    const updated = db.updateUser(student.id, {
      accountStatus: student.accountStatus === 'DEACTIVATED' ? 'DEACTIVATED' : 'INVITED',
      invitationTokenHash: hashedInvitationToken,
      invitationExpiresAt: expiresAt.toISOString(),
      invitationSentAt: new Date().toISOString(),
      invitationDeliveryStatus: deliveryStatus,
      invitationDeliveryError: deliveryError,
      updatedAt: new Date().toISOString(),
    });

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: 'STUDENT_INVITATION_RESENT',
      actorId: req.user.id,
      targetStudentId: student.id,
      previousStatus: student.accountStatus || 'INVITED',
      newStatus: updated.accountStatus,
      reason: `Class Monitor resent activation invitation link. Delivery: ${deliveryStatus}`,
      timestamp: new Date().toISOString(),
    });

    return res.json({
      success: true,
      message:
        deliveryStatus === 'FAILED'
          ? `Failed to deliver invitation email: ${deliveryError}. You can retry shortly.`
          : `Activation invitation successfully resent to ${student.email}.`,
      deliveryStatus,
      activationLink: ENV.NODE_ENV === 'test' || ENV.ENABLE_DEV_AUTH_PREVIEW ? activationLink : undefined,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * Bulk Import Students via Excel or CSV
 */
export async function importStudents(req, res) {
  try {
    const { students: rawStudents } = req.body;
    if (!Array.isArray(rawStudents) || rawStudents.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'A list of student records is required for bulk import.',
      });
    }

    const allUsers = db.getUsers();
    const existingIds = new Set(allUsers.filter((u) => u.studentId).map((u) => u.studentId.trim().toUpperCase()));
    const existingEmails = new Set(allUsers.filter((u) => u.email).map((u) => u.email.trim().toLowerCase()));

    const imported = [];
    const failed = [];
    const seenBatchIds = new Set();
    const seenBatchEmails = new Set();

    const origin = req.get('origin') || `${req.protocol}://${req.get('host')}` || 'http://localhost:3000';
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    for (let i = 0; i < rawStudents.length; i++) {
      const row = rawStudents[i];
      const rowNum = i + 1;
      const studentId = (row.studentId || row['Student ID'] || row['student_id'] || '').trim().toUpperCase();
      const nameEnglish = (row.nameEnglish || row['English Full Name'] || row['Name in English'] || row['name'] || '').trim();
      const nameKhmer = (row.nameKhmer || row['Khmer Full Name'] || row['Name in Khmer'] || '').trim();
      const dateOfBirth = (row.dateOfBirth || row['Date of Birth'] || row['DOB'] || row['dob'] || '').trim() || null;
      const email = (row.email || row['Email'] || row['Email Address'] || '').trim().toLowerCase();
      const phone = (row.phone || row['Phone Number'] || row['Phone'] || '').trim();
      const gender = (row.gender || row['Gender'] || 'PREFER_NOT_TO_SAY').trim().toUpperCase();
      const major = (row.major || row['Department or Major'] || row['Department'] || row['Major'] || 'Computer Science').trim();
      const year = Number(row.year || row['Academic Year'] || row['Year'] || 3);
      const classGroup = (row.classGroup || row['Class or Group'] || row['Group'] || row['Class'] || '').trim();

      // Required validation
      if (!studentId) {
        failed.push({ rowNum, studentId: studentId || 'N/A', nameEnglish, email, error: 'Student ID is missing' });
        continue;
      }
      if (!nameEnglish) {
        failed.push({ rowNum, studentId, nameEnglish: 'N/A', email, error: 'English Full Name is missing' });
        continue;
      }
      if (email && !emailRegex.test(email)) {
        failed.push({ rowNum, studentId, nameEnglish, email, error: 'Invalid email format' });
        continue;
      }

      // Duplicate checks in DB
      if (existingIds.has(studentId)) {
        failed.push({ rowNum, studentId, nameEnglish, email, error: `Student ID "${studentId}" already exists in database` });
        continue;
      }
      if (email && existingEmails.has(email)) {
        failed.push({ rowNum, studentId, nameEnglish, email, error: `Email "${email}" is already registered in database` });
        continue;
      }

      // Duplicate checks in current batch
      if (seenBatchIds.has(studentId)) {
        failed.push({ rowNum, studentId, nameEnglish, email, error: `Duplicate Student ID "${studentId}" inside import file` });
        continue;
      }
      if (email && seenBatchEmails.has(email)) {
        failed.push({ rowNum, studentId, nameEnglish, email, error: `Duplicate email "${email}" inside import file` });
        continue;
      }

      seenBatchIds.add(studentId);
      if (email) seenBatchEmails.add(email);

      const newStudent = {
        id: `usr-stu-${Date.now()}-${i}-${Math.floor(Math.random() * 1000)}`,
        studentId,
        nameEnglish,
        name: nameEnglish,
        nameKhmer,
        dateOfBirth,
        gender: ['MALE', 'FEMALE', 'OTHER'].includes(gender) ? gender : 'PREFER_NOT_TO_SAY',
        email,
        phone,
        major,
        department: major,
        year: year >= 1 && year <= 6 ? year : 3,
        classGroup,
        role: ROLES.STUDENT,
        accountStatus: 'PENDING_ACTIVATION',
        isActive: true,
        emailVerified: false,
        passwordHash: null,
        failedActivationAttempts: 0,
        activationLockedUntil: null,
        activationTokenHash: null,
        activationTokenExpiresAt: null,
        mustChangePassword: false,
        tokenVersion: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      db.addUser(newStudent);
      existingIds.add(studentId);
      if (email) existingEmails.add(email);

      imported.push({
        id: newStudent.id,
        studentId: newStudent.studentId,
        nameEnglish: newStudent.nameEnglish,
        nameKhmer: newStudent.nameKhmer,
        dateOfBirth: newStudent.dateOfBirth,
        email: newStudent.email,
        phone: newStudent.phone,
        accountStatus: newStudent.accountStatus,
      });
    }

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: 'STUDENTS_BULK_IMPORTED',
      actorId: req.user.id,
      previousStatus: 'BATCH',
      newStatus: 'PENDING_ACTIVATION',
      reason: `Class Monitor bulk imported students with initial status PENDING_ACTIVATION. Success: ${imported.length}, Failed: ${failed.length}.`,
      timestamp: new Date().toISOString(),
    });

    return res.json({
      success: true,
      message: `Bulk import completed: ${imported.length} student account(s) created in PENDING_ACTIVATION status, ${failed.length} record(s) failed.`,
      totalProcessed: rawStudents.length,
      successCount: imported.length,
      failedCount: failed.length,
      imported,
      failed,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

/**
 * Download sample student import template (.xlsx or .csv)
 */
export async function getImportTemplate(req, res) {
  try {
    const { format = 'xlsx' } = req.query;

    const headers = [
      'Student ID',
      'Khmer Full Name',
      'English Full Name',
      'Gender',
      'Email',
      'Phone Number',
      'Department or Major',
      'Academic Year',
      'Class or Group',
    ];

    const sampleRows = [
      [
        'STU-2001',
        'សុក វិបុល',
        'Sok Vibol',
        'MALE',
        'vibol.sok@university.edu',
        '+855 12 111 222',
        'Computer Science',
        '3',
        'CS-Year3-A',
      ],
      [
        'STU-2002',
        'កែវ ធីតា',
        'Keo Thida',
        'FEMALE',
        'thida.keo@university.edu',
        '+855 12 333 444',
        'Software Engineering',
        '3',
        'SE-Year3-B',
      ],
      [
        'STU-2003',
        'ជា វឌ្ឍនៈ',
        'Chea Vathana',
        'MALE',
        'vathana.chea@university.edu',
        '+855 12 555 666',
        'Data Science',
        '2',
        'DS-Year2-A',
      ],
    ];

    if (format === 'csv') {
      const csvLines = [
        headers.join(','),
        ...sampleRows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')),
      ];
      const csvBuffer = Buffer.concat([Buffer.from('\xEF\xBB\xBF', 'utf8'), Buffer.from(csvLines.join('\n'), 'utf8')]);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="student_import_template.csv"');
      return res.send(csvBuffer);
    }

    // Default to ExcelJS .xlsx
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Student Import Template');

    worksheet.columns = [
      { header: 'Student ID', key: 'studentId', width: 16 },
      { header: 'Khmer Full Name', key: 'nameKhmer', width: 22 },
      { header: 'English Full Name', key: 'nameEnglish', width: 24 },
      { header: 'Gender', key: 'gender', width: 14 },
      { header: 'Email', key: 'email', width: 28 },
      { header: 'Phone Number', key: 'phone', width: 18 },
      { header: 'Department or Major', key: 'major', width: 24 },
      { header: 'Academic Year', key: 'year', width: 16 },
      { header: 'Class or Group', key: 'classGroup', width: 18 },
    ];

    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF17324D' },
    };
    headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

    sampleRows.forEach((row) => {
      worksheet.addRow(row);
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="student_import_template.xlsx"');
    const buffer = await workbook.xlsx.writeBuffer();
    return res.send(buffer);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
