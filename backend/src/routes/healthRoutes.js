import { Router } from 'express';
import { isDbConnected } from '../config/database.js';
import { ENV } from '../config/env.js';
import { successResponse } from '../utils/apiResponse.js';

const router = Router();

router.get('/health', (req, res) => {
  const healthData = {
    status: 'healthy',
    service: 'Student Attendance Management System (Backend API)',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    environment: ENV.NODE_ENV,
    database: {
      driver: 'Mongoose',
      connected: isDbConnected(),
      mode: isDbConnected() ? 'MongoDB Cluster' : 'Persistent Store Mode',
    },
    memory: {
      rssMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      heapUsedMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    },
  };

  return successResponse(res, 'Backend service is fully operational', healthData);
});

export default router;
