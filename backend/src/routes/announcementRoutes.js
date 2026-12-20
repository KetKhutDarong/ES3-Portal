import { Router } from 'express';
import {
  getAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  togglePinAnnouncement,
  deleteAnnouncement,
} from '../controllers/announcementController.js';
import { requireAuth, requireMonitor } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, getAnnouncements);
router.post('/', requireAuth, requireMonitor, createAnnouncement);
router.put('/:id', requireAuth, requireMonitor, updateAnnouncement);
router.patch('/:id/pin', requireAuth, requireMonitor, togglePinAnnouncement);
router.delete('/:id', requireAuth, requireMonitor, deleteAnnouncement);

export default router;
