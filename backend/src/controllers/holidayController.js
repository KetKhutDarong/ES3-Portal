import { db } from '../config/db.js';
import { getCambodiaNowParts } from '../utils/scheduleUtils.js';

const VALID_HOLIDAY_TYPES = ['HOLIDAY', 'EXAM_WEEK', 'BREAK'];

function parseValidDate(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const parsed = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== trimmed) {
    return null;
  }
  return trimmed;
}

export async function getHolidays(req, res) {
  try {
    const { semesterId, upcomingOnly, type } = req.query;
    const { dateStr: todayStr } = getCambodiaNowParts();
    let holidays = [...db.getHolidays()];

    if (semesterId) {
      holidays = holidays.filter((h) => !h.semesterId || h.semesterId === semesterId);
    }
    if (type && VALID_HOLIDAY_TYPES.includes(String(type).toUpperCase())) {
      holidays = holidays.filter((h) => h.type === String(type).toUpperCase());
    }
    if (upcomingOnly === 'true') {
      holidays = holidays.filter((h) => h.endDate >= todayStr);
    }

    holidays.sort((a, b) => String(a.startDate || '').localeCompare(String(b.startDate || '')));
    const todayHoliday = db.findHolidayForDate(todayStr);

    res.json({
      success: true,
      todayDate: todayStr,
      todayHoliday,
      holidays,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function createHoliday(req, res) {
  try {
    const { title, type, startDate, endDate, description, semesterId } = req.body;
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!cleanTitle) {
      return res.status(400).json({ success: false, message: 'Holiday or exam week title is required.' });
    }

    const rawType = type !== undefined && String(type).trim() !== '' ? String(type).toUpperCase() : 'HOLIDAY';
    if (!VALID_HOLIDAY_TYPES.includes(rawType)) {
      return res.status(400).json({ success: false, message: 'Type must be HOLIDAY, EXAM_WEEK, or BREAK.' });
    }
    const cleanType = rawType;

    const cleanStart = parseValidDate(startDate);
    if (!cleanStart) {
      return res.status(400).json({ success: false, message: 'Start date must be a valid YYYY-MM-DD date.' });
    }

    const cleanEnd = endDate && String(endDate).trim() ? parseValidDate(String(endDate)) : cleanStart;
    if (!cleanEnd) {
      return res.status(400).json({ success: false, message: 'End date must be a valid YYYY-MM-DD date.' });
    }

    if (cleanEnd < cleanStart) {
      return res.status(400).json({ success: false, message: 'End date cannot be before start date.' });
    }

    const duplicate = db.getHolidays().find(
      (h) =>
        h.title.toLowerCase() === cleanTitle.toLowerCase() &&
        h.startDate === cleanStart &&
        h.endDate === cleanEnd
    );
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `"${cleanTitle}" (${cleanStart}${cleanEnd !== cleanStart ? ` – ${cleanEnd}` : ''}) already exists in the calendar.`,
      });
    }

    const nowIso = new Date().toISOString();
    const activeSem = db.getSemesters().find((s) => s.status === 'ACTIVE' || s.isActive) || null;
    const holiday = {
      id: `hol-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      title: cleanTitle,
      type: cleanType,
      startDate: cleanStart,
      endDate: cleanEnd,
      description: typeof description === 'string' ? description.trim() : '',
      semesterId: semesterId !== undefined ? (semesterId || null) : activeSem?.id || null,
      createdById: req.user.id,
      createdByName: req.user.nameEnglish || req.user.name || 'Class Monitor',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.addHoliday(holiday);

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: 'HOLIDAY_CREATED',
      actorId: req.user.id,
      reason: `Added ${cleanType}: "${cleanTitle}" (${cleanStart} to ${cleanEnd})`,
      timestamp: nowIso,
    });

    res.status(201).json({
      success: true,
      message: `"${cleanTitle}" added to the academic calendar.`,
      holiday,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function updateHoliday(req, res) {
  try {
    const { id } = req.params;
    const existing = db.findHolidayById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Calendar entry not found.' });
    }

    const { title, type, startDate, endDate, description, semesterId } = req.body;

    const cleanTitle = title !== undefined ? String(title).trim() : existing.title;
    if (!cleanTitle) {
      return res.status(400).json({ success: false, message: 'Holiday or exam week title is required.' });
    }

    const cleanType =
      type !== undefined
        ? VALID_HOLIDAY_TYPES.includes(String(type).toUpperCase())
          ? String(type).toUpperCase()
          : null
        : existing.type;
    if (!cleanType) {
      return res.status(400).json({ success: false, message: 'Type must be HOLIDAY, EXAM_WEEK, or BREAK.' });
    }

    const cleanStart = startDate !== undefined ? parseValidDate(startDate) : existing.startDate;
    if (!cleanStart) {
      return res.status(400).json({ success: false, message: 'Start date must be a valid YYYY-MM-DD date.' });
    }

    const cleanEnd =
      endDate !== undefined
        ? String(endDate).trim()
          ? parseValidDate(String(endDate))
          : cleanStart
        : existing.endDate;
    if (!cleanEnd) {
      return res.status(400).json({ success: false, message: 'End date must be a valid YYYY-MM-DD date.' });
    }

    if (cleanEnd < cleanStart) {
      return res.status(400).json({ success: false, message: 'End date cannot be before start date.' });
    }

    const duplicate = db.getHolidays().find(
      (h) =>
        h.id !== id &&
        h.title.toLowerCase() === cleanTitle.toLowerCase() &&
        h.startDate === cleanStart &&
        h.endDate === cleanEnd
    );
    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: `"${cleanTitle}" (${cleanStart}${cleanEnd !== cleanStart ? ` – ${cleanEnd}` : ''}) already exists in the calendar.`,
      });
    }

    const nowIso = new Date().toISOString();
    const updated = db.updateHoliday(id, {
      title: cleanTitle,
      type: cleanType,
      startDate: cleanStart,
      endDate: cleanEnd,
      description: description !== undefined ? String(description).trim() : existing.description || '',
      semesterId: semesterId !== undefined ? semesterId || null : existing.semesterId || null,
      updatedAt: nowIso,
    });

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: 'HOLIDAY_UPDATED',
      actorId: req.user.id,
      reason: `Updated ${cleanType}: "${cleanTitle}" (${cleanStart} to ${cleanEnd})`,
      timestamp: nowIso,
    });

    res.json({
      success: true,
      message: `"${cleanTitle}" updated successfully.`,
      holiday: updated,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}

export async function deleteHoliday(req, res) {
  try {
    const { id } = req.params;
    const existing = db.findHolidayById(id);
    if (!existing) {
      return res.status(404).json({ success: false, message: 'Calendar entry not found.' });
    }

    db.deleteHoliday(id);

    db.addAuditLog({
      id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      action: 'HOLIDAY_DELETED',
      actorId: req.user.id,
      reason: `Removed ${existing.type}: "${existing.title}" (${existing.startDate} to ${existing.endDate})`,
      timestamp: new Date().toISOString(),
    });

    res.json({
      success: true,
      message: `"${existing.title}" removed from the academic calendar.`,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
