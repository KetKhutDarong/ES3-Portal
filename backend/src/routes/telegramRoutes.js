import { Router } from 'express';
import { getStatus, saveSettings, sendTest, broadcast, discoverChats } from '../controllers/telegramController.js';
import { requireAuth, requireMonitor } from '../middleware/auth.js';

const router = Router();

// All Telegram bot control routes are Class Monitor only
router.get('/status', requireAuth, requireMonitor, getStatus);
router.get('/discover-chats', requireAuth, requireMonitor, discoverChats);
router.put('/settings', requireAuth, requireMonitor, saveSettings);
router.post('/test', requireAuth, requireMonitor, sendTest);
router.post('/broadcast', requireAuth, requireMonitor, broadcast);

export default router;
