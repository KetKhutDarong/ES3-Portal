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
  parseSubjectScheduleSlots,
} from "../utils/scheduleUtils.js";
import {
  sendClassStartedAlert,
  sendLecturerLeaveAlert,
  sendMakeUpScheduledAlert,
  sendRoomChangeAlert,
} from "../services/telegramService.js";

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

const GPS_MODES = ["OFF", "FLAG", "STRICT"];
const STATIC_QR_TTL_MS = 24 * 60 * 60 * 1000;

function normalizeRotationIntervalSeconds(raw, defaultValue = 45) {
  if (raw === 0 || raw === "0") return 0;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) return defaultValue;
  if (parsed === 0) return 0;
  return Math.max(30, Math.min(600, Math.round(parsed)));
}

function computeQrExpiresAt(baseTs, intervalSec) {
  return new Date(
    baseTs + (intervalSec === 0 ? STATIC_QR_TTL_MS : intervalSec * 1000),
  ).toISOString();
}

function canManageSessions(user) {
  return (
    user?.role === ROLES.CLASS_MONITOR ||
    (user?.role === ROLES.STUDENT && Boolean(user?.isSubMonitor))
  );
}

function getActorLabel(user) {
  const base = user?.name || user?.nameEnglish || user?.id || "Unknown";
  return user?.role === ROLES.CLASS_MONITOR ? base : `${base} (Sub-Monitor)`;
}

function calculateDistanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeGpsConfig(input = {}, fallback = {}) {
  const rawMode = String(
    input.gpsCheckMode ?? fallback.gpsCheckMode ?? "OFF",
  ).toUpperCase();
  const gpsCheckMode = GPS_MODES.includes(rawMode) ? rawMode : "OFF";

  const parseCoord = (val, min, max) => {
    if (val === undefined || val === null || val === "") return null;
    const n = Number(val);
    if (!Number.isFinite(n) || n < min || n > max) return null;
    return Number(n.toFixed(6));
  };

  let gpsLat =
    input.gpsLat !== undefined
      ? parseCoord(input.gpsLat, -90, 90)
      : parseCoord(fallback.gpsLat, -90, 90);
  let gpsLng =
    input.gpsLng !== undefined
      ? parseCoord(input.gpsLng, -180, 180)
      : parseCoord(fallback.gpsLng, -180, 180);

  const rawRadius =
    input.gpsRadiusMeters !== undefined
      ? Number(input.gpsRadiusMeters)
      : Number(fallback.gpsRadiusMeters);
  const gpsRadiusMeters = Number.isFinite(rawRadius)
    ? Math.min(1000, Math.max(50, Math.round(rawRadius)))
    : 200;

  if (gpsCheckMode !== "OFF" && (gpsLat === null || gpsLng === null)) {
    return {
      error:
        'Classroom GPS coordinates are required when GPS verification is enabled. Click "Use My Current Location" or enter valid latitude & longitude.',
    };
  }

  return {
    gpsCheckMode,
    gpsLat,
    gpsLng,
    gpsRadiusMeters,
  };
}

function hashDeviceId(rawDeviceId) {
  if (typeof rawDeviceId !== "string") return null;
  const cleaned = rawDeviceId.trim();
  if (!/^[a-zA-Z0-9_-]{12,128}$/.test(cleaned)) return null;
  const digest = crypto
    .createHmac("sha256", ENV.QR_TOKEN_SECRET)
    .update(cleaned)
    .digest("hex");
  return {
    deviceHash: digest,
    deviceTag: `DEV-${digest.slice(0, 6).toUpperCase()}`,
  };
}

function hashClientIp(req) {
  const raw = String(req.ip || req.socket?.remoteAddress || "").trim();
  if (!raw) return null;
  return crypto
    .createHmac("sha256", ENV.QR_TOKEN_SECRET)
    .update(raw)
    .digest("hex")
    .slice(0, 16);
}

function sanitizeRecordForClient(record) {
  if (!record || typeof record !== "object") return record;
  const { deviceHash, ipHash, ...safe } = record;
  return safe;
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

    const sessionById = new Map(sessions.map((s) => [s.id, s]));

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
      const linkedSessions = Array.isArray(s.linkedSessionIds)
        ? s.linkedSessionIds
            .map((id) => sessionById.get(id))
            .filter(Boolean)
            .map((ls) => ({
              id: ls.id,
              lectureNumber: ls.lectureNumber || "",
              startTime: ls.startTime,
              endTime: ls.endTime,
              status: ls.status,
            }))
        : [];

      const gpsCheckMode = GPS_MODES.includes(
        String(s.gpsCheckMode || "").toUpperCase(),
      )
        ? String(s.gpsCheckMode).toUpperCase()
        : "OFF";
      const gpsCheckEnabled =
        gpsCheckMode !== "OFF" && s.gpsLat != null && s.gpsLng != null;
      const isMonitor = canManageSessions(req.user);

      const makeUpSession = s.makeUpSessionId
        ? buildCompactSessionSummary(sessionById.get(s.makeUpSessionId))
        : null;
      const makeUpForSession = s.makeUpForSessionId
        ? buildCompactSessionSummary(sessionById.get(s.makeUpForSessionId))
        : null;

      return {
        ...s,
        ...(isMonitor
          ? {}
          : {
              gpsLat: undefined,
              gpsLng: undefined,
              qrSecret: undefined,
              secretCode: undefined,
              secretCodeHash: undefined,
              previousQrSecret: undefined,
              previousSecretCodeHash: undefined,
            }),
        gpsCheckMode,
        gpsCheckEnabled,
        gpsRadiusMeters: Number.isFinite(Number(s.gpsRadiusMeters))
          ? Number(s.gpsRadiusMeters)
          : 200,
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
        isExpired:
          Number(s.rotationIntervalSeconds) === 0
            ? false
            : new Date(s.qrExpiresAt).getTime() < now,
        autoSyncLinkedSessions: Boolean(s.autoSyncLinkedSessions),
        linkedSessionIds: Array.isArray(s.linkedSessionIds)
          ? s.linkedSessionIds
          : [],
        linkedSessions,
        isMakeUp: Boolean(s.isMakeUp),
        makeUpForSessionId: s.makeUpForSessionId || null,
        makeUpForDate: s.makeUpForDate || null,
        makeUpForTopic: s.makeUpForTopic || null,
        makeUpForSession,
        makeUpSessionId: s.makeUpSessionId || null,
        makeUpSessionIds: Array.isArray(s.makeUpSessionIds)
          ? s.makeUpSessionIds
          : [],
        makeUpSession,
      };
    });

    enriched.sort((a, b) => {
      if (a.status === "ACTIVE" && b.status !== "ACTIVE") return -1;
      if (a.status !== "ACTIVE" && b.status === "ACTIVE") return 1;
      const dateCmp = String(b.sessionDate || "").localeCompare(
        String(a.sessionDate || ""),
      );
      if (dateCmp !== 0) return dateCmp;
      if (a.subjectId === b.subjectId) {
        const timeCmp = String(a.startTime || "").localeCompare(
          String(b.startTime || ""),
        );
        if (timeCmp !== 0) return timeCmp;
      }
      return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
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
      createBothPeriods,
      autoSyncLinkedSessions,
      status: requestedStatus,
      cancellationReason,
      postAnnouncement,
      gpsCheckMode,
      gpsLat,
      gpsLng,
      gpsRadiusMeters,
    } = req.body;
    const isCreateCancelled =
      String(requestedStatus || "").toUpperCase() === "CANCELLED";
    if (isCreateCancelled && req.user?.role !== ROLES.CLASS_MONITOR) {
      return res.status(403).json({
        success: false,
        message:
          "Only the Class Monitor can mark a session as Cancelled / Lecturer Leave.",
      });
    }
    const cleanCancelReason =
      String(cancellationReason || "").trim() || "Lecturer on leave (No class)";

    const gpsConfig = isCreateCancelled
      ? {
          gpsCheckMode: "OFF",
          gpsLat: null,
          gpsLng: null,
          gpsRadiusMeters: 200,
        }
      : normalizeGpsConfig({ gpsCheckMode, gpsLat, gpsLng, gpsRadiusMeters });
    if (gpsConfig.error) {
      return res.status(400).json({
        success: false,
        message: gpsConfig.error,
      });
    }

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

    const normalizedStart = normalizeTimeTo24h(startTime) || startTime;
    const normalizedEnd = normalizeTimeTo24h(endTime) || endTime;

    const existingForSubjectAndDate = db
      .getSessions()
      .filter(
        (s) => s.subjectId === subjectId && s.sessionDate === sessionDate,
      );

    const intervalSec = normalizeRotationIntervalSeconds(
      rotationIntervalSeconds,
      45,
    );
    const baseTopic = (topic || "").trim();
    const shouldSyncLinked = Boolean(autoSyncLinkedSessions);

    // Helper: derive P1 & P2 slots when Monitor chooses to create both periods
    const buildPeriodDefinitions = () => {
      if (!createBothPeriods) {
        return [
          {
            periodLabel: lectureNumber
              ? String(lectureNumber).trim()
              : undefined,
            startTime: normalizedStart,
            endTime: normalizedEnd,
            checkinOpenTime: checkinOpenTime
              ? normalizeTimeTo24h(checkinOpenTime) || checkinOpenTime
              : normalizedStart,
            checkinCloseTime: checkinCloseTime
              ? normalizeTimeTo24h(checkinCloseTime) || checkinCloseTime
              : normalizedEnd,
            room: room?.trim() || subject.room || "TBA",
          },
        ];
      }

      const subjectSlots = parseSubjectScheduleSlots(subject);
      if (subjectSlots.length >= 2) {
        return subjectSlots.slice(0, 2).map((slot, idx) => ({
          periodLabel: slot.period || `P${idx + 1}`,
          startTime: slot.startTime,
          endTime: slot.endTime,
          checkinOpenTime: slot.startTime,
          checkinCloseTime: slot.endTime,
          room: slot.room || room?.trim() || subject.room || "TBA",
        }));
      }

      // Single-slot or custom subject: split [normalizedStart, normalizedEnd] cleanly at midpoint
      const toMinutes = (t) => {
        const [h, m] = String(t).split(":").map(Number);
        return (h || 0) * 60 + (m || 0);
      };
      const toTimeStr = (mins) =>
        `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

      const startMins = toMinutes(normalizedStart);
      const endMins = toMinutes(normalizedEnd);
      if (endMins - startMins >= 60) {
        const midMins = Math.floor((startMins + endMins) / 2);
        const midTime = toTimeStr(midMins);
        const resolvedRoom = room?.trim() || subject.room || "TBA";
        return [
          {
            periodLabel: "P1",
            startTime: normalizedStart,
            endTime: midTime,
            checkinOpenTime: normalizedStart,
            checkinCloseTime: midTime,
            room: resolvedRoom,
          },
          {
            periodLabel: "P2",
            startTime: midTime,
            endTime: normalizedEnd,
            checkinOpenTime: midTime,
            checkinCloseTime: normalizedEnd,
            room: resolvedRoom,
          },
        ];
      }

      // Fallback if duration < 60m: use P1 as entered and P2 immediately after for 90m (capped at 23:59)
      const p2End = toTimeStr(Math.min(23 * 60 + 59, endMins + 90));
      const resolvedRoom = room?.trim() || subject.room || "TBA";
      return [
        {
          periodLabel: "P1",
          startTime: normalizedStart,
          endTime: normalizedEnd,
          checkinOpenTime: normalizedStart,
          checkinCloseTime: normalizedEnd,
          room: resolvedRoom,
        },
        {
          periodLabel: "P2",
          startTime: normalizedEnd,
          endTime: p2End,
          checkinOpenTime: normalizedEnd,
          checkinCloseTime: p2End,
          room: resolvedRoom,
        },
      ];
    };

    const periodDefs = buildPeriodDefinitions();

    // Prevent overlapping duplicate sessions per period
    const nonOverlappingDefs = periodDefs.filter(
      (def) =>
        !existingForSubjectAndDate.some(
          (s) => def.startTime < s.endTime && def.endTime > s.startTime,
        ),
    );

    if (nonOverlappingDefs.length === 0) {
      return res.status(400).json({
        success: false,
        message: `An attendance session for this subject already exists on ${sessionDate} during the specified timeframe.`,
      });
    }

    const baseTs = Date.now();
    const createdSessions = nonOverlappingDefs.map((def, idx) => {
      const qrExpiresAt = computeQrExpiresAt(baseTs, intervalSec);
      const qrSecret = crypto.randomBytes(24).toString("base64url");
      const secretCode = String(Math.floor(100000 + Math.random() * 900000));
      const secretCodeHash = crypto
        .createHash("sha256")
        .update(secretCode)
        .digest("hex");
      const suffix =
        nonOverlappingDefs.length > 1 && def.periodLabel
          ? `-${def.periodLabel.toLowerCase()}`
          : "";
      const sessionId = `ses-${baseTs + idx}${suffix}`;

      const cleanBaseTopic = baseTopic
        ? baseTopic.replace(/\s*\((P1|P2)\)\s*$/i, "").trim()
        : `${subject.name} — Scheduled Lecture`;
      const formattedTopic =
        nonOverlappingDefs.length > 1 && def.periodLabel
          ? `${cleanBaseTopic} (${def.periodLabel})`
          : baseTopic ||
            (def.periodLabel
              ? `Lecture ${def.periodLabel}`
              : "Class Session & Attendance");

      return {
        id: sessionId,
        subjectId,
        semesterId: targetSemesterId,
        sessionDate,
        startTime: def.startTime,
        endTime: def.endTime,
        checkinOpenTime: def.checkinOpenTime,
        checkinCloseTime: def.checkinCloseTime,
        room: def.room,
        topic: isCreateCancelled
          ? `${cleanBaseTopic}${nonOverlappingDefs.length > 1 && def.periodLabel ? ` (${def.periodLabel})` : ""} — Cancelled`
          : formattedTopic,
        lectureNumber: def.periodLabel,
        rotationIntervalSeconds: intervalSec,
        status: isCreateCancelled ? "CANCELLED" : "ACTIVE",
        ...(isCreateCancelled
          ? {
              cancellationReason: cleanCancelReason,
              cancelledAt: new Date(baseTs + idx).toISOString(),
              cancelledById: req.user.id,
              qrSecret: "",
              secretCode: "",
              qrExpiresAt: new Date(baseTs + idx).toISOString(),
            }
          : {
              qrSecret,
              secretCode,
              secretCodeHash,
              qrExpiresAt,
            }),
        autoSyncLinkedSessions:
          nonOverlappingDefs.length > 1
            ? isCreateCancelled
              ? false
              : shouldSyncLinked
            : false,
        linkedSessionIds: [],
        gpsCheckMode: gpsConfig.gpsCheckMode,
        gpsLat: gpsConfig.gpsLat,
        gpsLng: gpsConfig.gpsLng,
        gpsRadiusMeters: gpsConfig.gpsRadiusMeters,
        createdById: req.user.id,
        createdAt: new Date(baseTs + idx).toISOString(),
      };
    });

    // Bidirectionally link created periods (e.g. P1 <-> P2)
    if (createdSessions.length > 1) {
      const allIds = createdSessions.map((s) => s.id);
      createdSessions.forEach((s) => {
        s.linkedSessionIds = allIds.filter((id) => id !== s.id);
      });
    } else if (createBothPeriods && existingForSubjectAndDate.length > 0) {
      // If one period already existed today and we just created the missing period, link them
      const created = createdSessions[0];
      const partner = existingForSubjectAndDate.find(
        (s) => s.id !== created.id,
      );
      if (partner) {
        created.linkedSessionIds = [partner.id];
        created.autoSyncLinkedSessions = isCreateCancelled
          ? false
          : shouldSyncLinked;
        const nextPartnerLinks = Array.from(
          new Set([...(partner.linkedSessionIds || []), created.id]),
        );
        db.updateSession(partner.id, {
          linkedSessionIds: nextPartnerLinks,
          autoSyncLinkedSessions: isCreateCancelled
            ? Boolean(partner.autoSyncLinkedSessions)
            : shouldSyncLinked,
        });
      }
    }

    // Persist sessions (add P2 first so P1 sits newest/on top in unshift order)
    for (let i = createdSessions.length - 1; i >= 0; i--) {
      db.addSession(createdSessions[i]);
    }

    const primarySession = createdSessions[0];

    if (isCreateCancelled) {
      const nowIso = new Date().toISOString();
      db.addAuditLog({
        id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        action: "SESSION_CANCELLED",
        actorId: req.user.id,
        sessionId: primarySession.id,
        reason: `Class Monitor marked ${subject.code} (${sessionDate}) as Cancelled: ${cleanCancelReason}`,
        timestamp: nowIso,
      });

      if (postAnnouncement !== false) {
        db.addAnnouncement({
          id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          title: `${subject.code} Class Cancelled (${sessionDate})`,
          message: `${subject.name} (${subject.code}) on ${sessionDate} has no class today — ${cleanCancelReason}. No QR attendance check-in is required.`,
          category: "CANCELLATION",
          subjectId: subject.id,
          effectiveDate: sessionDate,
          previousRoom: null,
          newRoom: null,
          isPinned: false,
          authorId: req.user.id,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      await db.upsertSessionsToMongo(createdSessions);
      await db.flush();

      void sendLecturerLeaveAlert({
        subject,
        sessionDate,
        startTime: primarySession.startTime,
        endTime:
          createdSessions[createdSessions.length - 1]?.endTime ||
          primarySession.endTime,
        reason: cleanCancelReason,
        periodLabel: createdSessions
          .map((s) => s.lectureNumber)
          .filter(Boolean)
          .join(" & "),
      }).catch(() => {});

      return res.status(201).json({
        success: true,
        message: `${subject.code} (${sessionDate}) marked as Cancelled / No Class. Attendance rates are unaffected.`,
        session: primarySession,
        sessions: createdSessions,
        linkedSessions: createdSessions.slice(1),
        qrDataUrl: null,
        qrPayload: null,
        checkinUrl: null,
      });
    }

    const checkinUrl = buildQrCheckinUrl(
      req,
      primarySession.id,
      primarySession.qrSecret,
    );

    const qrDataUrl = await QRCode.toDataURL(checkinUrl, {
      width: 480,
      margin: 2,
      color: { dark: "#0D1424", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });

    // Guarantee newly created sessions are persisted in MongoDB before returning 201 or alerting Telegram
    try {
      await db.upsertSessionsToMongo(createdSessions);
      await db.flush();
    } catch (persistErr) {
      console.error(
        "[CreateSession] Failed to persist sessions to MongoDB:",
        persistErr.message,
      );
      return res.status(503).json({
        success: false,
        message:
          "Could not save the new session to the database. Please try again in a moment.",
      });
    }

    void sendClassStartedAlert({
      subject,
      session: primarySession,
      linkedSessions: createdSessions.slice(1),
      isRestored: false,
      checkinUrl,
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message:
        createdSessions.length > 1
          ? `Created ${createdSessions.map((s) => s.lectureNumber || "session").join(" & ")} attendance sessions${
              shouldSyncLinked ? " (1 QR scan marks both Present)." : "."
            }`
          : "Attendance session created successfully.",
      session: primarySession,
      sessions: createdSessions,
      linkedSessions: createdSessions.slice(1),
      secretCode: primarySession.secretCode,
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
    let session = db.findSessionById(req.params.id);
    if (!session) {
      session = await db.refreshSessionFromMongo(req.params.id);
    }
    if (!session) {
      await db.ensureFreshFromMongo(true);
      session = db.findSessionById(req.params.id);
    }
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

    // Count same-IP peers purely as informational context (never blocks campus Wi-Fi)
    const ipCounts = new Map();
    for (const r of sessionRecords) {
      if (r.ipHash) {
        ipCounts.set(r.ipHash, (ipCounts.get(r.ipHash) || 0) + 1);
      }
    }

    const roster = Array.from(enrolledStudentIds).map((stuId) => {
      const student = allUsers.find((u) => u.id === stuId);
      const rec = sessionRecords.find((r) => r.studentId === stuId);
      const isEnrolled = enrollments.some(
        (e) => e.studentId === stuId && e.status === "ENROLLED",
      );
      const joinedDate = student?.joinedDate || null;
      const isBeforeJoinDate = Boolean(
        joinedDate && session.sessionDate < joinedDate,
      );
      const status = rec ? rec.status : "UNMARKED";
      const displayCode = rec ? STATUS_CODE_MAP[rec.status] : "-";
      const sameIpPeers = rec?.ipHash
        ? Math.max(0, (ipCounts.get(rec.ipHash) || 1) - 1)
        : 0;

      return {
        studentId: stuId,
        studentCode: student?.studentId || "N/A",
        name: student?.name || "Unknown Student",
        email: student?.email || "N/A",
        phone: student?.phone || "N/A",
        joinedDate,
        isBeforeJoinDate,
        isEnrolled,
        status,
        displayCode,
        checkInTime: rec?.checkInTime,
        method: rec?.method,
        notes: rec?.notes,
        reviewStatus: rec?.reviewStatus || "CLEAR",
        antiProxyFlags: Array.isArray(rec?.antiProxyFlags)
          ? rec.antiProxyFlags
          : [],
        distanceMeters:
          typeof rec?.distanceMeters === "number"
            ? rec.distanceMeters
            : undefined,
        gpsAccuracyMeters:
          typeof rec?.gpsAccuracyMeters === "number"
            ? rec.gpsAccuracyMeters
            : undefined,
        deviceTag: rec?.deviceTag || undefined,
        sameIpPeers,
      };
    });

    const isMonitor = canManageSessions(req.user);

    // Generate current active QR code only for Class Monitor while session is ACTIVE
    let qrDataUrl = null;
    let qrPayload = null;
    let checkinUrl = null;
    const isExpired =
      Number(session.rotationIntervalSeconds) === 0
        ? false
        : new Date(session.qrExpiresAt).getTime() < Date.now();

    if (isMonitor && session.status === "ACTIVE") {
      checkinUrl = buildQrCheckinUrl(req, session.id, session.qrSecret);
      qrPayload = checkinUrl;

      qrDataUrl = await QRCode.toDataURL(checkinUrl, {
        width: 500,
        margin: 2,
        color: { dark: "#0D1424", light: "#ffffff" },
        errorCorrectionLevel: "M",
      });
    }

    const linkedSessions = Array.isArray(session.linkedSessionIds)
      ? session.linkedSessionIds
          .map((id) => db.findSessionById(id))
          .filter(Boolean)
          .map((ls) => ({
            id: ls.id,
            lectureNumber: ls.lectureNumber || "",
            startTime: ls.startTime,
            endTime: ls.endTime,
            room: ls.room || subject?.room || "TBA",
            status: ls.status,
            autoSyncLinkedSessions: Boolean(ls.autoSyncLinkedSessions),
          }))
      : [];

    const gpsCheckMode = GPS_MODES.includes(
      String(session.gpsCheckMode || "").toUpperCase(),
    )
      ? String(session.gpsCheckMode).toUpperCase()
      : "OFF";
    const gpsCheckEnabled =
      gpsCheckMode !== "OFF" &&
      session.gpsLat != null &&
      session.gpsLng != null;

    const blockedAttempts = isMonitor
      ? db
          .getAuditLogs()
          .filter(
            (log) =>
              log.sessionId === session.id &&
              log.action === "PROXY_ATTEMPT_BLOCKED",
          )
          .slice(0, 20)
          .map((log) => ({
            id: log.id,
            studentId: log.studentId,
            studentName: log.studentName || "Unknown Student",
            code: log.code || "BLOCKED",
            reason: log.reason,
            timestamp: log.timestamp,
          }))
      : [];

    const flaggedCount = sessionRecords.filter(
      (r) => r.reviewStatus === "FLAGGED",
    ).length;

    const makeUpSession = session.makeUpSessionId
      ? buildCompactSessionSummary(db.findSessionById(session.makeUpSessionId))
      : null;
    const makeUpForSession = session.makeUpForSessionId
      ? buildCompactSessionSummary(
          db.findSessionById(session.makeUpForSessionId),
        )
      : null;

    const visibleRoster = isMonitor
      ? roster
      : roster.filter((entry) => entry.studentId === req.user?.id);

    res.json({
      success: true,
      session: {
        ...session,
        ...(isMonitor
          ? {}
          : {
              gpsLat: undefined,
              gpsLng: undefined,
              qrSecret: undefined,
              secretCode: undefined,
              secretCodeHash: undefined,
              previousQrSecret: undefined,
              previousSecretCodeHash: undefined,
            }),
        gpsCheckMode,
        gpsCheckEnabled,
        gpsRadiusMeters: Number.isFinite(Number(session.gpsRadiusMeters))
          ? Number(session.gpsRadiusMeters)
          : 200,
        subjectCode: subject?.code || "N/A",
        subjectName: subject?.name || "Class Session",
        room: session.room || subject?.room || "TBA",
        lecturer: subject?.lecturer || "TBA",
        isExpired,
        autoSyncLinkedSessions: Boolean(session.autoSyncLinkedSessions),
        linkedSessionIds: Array.isArray(session.linkedSessionIds)
          ? session.linkedSessionIds
          : [],
        isMakeUp: Boolean(session.isMakeUp),
        makeUpForSessionId: session.makeUpForSessionId || null,
        makeUpForDate: session.makeUpForDate || null,
        makeUpForTopic: session.makeUpForTopic || null,
        makeUpForSession,
        makeUpSessionId: session.makeUpSessionId || null,
        makeUpSessionIds: Array.isArray(session.makeUpSessionIds)
          ? session.makeUpSessionIds
          : [],
        makeUpSession,
      },
      linkedSessions,
      qrDataUrl,
      qrPayload,
      checkinUrl,
      roster: visibleRoster,
      blockedAttempts,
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
        unmarked: roster.filter(
          (r) => r.status === "UNMARKED" && !r.isBeforeJoinDate,
        ).length,
        notJoined: roster.filter(
          (r) => r.status === "UNMARKED" && r.isBeforeJoinDate,
        ).length,
        flagged: flaggedCount,
        blockedAttempts: blockedAttempts.length,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function refreshQr(req, res) {
  try {
    let session = db.findSessionById(req.params.id);
    if (!session) {
      session = await db.refreshSessionFromMongo(req.params.id);
    }
    if (!session) {
      await db.ensureFreshFromMongo(true);
      session = db.findSessionById(req.params.id);
    }
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }

    if (session.status === "CLOSED" || session.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: `Cannot rotate QR code on a ${session.status.toLowerCase()} attendance session.`,
      });
    }

    // Configurable rotation: 30/45/60s, 300s (5m), 600s (10m), 0 (no auto-rotate / static until closed), or extendMinutes
    const { rotationSeconds, extendMinutes } = req.body;
    let durationSeconds = 45;

    if (
      rotationSeconds !== undefined &&
      rotationSeconds !== null &&
      rotationSeconds !== ""
    ) {
      const parsedRotation = Number(rotationSeconds);
      if (parsedRotation === 0) {
        durationSeconds = 0;
      } else if (Number.isFinite(parsedRotation) && parsedRotation > 0) {
        durationSeconds = Math.max(
          20,
          Math.min(600, Math.round(parsedRotation)),
        );
      }
    } else if (extendMinutes) {
      const parsedExtend = Number(extendMinutes);
      if (Number.isFinite(parsedExtend) && parsedExtend > 0) {
        durationSeconds = Math.round(parsedExtend * 60);
      }
    } else if (typeof session.rotationIntervalSeconds === "number") {
      durationSeconds = session.rotationIntervalSeconds;
    }

    // Cryptographic new secret & fresh 6-digit secret verification code
    const newSecret = crypto.randomBytes(24).toString("base64url");
    const newSecretCode = String(Math.floor(100000 + Math.random() * 900000));
    const newSecretCodeHash = crypto
      .createHash("sha256")
      .update(newSecretCode)
      .digest("hex");
    const newExpiresAt = computeQrExpiresAt(Date.now(), durationSeconds);

    const previousGraceUntil = new Date(
      Date.now() + 2 * 60 * 1000,
    ).toISOString();
    const updated = db.updateSession(session.id, {
      previousQrSecret: session.qrSecret || null,
      previousSecretCodeHash: session.secretCodeHash || null,
      previousQrExpiresAt: previousGraceUntil,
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
    let session = db.findSessionById(sessionId);
    if (!session) {
      session = await db.refreshSessionFromMongo(sessionId);
    }
    if (!session) {
      await db.ensureFreshFromMongo(true);
      session = db.findSessionById(sessionId);
    }
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Attendance session not found." });
    }

    if (session.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: `This class session was cancelled (${session.cancellationReason || "Lecturer on leave"}). No check-in is required.`,
      });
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

    // 5. QR Token & Secret Code Verification (with 2-minute rotation grace window)
    const { qrSecret, secretCode } = req.body;
    const requestedSource = String(req.body?.source || "").toUpperCase();
    const nowMs = Date.now();
    const inRotationGrace = Boolean(
      session.previousQrExpiresAt &&
      new Date(session.previousQrExpiresAt).getTime() >= nowMs,
    );

    const matchesSessionSecret = (targetSession, rawCode) => {
      if (!targetSession || !rawCode) return false;
      const cleanCode = String(rawCode).trim().toUpperCase();
      if (!cleanCode) return false;
      const codeHash = crypto
        .createHash("sha256")
        .update(cleanCode)
        .digest("hex");
      if (
        targetSession.secretCode &&
        cleanCode === String(targetSession.secretCode).toUpperCase()
      )
        return true;
      if (
        targetSession.secretCodeHash &&
        codeHash === targetSession.secretCodeHash
      )
        return true;
      const targetInGrace = Boolean(
        targetSession.previousQrExpiresAt &&
        new Date(targetSession.previousQrExpiresAt).getTime() >= nowMs,
      );
      if (
        targetInGrace &&
        targetSession.previousSecretCodeHash &&
        codeHash === targetSession.previousSecretCodeHash
      ) {
        return true;
      }
      return false;
    };

    const matchesSecretCode = (rawCode) => {
      if (matchesSessionSecret(session, rawCode)) return true;
      if (
        session.autoSyncLinkedSessions &&
        Array.isArray(session.linkedSessionIds)
      ) {
        return session.linkedSessionIds.some((linkedId) => {
          const linked = db.findSessionById(linkedId);
          return (
            linked &&
            linked.status === "ACTIVE" &&
            linked.subjectId === session.subjectId &&
            linked.sessionDate === session.sessionDate &&
            matchesSessionSecret(linked, rawCode)
          );
        });
      }
      return false;
    };

    const isSecretCodeOnly =
      requestedSource === "SECRET_CODE" && Boolean(secretCode);

    if (isSecretCodeOnly) {
      if (!matchesSecretCode(secretCode)) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid secret verification code. Please enter the current 6-digit code shown on the screen.",
        });
      }
    } else {
      const matchesCurrentQr = Boolean(
        qrSecret && qrSecret === session.qrSecret,
      );
      const matchesGraceQr = Boolean(
        inRotationGrace &&
        qrSecret &&
        session.previousQrSecret &&
        qrSecret === session.previousQrSecret,
      );

      if (!matchesCurrentQr && !matchesGraceQr) {
        return res.status(400).json({
          success: false,
          message:
            "Outdated or invalid QR token. Please scan the current code displayed on the monitor screen.",
        });
      }

      if (session.secretCode && secretCode && !matchesSecretCode(secretCode)) {
        return res.status(400).json({
          success: false,
          message:
            "Invalid secret verification code. Please enter the current 6-digit code shown on the screen.",
        });
      }
    }

    const resolvedRoom = session.room || subject?.room || "Hall";

    // Helper: sync Present (Pr) to unmarked active linked periods (e.g. P1 <-> P2) when autoSyncLinkedSessions is ON
    const syncLinkedPeriods = (cleanSourceMethod, checkInIso, meta = {}) => {
      const synced = [session.lectureNumber || "P1"];
      if (
        !session.autoSyncLinkedSessions ||
        !Array.isArray(session.linkedSessionIds) ||
        session.linkedSessionIds.length === 0
      ) {
        return synced;
      }

      for (const linkedId of session.linkedSessionIds) {
        const linkedSession = db.findSessionById(linkedId);
        if (
          !linkedSession ||
          linkedSession.status !== "ACTIVE" ||
          linkedSession.subjectId !== session.subjectId ||
          linkedSession.sessionDate !== session.sessionDate
        ) {
          continue;
        }

        const existingLinked = db.findRecord(linkedId, user.id);
        if (!existingLinked) {
          const linkedRec = {
            id: `rec-${linkedId}-${user.id}`,
            sessionId: linkedId,
            studentId: user.id,
            status: ATTENDANCE_STATUS.PRESENT,
            method: cleanSourceMethod,
            notes: `Auto-marked Present via ${session.lectureNumber || "P1"} QR check-in`,
            checkInTime: checkInIso,
            updatedAt: checkInIso,
            deviceHash: meta.deviceHash || undefined,
            deviceTag: meta.deviceTag || undefined,
            ipHash: meta.ipHash || undefined,
            distanceMeters:
              typeof meta.distanceMeters === "number"
                ? meta.distanceMeters
                : undefined,
            gpsAccuracyMeters:
              typeof meta.gpsAccuracyMeters === "number"
                ? meta.gpsAccuracyMeters
                : undefined,
            reviewStatus: meta.reviewStatus || "CLEAR",
            antiProxyFlags: Array.isArray(meta.antiProxyFlags)
              ? meta.antiProxyFlags
              : [],
          };
          linkedRec.receiptCode = computeReceiptCode(linkedRec);
          db.setAttendanceRecord(linkedRec);
          synced.push(linkedSession.lectureNumber || "P2");
        }
      }
      return synced;
    };

    const allowedSources = ["DEEP_LINK", "QR_SCAN", "SECRET_CODE"];
    const cleanSource = allowedSources.includes(
      String(req.body?.source || "").toUpperCase(),
    )
      ? String(req.body.source).toUpperCase()
      : "QR_SCAN";

    // 7. Duplicate Check-in Prevention (Idempotency)
    const existing = db.findRecord(sessionId, user.id);
    if (existing) {
      const existingCheckInIso =
        existing.checkInTime || existing.updatedAt || new Date().toISOString();
      const newlySynced =
        existing.status === ATTENDANCE_STATUS.PRESENT
          ? syncLinkedPeriods(
              existing.method || cleanSource,
              existingCheckInIso,
              existing,
            )
          : [];
      const existingReceiptCode =
        existing.receiptCode || computeReceiptCode(existing);
      const syncedExtra =
        newlySynced.length > 1
          ? ` (also synced ${newlySynced.slice(1).join(" & ")})`
          : "";
      return res.status(200).json({
        success: true,
        alreadyRecorded: true,
        message: `Attendance was already recorded as ${STATUS_CODE_MAP[existing.status]} at ${
          existing.checkInTime
            ? new Date(existing.checkInTime).toLocaleTimeString()
            : "earlier"
        }.${syncedExtra}`,
        record: sanitizeRecordForClient({
          ...existing,
          receiptCode: existingReceiptCode,
        }),
        receiptCode: existingReceiptCode,
        syncedPeriods: newlySynced,
        reviewStatus: existing.reviewStatus || "CLEAR",
        antiProxyFlags: Array.isArray(existing.antiProxyFlags)
          ? existing.antiProxyFlags
          : [],
        subjectCode: subject?.code || "N/A",
        subjectName: subject?.name || "Class Session",
        topic: session.topic || "Class Session",
        room: resolvedRoom,
        sessionDate: session.sessionDate,
        startTime: session.startTime,
        endTime: session.endTime,
        lecturer: subject?.lecturer || "TBA",
        checkInTime: existingCheckInIso,
      });
    }

    // 7.5 Anti-Proxy Protections:
    // (a) Always-On 1 Device Per Session Lock
    const deviceInfo = hashDeviceId(req.body?.deviceId);
    const ipHash = hashClientIp(req);
    const antiProxyFlags = [];

    if (deviceInfo) {
      const checkSessionIds = [sessionId];
      if (
        session.autoSyncLinkedSessions &&
        Array.isArray(session.linkedSessionIds)
      ) {
        for (const lid of session.linkedSessionIds) {
          const ls = db.findSessionById(lid);
          if (
            ls &&
            ls.subjectId === session.subjectId &&
            ls.sessionDate === session.sessionDate
          ) {
            checkSessionIds.push(lid);
          }
        }
      }

      const conflictingRecord = checkSessionIds
        .flatMap((sid) => db.getRecordsBySession(sid))
        .find(
          (r) =>
            r.deviceHash === deviceInfo.deviceHash &&
            r.studentId !== user.id &&
            r.status === ATTENDANCE_STATUS.PRESENT,
        );

      if (conflictingRecord) {
        const blockerNow = new Date().toISOString();
        const ownerUser = db.findUserById(conflictingRecord.studentId);
        db.addAuditLog({
          id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          action: "PROXY_ATTEMPT_BLOCKED",
          code: "DEVICE_ALREADY_USED",
          sessionId,
          studentId: user.id,
          studentName: user.nameEnglish || user.name,
          changedById: user.id,
          changedByName: user.nameEnglish || user.name,
          reason: `Blocked same-device check-in (${deviceInfo.deviceTag}) already used by ${
            ownerUser?.nameEnglish ||
            ownerUser?.name ||
            conflictingRecord.studentId
          }.`,
          timestamp: blockerNow,
        });

        return res.status(403).json({
          success: false,
          code: "DEVICE_ALREADY_USED",
          message:
            "This device was already used to check in another student for this session. Each student must check in from their own device, or ask the Class Monitor to mark you manually.",
        });
      }
    } else if (req.body?.deviceId !== undefined) {
      antiProxyFlags.push({
        code: "INVALID_DEVICE_ID",
        label: "Unrecognized device identifier",
      });
    }

    // (b) Optional Per-Session GPS Radius Verification
    const gpsMode = GPS_MODES.includes(
      String(session.gpsCheckMode || "").toUpperCase(),
    )
      ? String(session.gpsCheckMode).toUpperCase()
      : "OFF";
    const gpsConfigured =
      gpsMode !== "OFF" && session.gpsLat != null && session.gpsLng != null;
    let distanceMeters;
    let gpsAccuracyMeters;

    if (gpsConfigured) {
      const rawLoc = req.body?.location;
      const lat = rawLoc && rawLoc.lat !== undefined ? Number(rawLoc.lat) : NaN;
      const lng = rawLoc && rawLoc.lng !== undefined ? Number(rawLoc.lng) : NaN;
      const acc =
        rawLoc && rawLoc.accuracyMeters !== undefined
          ? Number(rawLoc.accuracyMeters)
          : NaN;
      const hasValidLoc =
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180;
      const radiusMeters = Number.isFinite(Number(session.gpsRadiusMeters))
        ? Number(session.gpsRadiusMeters)
        : 200;

      if (!hasValidLoc) {
        if (gpsMode === "STRICT") {
          return res.status(400).json({
            success: false,
            code: "GPS_REQUIRED",
            message:
              "Classroom location verification is enabled for this session. Please allow location access and try checking in again.",
          });
        }
        antiProxyFlags.push({
          code: "GPS_UNAVAILABLE",
          label: "Location not shared during check-in",
        });
      } else {
        distanceMeters = Math.round(
          calculateDistanceMeters(session.gpsLat, session.gpsLng, lat, lng),
        );
        if (Number.isFinite(acc) && acc >= 0) {
          gpsAccuracyMeters = Math.round(acc);
        }

        if (distanceMeters > radiusMeters) {
          if (gpsMode === "STRICT") {
            const blockerNow = new Date().toISOString();
            db.addAuditLog({
              id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
              action: "PROXY_ATTEMPT_BLOCKED",
              code: "OUT_OF_RANGE",
              sessionId,
              studentId: user.id,
              studentName: user.nameEnglish || user.name,
              changedById: user.id,
              changedByName: user.nameEnglish || user.name,
              reason: `Blocked out-of-range check-in: ${distanceMeters}m from classroom (limit ${radiusMeters}m${
                gpsAccuracyMeters ? `, ±${gpsAccuracyMeters}m` : ""
              }).`,
              timestamp: blockerNow,
            });

            return res.status(403).json({
              success: false,
              code: "OUT_OF_RANGE",
              distanceMeters,
              radiusMeters,
              message: `You appear to be ${distanceMeters}m away from the classroom (allowed radius: ${radiusMeters}m). Move closer to the room or ask the Class Monitor to verify you.`,
            });
          }

          antiProxyFlags.push({
            code: "OUT_OF_RANGE",
            label: `Outside classroom radius (${distanceMeters}m away, limit ${radiusMeters}m)`,
            distanceMeters,
            radiusMeters,
          });
        }
      }
    }

    const reviewStatus = antiProxyFlags.length > 0 ? "FLAGGED" : "CLEAR";

    // 8. Create attendance record with strict status PRESENT (Pr) and cryptographic receipt code
    const checkInTime = new Date().toISOString();
    const newRecord = {
      id: `rec-${sessionId}-${user.id}`,
      sessionId,
      studentId: user.id,
      status: ATTENDANCE_STATUS.PRESENT,
      method: cleanSource,
      checkInTime,
      updatedAt: checkInTime,
      deviceHash: deviceInfo?.deviceHash || undefined,
      deviceTag: deviceInfo?.deviceTag || undefined,
      ipHash: ipHash || undefined,
      distanceMeters,
      gpsAccuracyMeters,
      reviewStatus,
      antiProxyFlags,
    };
    newRecord.receiptCode = computeReceiptCode(newRecord);

    db.setAttendanceRecord(newRecord);
    const syncedPeriods = syncLinkedPeriods(
      cleanSource,
      checkInTime,
      newRecord,
    );

    const flaggedNote =
      reviewStatus === "FLAGGED"
        ? " (flagged for Class Monitor verification)"
        : "";
    const successMsg =
      syncedPeriods.length > 1
        ? `Attendance recorded successfully for ${syncedPeriods.join(" & ")}: Present (Pr)${flaggedNote}`
        : `Attendance recorded successfully: Present (Pr)${flaggedNote}`;

    res.status(201).json({
      success: true,
      message: successMsg,
      record: sanitizeRecordForClient(newRecord),
      receiptCode: newRecord.receiptCode,
      syncedPeriods,
      reviewStatus,
      antiProxyFlags,
      distanceMeters,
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
    const { studentId, status, notes, reason, applyToLinked } = req.body;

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

    let session = db.findSessionById(sessionId);
    if (!session) {
      session = await db.refreshSessionFromMongo(sessionId);
    }
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }
    if (session.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message:
          "Cannot update student attendance on a cancelled (No Class) session.",
      });
    }

    const student = db.findUserById(studentId);
    if (!student) {
      return res
        .status(404)
        .json({ success: false, message: "Student not found." });
    }

    const nowIso = new Date().toISOString();
    const existing = db.findRecord(sessionId, studentId);
    const previousStatus = existing ? existing.status : "UNMARKED";

    const updatedRecord = {
      id: existing ? existing.id : `rec-${sessionId}-${studentId}`,
      sessionId,
      studentId,
      status,
      method: "MANUAL_MONITOR",
      notes: cleanReason,
      updatedAt: nowIso,
      checkInTime:
        status === ATTENDANCE_STATUS.PRESENT
          ? existing?.checkInTime || nowIso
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
      changedByName: getActorLabel(req.user),
      reason: cleanReason,
      timestamp: nowIso,
    };

    db.addAuditLog(auditLog);

    // Optional: also mirror this manual correction to linked sibling session(s) (P1 <-> P2)
    let linkedUpdatedCount = 0;
    const syncedLabels = [];
    if (
      applyToLinked &&
      Array.isArray(session.linkedSessionIds) &&
      session.linkedSessionIds.length > 0
    ) {
      const sourceLabel = session.lectureNumber || "paired session";
      for (const linkedId of session.linkedSessionIds) {
        let linked = db.findSessionById(linkedId);
        if (!linked) {
          linked = await db.refreshSessionFromMongo(linkedId);
        }
        if (!linked || linked.status === "CANCELLED") continue;

        const linkedExisting = db.findRecord(linked.id, studentId);
        const linkedPrev = linkedExisting ? linkedExisting.status : "UNMARKED";
        const linkedReason = `${cleanReason} (Synced from ${sourceLabel})`;

        const linkedRecord = {
          id: linkedExisting
            ? linkedExisting.id
            : `rec-${linked.id}-${studentId}`,
          sessionId: linked.id,
          studentId,
          status,
          method: "MANUAL_MONITOR",
          notes: linkedReason,
          updatedAt: nowIso,
          checkInTime:
            status === ATTENDANCE_STATUS.PRESENT
              ? linkedExisting?.checkInTime ||
                updatedRecord.checkInTime ||
                nowIso
              : undefined,
        };
        db.setAttendanceRecord(linkedRecord);

        db.addAuditLog({
          id: `aud-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
          sessionId: linked.id,
          studentId,
          studentName: student.name,
          previousStatus: linkedPrev,
          newStatus: status,
          changedById: req.user.id,
          changedByName: getActorLabel(req.user),
          reason: linkedReason,
          timestamp: nowIso,
        });

        linkedUpdatedCount++;
        syncedLabels.push(linked.lectureNumber || "partner session");
      }
    }

    await db.flush();

    const syncSuffix =
      linkedUpdatedCount > 0 ? ` Also updated ${syncedLabels.join(", ")}.` : "";

    res.json({
      success: true,
      message: `Attendance updated to ${STATUS_CODE_MAP[status]} (${status}).${syncSuffix}`,
      record: updatedRecord,
      auditLog,
      linkedUpdatedCount,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function copyAttendanceToLinked(req, res) {
  try {
    const sourceSessionId = req.params.id;
    const { targetSessionId, reason } = req.body || {};

    let source = db.findSessionById(sourceSessionId);
    if (!source) {
      source = await db.refreshSessionFromMongo(sourceSessionId);
    }
    if (!source) {
      return res
        .status(404)
        .json({ success: false, message: "Source session not found." });
    }
    if (source.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Cannot copy attendance from a cancelled (No Class) session.",
      });
    }

    const linkedIds = Array.isArray(source.linkedSessionIds)
      ? source.linkedSessionIds
      : [];
    if (linkedIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "This session has no linked partner session (P1/P2).",
      });
    }

    const resolvedTargetId = targetSessionId || linkedIds[0];
    if (!linkedIds.includes(resolvedTargetId)) {
      return res.status(400).json({
        success: false,
        message: "Target session is not linked to this session.",
      });
    }

    let target = db.findSessionById(resolvedTargetId);
    if (!target) {
      target = await db.refreshSessionFromMongo(resolvedTargetId);
    }
    if (!target) {
      return res
        .status(404)
        .json({ success: false, message: "Linked target session not found." });
    }
    if (target.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Cannot copy attendance to a cancelled (No Class) session.",
      });
    }
    if (target.subjectId !== source.subjectId) {
      return res.status(400).json({
        success: false,
        message: "Linked sessions must belong to the same subject.",
      });
    }

    const sourceLabel = source.lectureNumber || "source session";
    const targetLabel = target.lectureNumber || "partner session";
    const customReason = String(reason || "").trim();
    const auditReason = customReason
      ? `Copied from ${sourceLabel} to ${targetLabel}: ${customReason}`
      : `Copied attendance from ${sourceLabel} to ${targetLabel}`;

    const sourceRecords = db.getRecordsBySession(source.id);
    if (sourceRecords.length === 0) {
      return res.status(400).json({
        success: false,
        message: `No attendance records found in ${sourceLabel} to copy.`,
      });
    }

    const nowIso = new Date().toISOString();
    const allUsers = db.getUsers();
    const userNameMap = new Map(
      allUsers.map((u) => [u.id, u.name || u.nameEnglish || u.id]),
    );
    const actorLabel = getActorLabel(req.user);

    let copiedCount = 0;
    let unchangedCount = 0;

    for (const srcRec of sourceRecords) {
      const existingTarget = db.findRecord(target.id, srcRec.studentId);
      const prevStatus = existingTarget ? existingTarget.status : "UNMARKED";

      if (prevStatus === srcRec.status) {
        unchangedCount++;
        continue;
      }

      const copiedRec = {
        id: existingTarget
          ? existingTarget.id
          : `rec-${target.id}-${srcRec.studentId}`,
        sessionId: target.id,
        studentId: srcRec.studentId,
        status: srcRec.status,
        method: srcRec.method || "MANUAL_MONITOR",
        notes: srcRec.notes
          ? `${srcRec.notes} (Copied from ${sourceLabel})`
          : `Copied from ${sourceLabel}`,
        updatedAt: nowIso,
        checkInTime:
          srcRec.status === ATTENDANCE_STATUS.PRESENT
            ? srcRec.checkInTime || existingTarget?.checkInTime || nowIso
            : undefined,
        ...(srcRec.status === ATTENDANCE_STATUS.PRESENT
          ? {
              deviceHash: srcRec.deviceHash || undefined,
              deviceTag: srcRec.deviceTag || undefined,
              ipHash: srcRec.ipHash || undefined,
              distanceMeters:
                typeof srcRec.distanceMeters === "number"
                  ? srcRec.distanceMeters
                  : undefined,
              gpsAccuracyMeters:
                typeof srcRec.gpsAccuracyMeters === "number"
                  ? srcRec.gpsAccuracyMeters
                  : undefined,
              reviewStatus: srcRec.reviewStatus || "CLEAR",
              antiProxyFlags: Array.isArray(srcRec.antiProxyFlags)
                ? srcRec.antiProxyFlags
                : [],
            }
          : {
              reviewStatus: "CLEAR",
              antiProxyFlags: [],
            }),
      };

      if (copiedRec.status === ATTENDANCE_STATUS.PRESENT) {
        copiedRec.receiptCode = computeReceiptCode(copiedRec);
      }

      db.setAttendanceRecord(copiedRec);

      db.addAuditLog({
        id: `aud-${Date.now()}-${copiedCount}-${Math.floor(Math.random() * 1000)}`,
        sessionId: target.id,
        studentId: srcRec.studentId,
        studentName: userNameMap.get(srcRec.studentId) || "Unknown Student",
        previousStatus: prevStatus,
        newStatus: srcRec.status,
        changedById: req.user.id,
        changedByName: actorLabel,
        reason: auditReason,
        timestamp: nowIso,
      });

      copiedCount++;
    }

    await db.flush();

    res.json({
      success: true,
      message:
        copiedCount > 0
          ? `Copied ${copiedCount} student update(s) from ${sourceLabel} to ${targetLabel}${
              unchangedCount > 0 ? ` (${unchangedCount} already matched)` : ""
            }.`
          : `${targetLabel} already matches ${sourceLabel} — no changes needed.`,
      copiedCount,
      unchangedCount,
      sourceSessionId: source.id,
      targetSessionId: target.id,
      sourceLabel,
      targetLabel,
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
    if (session.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Cannot finalize a cancelled (No Class) session.",
      });
    }

    // Get all enrolled students for this subject
    const enrollments = db.getEnrollmentsBySubject(session.subjectId);
    const existingRecords = db.getRecordsBySession(sessionId);

    let absentCount = 0;
    let excusedOrPermissionCount = 0;
    let skippedPreJoinCount = 0;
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
        // Never auto-mark late-transfer students for sessions held before their joinedDate
        const student = db.findUserById(enr.studentId);
        if (student?.joinedDate && session.sessionDate < student.joinedDate) {
          skippedPreJoinCount++;
          continue;
        }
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

    const skippedNote =
      skippedPreJoinCount > 0
        ? ` Skipped ${skippedPreJoinCount} student(s) who joined after ${session.sessionDate}.`
        : "";

    // Audit log for session closure
    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      sessionId,
      studentId: "ALL_UNMARKED",
      studentName: "Unmarked Enrolled Students",
      previousStatus: "UNMARKED",
      newStatus: ATTENDANCE_STATUS.ABSENT,
      changedById: req.user.id,
      changedByName: getActorLabel(req.user),
      reason: `Session finalized by ${req.user.role === ROLES.CLASS_MONITOR ? "Class Monitor" : "Sub-Monitor"}. Marked ${absentCount} enrolled student(s) as Absent (A).${skippedNote}`,
      timestamp: nowIso,
    });

    res.json({
      success: true,
      message: `Session finalized and closed. ${absentCount} unmarked enrolled student(s) assigned Absent (A).${skippedNote} Existing Present, Permission, and Excused records preserved.`,
      session: updated,
      absentCount,
      skippedPreJoinCount,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function cancelSession(req, res) {
  try {
    const sessionId = req.params.id;
    const session = db.findSessionById(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }
    if (session.status === "CANCELLED") {
      return res
        .status(400)
        .json({ success: false, message: "Session is already cancelled." });
    }
    if (session.status === "CLOSED") {
      return res.status(400).json({
        success: false,
        message:
          "Finalized (CLOSED) sessions cannot be cancelled directly. Delete the session if it was finalized by mistake.",
      });
    }

    const {
      reason,
      cancelLinked = true,
      postAnnouncement = true,
    } = req.body || {};
    const cleanReason =
      String(reason || "").trim() || "Lecturer on leave (No class)";
    const nowIso = new Date().toISOString();
    const subject = db.findSubjectById(session.subjectId);

    const targets = [session];
    if (cancelLinked && Array.isArray(session.linkedSessionIds)) {
      for (const linkedId of session.linkedSessionIds) {
        const partner = db.findSessionById(linkedId);
        if (partner && partner.status === "ACTIVE") {
          targets.push(partner);
        }
      }
    }

    const cancelledSessions = [];
    for (const target of targets) {
      db.deleteRecordsBySession(target.id);
      const updated = db.updateSession(target.id, {
        status: "CANCELLED",
        cancellationReason: cleanReason,
        cancelledAt: nowIso,
        cancelledById: req.user.id,
        autoSyncLinkedSessions: false,
        qrSecret: "",
        secretCode: "",
        updatedAt: nowIso,
      });
      cancelledSessions.push(updated);
    }

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: "SESSION_CANCELLED",
      actorId: req.user.id,
      sessionId,
      reason: `Class Monitor cancelled ${subject?.code || "session"} (${session.sessionDate}): ${cleanReason}`,
      timestamp: nowIso,
    });

    if (postAnnouncement && subject) {
      db.addAnnouncement({
        id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        title: `${subject.code} Class Cancelled (${session.sessionDate})`,
        message: `${subject.name} (${subject.code}) on ${session.sessionDate} has no class — ${cleanReason}. No QR attendance check-in is required.`,
        category: "CANCELLATION",
        subjectId: subject.id,
        effectiveDate: session.sessionDate,
        previousRoom: null,
        newRoom: null,
        isPinned: false,
        authorId: req.user.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    void sendLecturerLeaveAlert({
      subject,
      sessionDate: session.sessionDate,
      startTime: cancelledSessions[0]?.startTime || session.startTime,
      endTime:
        cancelledSessions[cancelledSessions.length - 1]?.endTime ||
        session.endTime,
      reason: cleanReason,
      periodLabel: cancelledSessions
        .map((s) => s.lectureNumber)
        .filter(Boolean)
        .join(" & "),
    }).catch(() => {});

    res.json({
      success: true,
      message: `${cancelledSessions.length > 1 ? "Linked P1 & P2 sessions" : "Session"} marked as Cancelled / No Class.`,
      session: cancelledSessions[0],
      cancelledSessions,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function restoreSession(req, res) {
  try {
    const sessionId = req.params.id;
    const session = db.findSessionById(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }
    if (session.status !== "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Only cancelled (No Class) sessions can be restored.",
      });
    }

    const semester = db.findSemesterById(session.semesterId);
    if (semester && semester.status === "COMPLETED") {
      return res.status(400).json({
        success: false,
        message:
          "Cannot restore sessions in a completed semester. Completed terms are archived and read-only.",
      });
    }

    const {
      restoreLinked = true,
      removeCancellationAnnouncement = true,
      autoSyncLinkedSessions,
    } = req.body || {};
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const subject = db.findSubjectById(session.subjectId);

    const targets = [session];
    if (restoreLinked && Array.isArray(session.linkedSessionIds)) {
      for (const linkedId of session.linkedSessionIds) {
        const partner = db.findSessionById(linkedId);
        if (partner && partner.status === "CANCELLED") {
          targets.push(partner);
        }
      }
    }

    // Prevent accidentally restoring an original cancelled session while its replacement make-up class still exists
    const targetWithMakeUp = targets.find(
      (t) =>
        t.makeUpSessionId && Boolean(db.findSessionById(t.makeUpSessionId)),
    );
    if (targetWithMakeUp) {
      return res.status(409).json({
        success: false,
        message:
          "A make-up class is already scheduled for this cancelled session. Delete the make-up session first before restoring the original class.",
      });
    }

    const shouldEnableAutoSync =
      typeof autoSyncLinkedSessions === "boolean"
        ? autoSyncLinkedSessions
        : targets.length > 1 ||
          (Array.isArray(session.linkedSessionIds) &&
            session.linkedSessionIds.some((lid) => {
              const p = db.findSessionById(lid);
              return (
                p && p.status === "ACTIVE" && Boolean(p.autoSyncLinkedSessions)
              );
            }));

    const restoredSessions = [];
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i];
      const intervalSec = normalizeRotationIntervalSeconds(
        target.rotationIntervalSeconds,
        45,
      );
      const qrExpiresAt = computeQrExpiresAt(nowMs, intervalSec);
      const qrSecret = crypto.randomBytes(24).toString("base64url");
      const secretCode = String(Math.floor(100000 + Math.random() * 900000));
      const secretCodeHash = crypto
        .createHash("sha256")
        .update(secretCode)
        .digest("hex");

      const cleanedTopic = String(target.topic || "")
        .replace(/\s*[—-]\s*Cancelled$/i, "")
        .replace(/\s*[—-]\s*No Class(?=\s*\(P\d+\)|$)/i, "")
        .replace(/\s{2,}/g, " ")
        .trim();

      const updated = db.updateSession(target.id, {
        status: "ACTIVE",
        topic:
          cleanedTopic ||
          (target.lectureNumber
            ? `Lecture ${target.lectureNumber}`
            : "Class Session & Attendance"),
        cancellationReason: null,
        cancelledAt: null,
        cancelledById: null,
        restoredAt: nowIso,
        restoredById: req.user.id,
        qrSecret,
        secretCode,
        secretCodeHash,
        previousQrSecret: null,
        previousSecretCodeHash: null,
        previousQrExpiresAt: null,
        qrExpiresAt,
        rotationIntervalSeconds: intervalSec,
        autoSyncLinkedSessions:
          Array.isArray(target.linkedSessionIds) &&
          target.linkedSessionIds.length > 0
            ? shouldEnableAutoSync
            : false,
        updatedAt: nowIso,
      });
      restoredSessions.push(updated);
    }

    let removedAnnouncementsCount = 0;
    const stillCancelledSameDay = db
      .getSessions()
      .some(
        (s) =>
          s.subjectId === session.subjectId &&
          s.sessionDate === session.sessionDate &&
          s.status === "CANCELLED",
      );
    if (removeCancellationAnnouncement && subject && !stillCancelledSameDay) {
      const matchingAnnouncements = db
        .getAnnouncements()
        .filter(
          (a) =>
            a.category === "CANCELLATION" &&
            a.subjectId === subject.id &&
            a.effectiveDate === session.sessionDate,
        );
      for (const ann of matchingAnnouncements) {
        if (db.deleteAnnouncement(ann.id)) {
          removedAnnouncementsCount++;
        }
      }
    }

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: "SESSION_RESTORED",
      actorId: req.user.id,
      sessionId,
      reason: `Class Monitor restored ${subject?.code || "session"} (${session.sessionDate}) and reopened QR check-in.`,
      timestamp: nowIso,
    });

    const primarySession = restoredSessions[0];
    const checkinUrl = buildQrCheckinUrl(
      req,
      primarySession.id,
      primarySession.qrSecret,
    );
    const qrDataUrl = await QRCode.toDataURL(checkinUrl, {
      width: 480,
      margin: 2,
      color: { dark: "#0D1424", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });

    void sendClassStartedAlert({
      subject,
      session: primarySession,
      linkedSessions: restoredSessions.slice(1),
      isRestored: true,
      checkinUrl,
    }).catch(() => {});

    res.json({
      success: true,
      message: `${restoredSessions.length > 1 ? "Linked P1 & P2 sessions" : "Session"} restored. QR check-in is now live!`,
      session: primarySession,
      restoredSessions,
      removedAnnouncementsCount,
      secretCode: primarySession.secretCode,
      qrDataUrl,
      qrPayload: checkinUrl,
      checkinUrl,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

function buildCompactSessionSummary(s) {
  if (!s) return null;
  return {
    id: s.id,
    sessionDate: s.sessionDate,
    startTime: s.startTime,
    endTime: s.endTime,
    room: s.room || "TBA",
    status: s.status,
    lectureNumber: s.lectureNumber || "",
    cancellationReason: s.cancellationReason || "",
  };
}

function toMinutes24h(timeStr) {
  const [h, m] = String(timeStr || "")
    .split(":")
    .map(Number);
  return (h || 0) * 60 + (m || 0);
}

function formatMinutes24h(totalMins) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export async function scheduleMakeUpSession(req, res) {
  try {
    const sessionId = req.params.id;
    const session = db.findSessionById(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }
    if (session.status !== "CANCELLED") {
      return res.status(400).json({
        success: false,
        message:
          "Only cancelled (Lecturer Leave / No Class) sessions can have a make-up class scheduled.",
      });
    }

    const semester = db.findSemesterById(session.semesterId);
    if (semester && semester.status === "COMPLETED") {
      return res.status(400).json({
        success: false,
        message:
          "Cannot schedule a make-up class in a completed semester. Completed terms are archived and read-only.",
      });
    }

    const subject = db.findSubjectById(session.subjectId);
    if (!subject) {
      return res
        .status(404)
        .json({ success: false, message: "Subject not found." });
    }
    if (subject.isActive === false) {
      return res.status(400).json({
        success: false,
        message: "Cannot schedule a make-up class for an inactive course.",
      });
    }

    // Prevent duplicate make-up scheduling while a linked make-up session still exists
    if (
      session.makeUpSessionId &&
      db.findSessionById(session.makeUpSessionId)
    ) {
      return res.status(409).json({
        success: false,
        message:
          "A make-up class is already linked to this cancelled session. Delete the existing make-up session first to reschedule.",
      });
    }

    const {
      sessionDate,
      startTime,
      endTime,
      room,
      topic,
      createBothPeriods = true,
      autoSyncLinkedSessions = true,
      postAnnouncement = true,
      note = "",
    } = req.body || {};

    const cleanDate = String(sessionDate || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return res.status(400).json({
        success: false,
        message: "A valid replacement date (YYYY-MM-DD) is required.",
      });
    }
    const [yr, mo, dy] = cleanDate.split("-").map(Number);
    const parsedCalDate = new Date(Date.UTC(yr, mo - 1, dy));
    if (
      parsedCalDate.getUTCFullYear() !== yr ||
      parsedCalDate.getUTCMonth() !== mo - 1 ||
      parsedCalDate.getUTCDate() !== dy
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid calendar date for replacement session.",
      });
    }

    const normalizedStart = normalizeTimeTo24h(startTime);
    const normalizedEnd = normalizeTimeTo24h(endTime);
    if (!normalizedStart || !normalizedEnd) {
      return res.status(400).json({
        success: false,
        message: "Valid startTime and endTime (HH:mm) are required.",
      });
    }
    if (normalizedStart >= normalizedEnd) {
      return res.status(400).json({
        success: false,
        message: "Replacement start time must be strictly before end time.",
      });
    }

    // Gather target cancelled sessions (include linked cancelled sibling if createBothPeriods is enabled)
    const targets = [session];
    if (createBothPeriods && Array.isArray(session.linkedSessionIds)) {
      for (const linkedId of session.linkedSessionIds) {
        const partner = db.findSessionById(linkedId);
        if (
          partner &&
          partner.status === "CANCELLED" &&
          !(
            partner.makeUpSessionId &&
            db.findSessionById(partner.makeUpSessionId)
          )
        ) {
          targets.push(partner);
        }
      }
    }
    targets.sort((a, b) =>
      String(a.startTime || "").localeCompare(String(b.startTime || "")),
    );

    const resolvedRoom =
      String(room || session.room || subject.room || "TBA").trim() || "TBA";
    const cleanNote = String(note || "")
      .trim()
      .slice(0, 500);
    const rawTopic = String(topic || "").trim();
    const cleanedOriginalTopic = String(session.topic || "")
      .replace(/\s*\((P1|P2)\)\s*/gi, " ")
      .replace(/\s*[—-]\s*Cancelled$/i, "")
      .replace(/\s*[—-]\s*No Class$/i, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    const baseMakeUpTopic = rawTopic
      ? rawTopic.replace(/\s*\((P1|P2)\)\s*$/i, "").trim()
      : `${cleanedOriginalTopic || subject.name} (Make-Up)`;

    // Build replacement time slots for 1 or 2+ linked periods
    const startMins = toMinutes24h(normalizedStart);
    const endMins = toMinutes24h(normalizedEnd);
    const spanMins = endMins - startMins;

    const slotDefs = [];
    if (targets.length === 1) {
      slotDefs.push({
        target: targets[0],
        periodLabel: targets[0].lectureNumber || "",
        startTime: normalizedStart,
        endTime: normalizedEnd,
        room: resolvedRoom,
      });
    } else if (targets.length === 2) {
      const origStart0 = toMinutes24h(targets[0].startTime);
      const origEnd0 = toMinutes24h(targets[0].endTime);
      const origStart1 = toMinutes24h(targets[1].startTime);
      const origEnd1 = toMinutes24h(targets[1].endTime);
      const origSpan = origEnd1 - origStart0;

      if (
        origSpan > 0 &&
        origEnd0 > origStart0 &&
        origStart1 >= origEnd0 &&
        Math.abs(origSpan - spanMins) <= 5
      ) {
        const p1End = formatMinutes24h(startMins + (origEnd0 - origStart0));
        const p2Start = formatMinutes24h(startMins + (origStart1 - origStart0));
        slotDefs.push(
          {
            target: targets[0],
            periodLabel: targets[0].lectureNumber || "P1",
            startTime: normalizedStart,
            endTime: p1End,
            room: resolvedRoom,
          },
          {
            target: targets[1],
            periodLabel: targets[1].lectureNumber || "P2",
            startTime: p2Start,
            endTime: normalizedEnd,
            room: resolvedRoom,
          },
        );
      } else if (spanMins >= 60) {
        const midTime = formatMinutes24h(startMins + Math.floor(spanMins / 2));
        slotDefs.push(
          {
            target: targets[0],
            periodLabel: targets[0].lectureNumber || "P1",
            startTime: normalizedStart,
            endTime: midTime,
            room: resolvedRoom,
          },
          {
            target: targets[1],
            periodLabel: targets[1].lectureNumber || "P2",
            startTime: midTime,
            endTime: normalizedEnd,
            room: resolvedRoom,
          },
        );
      } else {
        const p2End = formatMinutes24h(Math.min(23 * 60 + 59, endMins + 90));
        slotDefs.push(
          {
            target: targets[0],
            periodLabel: targets[0].lectureNumber || "P1",
            startTime: normalizedStart,
            endTime: normalizedEnd,
            room: resolvedRoom,
          },
          {
            target: targets[1],
            periodLabel: targets[1].lectureNumber || "P2",
            startTime: normalizedEnd,
            endTime: p2End,
            room: resolvedRoom,
          },
        );
      }
    } else {
      const slice = Math.max(30, Math.floor(spanMins / targets.length));
      targets.forEach((t, idx) => {
        const sM = startMins + idx * slice;
        const eM =
          idx === targets.length - 1 ? endMins : Math.min(endMins, sM + slice);
        slotDefs.push({
          target: t,
          periodLabel: t.lectureNumber || `P${idx + 1}`,
          startTime: formatMinutes24h(sM),
          endTime: formatMinutes24h(Math.max(sM + 1, eM)),
          room: resolvedRoom,
        });
      });
    }

    // Check overlap against existing non-cancelled sessions for the same subject and replacement date
    const existingOnDate = db
      .getSessions()
      .filter(
        (s) =>
          s.subjectId === subject.id &&
          s.sessionDate === cleanDate &&
          s.status !== "CANCELLED",
      );
    const overlapping = slotDefs.find((def) =>
      existingOnDate.some(
        (s) => def.startTime < s.endTime && def.endTime > s.startTime,
      ),
    );
    if (overlapping) {
      return res.status(400).json({
        success: false,
        message: `An attendance session for ${subject.code} already exists on ${cleanDate} overlapping ${overlapping.startTime}–${overlapping.endTime}.`,
      });
    }

    const baseTs = Date.now();
    const nowIso = new Date(baseTs).toISOString();
    const intervalSec = normalizeRotationIntervalSeconds(
      session.rotationIntervalSeconds,
      45,
    );
    const shouldSyncLinked =
      slotDefs.length > 1 ? Boolean(autoSyncLinkedSessions) : false;

    const gpsCheckMode = GPS_MODES.includes(
      String(session.gpsCheckMode || "").toUpperCase(),
    )
      ? String(session.gpsCheckMode).toUpperCase()
      : "OFF";

    const makeUpSessions = slotDefs.map((def, idx) => {
      const suffix =
        slotDefs.length > 1 && def.periodLabel
          ? `-${def.periodLabel.toLowerCase()}`
          : "";
      const newId = `ses-${baseTs + idx}-mu${suffix}`;
      const qrExpiresAt = computeQrExpiresAt(baseTs, intervalSec);
      const qrSecret = crypto.randomBytes(24).toString("base64url");
      const secretCode = String(Math.floor(100000 + Math.random() * 900000));
      const secretCodeHash = crypto
        .createHash("sha256")
        .update(secretCode)
        .digest("hex");

      const formattedTopic =
        slotDefs.length > 1 && def.periodLabel
          ? `${baseMakeUpTopic} (${def.periodLabel})`
          : baseMakeUpTopic;

      return {
        id: newId,
        subjectId: subject.id,
        semesterId: session.semesterId,
        sessionDate: cleanDate,
        startTime: def.startTime,
        endTime: def.endTime,
        checkinOpenTime: def.startTime,
        checkinCloseTime: def.endTime,
        room: def.room,
        topic: formattedTopic,
        lectureNumber: def.periodLabel || undefined,
        rotationIntervalSeconds: intervalSec,
        status: "ACTIVE",
        qrSecret,
        secretCode,
        secretCodeHash,
        qrExpiresAt,
        autoSyncLinkedSessions: shouldSyncLinked,
        linkedSessionIds: [],
        gpsCheckMode,
        gpsLat: gpsCheckMode !== "OFF" ? (session.gpsLat ?? null) : null,
        gpsLng: gpsCheckMode !== "OFF" ? (session.gpsLng ?? null) : null,
        gpsRadiusMeters: Number.isFinite(Number(session.gpsRadiusMeters))
          ? Number(session.gpsRadiusMeters)
          : 200,
        isMakeUp: true,
        makeUpForSessionId: def.target.id,
        makeUpForDate: def.target.sessionDate,
        makeUpForTopic: cleanedOriginalTopic || subject.name,
        createdById: req.user.id,
        createdAt: new Date(baseTs + idx).toISOString(),
      };
    });

    // Bidirectionally link paired make-up sessions (e.g. P1 <-> P2)
    const allMakeUpIds = makeUpSessions.map((m) => m.id);
    if (makeUpSessions.length > 1) {
      for (const mu of makeUpSessions) {
        mu.linkedSessionIds = allMakeUpIds.filter((mid) => mid !== mu.id);
      }
    }

    // Persist make-up sessions (add P2 first so P1 sits on top in newest-first order)
    for (let i = makeUpSessions.length - 1; i >= 0; i--) {
      db.addSession(makeUpSessions[i]);
    }

    // Update original cancelled session(s) to point to the linked make-up session(s)
    const updatedOriginals = slotDefs.map((def, idx) =>
      db.updateSession(def.target.id, {
        makeUpSessionId: makeUpSessions[idx].id,
        makeUpSessionIds: allMakeUpIds,
        makeUpDate: cleanDate,
        updatedAt: nowIso,
      }),
    );

    const primaryMakeUp = makeUpSessions[0];
    const lastMakeUp = makeUpSessions[makeUpSessions.length - 1];
    const rangeLabel = `${primaryMakeUp.startTime}–${lastMakeUp.endTime}`;
    const periodsLabel =
      makeUpSessions.length > 1
        ? ` (${makeUpSessions
            .map((m) => m.lectureNumber || "")
            .filter(Boolean)
            .join(" & ")})`
        : primaryMakeUp.lectureNumber
          ? ` (${primaryMakeUp.lectureNumber})`
          : "";

    let announcement = null;
    if (postAnnouncement !== false) {
      announcement = db.addAnnouncement({
        id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        title: `${subject.code} Make-Up Class Scheduled (${cleanDate})`,
        message: `Make-up class for the missed ${subject.name} (${subject.code}) session on ${session.sessionDate} has been scheduled for ${cleanDate}, ${rangeLabel}${periodsLabel} in Room ${resolvedRoom}.${cleanNote ? ` Note: ${cleanNote}` : ""}`,
        category: "GENERAL",
        subjectId: subject.id,
        effectiveDate: cleanDate,
        previousRoom: null,
        newRoom: null,
        isPinned: false,
        authorId: req.user.id,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: "MAKEUP_SESSION_SCHEDULED",
      actorId: req.user.id,
      sessionId: primaryMakeUp.id,
      reason: `Scheduled make-up class for ${subject.code} missed on ${session.sessionDate} → ${cleanDate} (${rangeLabel}, Room ${resolvedRoom}).`,
      timestamp: nowIso,
    });

    const checkinUrl = buildQrCheckinUrl(
      req,
      primaryMakeUp.id,
      primaryMakeUp.qrSecret,
    );
    const qrDataUrl = await QRCode.toDataURL(checkinUrl, {
      width: 480,
      margin: 2,
      color: { dark: "#0D1424", light: "#ffffff" },
      errorCorrectionLevel: "M",
    });

    void sendMakeUpScheduledAlert({
      subject,
      missedDate: session.sessionDate,
      makeUpDate: cleanDate,
      rangeLabel,
      periodsLabel,
      room: resolvedRoom,
      note: cleanNote,
    }).catch(() => {});

    res.status(201).json({
      success: true,
      message: `${makeUpSessions.length > 1 ? "Linked P1 & P2 make-up sessions" : "Make-up class"} scheduled for ${cleanDate} (${rangeLabel})${announcement ? " and students notified." : "."}`,
      session: {
        ...primaryMakeUp,
        subjectCode: subject.code,
        subjectName: subject.name,
        lecturer: subject.lecturer || "TBA",
        makeUpForSession: buildCompactSessionSummary(
          updatedOriginals[0] || session,
        ),
      },
      makeUpSessions,
      originalSession: updatedOriginals[0] || null,
      announcement,
      secretCode: primaryMakeUp.secretCode,
      qrDataUrl,
      qrPayload: checkinUrl,
      checkinUrl,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateSession(req, res) {
  try {
    const { id } = req.params;
    const {
      topic,
      lectureNumber,
      room,
      checkinOpenTime,
      checkinCloseTime,
      autoSyncLinkedSessions,
      syncExistingPresent,
      gpsCheckMode,
      gpsLat,
      gpsLng,
      gpsRadiusMeters,
    } = req.body;
    const session = db.findSessionById(id);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }

    const hasGpsUpdate =
      gpsCheckMode !== undefined ||
      gpsLat !== undefined ||
      gpsLng !== undefined ||
      gpsRadiusMeters !== undefined;
    const gpsConfig = hasGpsUpdate
      ? normalizeGpsConfig(
          { gpsCheckMode, gpsLat, gpsLng, gpsRadiusMeters },
          session,
        )
      : null;
    if (gpsConfig?.error) {
      return res.status(400).json({ success: false, message: gpsConfig.error });
    }

    const nextAutoSync =
      typeof autoSyncLinkedSessions === "boolean"
        ? autoSyncLinkedSessions
        : Boolean(session.autoSyncLinkedSessions);

    const isFullMonitor = req.user?.role === ROLES.CLASS_MONITOR;
    const updates = {
      topic: isFullMonitor && topic ? topic.trim() : session.topic,
      lectureNumber:
        isFullMonitor && lectureNumber
          ? String(lectureNumber).trim()
          : session.lectureNumber,
      room: isFullMonitor && room ? room.trim() : session.room,
      checkinOpenTime:
        isFullMonitor && checkinOpenTime
          ? checkinOpenTime
          : session.checkinOpenTime,
      checkinCloseTime:
        isFullMonitor && checkinCloseTime
          ? checkinCloseTime
          : session.checkinCloseTime,
      autoSyncLinkedSessions: nextAutoSync,
      ...(gpsConfig
        ? {
            gpsCheckMode: gpsConfig.gpsCheckMode,
            gpsLat: gpsConfig.gpsLat,
            gpsLng: gpsConfig.gpsLng,
            gpsRadiusMeters: gpsConfig.gpsRadiusMeters,
          }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    const updated = db.updateSession(id, updates);

    // Mirror autoSyncLinkedSessions & GPS setting to linked sibling sessions (P1 <-> P2)
    let syncedCount = 0;
    if (
      Array.isArray(session.linkedSessionIds) &&
      session.linkedSessionIds.length > 0
    ) {
      for (const linkedId of session.linkedSessionIds) {
        const linked = db.findSessionById(linkedId);
        if (!linked) continue;

        if (typeof autoSyncLinkedSessions === "boolean" || gpsConfig) {
          db.updateSession(linkedId, {
            ...(typeof autoSyncLinkedSessions === "boolean"
              ? { autoSyncLinkedSessions: nextAutoSync }
              : {}),
            ...(gpsConfig
              ? {
                  gpsCheckMode: gpsConfig.gpsCheckMode,
                  gpsLat: gpsConfig.gpsLat,
                  gpsLng: gpsConfig.gpsLng,
                  gpsRadiusMeters: gpsConfig.gpsRadiusMeters,
                }
              : {}),
            updatedAt: updates.updatedAt,
          });
        }

        // Optional: also copy existing PRESENT records from this session to unmarked students in linked ACTIVE session
        if (nextAutoSync && syncExistingPresent && linked.status === "ACTIVE") {
          const sourceRecords = db
            .getRecordsBySession(id)
            .filter((r) => r.status === ATTENDANCE_STATUS.PRESENT);
          for (const srcRec of sourceRecords) {
            const existingTarget = db.findRecord(linkedId, srcRec.studentId);
            if (!existingTarget) {
              const checkInIso = srcRec.checkInTime || updates.updatedAt;
              const copiedRec = {
                id: `rec-${linkedId}-${srcRec.studentId}`,
                sessionId: linkedId,
                studentId: srcRec.studentId,
                status: ATTENDANCE_STATUS.PRESENT,
                method: srcRec.method || "QR_SCAN",
                notes: `Auto-marked Present via ${session.lectureNumber || "P1"} QR sync`,
                checkInTime: checkInIso,
                updatedAt: updates.updatedAt,
                deviceHash: srcRec.deviceHash || undefined,
                deviceTag: srcRec.deviceTag || undefined,
                ipHash: srcRec.ipHash || undefined,
                distanceMeters:
                  typeof srcRec.distanceMeters === "number"
                    ? srcRec.distanceMeters
                    : undefined,
                gpsAccuracyMeters:
                  typeof srcRec.gpsAccuracyMeters === "number"
                    ? srcRec.gpsAccuracyMeters
                    : undefined,
                reviewStatus: srcRec.reviewStatus || "CLEAR",
                antiProxyFlags: Array.isArray(srcRec.antiProxyFlags)
                  ? srcRec.antiProxyFlags
                  : [],
              };
              copiedRec.receiptCode = computeReceiptCode(copiedRec);
              db.setAttendanceRecord(copiedRec);
              syncedCount++;
            }
          }
        }
      }
    }

    const prevRoom = String(session.room || "").trim();
    const nextRoom = String(updated.room || "").trim();
    if (room && nextRoom && nextRoom !== prevRoom) {
      const subject = db.findSubjectById(session.subjectId);
      void sendRoomChangeAlert({
        subject,
        sessionDate: updated.sessionDate,
        startTime: updated.startTime,
        endTime: updated.endTime,
        previousRoom: prevRoom || "TBA",
        newRoom: nextRoom,
      }).catch(() => {});
    }

    res.json({
      success: true,
      message: "Session updated successfully.",
      session: updated,
      syncedCount,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function reviewFlaggedAttendance(req, res) {
  try {
    const { id: sessionId, studentId } = req.params;
    const action = String(req.body?.action || "").toUpperCase();
    const note = String(req.body?.note || "").trim();

    if (!["APPROVE", "MARK_ABSENT"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Invalid review action. Must be APPROVE or MARK_ABSENT.",
      });
    }

    const session = db.findSessionById(sessionId);
    if (!session) {
      return res
        .status(404)
        .json({ success: false, message: "Session not found." });
    }
    if (session.status === "CANCELLED") {
      return res.status(400).json({
        success: false,
        message: "Cannot review records on a cancelled session.",
      });
    }

    const existing = db.findRecord(sessionId, studentId);
    if (!existing) {
      return res
        .status(404)
        .json({ success: false, message: "Attendance record not found." });
    }

    const student = db.findUserById(studentId);
    const nowIso = new Date().toISOString();
    const previousStatus = existing.status;

    const updatedRecord =
      action === "APPROVE"
        ? {
            ...existing,
            status: ATTENDANCE_STATUS.PRESENT,
            reviewStatus: "VERIFIED",
            reviewedById: req.user.id,
            reviewedAt: nowIso,
            notes: note || existing.notes || "Verified by Class Monitor",
            updatedAt: nowIso,
          }
        : {
            ...existing,
            status: ATTENDANCE_STATUS.ABSENT,
            method: "MANUAL_MONITOR",
            reviewStatus: "REJECTED",
            reviewedById: req.user.id,
            reviewedAt: nowIso,
            notes: note || "Rejected during anti-proxy review",
            updatedAt: nowIso,
          };

    db.setAttendanceRecord(updatedRecord);

    // Mirror monitor review decision to any linked sibling period auto-synced from the same flagged scan
    let syncedLinkedReviews = 0;
    if (
      Array.isArray(session.linkedSessionIds) &&
      session.linkedSessionIds.length > 0 &&
      existing.checkInTime
    ) {
      for (const linkedId of session.linkedSessionIds) {
        const linkedSession = db.findSessionById(linkedId);
        if (!linkedSession || linkedSession.status === "CANCELLED") continue;
        const linkedRec = db.findRecord(linkedId, studentId);
        if (
          linkedRec &&
          linkedRec.reviewStatus === "FLAGGED" &&
          linkedRec.checkInTime === existing.checkInTime &&
          String(linkedRec.notes || "").startsWith("Auto-marked Present via")
        ) {
          db.setAttendanceRecord({
            ...linkedRec,
            status: updatedRecord.status,
            method: action === "APPROVE" ? linkedRec.method : "MANUAL_MONITOR",
            reviewStatus: updatedRecord.reviewStatus,
            reviewedById: req.user.id,
            reviewedAt: nowIso,
            notes:
              note ||
              `${updatedRecord.notes} (synced from ${session.lectureNumber || "partner"})`,
            updatedAt: nowIso,
          });
          syncedLinkedReviews++;
        }
      }
    }

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action:
        action === "APPROVE"
          ? "ATTENDANCE_FLAG_APPROVED"
          : "ATTENDANCE_FLAG_REJECTED",
      sessionId,
      studentId,
      studentName: student?.nameEnglish || student?.name || studentId,
      previousStatus,
      newStatus: updatedRecord.status,
      changedById: req.user.id,
      changedByName: getActorLabel(req.user),
      reason:
        note ||
        (action === "APPROVE"
          ? `${req.user.role === ROLES.CLASS_MONITOR ? "Monitor" : "Sub-Monitor"} verified student presence in classroom.`
          : `${req.user.role === ROLES.CLASS_MONITOR ? "Monitor" : "Sub-Monitor"} rejected flagged check-in and marked Absent (A).`),
      timestamp: nowIso,
    });

    res.json({
      success: true,
      message:
        action === "APPROVE"
          ? `Check-in verified and marked Present (Pr)${syncedLinkedReviews > 0 ? " (synced with linked period)." : "."}`
          : `Flagged check-in rejected and marked Absent (A)${syncedLinkedReviews > 0 ? " (synced with linked period)." : "."}`,
      record: sanitizeRecordForClient(updatedRecord),
      syncedLinkedReviews,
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

    // Remove dangling references from any linked sibling sessions
    if (
      Array.isArray(session.linkedSessionIds) &&
      session.linkedSessionIds.length > 0
    ) {
      for (const linkedId of session.linkedSessionIds) {
        const partner = db.findSessionById(linkedId);
        if (partner && Array.isArray(partner.linkedSessionIds)) {
          db.updateSession(linkedId, {
            linkedSessionIds: partner.linkedSessionIds.filter(
              (lid) => lid !== id,
            ),
          });
        }
      }
    }

    // Clear dangling make-up references on original cancelled session(s) when a make-up session is deleted
    for (const s of db.getSessions()) {
      const hasPrimaryMatch = s.makeUpSessionId === id;
      const hasListMatch =
        Array.isArray(s.makeUpSessionIds) && s.makeUpSessionIds.includes(id);
      if (hasPrimaryMatch || hasListMatch) {
        const nextIds = (
          Array.isArray(s.makeUpSessionIds) ? s.makeUpSessionIds : []
        ).filter((mid) => mid !== id && Boolean(db.findSessionById(mid)));
        const existingPrimary =
          !hasPrimaryMatch && s.makeUpSessionId
            ? db.findSessionById(s.makeUpSessionId)
            : null;
        const nextPrimaryId = existingPrimary ? existingPrimary.id : null;
        db.updateSession(s.id, {
          makeUpSessionId: nextPrimaryId,
          makeUpSessionIds: nextIds,
          makeUpDate: existingPrimary ? existingPrimary.sessionDate : null,
        });
      }
      if (s.makeUpForSessionId === id) {
        db.updateSession(s.id, {
          makeUpForSessionId: null,
        });
      }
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
