import { Router, Response } from 'express';
import { db, STATUS_CODE_MAP, AttendanceStatus } from '../db.js';
import { requireAuth, requireMonitor, AuthRequest } from '../auth.js';

const router = Router();

// GET /api/attendance/my - Student's own attendance statistics and records
router.get('/my', requireAuth, (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const allRecords = db.getRecordsByStudent(userId);
  const allSessions = db.getSessions();
  const allSubjects = db.getSubjects();

  // Sort sessions by date descending
  const history = allRecords
    .map((rec) => {
      const session = allSessions.find((s) => s.id === rec.sessionId);
      const subject = session ? allSubjects.find((sub) => sub.id === session.subjectId) : null;

      return {
        id: rec.id,
        sessionId: rec.sessionId,
        status: rec.status as AttendanceStatus,
        displayCode: STATUS_CODE_MAP[rec.status as AttendanceStatus] || 'A',
        checkInTime: rec.checkInTime,
        method: rec.method,
        notes: rec.notes,
        sessionDate: session?.sessionDate || 'N/A',
        startTime: session?.startTime || '',
        endTime: session?.endTime || '',
        topic: session?.topic || 'Class Session',
        subjectCode: subject?.code || 'N/A',
        subjectName: subject?.name || 'Class',
        room: subject?.room || 'TBA',
      };
    })
    .sort((a, b) => (b.sessionDate + b.startTime).localeCompare(a.sessionDate + a.startTime));

  const total = allRecords.length;
  const present = allRecords.filter((r) => r.status === 'PRESENT').length;
  const permission = allRecords.filter((r) => r.status === 'PERMISSION').length;
  const excused = allRecords.filter((r) => r.status === 'EXCUSED').length;
  const absent = allRecords.filter((r) => r.status === 'ABSENT').length;

  const attendanceRate = total > 0 ? Math.round((present / total) * 100) : 100;
  const isLowAttendance = total >= 3 && attendanceRate < 80;

  // Breakdown by subject
  const subjectStats = allSubjects.map((sub) => {
    const subSessions = allSessions.filter((s) => s.subjectId === sub.id).map((s) => s.id);
    const subRecords = allRecords.filter((r) => subSessions.includes(r.sessionId));
    const subTotal = subRecords.length;
    const subPresent = subRecords.filter((r) => r.status === 'PRESENT').length;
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
      total,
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
});

// GET /api/attendance/overview - Class Monitor top-level dashboard statistics
router.get('/overview', requireAuth, requireMonitor, (_req: AuthRequest, res: Response) => {
  const students = db.getUsers().filter((u) => u.role === 'STUDENT');
  const sessions = db.getSessions();
  const records = db.getAttendanceRecords();
  const subjects = db.getSubjects();

  const totalStudents = students.length;
  const totalSessions = sessions.length;

  const totalPr = records.filter((r) => r.status === 'PRESENT').length;
  const totalP = records.filter((r) => r.status === 'PERMISSION').length;
  const totalE = records.filter((r) => r.status === 'EXCUSED').length;
  const totalA = records.filter((r) => r.status === 'ABSENT').length;

  const avgAttendance =
    records.length > 0 ? Math.round((totalPr / records.length) * 100) : 100;

  // Find students with low attendance (< 80%)
  const lowAttendanceStudents = students
    .map((stu) => {
      const stuRecs = records.filter((r) => r.studentId === stu.id);
      const pr = stuRecs.filter((r) => r.status === 'PRESENT').length;
      const rate = stuRecs.length > 0 ? Math.round((pr / stuRecs.length) * 100) : 100;
      return {
        id: stu.id,
        name: stu.name,
        studentId: stu.studentId,
        email: stu.email,
        phone: stu.phone,
        total: stuRecs.length,
        present: pr,
        absent: stuRecs.filter((r) => r.status === 'ABSENT').length,
        rate,
      };
    })
    .filter((s) => s.total >= 3 && s.rate < 80);

  // Subject statistics
  const subjectBreakdown = subjects.map((sub) => {
    const subSessions = sessions.filter((s) => s.subjectId === sub.id).map((s) => s.id);
    const subRecs = records.filter((r) => subSessions.includes(r.sessionId));
    const pr = subRecs.filter((r) => r.status === 'PRESENT').length;
    const rate = subRecs.length > 0 ? Math.round((pr / subRecs.length) * 100) : 100;

    return {
      code: sub.code,
      name: sub.name,
      sessionCount: subSessions.length,
      attendanceRate: rate,
    };
  });

  // Recent 5 sessions
  const recentSessions = sessions.slice(0, 5).map((s) => {
    const sub = subjects.find((sb) => sb.id === s.subjectId);
    const recs = records.filter((r) => r.sessionId === s.id);
    return {
      id: s.id,
      topic: s.topic,
      subjectCode: sub?.code || 'N/A',
      subjectName: sub?.name || 'Class',
      date: s.sessionDate,
      status: s.status,
      presentCount: recs.filter((r) => r.status === 'PRESENT').length,
      totalCount: recs.length,
    };
  });

  res.json({
    success: true,
    kpis: {
      totalStudents,
      totalSessions,
      avgAttendance,
      lowAttendanceCount: lowAttendanceStudents.length,
      statusCounts: {
        present: totalPr,
        permission: totalP,
        excused: totalE,
        absent: totalA,
      },
    },
    lowAttendanceStudents,
    subjectBreakdown,
    recentSessions,
  });
});

// GET /api/attendance/audit-logs - Class Monitor audit logs
router.get('/audit-logs', requireAuth, requireMonitor, (_req: AuthRequest, res: Response) => {
  const logs = db.getAuditLogs();
  const sessions = db.getSessions();
  const subjects = db.getSubjects();

  const enrichedLogs = logs.map((log) => {
    const session = sessions.find((s) => s.id === log.sessionId);
    const subject = session ? subjects.find((sb) => sb.id === session.subjectId) : null;
    return {
      ...log,
      sessionDate: session?.sessionDate || 'N/A',
      subjectCode: subject?.code || 'N/A',
      subjectName: subject?.name || 'Class Session',
      prevDisplayCode: STATUS_CODE_MAP[log.previousStatus],
      newDisplayCode: STATUS_CODE_MAP[log.newStatus],
    };
  });

  res.json({
    success: true,
    logs: enrichedLogs,
  });
});

export default router;
