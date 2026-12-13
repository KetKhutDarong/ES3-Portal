import fs from 'fs';
import path from 'path';

export interface User {
  id: string;
  name: string;
  studentId?: string; // STU-XXXX for students, CM-XXXX for monitor
  email: string;
  phone: string;
  passwordHash: string;
  role: 'CLASS_MONITOR' | 'STUDENT';
  avatarUrl?: string;
  major?: string;
  year?: number;
  createdAt: string;
}

export interface Semester {
  id: string;
  name: string; // e.g. "Year 3 - Semester 1 (2025-2026)"
  startDate: string;
  endDate: string;
  isActive: boolean;
}

export interface Subject {
  id: string;
  code: string; // e.g. "CS301"
  name: string; // e.g. "Advanced Web Engineering"
  lecturer: string; // e.g. "Dr. Aris Thorne"
  credits: number;
  room: string;
  schedule: string; // e.g. "Mon & Wed 08:00 - 10:00"
  semesterId: string;
}

export type AttendanceStatus = 'PRESENT' | 'PERMISSION' | 'EXCUSED' | 'ABSENT';
export type DisplayStatusCode = 'Pr' | 'P' | 'E' | 'A';

export const STATUS_CODE_MAP: Record<AttendanceStatus, DisplayStatusCode> = {
  PRESENT: 'Pr',
  PERMISSION: 'P',
  EXCUSED: 'E',
  ABSENT: 'A',
};

export const CODE_TO_STATUS_MAP: Record<DisplayStatusCode, AttendanceStatus> = {
  Pr: 'PRESENT',
  P: 'PERMISSION',
  E: 'EXCUSED',
  A: 'ABSENT',
};

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  studentId: string; // user.id
  status: AttendanceStatus;
  checkInTime?: string; // ISO string when checked in via QR
  method: 'QR_SCAN' | 'MANUAL_MONITOR';
  notes?: string;
  updatedAt: string;
}

export interface AttendanceSession {
  id: string;
  subjectId: string;
  semesterId: string;
  sessionDate: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  topic: string;
  status: 'ACTIVE' | 'CLOSED';
  qrSecret: string;
  qrExpiresAt: string; // ISO string
  createdAt: string;
  finalizedAt?: string;
}

export interface AuditLog {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  previousStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  changedById: string;
  changedByName: string;
  reason: string;
  timestamp: string;
}

export interface PasswordResetOtp {
  email: string;
  otp: string;
  expiresAt: number; // timestamp
}

export interface DatabaseSchema {
  users: User[];
  semesters: Semester[];
  subjects: Subject[];
  sessions: AttendanceSession[];
  attendanceRecords: AttendanceRecord[];
  auditLogs: AuditLog[];
  otps: PasswordResetOtp[];
  bootstrapInitialized: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'attendance-db.json');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

class Database {
  private data: DatabaseSchema;

  constructor() {
    this.data = this.load();
  }

  private cleanAndDeduplicate(data: any): DatabaseSchema {
    if (!data || typeof data !== 'object') return this.getInitialData();
    const clean = <T extends { id?: string }>(arr: T[], keyFn: (i: T) => string = (i) => i?.id || ''): T[] => {
      if (!Array.isArray(arr)) return [];
      const seen = new Set<string>();
      const res: T[] = [];
      for (const item of arr) {
        if (!item) continue;
        const key = keyFn(item);
        if (key) {
          if (!seen.has(key)) {
            seen.add(key);
            res.push(item);
          }
        } else {
          res.push(item);
        }
      }
      return res;
    };

    data.users = clean(data.users || []);
    data.semesters = clean(data.semesters || []);
    data.subjects = clean(data.subjects || []);
    data.sessions = clean(data.sessions || []);
    data.attendanceRecords = clean(data.attendanceRecords || [], (r: any) => r?.id || `${r?.sessionId}_${r?.studentId}`);
    data.auditLogs = clean(data.auditLogs || []);
    data.otps = clean(data.otps || []);
    return data as DatabaseSchema;
  }

  private load(): DatabaseSchema {
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        return this.cleanAndDeduplicate(JSON.parse(raw));
      } catch (err) {
        console.error('Error reading database file, initializing defaults:', err);
      }
    }
    return this.getInitialData();
  }

  private save(): void {
    try {
      this.data = this.cleanAndDeduplicate(this.data);
      fs.writeFileSync(DB_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      console.error('Failed to write database file:', err);
    }
  }

  private getInitialData(): DatabaseSchema {
    return {
      users: [],
      semesters: [
        {
          id: 'sem-2026-1',
          name: 'Academic Year 2025-2026 · Semester 1',
          startDate: '2025-10-01',
          endDate: '2026-03-31',
          isActive: true,
        },
        {
          id: 'sem-2026-2',
          name: 'Academic Year 2025-2026 · Semester 2',
          startDate: '2026-04-01',
          endDate: '2026-08-31',
          isActive: false,
        },
      ],
      subjects: [
        {
          id: 'sub-cs301',
          code: 'CS301',
          name: 'Advanced Web Engineering',
          lecturer: 'Dr. Aris Thorne',
          credits: 3,
          room: 'Lab 402',
          schedule: 'Monday & Wednesday · 08:30 - 10:00',
          semesterId: 'sem-2026-1',
        },
        {
          id: 'sub-cs302',
          code: 'CS302',
          name: 'Distributed Database Systems',
          lecturer: 'Prof. Marina Vane',
          credits: 4,
          room: 'Hall B',
          schedule: 'Tuesday & Thursday · 10:15 - 12:15',
          semesterId: 'sem-2026-1',
        },
        {
          id: 'sub-cs303',
          code: 'CS303',
          name: 'Network Security & Cryptography',
          lecturer: 'Dr. Kenji Sato',
          credits: 3,
          room: 'Room 305',
          schedule: 'Friday · 08:00 - 11:00',
          semesterId: 'sem-2026-1',
        },
        {
          id: 'sub-cs304',
          code: 'CS304',
          name: 'Software Project Management',
          lecturer: 'Ing. Sophea Ouk',
          credits: 2,
          room: 'Seminar Room 2',
          schedule: 'Wednesday · 14:00 - 16:00',
          semesterId: 'sem-2026-1',
        },
      ],
      sessions: [],
      attendanceRecords: [],
      auditLogs: [],
      otps: [],
      bootstrapInitialized: false,
    };
  }

  // Getters
  public getUsers(): User[] {
    return this.data.users;
  }

  public findUserById(id: string): User | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  public findUserByEmailOrPhone(identifier: string): User | undefined {
    const clean = identifier.trim().toLowerCase();
    return this.data.users.find(
      (u) => u.email.toLowerCase() === clean || u.phone.trim() === identifier.trim()
    );
  }

  public addUser(user: User): void {
    this.data.users.push(user);
    this.save();
  }

  public updateUser(id: string, updates: Partial<User>): User | undefined {
    const idx = this.data.users.findIndex((u) => u.id === id);
    if (idx !== -1) {
      this.data.users[idx] = { ...this.data.users[idx], ...updates };
      this.save();
      return this.data.users[idx];
    }
    return undefined;
  }

  public deleteUser(id: string): boolean {
    const idx = this.data.users.findIndex((u) => u.id === id);
    if (idx !== -1) {
      this.data.users.splice(idx, 1);
      this.save();
      return true;
    }
    return false;
  }

  // Bootstrap flag
  public isBootstrapInitialized(): boolean {
    return this.data.bootstrapInitialized;
  }

  public setBootstrapInitialized(val: boolean): void {
    this.data.bootstrapInitialized = val;
    this.save();
  }

  // Semesters
  public getSemesters(): Semester[] {
    return this.data.semesters;
  }

  public addSemester(sem: Semester): void {
    this.data.semesters.push(sem);
    this.save();
  }

  // Subjects
  public getSubjects(): Subject[] {
    return this.data.subjects;
  }

  public addSubject(sub: Subject): void {
    this.data.subjects.push(sub);
    this.save();
  }

  public findSubjectById(id: string): Subject | undefined {
    return this.data.subjects.find((s) => s.id === id);
  }

  // Sessions
  public getSessions(): AttendanceSession[] {
    return this.data.sessions;
  }

  public findSessionById(id: string): AttendanceSession | undefined {
    return this.data.sessions.find((s) => s.id === id);
  }

  public addSession(session: AttendanceSession): void {
    this.data.sessions.unshift(session);
    this.save();
  }

  public updateSession(id: string, updates: Partial<AttendanceSession>): AttendanceSession | undefined {
    const idx = this.data.sessions.findIndex((s) => s.id === id);
    if (idx !== -1) {
      this.data.sessions[idx] = { ...this.data.sessions[idx], ...updates };
      this.save();
      return this.data.sessions[idx];
    }
    return undefined;
  }

  // Attendance Records
  public getAttendanceRecords(): AttendanceRecord[] {
    return this.data.attendanceRecords;
  }

  public getRecordsBySession(sessionId: string): AttendanceRecord[] {
    return this.data.attendanceRecords.filter((r) => r.sessionId === sessionId);
  }

  public getRecordsByStudent(studentId: string): AttendanceRecord[] {
    return this.data.attendanceRecords.filter((r) => r.studentId === studentId);
  }

  public findRecord(sessionId: string, studentId: string): AttendanceRecord | undefined {
    return this.data.attendanceRecords.find(
      (r) => r.sessionId === sessionId && r.studentId === studentId
    );
  }

  public setAttendanceRecord(record: AttendanceRecord): void {
    const idx = this.data.attendanceRecords.findIndex(
      (r) => r.sessionId === record.sessionId && r.studentId === record.studentId
    );
    if (idx !== -1) {
      this.data.attendanceRecords[idx] = record;
    } else {
      this.data.attendanceRecords.push(record);
    }
    this.save();
  }

  // Audit Logs
  public getAuditLogs(): AuditLog[] {
    return this.data.auditLogs;
  }

  public addAuditLog(log: AuditLog): void {
    this.data.auditLogs.unshift(log);
    this.save();
  }

  // OTPs
  public saveOtp(email: string, otp: string, ttlMs: number = 10 * 60 * 1000): void {
    const cleanEmail = email.toLowerCase().trim();
    this.data.otps = this.data.otps.filter((o) => o.email !== cleanEmail && o.expiresAt > Date.now());
    this.data.otps.push({
      email: cleanEmail,
      otp,
      expiresAt: Date.now() + ttlMs,
    });
    this.save();
  }

  public verifyAndConsumeOtp(email: string, otp: string): boolean {
    const cleanEmail = email.toLowerCase().trim();
    const idx = this.data.otps.findIndex(
      (o) => o.email === cleanEmail && o.otp === otp.trim() && o.expiresAt > Date.now()
    );
    if (idx !== -1) {
      this.data.otps.splice(idx, 1);
      this.save();
      return true;
    }
    return false;
  }

  public getActiveOtp(email: string): string | null {
    const cleanEmail = email.toLowerCase().trim();
    const found = this.data.otps.find((o) => o.email === cleanEmail && o.expiresAt > Date.now());
    return found ? found.otp : null;
  }
}

export const db = new Database();
