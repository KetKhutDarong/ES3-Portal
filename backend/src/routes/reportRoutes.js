import { Router } from 'express';
import {
  getAttendanceReport,
  exportAttendanceReportExcel,
  exportAttendanceReportPdf,
  exportAttendanceReportCsv,
} from '../controllers/reportController.js';
import { requireAuth, requireMonitor } from '../middleware/auth.js';

const router = Router();

// Student Attendance Report Query & Preview (JSON)
router.get('/attendance', requireAuth, requireMonitor, getAttendanceReport);

// Student Attendance Report Multi-Format Exports
router.get('/attendance/export/excel', requireAuth, requireMonitor, exportAttendanceReportExcel);
router.get('/attendance/export/pdf', requireAuth, requireMonitor, exportAttendanceReportPdf);
router.get('/attendance/export/csv', requireAuth, requireMonitor, exportAttendanceReportCsv);

export default router;
