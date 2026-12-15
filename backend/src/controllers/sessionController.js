import QRCode from "qrcode";
import crypto from "crypto";
import { db } from "../config/db.js";
import { ENV, resolvePublicAppUrl } from "../config/env.js";
import { ROLES } from "../constants/roles.js";
import { ATTENDANCE_STATUS, STATUS_CODE_MAP } from "../constants/status.js";
import {
  getCambodiaNowParts,
  parseCambodiaDateTime,
  normalizeTimeTo24h,
} from "../utils/scheduleUtils.js";

function resolveAppBaseUrl(req) {
  return resolvePublicAppUrl(req);
}

function buildQrCheckinUrl(req, sessionId, qrSecret) {
  const baseUrl = resolveAppBaseUrl(req);
  const qs = new URLSearchParams({
    checkin: "1",
    sid: String(sessionId),
    sec: String(qrSecret),
  });
  return `${baseUrl}/?${qs.toString()}`;
}

export function computeReceiptCode(record) {
  const payload = `${record.id}|${record.sessionId}|${record.studentId}|${record.checkInTime || record.updatedAt || ""}`;
  const digest = crypto
    .createHmac("sha256", ENV.QR_TOKEN_SECRET)
    .update(payload)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
  return `RCPT-${digest}`;
}

export async function getSessions(req, res) {
  try {
    const sessions = db.getSessions();
    const subjects = db.getSubjects();
    const semesters = db.getSemesters();
    const records = db.getAttendanceRecords();
    const enrollments = db.getEnrollments();

    const subjectMap = new Map(subjects.map((sub) => [sub.id, sub]));
    const semesterMap = new Map(semesters.map((sem) => [sem.id, sem]));

    const countsBySession = new Map();
    for (const r of records) {
      let c = countsBySession.get(r.sessionId);
      if (!c) {
        c = { present: 0, permission: 0, excused: 0, absent: 0 };
        countsBySession.set(r.sessionId, c);
      }
      if (r.status === ATTENDANCE_STATUS.PRESENT) c.present++;
      else if (r.status === ATTENDANCE_STATUS.PERMISSION) c.permission++;
      else if (r.status === ATTENDANCE_STATUS.EXCUSED) c.excused++;
      else if (r.status === ATTENDANCE_STATUS.ABSENT) c.absent++;
    }

    const enrolledCountBySubject = new Map();
    for (const e of enrollments) {
      if (e.status === "ENROLLED") {
        enrolledCountBySubject.set(
          e.subjectId,
          (enrolledCountBySubject.get(e.subjectId) || 0) + 1,
        );
      }
    }

    const now = Date.now();
    const enriched = sessions.map((s) => {
      const subject = subjectMap.get(s.subjectId);
      const semester = semesterMap.get(s.semesterId);
      const counts = countsBySession.get(s.id) || {
        present: 0,
        permission: 0,
        excused: 0,
        absent: 0,
      };
      const matchedPeriod = Array.isArray(subject?.periods)
        ? subject.periods.find(
            (p) => p.period === s.lectureNumber || p.startTime === s.startTime,
          )
        : null;

      return {
        ...s,
        subjectCode: subject?.code || "N/A",
        subjectName: subject?.name || "Class Session",
        room: s.room || matchedPeriod?.room || subject?.room || "TBA",
        lecturer: subject?.lecturer || "TBA",
        semesterName: semester?.name || "Academic Term",
        presentCount: counts.present,
        permissionCount: counts.permission,
        excusedCount: counts.excused,
        absentCount: counts.absent,
        totalEnrolled: enrolledCountBySubject.get(s.subjectId) || 0,
        isExpired: new Date(s.qrExpiresAt).getTime() < now,
      };
    });

    res.json({ success: true, sessions: enriched });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createSession(req, res) {
  try {
    const {
      subjectId,
      semesterId,
      sessionDate,
      startTime,
      endTime,
      topic,
      lectureNumber,
      room,
      checkinOpenTime,
      checkinCloseTime,
      rotationIntervalSeconds,
    } = req.body;

    if (!subjectId || !sessionDate || !startTime || !endTime) {
      return res.status(400).json({
        success: false,
        message: "Subject, Date, Start Time, and End Time are required.",
      });
    }

    const subject = db.findSubjectById(subjectId);
    if (!subject) {
      return res
        .status(404)
        .json({ success: false, message: "Subject not found." });
    }

    if (subject.isActive === false) {
      return res.status(400).json({
        success: false,
        message:
          "Cannot create an attendance session for an inactive course. Please activate it first.",
      });
    }

    const targetSemesterId = semesterId || subject.semesterId;
    const semester = db.findSemesterById(targetSemesterId);
    if (semester && semester.status === "COMPLETED") {
      return res.status(400).json({
        success: false,
        message:
          "Cannot create sessions for a completed semester. Completed terms are archived and read-only.",
      });
    }

    // Validate times
    if (startTime >= endTime) {
      return res.status(400).json({
        success: false,
        message: "Start time must be strictly before end time.",
      });
    }

    if (
      checkinOpenTime &&
      checkinCloseTime &&
      checkinOpenTime >= checkinCloseTime
    ) {
      return res.status(400).json({
        success: false,
        message: "Check-in opening time must be before check-in closing time.",
      });
    }

    // Prevent accidental duplicate sessions (same subject, date, and overlapping timeframe)
    const existingForSubjectAndDate = db
      .getSessions()
      .filter(
        (s) => s.subjectId === subjectId && s.sessionDate === sessionDate,
      );
    const hasOverlap = existingForSubjectAndDate.some(
      (s) => startTime < s.endTime && endTime > s.startTime,
    );
    if (hasOverlap) {
      return res.status(400).json({
        success: false,
        message: `An attendance session for this subject already exists on ${sessionDate} during the specified timeframe.`,
      });
    }

    // Default rotation interval: 45 seconds (configurable between 30s and 300s)
    const intervalSec = Math.max(
      30,
      Math.min(300, Number(rotationIntervalSeconds) || 45),
    );
    const qrExpiresAt = new Date(Date.now() + intervalSec * 1000).toISOString();
    // Cryptographically secure session nonce & temporary 6-digit secret code
    const qrSecret = crypto.randomBytes(24).toString("base64url");
    const secretCode = String(Math.floor(100000 + Math.random() * 900000));
    const secretCodeHash = crypto
      .createHash("sha256")
      .update(secretCode)
      .digest("hex");
    const sessionId = `ses-${Date.now()}`;

    const normalizedStart = normalizeTimeTo24h(startTime) || startTime;
    const normalizedEnd = normalizeTimeTo24h(endTime) || endTime;
    const normalizedOpen = checkinOpenTime
      ? normalizeTimeTo24h(checkinOpenTime) || checkinOpenTime
      : normalizedStart;
    const normalizedClose = checkinCloseTime
      ? normalizeTimeTo24h(checkinCloseTime) || checkinCloseTime
      : normalizedEnd;

    const newSession = {
      id: sessionId,
      subjectId,
      semesterId: targetSemesterId,
      sessionDate,
      startTime: normalizedStart,
      endTime: normalizedEnd,
      checkinOpenTime: normalizedOpen,
      checkinCloseTime: normalizedClose,
      room: room?.trim() || subject.room || "TBA",
      topic:
        topic?.trim() ||
        (lectureNumber
          ? `Lecture ${lectureNumber}`
          : "Class Session & Attendance"),
      lectureNumber: lectureNumber ? String(lectureNumber).trim() : undefined,
      rotationIntervalSeconds: intervalSec,
      status: "ACTIVE",
      qrSecret,
      secretCode,
      secretCodeHash,
      qrExpiresAt,
      createdById: req.user.id,
      createdAt: new Date().toISOString(),
    };

    db.addSession(newSession);

    // One-Tap Phone Camera Deep-Link URL (works natively on iOS/Android cameras and in-app scanner)
    const checkinUrl = buildQrCheckinUrl(
      req,
      newSession.id,
      newSession.qrSecret,
    );

    const qrDataUrl = await QRCode.toDataURL(checkinUrl, {
      width: 480,
      margin: 2,
      color: { dark: "#0D1424", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });

    res.status(201).json({
      success: true,
      message: "Attendance session created successfully.",
      session: newSession,
      secretCode,
      qrDataUrl,
      qrPayload: checkinUrl,
      checkinUrl,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function getSessionDetail(req, res) {
  try {
    const session = db.findSessionById(req.params.id);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }

    const subject = db.findSubjectById(session.subjectId);
    const enrollments = db.getEnrollmentsBySubject(session.subjectId);
    const sessionRecords = db.getRecordsBySession(session.id);
    const allUsers = db.getUsers();

    // Roster is primarily all actively enrolled students in this subject
    const enrolledStudentIds = new Set(enrollments.map((e) => e.studentId));

    // Also include any student who already has a record for this session (even if dropped later)
    sessionRecords.forEach((r) => enrolledStudentIds.add(r.studentId));

    const roster = Array.from(enrolledStudentIds).map((stuId) => {
      const student = allUsers.find((u) => u.id === stuId);
      const rec = sessionRecords.find((r) => r.studentId === stuId);
      const isEnrolled = enrollments.some(
        (e) => e.studentId === stuId && e.status === "ENROLLED",
      );
      const status = rec ? rec.status : "UNMARKED";
      const displayCode = rec ? STATUS_CODE_MAP[rec.status] : "-";

      return {
        studentId: stuId,
        studentCode: student?.studentId || "N/A",
        name: student?.name || "Unknown Student",
        email: student?.email || "N/A",
        phone: student?.phone || "N/A",
        isEnrolled,
        status,
        displayCode,
        checkInTime: rec?.checkInTime,
        method: rec?.method,
        notes: rec?.notes,
      };
    });

    // Generate current active QR code if session is ACTIVE
    let qrDataUrl = null;
    let qrPayload = null;
    let checkinUrl = null;
    const isExpired = new Date(session.qrExpiresAt).getTime() < Date.now();

    if (session.status === "ACTIVE") {
      checkinUrl = buildQrCheckinUrl(req, session.id, session.qrSecret);
      qrPayload = checkinUrl;

      qrDataUrl = await QRCode.toDataURL(checkinUrl, {
        width: 500,
        margin: 2,
        color: { dark: "#0D1424", light: "#ffffff" },
        errorCorrectionLevel: "M",
      });
    }

    res.json({
      success: true,
      session: {
        ...session,
        subjectCode: subject?.code || "N/A",
        subjectName: subject?.name || "Class Session",
        room: session.room || subject?.room || "TBA",
        lecturer: subject?.lecturer || "N/A",
        isExpired,
      },
      qrDataUrl,
      qrPayload,
      checkinUrl,
      roster,
      summary: {
        totalStudents: roster.length,
        present: sessionRecords.filter(
          (r) => r.status === ATTENDANCE_STATUS.PRESENT,
        ).length,
        permission: sessionRecords.filter(
          (r) => r.status === ATTENDANCE_STATUS.PERMISSION,
        ).length,
        excused: sessionRecords.filter(
          (r) => r.status === ATTENDANCE_STATUS.EXCUSED,
        ).length,
        absent: sessionRecords.filter(
          (r) => r.status === ATTENDANCE_STATUS.ABSENT,
        ).length,
        unmarked: roster.filter((r) => r.status === "UNMARKED").length,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function refreshQr(req, res) {
  try {
    const session = db.findSessionById(req.params.id);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }

    if (session.status === "CLOSED") {
      return res.status(400).json({
        success: false,
        message: "Cannot rotate QR code on a closed attendance session.",
      });
    }

    // Configurable rotation: either custom seconds (e.g. 30, 45, 60) or extendMinutes
    const { rotationSeconds, extendMinutes } = req.body;
    let durationSeconds = 45;

    if (rotationSeconds) {
      durationSeconds = Math.max(20, Math.min(300, Number(rotationSeconds)));
    } else if (extendMinutes) {
      durationSeconds = Number(extendMinutes) * 60;
    } else if (session.rotationIntervalSeconds) {
      durationSeconds = session.rotationIntervalSeconds;
    }

    // Cryptographic new secret & fresh 6-digit secret verification code
    const newSecret = crypto.randomBytes(24).toString("base64url");
    const newSecretCode = String(Math.floor(100000 + Math.random() * 900000));
    const newSecretCodeHash = crypto
      .createHash("sha256")
      .update(newSecretCode)
      .digest("hex");
    const newExpiresAt = new Date(
      Date.now() + durationSeconds * 1000,
    ).toISOString();

    const updated = db.updateSession(session.id, {
      qrSecret: newSecret,
      secretCode: newSecretCode,
      secretCodeHash: newSecretCodeHash,
      qrExpiresAt: newExpiresAt,
      rotationIntervalSeconds: durationSeconds,
    });

    const checkinUrl = buildQrCheckinUrl(req, session.id, newSecret);

    const qrDataUrl = await QRCode.toDataURL(checkinUrl, {
      width: 500,
      margin: 2,
      color: { dark: "#0D1424", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });

    res.json({
      success: true,
      message: "QR code refreshed and rotated successfully.",
      session: updated,
      secretCode: newSecretCode,
      qrDataUrl,
      qrPayload: checkinUrl,
      checkinUrl,
      expiresAt: newExpiresAt,
      durationSeconds,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function studentCheckin(req, res) {
  try {
    const sessionId = req.params.id;
    const user = req.user;

    // 1. Role verification
    if (user.role !== ROLES.STUDENT) {
      return res.status(403).json({
        success: false,
        message:
          "Only registered students are eligible to submit QR attendance.",
      });
    }

    // 2. Active account check
    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        message:
          "Your student account is deactivated. Please contact the Class Monitor.",
      });
    }

    // 3. Session existence and status
    const session = db.findSessionById(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Attendance session not found." });
    }

    if (session.status === "CLOSED") {
      return res.status(400).json({
        success: false,
        message: "Attendance session has been closed by the Class Monitor.",
      });
    }

    // 4. Enrollment Check (Critical Requirement!)
    const isEnrolled = db.isStudentEnrolled(
      user.id,
      session.subjectId,
      session.semesterId,
    );
    const subject = db.findSubjectById(session.subjectId);

    if (!isEnrolled) {
      return res.status(403).json({
        success: false,
        message: `You are not enrolled in ${subject?.code || "this course"} (${
          subject?.name || "Class"
        }). Only enrolled students can record attendance.`,
      });
    }

    // 5. Check-in Window verification in Asia/Phnom_Penh (+07:00)
    const now = new Date();
    const { dateStr: todayStr } = getCambodiaNowParts(now);

    // Reject check-ins for future scheduled dates
    if (session.sessionDate && session.sessionDate > todayStr) {
      return res.status(400).json({
        success: false,
        message: `Check-in is not open yet. Scheduled for future date ${session.sessionDate}.`,
      });
    }

    if (
      session.checkinOpenTime &&
      session.checkinCloseTime &&
      session.sessionDate === todayStr
    ) {
      const openDateTime = parseCambodiaDateTime(
        todayStr,
        session.checkinOpenTime,
      );
      const closeDateTime = parseCambodiaDateTime(
        todayStr,
        session.checkinCloseTime,
      );

      if (!isNaN(openDateTime.getTime()) && !isNaN(closeDateTime.getTime())) {
        if (now.getTime() < openDateTime.getTime() - 2 * 60 * 1000) {
          return res.status(400).json({
            success: false,
            message: `Check-in is not open yet. Check-in opens at ${session.checkinOpenTime}.`,
          });
        }
        if (now.getTime() > closeDateTime.getTime() + 2 * 60 * 1000) {
          return res.status(400).json({
            success: false,
            message: `Check-in window closed at ${session.checkinCloseTime}.`,
          });
        }
      }
    }

    // 6. QR Token Verification & Expiry
    const { qrSecret } = req.body;
    if (!qrSecret || qrSecret !== session.qrSecret) {
      return res.status(400).json({
        success: false,
        message:
          "Outdated or invalid QR token. Please scan the current code displayed on the monitor screen.",
      });
    }

    if (new Date(session.qrExpiresAt).getTime() < Date.now()) {
      return res.status(400).json({
        success: false,
        message:
          "QR Code token has expired. Please scan the newly rotated code.",
      });
    }

    // Secret Code Verification (when secretCode is provided)
    const { secretCode } = req.body;
    if (session.secretCode && secretCode) {
      const cleanCode = String(secretCode).trim().toUpperCase();
      const codeHash = crypto
        .createHash("sha256")
        .update(cleanCode)
        .digest("hex");
      const matches =
        cleanCode === session.secretCode.toUpperCase() ||
        (session.secretCodeHash && codeHash === session.secretCodeHash);
      if (!matches) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid secret verification code. Please enter the current 6-digit code shown on the screen.",
        });
      }
    }

    const resolvedRoom = session.room || subject?.room || "Hall";

    // 7. Duplicate Check-in Prevention (Idempotency)
    const existing = db.findRecord(sessionId, user.id);
    if (existing) {
      const existingReceiptCode =
        existing.receiptCode || computeReceiptCode(existing);
      return res.status(200).json({
        success: true,
        alreadyRecorded: true,
        message: `Attendance was already recorded as ${STATUS_CODE_MAP[existing.status]} at ${
          existing.checkInTime
            ? new Date(existing.checkInTime).toLocaleTimeString()
            : "earlier"
        }.`,
        record: { ...existing, receiptCode: existingReceiptCode },
        receiptCode: existingReceiptCode,
        subjectCode: subject?.code || "N/A",
        subjectName: subject?.name || "Class Session",
        topic: session.topic || "Class Session",
        room: resolvedRoom,
        sessionDate: session.sessionDate,
        startTime: session.startTime,
        endTime: session.endTime,
        lecturer: subject?.lecturer || "TBA",
        checkInTime:
          existing.checkInTime ||
          existing.updatedAt ||
          new Date().toISOString(),
      });
    }

    // 8. Create attendance record with strict status PRESENT (Pr) and cryptographic receipt code
    const allowedSources = ["DEEP_LINK", "QR_SCAN", "SECRET_CODE"];
    const cleanSource = allowedSources.includes(
      String(req.body?.source || "").toUpperCase(),
    )
      ? String(req.body.source).toUpperCase()
      : "QR_SCAN";

    const checkInTime = new Date().toISOString();
    const newRecord = {
      id: `rec-${sessionId}-${user.id}`,
      sessionId,
      studentId: user.id,
      status: ATTENDANCE_STATUS.PRESENT,
      method: cleanSource,
      checkInTime,
      updatedAt: checkInTime,
    };
    newRecord.receiptCode = computeReceiptCode(newRecord);

    db.setAttendanceRecord(newRecord);

    res.status(201).json({
      success: true,
      message: "Attendance recorded successfully: Present (Pr)",
      record: newRecord,
      receiptCode: newRecord.receiptCode,
      subjectCode: subject?.code || "N/A",
      subjectName: subject?.name || "Class Session",
      topic: session.topic || "Class Session",
      room: resolvedRoom,
      sessionDate: session.sessionDate,
      startTime: session.startTime,
      endTime: session.endTime,
      lecturer: subject?.lecturer || "TBA",
      checkInTime: newRecord.checkInTime,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function manualOverride(req, res) {
  try {
    const sessionId = req.params.id;
    const { studentId, status, notes, reason } = req.body;

    if (!studentId || !status) {
      return res.status(400).json({
        success: false,
        message: "Student ID and status are required.",
      });
    }

    const cleanReason = (reason || notes || "").trim();
    if (!cleanReason) {
      return res.status(400).json({
        success: false,
        message:
          "A mandatory justification reason is required for manual attendance override.",
      });
    }

    const allowedStatuses = Object.values(ATTENDANCE_STATUS);
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Must be one of: ${allowedStatuses.join(", ")}`,
      });
    }

    const session = db.findSessionById(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }

    const student = db.findUserById(studentId);
    if (!student) {
      return res
        .status(404)
        .json({ success: false, message: "Student not found." });
    }

    const existing = db.findRecord(sessionId, studentId);
    const previousStatus = existing ? existing.status : "UNMARKED";

    const updatedRecord = {
      id: existing ? existing.id : `rec-${sessionId}-${studentId}`,
      sessionId,
      studentId,
      status,
      method: "MANUAL_MONITOR",
      notes: cleanReason,
      updatedAt: new Date().toISOString(),
      checkInTime:
        status === ATTENDANCE_STATUS.PRESENT
          ? existing?.checkInTime || new Date().toISOString()
          : undefined,
    };

    db.setAttendanceRecord(updatedRecord);

    // Mandatory Audit Log
    const auditLog = {
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      sessionId,
      studentId,
      studentName: student.name,
      previousStatus,
      newStatus: status,
      changedById: req.user.id,
      changedByName: req.user.name,
      reason: cleanReason,
      timestamp: new Date().toISOString(),
    };

    db.addAuditLog(auditLog);

    res.json({
      success: true,
      message: `Attendance updated to ${STATUS_CODE_MAP[status]} (${status}).`,
      record: updatedRecord,
      auditLog,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function finalizeSession(req, res) {
  try {
    const sessionId = req.params.id;
    const session = db.findSessionById(sessionId);

    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }

    // Get all enrolled students for this subject
    const enrollments = db.getEnrollmentsBySubject(session.subjectId);
    const existingRecords = db.getRecordsBySession(sessionId);

    let absentCount = 0;
    let excusedOrPermissionCount = 0;
    const nowIso = new Date().toISOString();
    const approvedRequests = db
      .getLeaveRequests()
      .filter(
        (r) =>
          r.status === "APPROVED" &&
          (r.sessionId === sessionId ||
            (!r.sessionId &&
              r.subjectId === session.subjectId &&
              r.targetDate === session.sessionDate)),
      );

    for (const enr of enrollments) {
      const record = existingRecords.find((r) => r.studentId === enr.studentId);
      if (!record) {
        const matchedRequest = approvedRequests.find(
          (r) => r.studentId === enr.studentId,
        );
        if (matchedRequest) {
          const statusCode = STATUS_CODE_MAP[matchedRequest.requestType] || "P";
          db.setAttendanceRecord({
            id: `rec-${sessionId}-${enr.studentId}`,
            sessionId,
            studentId: enr.studentId,
            status: matchedRequest.requestType,
            method: "LEAVE_REQUEST_APPROVED",
            notes: `Pre-approved ${statusCode} request: ${matchedRequest.reason}`,
            updatedAt: nowIso,
          });
          excusedOrPermissionCount++;
        } else {
          // Enrolled students without check-in or approved leave are assigned ABSENT (A)
          // Existing PRESENT (Pr), PERMISSION (P), and EXCUSED (E) are strictly preserved!
          db.setAttendanceRecord({
            id: `rec-${sessionId}-${enr.studentId}`,
            sessionId,
            studentId: enr.studentId,
            status: ATTENDANCE_STATUS.ABSENT,
            method: "MANUAL_MONITOR",
            notes: "Auto-marked Absent on session finalization",
            updatedAt: nowIso,
          });
          absentCount++;
        }
      }
    }

    const updated = db.updateSession(sessionId, {
      status: "CLOSED",
      finalizedAt: nowIso,
    });

    // Audit log for session closure
    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      sessionId,
      studentId: "ALL_UNMARKED",
      studentName: "Unmarked Enrolled Students",
      previousStatus: "UNMARKED",
      newStatus: ATTENDANCE_STATUS.ABSENT,
      changedById: req.user.id,
      changedByName: req.user.name,
      reason: `Session finalized by Class Monitor. Marked ${absentCount} enrolled student(s) as Absent (A).`,
      timestamp: nowIso,
    });

    res.json({
      success: true,
      message: `Session finalized and closed. ${absentCount} unmarked enrolled student(s) assigned Absent (A). Existing Present, Permission, and Excused records preserved.`,
      session: updated,
      absentCount,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateSession(req, res) {
  try {
    const { id } = req.params;
    const { topic, lectureNumber, room, checkinOpenTime, checkinCloseTime } =
      req.body;
    const session = db.findSessionById(id);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }

    const updates = {
      topic: topic ? topic.trim() : session.topic,
      lectureNumber: lectureNumber
        ? String(lectureNumber).trim()
        : session.lectureNumber,
      room: room ? room.trim() : session.room,
      checkinOpenTime: checkinOpenTime || session.checkinOpenTime,
      checkinCloseTime: checkinCloseTime || session.checkinCloseTime,
      updatedAt: new Date().toISOString(),
    };

    const updated = db.updateSession(id, updates);
    res.json({
      success: true,
      message: "Session updated successfully.",
      session: updated,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteSession(req, res) {
  try {
    const { id } = req.params;
    const session = db.findSessionById(id);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }

    const success = db.deleteSession(id);
    if (!success) {
      return res
        .status(404)
        .json({ success: false, message: "Failed to delete session." });
    }

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "SESSION_DELETED",
      actorId: req.user.id,
      sessionId: id,
      reason: `Class Monitor deleted session for ${session.topic || "Class Session"} (${session.sessionDate})`,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: "Attendance session deleted successfully.",
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
