import { Router } from 'express';
import {
  getSessions,
  createSession,
  getSessionDetail,
  refreshQr,
  studentCheckin,
  manualOverride,
  finalizeSession,
  cancelSession,
  restoreSession,
  scheduleMakeUpSession,
  updateSession,
  deleteSession,
  reviewFlaggedAttendance,
} from '../controllers/sessionController.js';
import { requireAuth, requireMonitor } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, getSessions);
router.post('/', requireAuth, requireMonitor, createSession);
router.get('/:id', requireAuth, getSessionDetail);
router.put('/:id', requireAuth, requireMonitor, updateSession);
router.delete('/:id', requireAuth, requireMonitor, deleteSession);
router.post('/:id/refresh-qr', requireAuth, requireMonitor, refreshQr);
router.post('/:id/checkin', requireAuth, studentCheckin);
router.post('/:id/manual-override', requireAuth, requireMonitor, manualOverride);
router.post('/:id/records/:studentId/review', requireAuth, requireMonitor, reviewFlaggedAttendance);
router.post('/:id/finalize', requireAuth, requireMonitor, finalizeSession);
router.post('/:id/cancel', requireAuth, requireMonitor, cancelSession);
router.post('/:id/restore', requireAuth, requireMonitor, restoreSession);
router.post('/:id/schedule-makeup', requireAuth, requireMonitor, scheduleMakeUpSession);

export default router;
