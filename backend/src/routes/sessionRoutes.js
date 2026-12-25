import { Router } from "express";
import {
  getSessions,
  createSession,
  getSessionDetail,
  refreshQr,
  studentCheckin,
  manualOverride,
  copyAttendanceToLinked,
  finalizeSession,
  cancelSession,
  restoreSession,
  scheduleMakeUpSession,
  updateSession,
  deleteSession,
  reviewFlaggedAttendance,
} from "../controllers/sessionController.js";
import {
  requireAuth,
  requireMonitor,
  requireMonitorOrSubMonitor,
} from "../middleware/auth.js";

const router = Router();

router.get("/", requireAuth, getSessions);
router.post("/", requireAuth, requireMonitorOrSubMonitor, createSession);
router.get("/:id", requireAuth, getSessionDetail);
router.put("/:id", requireAuth, requireMonitorOrSubMonitor, updateSession);
router.delete("/:id", requireAuth, requireMonitor, deleteSession);
router.post(
  "/:id/refresh-qr",
  requireAuth,
  requireMonitorOrSubMonitor,
  refreshQr,
);
router.post("/:id/checkin", requireAuth, studentCheckin);
router.post(
  "/:id/manual-override",
  requireAuth,
  requireMonitorOrSubMonitor,
  manualOverride,
);
router.post(
  "/:id/copy-to-linked",
  requireAuth,
  requireMonitorOrSubMonitor,
  copyAttendanceToLinked,
);
router.post(
  "/:id/records/:studentId/review",
  requireAuth,
  requireMonitorOrSubMonitor,
  reviewFlaggedAttendance,
);
router.post(
  "/:id/finalize",
  requireAuth,
  requireMonitorOrSubMonitor,
  finalizeSession,
);
router.post("/:id/cancel", requireAuth, requireMonitor, cancelSession);
router.post("/:id/restore", requireAuth, requireMonitor, restoreSession);
router.post(
  "/:id/schedule-makeup",
  requireAuth,
  requireMonitor,
  scheduleMakeUpSession,
);

export default router;
