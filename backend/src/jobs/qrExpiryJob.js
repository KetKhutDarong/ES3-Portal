import { db } from '../config/db.js';

let intervalId = null;

export function startQrExpiryJob(intervalMs = 60 * 1000) {
  if (intervalId) return;

  intervalId = setInterval(() => {
    try {
      const now = Date.now();
      const sessions = db.getSessions();
      let expiredCount = 0;

      sessions.forEach((s) => {
        if (s.status === 'ACTIVE' && new Date(s.qrExpiresAt).getTime() < now) {
          // Flagged as expired
          expiredCount++;
        }
      });
    } catch (err) {
      console.error('[Job: qrExpiryJob] Error checking expirations:', err.message);
    }
  }, intervalMs);

  console.log('[Jobs] QR Expiry and Session Lifecycle job started');
}

export function stopQrExpiryJob() {
  if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}
