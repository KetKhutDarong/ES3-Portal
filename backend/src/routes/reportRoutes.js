import { Router } from 'express';
import {
  getAttendanceReport,
  exportAttendanceReportExcel,
  exportAttendanceReportPdf,
  exportAttendanceReportCsv,
  getCombinedReport,
  exportCombinedReportExcel,
  exportCombinedReportPdf,
} from '../controllers/reportController.js';
import { requireAuth, requireMonitor } from '../middleware/auth.js';

const router = Router();

// Student Attendance Report Query & Preview (JSON)
router.get('/attendance', requireAuth, requireMonitor, getAttendanceReport);

// Student Attendance Report Multi-Format Exports
router.get('/attendance/export/excel', requireAuth, requireMonitor, exportAttendanceReportExcel);
router.get('/attendance/export/pdf', requireAuth, requireMonitor, exportAttendanceReportPdf);
router.get('/attendance/export/csv', requireAuth, requireMonitor, exportAttendanceReportCsv);

// Full Semester All-Subjects Combined Report (Landscape Excel & PDF matching official Norton sheet)
router.get('/combined', requireAuth, requireMonitor, getCombinedReport);
router.get('/combined/export/excel', requireAuth, requireMonitor, exportCombinedReportExcel);
router.get('/combined/export/pdf', requireAuth, requireMonitor, exportCombinedReportPdf);

export default router;
