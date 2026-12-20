import { Router } from 'express';
import {
  getMyAttendance,
  getAttendanceHistory,
  getAttendanceStatistics,
  getLowAttendanceAlerts,
  getAuditLogs,
  getMonitorOverview,
} from '../controllers/attendanceController.js';
import {
  getLeaveRequests,
  createLeaveRequest,
  reviewLeaveRequest,
  deleteLeaveRequest,
} from '../controllers/leaveRequestController.js';
import { requireAuth, requireMonitor } from '../middleware/auth.js';

const router = Router();

// Monitor Overview Dashboard (PATH 06 SECTION 1)
router.get('/overview', requireAuth, requireMonitor, getMonitorOverview);

// Student self-attendance
router.get('/my', requireAuth, getMyAttendance);

// Permission & Excuse Requests (Student submission & Monitor approval queue)
router.get('/requests', requireAuth, getLeaveRequests);
router.post('/requests', requireAuth, createLeaveRequest);
router.patch('/requests/:id/review', requireAuth, requireMonitor, reviewLeaveRequest);
router.delete('/requests/:id', requireAuth, deleteLeaveRequest);

// Comprehensive Attendance History (with scope checks: students restricted to self, monitor class-wide)
router.get('/history', requireAuth, getAttendanceHistory);

// Server-side Aggregated Statistics (Trends, subjects, monthly)
router.get('/statistics', requireAuth, getAttendanceStatistics);

// Configurable Low Attendance Alerts (Class Monitor only)
router.get('/low-alerts', requireAuth, requireMonitor, getLowAttendanceAlerts);

// Audit Logs Viewer with filtering & pagination (Class Monitor only)
router.get('/audit-logs', requireAuth, requireMonitor, getAuditLogs);

export default router;
