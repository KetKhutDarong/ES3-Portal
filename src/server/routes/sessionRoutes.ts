import { Router, Response } from 'express';
import QRCode from 'qrcode';
import crypto from 'crypto';
import {
  db,
  AttendanceSession,
  AttendanceRecord,
  AuditLog,
  STATUS_CODE_MAP,
  AttendanceStatus,
} from '../db.js';
import { requireAuth, requireMonitor, AuthRequest } from '../auth.js';

const router = Router();

// GET /api/sessions - List all sessions with counts
router.get('/', requireAuth, (_req: AuthRequest, res: Response) => {
  const sessions = db.getSessions();
  const subjects = db.getSubjects();
  const semesters = db.getSemesters();
  const allRecords = db.getAttendanceRecords();
  const totalEnrolled = db.getUsers().filter((u) => u.role === 'STUDENT').length;

  const enriched = sessions.map((s) => {
    const subject = subjects.find((sub) => sub.id === s.subjectId);
    const semester = semesters.find((sem) => sem.id === s.semesterId);
    const sessionRecords = allRecords.filter((r) => r.sessionId === s.id);

    const prCount = sessionRecords.filter((r) => r.status === 'PRESENT').length;
    const pCount = sessionRecords.filter((r) => r.status === 'PERMISSION').length;
    const eCount = sessionRecords.filter((r) => r.status === 'EXCUSED').length;
    const aCount = sessionRecords.filter((r) => r.status === 'ABSENT').length;

    return {
      ...s,
      subjectCode: subject?.code || 'N/A',
      subjectName: subject?.name || 'General Session',
      room: subject?.room || 'TBA',
      semesterName: semester?.name || 'Academic Semester',
      presentCount: prCount,
      permissionCount: pCount,
      excusedCount: eCount,
      absentCount: aCount,
      totalEnrolled,
      isExpired: new Date(s.qrExpiresAt).getTime() < Date.now(),
    };
  });

  res.json({ success: true, sessions: enriched });
});

// POST /api/sessions - Create attendance session (Class Monitor only)
router.post('/', requireAuth, requireMonitor, async (req: AuthRequest, res: Response) => {
  const { subjectId, semesterId, sessionDate, startTime, endTime, topic, qrDurationMinutes } =
    req.body;

  if (!subjectId || !sessionDate || !startTime || !endTime) {
    return res.status(400).json({
      success: false,
      message: 'Subject, Date, Start Time, and End Time are required.',
    });
  }

  const durationMin = Number(qrDurationMinutes) || 15;
  const qrExpiresAt = new Date(Date.now() + durationMin * 60 * 1000).toISOString();
  const qrSecret = crypto.randomBytes(16).toString('hex');
  const sessionId = `ses-${Date.now()}`;

  const newSession: AttendanceSession = {
    id: sessionId,
    subjectId,
    semesterId: semesterId || 'sem-2026-1',
    sessionDate,
    startTime,
    endTime,
    topic: topic?.trim() || 'Lecture & Attendance Verification',
    status: 'ACTIVE',
    qrSecret,
    qrExpiresAt,
    createdAt: new Date().toISOString(),
  };

  db.addSession(newSession);

  // Generate QR code Data URL
  // The QR code contains JSON payload: { sessionId, qrSecret, expiresAt }
  const qrPayload = JSON.stringify({
    sid: newSession.id,
    sec: newSession.qrSecret,
    exp: newSession.qrExpiresAt,
  });

  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 480,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  res.status(201).json({
    success: true,
    message: 'Attendance session created successfully.',
    session: newSession,
    qrDataUrl,
    qrPayload,
  });
});

// GET /api/sessions/:id - Get session details, QR code, and student attendance roster
router.get('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const sessionId = req.params.id;
  const session = db.findSessionById(sessionId);

  if (!session) {
    return res.status(404).json({ success: false, message: 'Session not found.' });
  }

  const subject = db.findSubjectById(session.subjectId);
  const students = db.getUsers().filter((u) => u.role === 'STUDENT');
  const sessionRecords = db.getRecordsBySession(sessionId);

  // QR code regeneration if session is active
  let qrDataUrl = null;
  const isExpired = new Date(session.qrExpiresAt).getTime() < Date.now();

  if (session.status === 'ACTIVE') {
    const qrPayload = JSON.stringify({
      sid: session.id,
      sec: session.qrSecret,
      exp: session.qrExpiresAt,
    });
    qrDataUrl = await QRCode.toDataURL(qrPayload, {
      width: 500,
      margin: 2,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
  }

  // Build complete roster of students with attendance status
  const roster = students.map((stu) => {
    const rec = sessionRecords.find((r) => r.studentId === stu.id);
    const status: AttendanceStatus | 'UNMARKED' = rec ? rec.status : 'UNMARKED';
    const displayCode = rec ? STATUS_CODE_MAP[rec.status] : '-';

    return {
      studentId: stu.id,
      studentCode: stu.studentId,
      name: stu.name,
      email: stu.email,
      phone: stu.phone,
      status,
      displayCode,
      checkInTime: rec?.checkInTime,
      method: rec?.method,
      notes: rec?.notes,
    };
  });

  res.json({
    success: true,
    session: {
      ...session,
      subjectCode: subject?.code || 'N/A',
      subjectName: subject?.name || 'Class Session',
      room: subject?.room || 'TBA',
      lecturer: subject?.lecturer || 'N/A',
      isExpired,
    },
    qrDataUrl,
    roster,
    summary: {
      totalStudents: students.length,
      present: sessionRecords.filter((r) => r.status === 'PRESENT').length,
      permission: sessionRecords.filter((r) => r.status === 'PERMISSION').length,
      excused: sessionRecords.filter((r) => r.status === 'EXCUSED').length,
      absent: sessionRecords.filter((r) => r.status === 'ABSENT').length,
      unmarked: roster.filter((r) => r.status === 'UNMARKED').length,
    },
  });
});

// POST /api/sessions/:id/refresh-qr - Dynamic refresh QR token (anti-spoofing)
router.post('/:id/refresh-qr', requireAuth, requireMonitor, async (req: AuthRequest, res: Response) => {
  const session = db.findSessionById(req.params.id);
  if (!session) {
    return res.status(404).json({ success: false, message: 'Session not found' });
  }

  if (session.status === 'CLOSED') {
    return res.status(400).json({ success: false, message: 'Cannot refresh QR for closed session.' });
  }

  const { extendMinutes } = req.body;
  const extension = Number(extendMinutes) || 10;
  const newSecret = crypto.randomBytes(16).toString('hex');
  const newExpiresAt = new Date(Date.now() + extension * 60 * 1000).toISOString();

  const updated = db.updateSession(session.id, {
    qrSecret: newSecret,
    qrExpiresAt: newExpiresAt,
  });

  const qrPayload = JSON.stringify({
    sid: session.id,
    sec: newSecret,
    exp: newExpiresAt,
  });

  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 500,
    margin: 2,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  res.json({
    success: true,
    message: 'QR Code refreshed and timer extended.',
    session: updated,
    qrDataUrl,
  });
});

// POST /api/sessions/:id/checkin - Student scans QR code
router.post('/:id/checkin', requireAuth, (req: AuthRequest, res: Response) => {
  const sessionId = req.params.id;
  const user = req.user!;

  if (user.role !== 'STUDENT') {
    return res.status(403).json({
      success: false,
      message: 'Only registered students can check in via QR code.',
    });
  }

  const session = db.findSessionById(sessionId);
  if (!session) {
    return res.status(404).json({ success: false, message: 'Attendance session not found.' });
  }

  if (session.status === 'CLOSED') {
    return res.status(400).json({
      success: false,
      message: 'This attendance session has already been closed and finalized by the Class Monitor.',
    });
  }

  // Check expiration
  if (new Date(session.qrExpiresAt).getTime() < Date.now()) {
    return res.status(400).json({
      success: false,
      message: 'QR code has expired. Please ask the Class Monitor to refresh the QR code.',
    });
  }

  // Validate QR Secret if provided
  const { qrSecret } = req.body;
  if (qrSecret && qrSecret !== session.qrSecret) {
    return res.status(400).json({
      success: false,
      message: 'Invalid or outdated QR token. Please scan the current QR code on screen.',
    });
  }

  // Check for duplicate attendance submission
  const existingRecord = db.findRecord(sessionId, user.id);
  if (existingRecord) {
    return res.status(200).json({
      success: true,
      alreadyRecorded: true,
      message: `You are already checked in as ${STATUS_CODE_MAP[existingRecord.status]} (${existingRecord.status}) at ${
        existingRecord.checkInTime ? new Date(existingRecord.checkInTime).toLocaleTimeString() : 'earlier'
      }.`,
      record: existingRecord,
    });
  }

  // Business Rule: Successful QR check-in always creates PRESENT ('Pr')
  const newRecord: AttendanceRecord = {
    id: `rec-${sessionId}-${user.id}`,
    sessionId,
    studentId: user.id,
    status: 'PRESENT',
    method: 'QR_SCAN',
    checkInTime: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  db.setAttendanceRecord(newRecord);

  const subject = db.findSubjectById(session.subjectId);

  res.status(201).json({
    success: true,
    message: 'Attendance recorded successfully! Status: Present (Pr)',
    record: newRecord,
    subjectName: subject?.name || 'Class Session',
    room: subject?.room || 'Lecture Hall',
    checkInTime: newRecord.checkInTime,
  });
});

// POST /api/sessions/:id/manual-override - Class Monitor status correction with audit log
router.post('/:id/manual-override', requireAuth, requireMonitor, (req: AuthRequest, res: Response) => {
  const sessionId = req.params.id;
  const { studentId, status, notes, reason } = req.body;

  if (!studentId || !status) {
    return res.status(400).json({
      success: false,
      message: 'Student ID and Attendance Status are required.',
    });
  }

  const validStatuses: AttendanceStatus[] = ['PRESENT', 'PERMISSION', 'EXCUSED', 'ABSENT'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({
      success: false,
      message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`,
    });
  }

  const session = db.findSessionById(sessionId);
  if (!session) {
    return res.status(404).json({ success: false, message: 'Session not found' });
  }

  const student = db.findUserById(studentId);
  if (!student) {
    return res.status(404).json({ success: false, message: 'Student account not found' });
  }

  const existingRecord = db.findRecord(sessionId, studentId);
  const previousStatus: AttendanceStatus = existingRecord ? existingRecord.status : 'ABSENT';

  const updatedRecord: AttendanceRecord = {
    id: existingRecord ? existingRecord.id : `rec-${sessionId}-${studentId}`,
    sessionId,
    studentId,
    status,
    method: 'MANUAL_MONITOR',
    notes: notes || reason || (existingRecord ? existingRecord.notes : undefined),
    updatedAt: new Date().toISOString(),
  };

  db.setAttendanceRecord(updatedRecord);

  // Mandatory Audit Log entry
  const auditLog: AuditLog = {
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    sessionId,
    studentId,
    studentName: student.name,
    previousStatus,
    newStatus: status,
    changedById: req.user!.id,
    changedByName: req.user!.name,
    reason: reason?.trim() || notes?.trim() || 'Manual Class Monitor correction',
    timestamp: new Date().toISOString(),
  };

  db.addAuditLog(auditLog);

  res.json({
    success: true,
    message: `Attendance updated to ${STATUS_CODE_MAP[status as AttendanceStatus]} (${status}).`,
    record: updatedRecord,
    auditLog,
  });
});

// POST /api/sessions/:id/finalize - Class Monitor closes and finalizes session
// Rule: Automatically marks unmarked students as ABSENT, preserves PERMISSION and EXCUSED.
router.post('/:id/finalize', requireAuth, requireMonitor, (req: AuthRequest, res: Response) => {
  const sessionId = req.params.id;
  const session = db.findSessionById(sessionId);

  if (!session) {
    return res.status(404).json({ success: false, message: 'Session not found.' });
  }

  const students = db.getUsers().filter((u) => u.role === 'STUDENT');
  const existingRecords = db.getRecordsBySession(sessionId);

  let absentMarkedCount = 0;

  for (const stu of students) {
    const record = existingRecords.find((r) => r.studentId === stu.id);
    if (!record) {
      // Unmarked student -> Auto ABSENT
      db.setAttendanceRecord({
        id: `rec-${sessionId}-${stu.id}`,
        sessionId,
        studentId: stu.id,
        status: 'ABSENT',
        method: 'MANUAL_MONITOR',
        notes: 'Auto-marked Absent on session finalization',
        updatedAt: new Date().toISOString(),
      });
      absentMarkedCount++;
    }
    // Note: Permission and Excused records are deliberately preserved intact!
  }

  const updated = db.updateSession(sessionId, {
    status: 'CLOSED',
    finalizedAt: new Date().toISOString(),
  });

  res.json({
    success: true,
    message: `Session finalized. ${absentMarkedCount} absent records recorded.`,
    session: updated,
  });
});

export default router;
