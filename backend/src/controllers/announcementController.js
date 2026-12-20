import { db } from '../config/db.js';
import { getCambodiaNowParts } from '../utils/scheduleUtils.js';
import { sendAnnouncementAlert } from '../services/telegramService.js';

const ALLOWED_CATEGORIES = ['GENERAL', 'ROOM_CHANGE', 'CANCELLATION', 'URGENT', 'EXAM'];

function enrichAnnouncement(item, users, subjects) {
  const subject = item.subjectId ? subjects.find((s) => s.id === item.subjectId) : null;
  const author = item.authorId ? users.find((u) => u.id === item.authorId) : null;
  return {
    ...item,
    subjectCode: subject?.code || null,
    subjectName: subject?.name || null,
    currentSubjectRoom: subject?.room || null,
    authorName: author?.nameEnglish || author?.name || 'Class Monitor',
  };
}

export async function getAnnouncements(req, res) {
  try {
    const { category, subjectId, search, activeOnly } = req.query;
    const users = db.getUsers();
    const subjects = db.getSubjects();
    const { dateStr: todayStr } = getCambodiaNowParts();

    let list = db.getAnnouncements().map((item) => enrichAnnouncement(item, users, subjects));

    const summary = {
      total: list.length,
      pinned: list.filter((a) => a.isPinned).length,
      roomChanges: list.filter((a) => a.category === 'ROOM_CHANGE').length,
      urgent: list.filter((a) => a.category === 'URGENT' || a.category === 'CANCELLATION').length,
    };

    if (activeOnly === 'true') {
      list = list.filter((a) => a.isPinned || !a.effectiveDate || a.effectiveDate >= todayStr);
    }

    if (category && category !== 'ALL') {
      if (category === 'PINNED') {
        list = list.filter((a) => a.isPinned);
      } else {
        list = list.filter((a) => a.category === String(category).toUpperCase());
      }
    }

    if (subjectId) {
      if (subjectId === 'CLASS_WIDE') {
        list = list.filter((a) => !a.subjectId);
      } else {
        list = list.filter((a) => a.subjectId === subjectId);
      }
    }

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      list = list.filter(
        (a) =>
          (a.title || '').toLowerCase().includes(q) ||
          (a.message || '').toLowerCase().includes(q) ||
          (a.subjectCode || '').toLowerCase().includes(q) ||
          (a.subjectName || '').toLowerCase().includes(q) ||
          (a.previousRoom || '').toLowerCase().includes(q) ||
          (a.newRoom || '').toLowerCase().includes(q)
      );
    }

    list.sort((a, b) => {
      if (Boolean(a.isPinned) !== Boolean(b.isPinned)) {
        return a.isPinned ? -1 : 1;
      }
      return (b.createdAt || '').localeCompare(a.createdAt || '');
    });

    res.json({
      success: true,
      announcements: list,
      summary,
      todayDate: todayStr,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createAnnouncement(req, res) {
  try {
    const {
      title,
      message,
      category = 'GENERAL',
      subjectId,
      effectiveDate,
      previousRoom,
      newRoom,
      isPinned = false,
      applyRoomUpdate = false,
      sendToTelegram = true,
    } = req.body;

    const cleanTitle = String(title || '').trim();
    const cleanMessage = String(message || '').trim();
    const cleanCategory = String(category || 'GENERAL').trim().toUpperCase();

    if (cleanTitle.length < 3 || cleanTitle.length > 140) {
      return res.status(400).json({
        success: false,
        message: 'Title must be between 3 and 140 characters.',
      });
    }

    if (cleanMessage.length < 5 || cleanMessage.length > 1200) {
      return res.status(400).json({
        success: false,
        message: 'Announcement message must be between 5 and 1200 characters.',
      });
    }

    if (!ALLOWED_CATEGORIES.includes(cleanCategory)) {
      return res.status(400).json({
        success: false,
        message: `Category must be one of: ${ALLOWED_CATEGORIES.join(', ')}`,
      });
    }

    let subject = null;
    if (subjectId) {
      subject = db.findSubjectById(subjectId);
      if (!subject) {
        return res.status(404).json({ success: false, message: 'Selected subject not found.' });
      }
    }

    let cleanDate = null;
    if (effectiveDate && String(effectiveDate).trim()) {
      const dateStr = String(effectiveDate).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return res.status(400).json({
          success: false,
          message: 'Effective date must be formatted as YYYY-MM-DD.',
        });
      }
      cleanDate = dateStr;
    }

    const cleanPrevRoom = previousRoom ? String(previousRoom).trim().slice(0, 60) : null;
    const cleanNewRoom = newRoom ? String(newRoom).trim().slice(0, 60) : null;

    if (cleanCategory === 'ROOM_CHANGE' && !cleanNewRoom) {
      return res.status(400).json({
        success: false,
        message: 'New room is required for a Room-Change notice.',
      });
    }

    const nowIso = new Date().toISOString();
    const newAnnouncement = {
      id: `ann-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: cleanTitle,
      message: cleanMessage,
      category: cleanCategory,
      subjectId: subject ? subject.id : null,
      effectiveDate: cleanDate,
      previousRoom: cleanPrevRoom || (cleanCategory === 'ROOM_CHANGE' && subject ? subject.room || null : null),
      newRoom: cleanNewRoom,
      isPinned: Boolean(isPinned),
      authorId: req.user.id,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.addAnnouncement(newAnnouncement);

    let updatedRoomSessionsCount = 0;
    if (cleanCategory === 'ROOM_CHANGE' && subject && cleanNewRoom && Boolean(applyRoomUpdate)) {
      db.updateSubject(subject.id, { room: cleanNewRoom });
      const { dateStr: todayStr } = getCambodiaNowParts();
      const targetSessionDate = cleanDate || todayStr;
      const matchingSessions = db
        .getSessions()
        .filter((s) => s.subjectId === subject.id && (s.sessionDate === targetSessionDate || s.status === 'ACTIVE'));

      matchingSessions.forEach((sess) => {
        db.updateSession(sess.id, { room: cleanNewRoom });
        updatedRoomSessionsCount += 1;
      });
    }

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: cleanCategory === 'ROOM_CHANGE' ? 'ROOM_CHANGE_POSTED' : 'ANNOUNCEMENT_POSTED',
      changedById: req.user.id,
      changedByName: req.user.nameEnglish || req.user.name,
      reason: `${cleanCategory}: ${cleanTitle}${subject ? ` (${subject.code})` : ''}${
        cleanNewRoom ? ` -> Room ${cleanNewRoom}` : ''
      }`,
      timestamp: nowIso,
    });

    const enriched = enrichAnnouncement(newAnnouncement, db.getUsers(), db.getSubjects());

    let telegramResult = null;
    if (sendToTelegram !== false) {
      telegramResult = await sendAnnouncementAlert({
        announcement: enriched,
        subject,
      }).catch(() => ({ sent: false, skipped: true }));
    }

    res.status(201).json({
      success: true,
      message:
        updatedRoomSessionsCount > 0
          ? `Notice posted and ${subject.code} room updated to ${cleanNewRoom} (${updatedRoomSessionsCount} session updated).`
          : cleanCategory === 'ROOM_CHANGE' && subject && cleanNewRoom && applyRoomUpdate
          ? `Notice posted and ${subject.code} default room updated to ${cleanNewRoom}.`
          : 'Announcement posted successfully.',
      announcement: enriched,
      telegramSent: Boolean(telegramResult?.sent),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateAnnouncement(req, res) {
  try {
    const { id } = req.params;
    const existing = db.findAnnouncementById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Announcement not found.' });
    }

    const {
      title,
      message,
      category,
      subjectId,
      effectiveDate,
      previousRoom,
      newRoom,
      isPinned,
    } = req.body;

    const updates = { updatedAt: new Date().toISOString() };

    if (title !== undefined) {
      const cleanTitle = String(title).trim();
      if (cleanTitle.length < 3 || cleanTitle.length > 140) {
        return res.status(400).json({ success: false, message: 'Title must be 3–140 characters.' });
      }
      updates.title = cleanTitle;
    }

    if (message !== undefined) {
      const cleanMsg = String(message).trim();
      if (cleanMsg.length < 5 || cleanMsg.length > 1200) {
        return res.status(400).json({ success: false, message: 'Message must be 5–1200 characters.' });
      }
      updates.message = cleanMsg;
    }

    if (category !== undefined) {
      const cleanCat = String(category).trim().toUpperCase();
      if (!ALLOWED_CATEGORIES.includes(cleanCat)) {
        return res.status(400).json({ success: false, message: 'Invalid announcement category.' });
      }
      updates.category = cleanCat;
    }

    if (subjectId !== undefined) {
      if (!subjectId) {
        updates.subjectId = null;
      } else {
        const sub = db.findSubjectById(subjectId);
        if (!sub) return res.status(404).json({ success: false, message: 'Selected subject not found.' });
        updates.subjectId = sub.id;
      }
    }

    if (effectiveDate !== undefined) {
      if (!effectiveDate) {
        updates.effectiveDate = null;
      } else {
        const cleanDate = String(effectiveDate).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
          return res.status(400).json({ success: false, message: 'Effective date must be YYYY-MM-DD.' });
        }
        updates.effectiveDate = cleanDate;
      }
    }

    if (previousRoom !== undefined) {
      updates.previousRoom = previousRoom ? String(previousRoom).trim().slice(0, 60) : null;
    }
    if (newRoom !== undefined) {
      updates.newRoom = newRoom ? String(newRoom).trim().slice(0, 60) : null;
    }
    if (isPinned !== undefined) {
      updates.isPinned = Boolean(isPinned);
    }

    const nextCategory = updates.category || existing.category;
    const nextNewRoom = updates.newRoom !== undefined ? updates.newRoom : existing.newRoom;
    if (nextCategory === 'ROOM_CHANGE' && !nextNewRoom) {
      return res.status(400).json({
        success: false,
        message: 'New room is required for a Room-Change notice.',
      });
    }

    const updated = db.updateAnnouncement(id, updates);
    const enriched = enrichAnnouncement(updated, db.getUsers(), db.getSubjects());

    res.json({
      success: true,
      message: 'Announcement updated.',
      announcement: enriched,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function togglePinAnnouncement(req, res) {
  try {
    const { id } = req.params;
    const existing = db.findAnnouncementById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Announcement not found.' });
    }

    const updated = db.updateAnnouncement(id, {
      isPinned: !existing.isPinned,
      updatedAt: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: updated.isPinned ? 'Notice pinned to top.' : 'Notice unpinned.',
      announcement: enrichAnnouncement(updated, db.getUsers(), db.getSubjects()),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteAnnouncement(req, res) {
  try {
    const { id } = req.params;
    const existing = db.findAnnouncementById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Announcement not found.' });
    }

    db.deleteAnnouncement(id);
    res.json({ success: true, message: 'Announcement deleted.' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
