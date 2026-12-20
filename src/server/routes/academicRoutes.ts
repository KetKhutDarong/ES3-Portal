import { Router, Response } from 'express';
import { db, Subject, Semester } from '../db.js';
import { requireAuth, requireMonitor, AuthRequest } from '../auth.js';

const router = Router();

// GET /api/semesters - List all semesters
router.get('/semesters', requireAuth, (_req: AuthRequest, res: Response) => {
  res.json({
    success: true,
    semesters: db.getSemesters(),
  });
});

// POST /api/semesters - Create semester (Monitor only)
router.post('/semesters', requireAuth, requireMonitor, (req: AuthRequest, res: Response) => {
  const { name, startDate, endDate, isActive } = req.body;
  if (!name || !startDate || !endDate) {
    return res.status(400).json({ success: false, message: 'Name, start date, and end date are required.' });
  }

  const newSemester: Semester = {
    id: `sem-${Date.now()}`,
    name: name.trim(),
    startDate,
    endDate,
    isActive: Boolean(isActive),
  };

  db.addSemester(newSemester);
  res.status(201).json({ success: true, semester: newSemester });
});

// GET /api/subjects - List all subjects
router.get('/subjects', requireAuth, (_req: AuthRequest, res: Response) => {
  const subjects = db.getSubjects();
  const semesters = db.getSemesters();

  // Attach semester info
  const enriched = subjects.map((sub) => {
    const sem = semesters.find((s) => s.id === sub.semesterId);
    return {
      ...sub,
      semesterName: sem ? sem.name : 'Unknown Semester',
    };
  });

  res.json({ success: true, subjects: enriched });
});

// POST /api/subjects - Create subject (Monitor only)
router.post('/subjects', requireAuth, requireMonitor, (req: AuthRequest, res: Response) => {
  const { code, name, lecturer, credits, room, schedule, semesterId } = req.body;
  if (!code || !name || !lecturer || !semesterId) {
    return res.status(400).json({
      success: false,
      message: 'Code, name, lecturer, and semester are required.',
    });
  }

  const newSubject: Subject = {
    id: `sub-${Date.now()}`,
    code: code.trim().toUpperCase(),
    name: name.trim(),
    lecturer: lecturer.trim(),
    credits: Number(credits) || 3,
    room: room?.trim() || 'Room 101',
    schedule: schedule?.trim() || 'TBA',
    semesterId,
  };

  db.addSubject(newSubject);
  res.status(201).json({ success: true, subject: newSubject });
});

// GET /api/students - Class Monitor: Directory of all students with overall stats
router.get('/students', requireAuth, requireMonitor, (_req: AuthRequest, res: Response) => {
  const students = db.getUsers().filter((u) => u.role === 'STUDENT');
  const allRecords = db.getAttendanceRecords();
  const allSessions = db.getSessions();

  // Calculate statistics for each student
  const studentStats = students.map((stu) => {
    const studentRecords = allRecords.filter((r) => r.studentId === stu.id);
    const presentCount = studentRecords.filter((r) => r.status === 'PRESENT').length;
    const permissionCount = studentRecords.filter((r) => r.status === 'PERMISSION').length;
    const excusedCount = studentRecords.filter((r) => r.status === 'EXCUSED').length;
    const absentCount = studentRecords.filter((r) => r.status === 'ABSENT').length;
    const totalRecorded = studentRecords.length;

    // Rate calculation: (Pr + P + E) / total sessions or total records
    // University attendance rate standard: (Present / Total Sessions) * 100
    const attendanceRate = totalRecorded > 0 ? Math.round((presentCount / totalRecorded) * 100) : 100;
    const isLowAttendance = totalRecorded >= 3 && attendanceRate < 80;

    return {
      id: stu.id,
      name: stu.name,
      studentId: stu.studentId,
      email: stu.email,
      phone: stu.phone,
      major: stu.major,
      year: stu.year,
      totalSessions: totalRecorded,
      presentCount,
      permissionCount,
      excusedCount,
      absentCount,
      attendanceRate,
      isLowAttendance,
    };
  });

  res.json({
    success: true,
    totalStudents: students.length,
    totalSessions: allSessions.length,
    students: studentStats,
  });
});

export default router;
