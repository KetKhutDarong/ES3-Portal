import { Router } from 'express';
import {
  getMatrixData,
  exportCsv,
  exportExcel,
  exportPdf,
} from '../controllers/exportController.js';
import { requireAuth, requireMonitor } from '../middleware/auth.js';

const router = Router();

// Matrix preview data (Class Monitor only)
router.get('/matrix-data', requireAuth, requireMonitor, getMatrixData);

// Multi-format Exports (Excel, CSV, PDF)
// Protected by requireAuth; students are scoped strictly to self, Class Monitor can export class-wide
router.get('/excel', requireAuth, exportExcel);
router.get('/csv', requireAuth, exportCsv);
router.get('/pdf', requireAuth, exportPdf);

export default router;
