import { db } from '../config/db.js';
import { ROLES } from '../constants/roles.js';
import { ATTENDANCE_STATUS, STATUS_CODE_MAP } from '../constants/status.js';

const ALLOWED_REQUEST_TYPES = [ATTENDANCE_STATUS.PERMISSION, ATTENDANCE_STATUS.EXCUSED];
const MAX_ATTACHMENT_DATA_URL_LENGTH = 1_500_000;

function isValidAttachmentDataUrl(value) {
  if (typeof value !== 'string') return false;
  if (value.length > MAX_ATTACHMENT_DATA_URL_LENGTH) return false;
  return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value);
}

function enrichLeaveRequest(reqItem, users, subjects, sessions) {
  const student = users.find((u) => u.id === reqItem.studentId);
  const subject = subjects.find((s) => s.id === reqItem.subjectId);
  const session = reqItem.sessionId ? sessions.find((s) => s.id === reqItem.sessionId) : null;
  const reviewer = reqItem.reviewedById ? users.find((u) => u.id === reqItem.reviewedById) : null;

  return {
    ...reqItem,
    studentName: student?.nameEnglish || student?.name || 'Student',
    studentNameKhmer: student?.nameKhmer || '',
    studentCode: student?.studentId || 'N/A',
    studentProfilePicture: student?.profilePicture || null,
    subjectCode: subject?.code || 'N/A',
    subjectName: subject?.name || 'Subject',
    subjectRoom: subject?.room || 'TBA',
    sessionTopic: session?.topic || null,
    sessionStartTime: session?.startTime || null,
    sessionEndTime: session?.endTime || null,
    reviewerName: reviewer?.nameEnglish || reviewer?.name || null,
  };
}

export async function getLeaveRequests(req, res) {
  try {
    const user = req.user;
    const isStudent = user.role === ROLES.STUDENT;
    const { status, requestType, subjectId, search } = req.query;

    const users = db.getUsers();
    const subjects = db.getSubjects();
    const sessions = db.getSessions();

    let list = db.getLeaveRequests().map((item) => enrichLeaveRequest(item, users, subjects, sessions));

    if (isStudent) {
      list = list.filter((r) => r.studentId === user.id);
    }

    const summary = {
      total: list.length,
      pending: list.filter((r) => r.status === 'PENDING').length,
      approved: list.filter((r) => r.status === 'APPROVED').length,
      rejected: list.filter((r) => r.status === 'REJECTED').length,
    };

    if (status && status !== 'ALL') {
      list = list.filter((r) => r.status === String(status).toUpperCase());
    }
    if (requestType && requestType !== 'ALL') {
      list = list.filter((r) => r.requestType === String(requestType).toUpperCase());
    }
    if (subjectId) {
      list = list.filter((r) => r.subjectId === subjectId);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.studentName.toLowerCase().includes(q) ||
          r.studentNameKhmer.toLowerCase().includes(q) ||
          r.studentCode.toLowerCase().includes(q) ||
          r.subjectCode.toLowerCase().includes(q) ||
          r.subjectName.toLowerCase().includes(q) ||
          r.reason.toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (a.status === 'PENDING' && b.status !== 'PENDING') return -1;
      if (a.status !== 'PENDING' && b.status === 'PENDING') return 1;
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    res.json({
      success: true,
      requests: list,
      summary,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createLeaveRequest(req, res) {
  try {
    const user = req.user;
    if (user.role !== ROLES.STUDENT) {
      return res.status(403).json({
        success: false,
        message: 'Only students can submit permission or excuse requests.',
      });
    }

    const { subjectId, sessionId, requestType, targetDate, reason, attachmentUrl } = req.body;

    if (!subjectId || !requestType || !targetDate || !reason) {
      return res.status(400).json({
        success: false,
        message: 'Subject, request type, class date, and reason are required.',
      });
    }

    const cleanType = String(requestType).trim().toUpperCase();
    if (!ALLOWED_REQUEST_TYPES.includes(cleanType)) {
      return res.status(400).json({
        success: false,
        message: 'Request type must be PERMISSION (P) or EXCUSED (E).',
      });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(targetDate).trim())) {
      return res.status(400).json({
        success: false,
        message: 'Class date must be formatted as YYYY-MM-DD.',
      });
    }

    const cleanReason = String(reason).trim();
    if (cleanReason.length < 5 || cleanReason.length > 600) {
      return res.status(400).json({
        success: false,
        message: 'Reason must be between 5 and 600 characters.',
      });
    }

    const subject = db.findSubjectById(subjectId);
    if (!subject) {
      return res.status(404).json({ success: false, message: 'Subject not found.' });
    }

    const isEnrolled = db.isStudentEnrolled(user.id, subject.id, subject.semesterId);
    if (!isEnrolled) {
      return res.status(403).json({
        success: false,
        message: `You are not enrolled in ${subject.code} (${subject.name}).`,
      });
    }

    let linkedSession = null;
    if (sessionId) {
      linkedSession = db.findSessionById(sessionId);
      if (!linkedSession || linkedSession.subjectId !== subject.id) {
        return res.status(400).json({
          success: false,
          message: 'Selected session does not match the chosen subject.',
        });
      }
    }

    let cleanAttachment = null;
    if (attachmentUrl !== undefined && attachmentUrl !== null && attachmentUrl !== '') {
      if (!isValidAttachmentDataUrl(attachmentUrl)) {
        return res.status(400).json({
          success: false,
          message: 'Proof attachment must be a valid PNG, JPEG, WEBP, or GIF image under 1MB.',
        });
      }
      cleanAttachment = attachmentUrl;
    }

    const cleanDate = String(targetDate).trim();
    const duplicate = db.getLeaveRequests().find(
      (r) =>
        r.studentId === user.id &&
        r.subjectId === subject.id &&
        r.targetDate === cleanDate &&
        (r.sessionId || '') === (linkedSession?.id || '') &&
        r.status !== 'REJECTED'
    );
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `You already have a ${duplicate.status.toLowerCase()} request for ${subject.code} on ${cleanDate}.`,
      });
    }

    const nowIso = new Date().toISOString();
    const newRequest = {
      id: `req-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      studentId: user.id,
      subjectId: subject.id,
      sessionId: linkedSession ? linkedSession.id : null,
      requestType: cleanType,
      targetDate: cleanDate,
      reason: cleanReason,
      attachmentUrl: cleanAttachment,
      status: 'PENDING',
      reviewNote: '',
      reviewedById: null,
      reviewedAt: null,
      appliedSessionIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.addLeaveRequest(newRequest);

    const enriched = enrichLeaveRequest(
      newRequest,
      db.getUsers(),
      db.getSubjects(),
      db.getSessions()
    );

    res.status(201).json({
      success: true,
      message: 'Permission / excuse request submitted to your Class Monitor.',
      request: enriched,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function reviewLeaveRequest(req, res) {
  try {
    const { id } = req.params;
    const { decision, reviewNote } = req.body;

    const cleanDecision = String(decision || '').trim().toUpperCase();
    if (!['APPROVED', 'REJECTED'].includes(cleanDecision)) {
      return res.status(400).json({
        success: false,
        message: 'Decision must be APPROVED or REJECTED.',
      });
    }

    const leaveReq = db.findLeaveRequestById(id);
    if (!leaveReq) {
      return res.status(404).json({ success: false, message: 'Request not found.' });
    }

    if (leaveReq.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: `Request has already been ${leaveReq.status.toLowerCase()}.`,
      });
    }

    const student = db.findUserById(leaveReq.studentId);
    const subject = db.findSubjectById(leaveReq.subjectId);
    const nowIso = new Date().toISOString();
    const cleanNote = String(reviewNote || '').trim().slice(0, 300);
    const appliedSessionIds = [];

    if (cleanDecision === 'APPROVED') {
      const allSessions = db.getSessions();
      const targetSessions = leaveReq.sessionId
        ? allSessions.filter((s) => s.id === leaveReq.sessionId)
        : allSessions.filter(
            (s) => s.subjectId === leaveReq.subjectId && s.sessionDate === leaveReq.targetDate
          );

      for (const sess of targetSessions) {
        const existing = db.findRecord(sess.id, leaveReq.studentId);
        // Preserve PRESENT (Pr) if student actually attended; otherwise apply P or E
        if (!existing || existing.status !== ATTENDANCE_STATUS.PRESENT) {
          const previousStatus = existing ? existing.status : 'UNMARKED';
          const statusCode = STATUS_CODE_MAP[leaveReq.requestType] || 'P';

          db.setAttendanceRecord({
            id: existing ? existing.id : `rec-${sess.id}-${leaveReq.studentId}`,
            sessionId: sess.id,
            studentId: leaveReq.studentId,
            status: leaveReq.requestType,
            method: 'LEAVE_REQUEST_APPROVED',
            notes: `Approved ${statusCode} request: ${leaveReq.reason}${cleanNote ? ` (${cleanNote})` : ''}`,
            updatedAt: nowIso,
          });

          db.addAuditLog({
            id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            action: 'LEAVE_REQUEST_APPROVED',
            sessionId: sess.id,
            studentId: leaveReq.studentId,
            studentName: student?.nameEnglish || student?.name || 'Student',
            previousStatus,
            newStatus: leaveReq.requestType,
            changedById: req.user.id,
            changedByName: req.user.nameEnglish || req.user.name,
            reason: `Class Monitor approved ${statusCode} request for ${subject?.code || 'course'} (${leaveReq.targetDate}): ${leaveReq.reason}`,
            timestamp: nowIso,
          });

          appliedSessionIds.push(sess.id);
        }
      }

      if (appliedSessionIds.length === 0) {
        db.addAuditLog({
          id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          action: 'LEAVE_REQUEST_APPROVED',
          studentId: leaveReq.studentId,
          studentName: student?.nameEnglish || student?.name || 'Student',
          previousStatus: 'PENDING',
          newStatus: leaveReq.requestType,
          changedById: req.user.id,
          changedByName: req.user.nameEnglish || req.user.name,
          reason: `Pre-approved ${STATUS_CODE_MAP[leaveReq.requestType] || 'P'} request for ${subject?.code || 'course'} on ${leaveReq.targetDate}: ${leaveReq.reason}`,
          timestamp: nowIso,
        });
      }
    } else {
      db.addAuditLog({
        id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        action: 'LEAVE_REQUEST_REJECTED',
        studentId: leaveReq.studentId,
        studentName: student?.nameEnglish || student?.name || 'Student',
        previousStatus: 'PENDING',
        newStatus: 'REJECTED',
        changedById: req.user.id,
        changedByName: req.user.nameEnglish || req.user.name,
        reason: `Class Monitor rejected ${leaveReq.requestType} request for ${subject?.code || 'course'} (${leaveReq.targetDate})${cleanNote ? `: ${cleanNote}` : ''}`,
        timestamp: nowIso,
      });
    }

    const updated = db.updateLeaveRequest(id, {
      status: cleanDecision,
      reviewNote: cleanNote,
      reviewedById: req.user.id,
      reviewedAt: nowIso,
      appliedSessionIds,
      updatedAt: nowIso,
    });

    const enriched = enrichLeaveRequest(
      updated,
      db.getUsers(),
      db.getSubjects(),
      db.getSessions()
    );

    res.json({
      success: true,
      message:
        cleanDecision === 'APPROVED'
          ? appliedSessionIds.length > 0
            ? `Request approved and attendance updated across ${appliedSessionIds.length} session(s).`
            : 'Request approved. Attendance will automatically reflect this approval when the session finalizes.'
          : 'Request rejected.',
      request: enriched,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteLeaveRequest(req, res) {
  try {
    const { id } = req.params;
    const leaveReq = db.findLeaveRequestById(id);
    if (!leaveReq) {
      return res.status(404).json({ success: false, message: 'Request not found.' });
    }

    const isOwner = leaveReq.studentId === req.user.id;
    const isMonitor = req.user.role === ROLES.CLASS_MONITOR;

    if (!isOwner && !isMonitor) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    if (leaveReq.status !== 'PENDING') {
      return res.status(400).json({
        success: false,
        message: 'Only pending requests can be withdrawn.',
      });
    }

    db.deleteLeaveRequest(id);
    res.json({ success: true, message: 'Request withdrawn.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
