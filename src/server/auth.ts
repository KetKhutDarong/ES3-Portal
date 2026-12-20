import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Request, Response, NextFunction } from 'express';
import { db, User } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'attendance_mgmt_jwt_secret_983742918471923';
const BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET || 'MONITOR_BOOTSTRAP_INIT_KEY_2026';

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function comparePassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function signToken(user: User): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      studentId: user.studentId,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: 'CLASS_MONITOR' | 'STUDENT';
    name: string;
    studentId?: string;
  };
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthRequest['user'];
    // Verify user still exists
    const existing = decoded?.id ? db.findUserById(decoded.id) : null;
    if (!existing) {
      return res.status(401).json({ success: false, message: 'User account not found.' });
    }
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
  }
}

export function requireMonitor(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.user || req.user.role !== 'CLASS_MONITOR') {
    return res.status(403).json({
      success: false,
      message: 'Access denied. Class Monitor privileges required.',
    });
  }
  next();
}

/**
 * Initializes seed data: 1 Class Monitor, 5 Students, sample completed sessions and attendance records.
 * Ensures the system is ready to test immediately out of the box.
 */
export function initializeSeedData(): void {
  const users = db.getUsers();
  const monitorExists = users.some((u) => u.role === 'CLASS_MONITOR');

  if (!monitorExists) {
    const monitor: User = {
      id: 'usr-monitor-01',
      name: 'Sokha Chan (Monitor)',
      studentId: 'CM-2026-01',
      email: 'monitor@university.edu',
      phone: '+855 12 345 678',
      passwordHash: hashPassword('Monitor123!'),
      role: 'CLASS_MONITOR',
      major: 'Computer Science',
      year: 3,
      createdAt: new Date().toISOString(),
    };
    db.addUser(monitor);
    db.setBootstrapInitialized(true);
    console.log('[Auth] Initialized default Class Monitor: monitor@university.edu / Monitor123!');
  }

  // Ensure default students exist
  const sampleStudents: Omit<User, 'id' | 'passwordHash' | 'createdAt'>[] = [
    {
      name: 'Dara Meng',
      studentId: 'STU-1001',
      email: 'dara.student@university.edu',
      phone: '+855 12 111 222',
      role: 'STUDENT',
      major: 'Computer Science',
      year: 3,
    },
    {
      name: 'Bopha Pich',
      studentId: 'STU-1002',
      email: 'bopha.student@university.edu',
      phone: '+855 12 333 444',
      role: 'STUDENT',
      major: 'Computer Science',
      year: 3,
    },
    {
      name: 'Visal Chea',
      studentId: 'STU-1003',
      email: 'visal.student@university.edu',
      phone: '+855 12 555 666',
      role: 'STUDENT',
      major: 'Computer Science',
      year: 3,
    },
    {
      name: 'Kanha Sovann',
      studentId: 'STU-1004',
      email: 'kanha.student@university.edu',
      phone: '+855 12 777 888',
      role: 'STUDENT',
      major: 'Computer Science',
      year: 3,
    },
    {
      name: 'Rithy Long',
      studentId: 'STU-1005',
      email: 'rithy.student@university.edu',
      phone: '+855 12 999 000',
      role: 'STUDENT',
      major: 'Computer Science',
      year: 3,
    },
    {
      name: 'Sreynich Sam',
      studentId: 'STU-1006',
      email: 'sreynich.student@university.edu',
      phone: '+855 12 888 111',
      role: 'STUDENT',
      major: 'Computer Science',
      year: 3,
    },
  ];

  for (const s of sampleStudents) {
    if (!users.some((u) => u.email === s.email)) {
      const newUser: User = {
        ...s,
        id: `usr-${s.studentId?.toLowerCase().replace('-', '')}`,
        passwordHash: hashPassword('Student123!'),
        createdAt: new Date().toISOString(),
      };
      db.addUser(newUser);
    }
  }

  // Ensure sample sessions and realistic attendance history exist if empty
  if (db.getSessions().length === 0) {
    const sampleDates = [
      { date: '2026-10-14', topic: 'Modern React Architecture & TanStack Query', subId: 'sub-cs301' },
      { date: '2026-10-16', topic: 'RESTful API & Express Security Middleware', subId: 'sub-cs301' },
      { date: '2026-10-21', topic: 'Database Normalization & Indexing Tactics', subId: 'sub-cs302' },
      { date: '2026-10-23', topic: 'State Management & Offline Reconciliation', subId: 'sub-cs301' },
      { date: '2026-10-28', topic: 'Asymmetric Cryptography & JWT Implementation', subId: 'sub-cs303' },
    ];

    const allStudents = db.getUsers().filter((u) => u.role === 'STUDENT');

    sampleDates.forEach((sd, idx) => {
      const sessionId = `ses-seed-${idx + 1}`;
      db.addSession({
        id: sessionId,
        subjectId: sd.subId,
        semesterId: 'sem-2026-1',
        sessionDate: sd.date,
        startTime: '08:30',
        endTime: '10:00',
        topic: sd.topic,
        status: 'CLOSED',
        qrSecret: `SECRET_${sessionId}_TOKEN`,
        qrExpiresAt: new Date(Date.now() - 3600000 * 24 * (idx + 1)).toISOString(),
        createdAt: new Date(Date.now() - 3600000 * 24 * (idx + 1)).toISOString(),
        finalizedAt: new Date(Date.now() - 3600000 * 24 * (idx + 1) + 5400000).toISOString(),
      });

      // Populate realistic attendance
      allStudents.forEach((student, sIdx) => {
        let status: 'PRESENT' | 'PERMISSION' | 'EXCUSED' | 'ABSENT' = 'PRESENT';
        let method: 'QR_SCAN' | 'MANUAL_MONITOR' = 'QR_SCAN';

        // Introduce realistic variety:
        if (sIdx === 2 && (idx === 1 || idx === 3)) {
          status = 'PERMISSION'; // Visal requested permission
          method = 'MANUAL_MONITOR';
        } else if (sIdx === 3 && idx === 2) {
          status = 'EXCUSED'; // Kanha medical excuse
          method = 'MANUAL_MONITOR';
        } else if (sIdx === 4 && (idx === 0 || idx === 2 || idx === 4)) {
          status = 'ABSENT'; // Rithy low attendance sample
          method = 'MANUAL_MONITOR';
        }

        db.setAttendanceRecord({
          id: `rec-${sessionId}-${student.id}`,
          sessionId,
          studentId: student.id,
          status,
          method,
          checkInTime:
            status === 'PRESENT'
              ? `${sd.date}T08:35:${String(10 + sIdx * 5).padStart(2, '0')}.000Z`
              : undefined,
          notes:
            status === 'PERMISSION'
              ? 'Family wedding with prior notice'
              : status === 'EXCUSED'
              ? 'Clinic medical certificate submitted'
              : undefined,
          updatedAt: new Date().toISOString(),
        });
      });
    });

    console.log('[Seed] Populated sample academic sessions and historical attendance.');
  }
}

export function getBootstrapSecret(): string {
  return BOOTSTRAP_SECRET;
}
