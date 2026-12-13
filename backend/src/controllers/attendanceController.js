import { db } from '../config/db.js';
import { ROLES } from '../constants/roles.js';
import { ATTENDANCE_STATUS, STATUS_CODE_MAP, STATUS_DESCRIPTIONS, CODE_TO_STATUS_MAP } from '../constants/status.js';
import {
  getCambodiaNowParts,
  doesSubjectRunOnWeekday,
  parseSubjectScheduleSlots,
} from '../utils/scheduleUtils.js';
import { computeReceiptCode } from './sessionController.js';

// ==========================================
// 1. ATTENDANCE HISTORY (WITH ADVANCED FILTERS & PAGINATION)
// ==========================================

export async function getAttendanceHistory(req, res) {
  try {
    const {
      page = 1,
      limit = 25,
      startDate,
      endDate,
      semesterId,
      subjectId,
      studentId: queryStudentId,
      search,
      status: statusFilter,
      sessionStatus,
    } = req.query;

    const user = req.user;
    const isStudent = user.role === ROLES.STUDENT;

    // Security scope: Students can ONLY view their own records
    const targetStudentId = isStudent ? user.id : queryStudentId;

    const records = db.getAttendanceRecords();
    const sessions = db.getSessions();
    const subjects = db.getSubjects();
    const semesters = db.getSemesters();
    const users = db.getUsers();

    // Map and enrich all records
    let enriched = records.map((rec) => {
      const session = sessions.find((s) => s.id === rec.sessionId);
      const subject = session ? subjects.find((sb) => sb.id === session.subjectId) : null;
      const semester = session ? semesters.find((sm) => sm.id === session.semesterId) : null;
      const student = users.find((u) => u.id === rec.studentId);

      const displayCode = STATUS_CODE_MAP[rec.status] || 'A';
      return {
        id: rec.id,
        sessionId: rec.sessionId,
        studentId: rec.studentId,
        studentCode: student?.studentId || 'N/A',
        nameKhmer: student?.nameKhmer || '',
        nameEnglish: student?.nameEnglish || student?.name || 'Unknown Student',
        gender: student?.gender || 'N/A',
        studentEmail: student?.email || '',
        status: rec.status,
        displayCode,
        statusLabel: STATUS_DESCRIPTIONS[displayCode] || rec.status,
        checkInTime: rec.checkInTime,
        method: rec.method,
        notes: rec.notes,
        sessionDate: session?.sessionDate || 'N/A',
        startTime: session?.startTime || '',
        endTime: session?.endTime || '',
        sessionTopic: session?.topic || 'Class Session',
        sessionStatus: session?.status || 'CLOSED',
        subjectId: subject?.id || '',
        subjectCode: subject?.code || 'N/A',
        subjectName: subject?.name || 'Class',
        room: subject?.room || 'TBA',
        semesterId: semester?.id || '',
        semesterName: semester?.name || 'Academic Term',
      };
    });

    // Filters
    if (targetStudentId) {
      enriched = enriched.filter((r) => r.studentId === targetStudentId);
    }

    if (semesterId) {
      enriched = enriched.filter((r) => r.semesterId === semesterId);
    }

    if (subjectId) {
      enriched = enriched.filter((r) => r.subjectId === subjectId);
    }

    if (startDate) {
      enriched = enriched.filter((r) => r.sessionDate >= startDate);
    }

    if (endDate) {
      enriched = enriched.filter((r) => r.sessionDate <= endDate);
    }

    if (sessionStatus) {
      enriched = enriched.filter((r) => r.sessionStatus === sessionStatus.toUpperCase());
    }

    if (statusFilter) {
      const upper = statusFilter.toUpperCase();
      const mapped = CODE_TO_STATUS_MAP[statusFilter] || upper;
      enriched = enriched.filter((r) => r.status === mapped || r.displayCode === statusFilter);
    }

    if (search) {
      const q = search.toLowerCase();
      enriched = enriched.filter(
        (r) =>
          r.nameEnglish.toLowerCase().includes(q) ||
          r.nameKhmer.toLowerCase().includes(q) ||
          r.studentCode.toLowerCase().includes(q) ||
          r.subjectCode.toLowerCase().includes(q) ||
          r.sessionTopic.toLowerCase().includes(q)
      );
    }

    // Sort by sessionDate descending, then startTime descending
    enriched.sort((a, b) => (b.sessionDate + b.startTime).localeCompare(a.sessionDate + a.startTime));

    // Summary counts for current filtered set
    const totalPresent = enriched.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
    const totalPermission = enriched.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
    const totalExcused = enriched.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
    const totalAbsent = enriched.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
    const totalRecords = enriched.length;
    const attendanceRate = totalRecords > 0 ? Math.round((totalPresent / totalRecords) * 100) : 100;

    // Pagination
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const totalPages = Math.ceil(totalRecords / limitNum) || 1;
    const paginatedRecords = enriched.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    res.json({
      success: true,
      records: paginatedRecords,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalRecords,
        totalPages,
      },
      summary: {
        total: totalRecords,
        present: totalPresent,
        permission: totalPermission,
        excused: totalExcused,
        absent: totalAbsent,
        attendanceRate,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ==========================================
// 2. ATTENDANCE STATISTICS & SERVER AGGREGATION
// ==========================================

export async function getAttendanceStatistics(req, res) {
  try {
    const { semesterId, subjectId, studentId: queryStudentId } = req.query;
    const user = req.user;
    const isStudent = user.role === ROLES.STUDENT;

    // Student scope constraint
    const targetStudentId = isStudent ? user.id : queryStudentId;

    let sessions = db.getSessions();
    const subjects = db.getSubjects();
    const records = db.getAttendanceRecords();
    const semesters = db.getSemesters();
    const allStudents = db.getUsers().filter((u) => u.role === ROLES.STUDENT);

    // Apply basic scope filters to sessions
    if (semesterId) {
      sessions = sessions.filter((s) => s.semesterId === semesterId);
    }
    if (subjectId) {
      sessions = sessions.filter((s) => s.subjectId === subjectId);
    }

    // Crucial rule: Finalized attendance calculations EXCLUDE open/unfinalized sessions!
    const finalizedSessions = sessions.filter((s) => s.status === 'CLOSED');
    const openSessions = sessions.filter((s) => s.status === 'ACTIVE');
    const finalizedSessionIds = new Set(finalizedSessions.map((s) => s.id));

    // Filter attendance records to those belonging to finalized eligible sessions
    let finalizedRecords = records.filter((r) => finalizedSessionIds.has(r.sessionId));
    if (targetStudentId) {
      finalizedRecords = finalizedRecords.filter((r) => r.studentId === targetStudentId);
    }

    // Counts
    const presentCount = finalizedRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
    const permissionCount = finalizedRecords.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
    const excusedCount = finalizedRecords.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
    const absentCount = finalizedRecords.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
    const totalFinalizedRecords = finalizedRecords.length;

    // Denominator calculation:
    // If calculating for single student: denominator = finalized eligible sessions they are enrolled in
    // If calculating class-wide: total student attendances in finalized sessions
    let standardRate = 100;
    let effectiveRate = 100;

    if (targetStudentId) {
      const studentFinalizedSessions = finalizedSessions.filter((s) =>
        db.isStudentEnrolled(targetStudentId, s.subjectId, s.semesterId)
      );
      const eligibleCount = studentFinalizedSessions.length;
      if (eligibleCount > 0) {
        standardRate = Math.min(100, Math.round((presentCount / eligibleCount) * 100));
        effectiveRate = Math.min(
          100,
          Math.round(((presentCount + permissionCount + excusedCount) / eligibleCount) * 100)
        );
      }
    } else {
      if (totalFinalizedRecords > 0) {
        standardRate = Math.min(100, Math.round((presentCount / totalFinalizedRecords) * 100));
        effectiveRate = Math.min(
          100,
          Math.round(((presentCount + permissionCount + excusedCount) / totalFinalizedRecords) * 100)
        );
      }
    }

    // Safe NaN & Infinity guards
    if (isNaN(standardRate) || !isFinite(standardRate)) standardRate = 100;
    if (isNaN(effectiveRate) || !isFinite(effectiveRate)) effectiveRate = 100;

    // Subject Breakdown Aggregation
    let filteredSubjects = subjects;
    if (semesterId) filteredSubjects = filteredSubjects.filter((s) => s.semesterId === semesterId);
    if (subjectId) filteredSubjects = filteredSubjects.filter((s) => s.id === subjectId);

    const subjectBreakdown = filteredSubjects.map((sub) => {
      const subFinalizedSessions = finalizedSessions.filter((s) => s.subjectId === sub.id);
      const subFinalizedIds = new Set(subFinalizedSessions.map((s) => s.id));
      let subRecs = finalizedRecords.filter((r) => subFinalizedIds.has(r.sessionId));
      if (targetStudentId) {
        subRecs = subRecs.filter((r) => r.studentId === targetStudentId);
      }

      const subPr = subRecs.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      const subP = subRecs.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
      const subE = subRecs.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
      const subA = subRecs.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;

      let subRate = 100;
      if (targetStudentId) {
        if (subFinalizedSessions.length > 0) {
          subRate = Math.min(100, Math.round((subPr / subFinalizedSessions.length) * 100));
        }
      } else {
        if (subRecs.length > 0) {
          subRate = Math.min(100, Math.round((subPr / subRecs.length) * 100));
        }
      }

      return {
        subjectId: sub.id,
        code: sub.code,
        name: sub.name,
        room: sub.room,
        lecturer: sub.lecturer,
        finalizedSessionsCount: subFinalizedSessions.length,
        openSessionsCount: sessions.filter((s) => s.subjectId === sub.id && s.status === 'ACTIVE').length,
        present: subPr,
        permission: subP,
        excused: subE,
        absent: subA,
        attendanceRate: isNaN(subRate) ? 100 : subRate,
      };
    });

    // Monthly Summaries Aggregation
    const monthlyMap = new Map();
    finalizedSessions.forEach((s) => {
      const monthKey = s.sessionDate.slice(0, 7); // e.g. "2026-10"
      if (!monthlyMap.has(monthKey)) {
        monthlyMap.set(monthKey, {
          month: monthKey,
          monthName: new Date(`${monthKey}-01`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          sessionCount: 0,
          present: 0,
          permission: 0,
          excused: 0,
          absent: 0,
        });
      }
      const item = monthlyMap.get(monthKey);
      item.sessionCount++;

      const sRecs = finalizedRecords.filter((r) => r.sessionId === s.id);
      item.present += sRecs.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      item.permission += sRecs.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
      item.excused += sRecs.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
      item.absent += sRecs.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
    });

    const monthlySummaries = Array.from(monthlyMap.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => {
        const total = m.present + m.permission + m.excused + m.absent;
        const rate = total > 0 ? Math.round((m.present / total) * 100) : 100;
        return {
          ...m,
          attendanceRate: isNaN(rate) ? 100 : rate,
        };
      });

    // Timeline Trends (Last 12 Sessions chronologically)
    const trends = finalizedSessions
      .slice(-12)
      .sort((a, b) => a.sessionDate.localeCompare(b.sessionDate))
      .map((s) => {
        const sRecs = finalizedRecords.filter((r) => r.sessionId === s.id);
        const pr = sRecs.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
        const p = sRecs.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
        const e = sRecs.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
        const a = sRecs.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
        const tot = sRecs.length;
        const rate = tot > 0 ? Math.round((pr / tot) * 100) : 100;

        return {
          sessionId: s.id,
          date: s.sessionDate,
          label: `${s.sessionDate} (${s.topic.slice(0, 15)})`,
          present: pr,
          permission: p,
          excused: e,
          absent: a,
          rate,
        };
      });

    res.json({
      success: true,
      metrics: {
        totalScheduledSessions: sessions.length,
        finalizedEligibleSessions: finalizedSessions.length,
        openUnfinalizedSessions: openSessions.length,
        totalStudents: targetStudentId ? 1 : allStudents.length,
        statusCounts: {
          present: presentCount,
          permission: permissionCount,
          excused: excusedCount,
          absent: absentCount,
          totalRecorded: totalFinalizedRecords,
        },
        standardAttendanceRate: standardRate,
        effectiveAttendanceRate: effectiveRate,
        formulaNotes: {
          standard: 'Standard Rate = Present Records (Pr) / Finalized Eligible Sessions × 100',
          effective: 'Effective Rate = (Pr + Permission + Excused) / Finalized Eligible Sessions × 100',
          exclusionRule: 'Open/unfinalized sessions and unmarked students in active sessions are strictly excluded from calculations.',
        },
      },
      subjectBreakdown,
      monthlySummaries,
      trends,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ==========================================
// 3. LOW ATTENDANCE ALERTS (CONFIGURABLE THRESHOLD)
// ==========================================

export async function getLowAttendanceAlerts(req, res) {
  try {
    const { threshold = 75, semesterId } = req.query;
    const thresholdNum = Math.max(50, Math.min(95, parseInt(threshold, 10) || 75));

    const students = db.getUsers().filter((u) => u.role === ROLES.STUDENT && u.isActive !== false);
    let sessions = db.getSessions();
    if (semesterId) sessions = sessions.filter((s) => s.semesterId === semesterId);
    const finalizedSessions = sessions.filter((s) => s.status === 'CLOSED');
    const finalizedIds = new Set(finalizedSessions.map((s) => s.id));
    const records = db.getAttendanceRecords().filter((r) => finalizedIds.has(r.sessionId));
    const subjects = db.getSubjects();

    const lowAttendanceAlerts = [];

    students.forEach((stu) => {
      // Calculate overall student performance
      const stuRecs = records.filter((r) => r.studentId === stu.id);
      const pr = stuRecs.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      const perm = stuRecs.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
      const exc = stuRecs.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
      const abs = stuRecs.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
      const totalRecorded = stuRecs.length;

      // Only flag students who have at least 2 finalized recorded sessions
      if (totalRecorded >= 2) {
        const studentRate = Math.round((pr / totalRecorded) * 100);

        if (studentRate < thresholdNum) {
          // Identify specific subjects where student is falling behind
          const subjectIssues = [];
          subjects.forEach((sub) => {
            const subSessIds = new Set(
              finalizedSessions.filter((s) => s.subjectId === sub.id).map((s) => s.id)
            );
            const subStuRecs = stuRecs.filter((r) => subSessIds.has(r.sessionId));
            if (subStuRecs.length >= 2) {
              const subPr = subStuRecs.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
              const subAbs = subStuRecs.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;
              const subRate = Math.round((subPr / subStuRecs.length) * 100);
              if (subRate < thresholdNum) {
                subjectIssues.push({
                  subjectId: sub.id,
                  subjectCode: sub.code,
                  subjectName: sub.name,
                  presentCount: subPr,
                  absentCount: subAbs,
                  eligibleSessions: subStuRecs.length,
                  attendanceRate: subRate,
                });
              }
            }
          });

          const isDisciplinary = studentRate < 60;

          lowAttendanceAlerts.push({
            studentId: stu.id,
            studentCode: stu.studentId,
            nameEnglish: stu.nameEnglish || stu.name,
            nameKhmer: stu.nameKhmer || '',
            email: stu.email,
            phone: stu.phone,
            major: stu.major || 'Computer Science',
            totalFinalizedSessions: totalRecorded,
            presentCount: pr,
            permissionCount: perm,
            excusedCount: exc,
            absentCount: abs,
            attendanceRate: studentRate,
            threshold: thresholdNum,
            alertLevel: isDisciplinary ? 'DISCIPLINARY' : 'WARNING',
            alertTitle: isDisciplinary
              ? 'Formal University Disciplinary Notice Level (<60%)'
              : `Informational Academic Warning (<${thresholdNum}%)`,
            subjectIssues,
            guidance: isDisciplinary
              ? 'Student is at immediate risk of semester exam ineligibility. Mandate Class Monitor intervention and dean referral.'
              : 'Informational alert to recommend counseling student regarding class attendance obligations.',
          });
        }
      }
    });

    // Sort by attendance rate ascending (worst first)
    lowAttendanceAlerts.sort((a, b) => a.attendanceRate - b.attendanceRate);

    res.json({
      success: true,
      threshold: thresholdNum,
      totalFlagged: lowAttendanceAlerts.length,
      alerts: lowAttendanceAlerts,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ==========================================
// 4. AUDIT LOGS VIEWER (WITH FILTERING & PAGINATION)
// ==========================================

export async function getAuditLogs(req, res) {
  try {
    const { page = 1, limit = 25, action, actorId, startDate, endDate, search } = req.query;

    const rawLogs = db.getAuditLogs();
    const sessions = db.getSessions();
    const subjects = db.getSubjects();

    let enriched = rawLogs.map((log) => {
      const session = sessions.find((s) => s.id === log.sessionId);
      const subject = session ? subjects.find((sb) => sb.id === session.subjectId) : null;

      return {
        ...log,
        sessionDate: session?.sessionDate || 'N/A',
        subjectCode: subject?.code || 'N/A',
        subjectName: subject?.name || 'Class Session',
        prevDisplayCode: log.previousStatus ? STATUS_CODE_MAP[log.previousStatus] || log.previousStatus : '-',
        newDisplayCode: log.newStatus ? STATUS_CODE_MAP[log.newStatus] || log.newStatus : '-',
      };
    });

    if (action) {
      enriched = enriched.filter((l) => (l.action || '').toUpperCase() === action.toUpperCase());
    }

    if (actorId) {
      enriched = enriched.filter((l) => l.changedById === actorId);
    }

    if (startDate) {
      enriched = enriched.filter((l) => l.timestamp >= startDate);
    }

    if (endDate) {
      enriched = enriched.filter((l) => l.timestamp <= endDate + 'T23:59:59.999Z');
    }

    if (search) {
      const q = search.toLowerCase();
      enriched = enriched.filter(
        (l) =>
          (l.studentName || '').toLowerCase().includes(q) ||
          (l.changedByName || '').toLowerCase().includes(q) ||
          (l.reason || '').toLowerCase().includes(q) ||
          (l.subjectCode || '').toLowerCase().includes(q)
      );
    }

    const totalLogs = enriched.length;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const totalPages = Math.ceil(totalLogs / limitNum) || 1;
    const paginatedLogs = enriched.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    res.json({
      success: true,
      logs: paginatedLogs,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total: totalLogs,
        totalPages,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// Student Self Overview
export async function getMyAttendance(req, res) {
  try {
    const userId = req.user.id;
    const records = db.getRecordsByStudent(userId);
    const sessions = db.getSessions();
    const subjects = db.getSubjects();

    const finalizedSessions = sessions.filter((s) => s.status === 'CLOSED');
    const finalizedIds = new Set(finalizedSessions.map((s) => s.id));
    const finalizedRecords = records.filter((r) => finalizedIds.has(r.sessionId));

    const history = records
      .map((rec) => {
        const session = sessions.find((s) => s.id === rec.sessionId);
        const subject = session ? subjects.find((sub) => sub.id === session.subjectId) : null;

        return {
          id: rec.id,
          sessionId: rec.sessionId,
          status: rec.status,
          displayCode: STATUS_CODE_MAP[rec.status] || 'A',
          checkInTime: rec.checkInTime,
          method: rec.method,
          receiptCode: rec.receiptCode || computeReceiptCode(rec),
          notes: rec.notes,
          sessionDate: session?.sessionDate || 'N/A',
          startTime: session?.startTime || '',
          endTime: session?.endTime || '',
          topic: session?.topic || 'Class Session',
          sessionStatus: session?.status || 'CLOSED',
          subjectCode: subject?.code || 'N/A',
          subjectName: subject?.name || 'Class',
          lecturer: subject?.lecturer || 'TBA',
          room: session?.room || subject?.room || 'TBA',
        };
      })
      .sort((a, b) => (b.sessionDate + b.startTime).localeCompare(a.sessionDate + a.startTime));

    const totalFinalized = finalizedRecords.length;
    const present = finalizedRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
    const permission = finalizedRecords.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
    const excused = finalizedRecords.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
    const absent = finalizedRecords.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;

    const attendanceRate = totalFinalized > 0 ? Math.round((present / totalFinalized) * 100) : 100;
    const isLowAttendance = totalFinalized >= 3 && attendanceRate < 75;

    const subjectStats = subjects.map((sub) => {
      const subSessions = finalizedSessions.filter((s) => s.subjectId === sub.id).map((s) => s.id);
      const subRecords = records.filter((r) => subSessions.includes(r.sessionId));
      const subTotal = subRecords.length;
      const subPresent = subRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      const rate = subTotal > 0 ? Math.round((subPresent / subTotal) * 100) : 100;

      return {
        subjectId: sub.id,
        code: sub.code,
        name: sub.name,
        totalSessions: subTotal,
        present: subPresent,
        rate,
      };
    });

    res.json({
      success: true,
      stats: {
        total: totalFinalized,
        present,
        permission,
        excused,
        absent,
        attendanceRate,
        isLowAttendance,
      },
      subjectStats,
      history,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

// ==========================================
// 6. MONITOR OVERVIEW (PATH 06 SECTION 1)
// ==========================================

export async function getMonitorOverview(req, res) {
  try {
    const students = db.getUsers().filter((u) => u.role === ROLES.STUDENT);
    const activeStudents = students.filter((u) => u.isActive !== false);
    const semesters = db.getSemesters();
    const activeSemester = semesters.find((s) => s.status === 'ACTIVE' || s.isActive) || semesters[0] || null;

    const subjects = db.getSubjects();
    const activeSubjects = activeSemester
      ? subjects.filter((s) => s.semesterId === activeSemester.id && s.isActive !== false)
      : subjects.filter((s) => s.isActive !== false);

    const sessions = db.getSessions();
    const heldSessions = sessions.filter((s) => s.status === 'CLOSED');

    // Today's date & weekday in Asia/Phnom_Penh (+07:00)
    const { dateStr: todayStr, weekday: todayWeekday } = getCambodiaNowParts();
    const todaySessions = sessions
      .filter((s) => s.sessionDate === todayStr)
      .map((s) => {
        const sub = subjects.find((sb) => sb.id === s.subjectId);
        const records = db.getRecordsBySession(s.id);
        const presentCount = records.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
        const totalEligible = db.getEnrollmentsBySubject(s.subjectId).length;
        return {
          id: s.id,
          subjectId: s.subjectId,
          subjectCode: sub?.code || 'N/A',
          subjectName: sub?.name || 'Class Session',
          room: s.room || sub?.room || 'TBA',
          sessionDate: s.sessionDate,
          startTime: s.startTime,
          endTime: s.endTime,
          status: s.status,
          topic: s.topic,
          checkedInCount: presentCount,
          totalEligible,
        };
      });

    // Active subjects whose weekly schedule includes today's weekday
    const todayScheduledSubjects = activeSubjects
      .filter((sub) => doesSubjectRunOnWeekday(sub, todayWeekday))
      .map((sub) => {
        const matchingToday = todaySessions.filter((s) => s.subjectId === sub.id);
        const enrolledCount = db.getEnrollmentsBySubject(sub.id).length;
        return {
          id: sub.id,
          code: sub.code,
          name: sub.name,
          lecturer: sub.lecturer || 'TBA',
          room: sub.room || 'TBA',
          schedule: sub.schedule || '',
          semesterId: sub.semesterId,
          enrolledCount,
          slots: parseSubjectScheduleSlots(sub),
          todaySessionIds: matchingToday.map((s) => s.id),
          hasSessionToday: matchingToday.length > 0,
          hasActiveSessionToday: matchingToday.some((s) => s.status === 'ACTIVE'),
        };
      });

    // Attendance rate across all closed/finalized sessions
    const heldSessionIds = heldSessions.map((s) => s.id);
    const allRecords = db.getAttendanceRecords();
    const heldRecords = allRecords.filter((r) => heldSessionIds.includes(r.sessionId));
    const presentCount = heldRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
    const permissionCount = heldRecords.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
    const excusedCount = heldRecords.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
    const absentCount = heldRecords.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length;

    const avgAttendanceRate = heldRecords.length > 0 ? Math.round((presentCount / heldRecords.length) * 100) : 0;

    // Students below 80% attendance threshold
    const lowAttendanceStudents = [];
    activeStudents.forEach((student) => {
      const studentRecords = heldRecords.filter((r) => r.studentId === student.id);
      if (studentRecords.length >= 2) {
        const pCount = studentRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
        const rate = Math.round((pCount / studentRecords.length) * 100);
        if (rate < 80) {
          lowAttendanceStudents.push({
            id: student.id,
            studentCode: student.studentId || 'N/A',
            nameEnglish: student.nameEnglish || student.name,
            nameKhmer: student.nameKhmer || '',
            email: student.email,
            phone: student.phone,
            major: student.major,
            year: student.year,
            totalSessions: studentRecords.length,
            presentCount: pCount,
            absentCount: studentRecords.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length,
            attendanceRate: rate,
            isCritical: rate < 65,
          });
        }
      }
    });

    // Recent activity (recent 10 audit logs)
    const auditLogs = db.getAuditLogs().slice(-10).reverse();
    const recentActivity = auditLogs.map((log) => {
      const actor = db.findUserById(log.actorId);
      const student = log.targetStudentId ? db.findUserById(log.targetStudentId) : null;
      return {
        id: log.id,
        action: log.action,
        timestamp: log.timestamp,
        actorName: actor?.nameEnglish || actor?.name || 'Class Monitor',
        studentName: student?.nameEnglish || student?.name || 'Student',
        previousStatus: log.previousStatus,
        newStatus: log.newStatus,
        reason: log.reason,
      };
    });

    // Subject breakdown
    const subjectAttendance = activeSubjects.map((sub) => {
      const subSessions = heldSessions.filter((s) => s.subjectId === sub.id);
      const subSessionIds = subSessions.map((s) => s.id);
      const subRecords = allRecords.filter((r) => subSessionIds.includes(r.sessionId));
      const p = subRecords.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
      return {
        subjectId: sub.id,
        code: sub.code,
        name: sub.name,
        sessionsCount: subSessions.length,
        attendanceRate: subRecords.length > 0 ? Math.round((p / subRecords.length) * 100) : 0,
      };
    });

    // Active live session if any currently active
    const activeSession = sessions.find((s) => s.status === 'ACTIVE') || null;

    // Build recent sessions summary
    const recentSessionsSummary = sessions
      .slice(-6)
      .reverse()
      .map((s) => {
        const sub = subjects.find((sb) => sb.id === s.subjectId);
        const recs = db.getRecordsBySession(s.id);
        const enr = db.getEnrollmentsBySubject(s.subjectId);
        return {
          id: s.id,
          topic: s.topic,
          subjectCode: sub?.code || 'N/A',
          subjectName: sub?.name || 'Session',
          date: s.sessionDate,
          status: s.status,
          presentCount: recs.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length,
          totalCount: enr.length,
        };
      });

    res.json({
      success: true,
      kpis: {
        totalStudents: activeStudents.length,
        totalSessions: heldSessions.length,
        avgAttendance: avgAttendanceRate,
        lowAttendanceCount: lowAttendanceStudents.length,
        statusCounts: {
          present: presentCount,
          permission: permissionCount,
          excused: excusedCount,
          absent: absentCount,
        },
      },
      totalActiveStudents: activeStudents.length,
      totalStudents: students.length,
      activeSemester: activeSemester
        ? {
            id: activeSemester.id,
            name: activeSemester.name,
            academicYear: activeSemester.academicYear,
            status: activeSemester.status,
            startDate: activeSemester.startDate,
            endDate: activeSemester.endDate,
          }
        : null,
      totalSubjects: activeSubjects.length,
      sessionsHeld: heldSessions.length,
      totalSessions: sessions.length,
      todaySessions,
      todayScheduledSubjects,
      todayDate: todayStr,
      todayWeekday,
      avgAttendanceRate,
      lowAttendanceCount: lowAttendanceStudents.length,
      lowAttendanceStudents,
      pendingLeaveRequestsCount: db.getLeaveRequests().filter((r) => r.status === 'PENDING').length,
      activeAnnouncementsCount: db.getAnnouncements().filter((a) => a.isPinned || !a.effectiveDate || a.effectiveDate >= todayStr).length,
      statusBreakdown: {
        present: presentCount,
        permission: permissionCount,
        excused: excusedCount,
        absent: absentCount,
      },
      recentActivity,
      recentSessions: recentSessionsSummary,
      subjectAttendance,
      subjectBreakdown: subjectAttendance,
      activeSession: activeSession
        ? {
            id: activeSession.id,
            subjectId: activeSession.subjectId,
            topic: activeSession.topic,
            sessionDate: activeSession.sessionDate,
            startTime: activeSession.startTime,
            endTime: activeSession.endTime,
            room: subjects.find((s) => s.id === activeSession.subjectId)?.room || 'Hall',
            subjectCode: subjects.find((s) => s.id === activeSession.subjectId)?.code || 'N/A',
            subjectName: subjects.find((s) => s.id === activeSession.subjectId)?.name || 'Class',
          }
        : null,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
