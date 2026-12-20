import { errorResponse } from '../utils/apiResponse.js';
import { ATTENDANCE_STATUS } from '../constants/status.js';

export function validateCreateSession(req, res, next) {
  const { subjectId, sessionDate, startTime, endTime } = req.body;
  const errors = [];

  if (!subjectId) errors.push('Subject reference is required');
  if (!sessionDate) errors.push('Session date is required (YYYY-MM-DD)');
  if (!startTime) errors.push('Start time is required (HH:mm)');
  if (!endTime) errors.push('End time is required (HH:mm)');

  if (errors.length > 0) {
    return errorResponse(res, 'Session validation failed', 400, errors);
  }

  next();
}

export function validateManualOverride(req, res, next) {
  const { studentId, status, reason } = req.body;
  const errors = [];

  if (!studentId) errors.push('Student ID is required');
  if (!status || !Object.values(ATTENDANCE_STATUS).includes(status)) {
    errors.push(`Status must be one of: ${Object.values(ATTENDANCE_STATUS).join(', ')}`);
  }
  if (!reason || typeof reason !== 'string' || reason.trim().length < 3) {
    errors.push('A valid reason (minimum 3 characters) is required for audit logs');
  }

  if (errors.length > 0) {
    return errorResponse(res, 'Manual correction validation failed', 400, errors);
  }

  next();
}
