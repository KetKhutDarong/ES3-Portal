import { Router } from 'express';
import {
  getSemesters,
  createSemester,
  updateSemester,
  deleteSemester,
  activateSemester,
  completeSemester,
  getSemesterStats,
  getSubjects,
  createSubject,
  getSubjectDetail,
  updateSubject,
  toggleSubjectActive,
  deleteSubject,
  getSubjectEnrollments,
  batchEnrollStudents,
  dropStudentEnrollment,
  getStudentsDirectory,
  getStudentById,
  createStudent,
  updateStudent,
  deleteStudent,
  toggleStudentStatus,
  toggleStudentSubMonitor,
  resetStudentTemporaryPassword,
  resendInvitation,
  importStudents,
  getImportTemplate,
} from '../controllers/academicController.js';
import {
  getHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday,
} from '../controllers/holidayController.js';
import { requireAuth, requireMonitor } from '../middleware/auth.js';

const router = Router();

// Semesters
router.get('/semesters', requireAuth, getSemesters);
router.post('/semesters', requireAuth, requireMonitor, createSemester);
router.put('/semesters/:id', requireAuth, requireMonitor, updateSemester);
router.delete('/semesters/:id', requireAuth, requireMonitor, deleteSemester);
router.patch('/semesters/:id/activate', requireAuth, requireMonitor, activateSemester);
router.patch('/semesters/:id/complete', requireAuth, requireMonitor, completeSemester);
router.get('/semesters/:id/stats', requireAuth, getSemesterStats);

// Subjects
router.get('/subjects', requireAuth, getSubjects);
router.post('/subjects', requireAuth, requireMonitor, createSubject);
router.get('/subjects/:id', requireAuth, getSubjectDetail);
router.put('/subjects/:id', requireAuth, requireMonitor, updateSubject);
router.patch('/subjects/:id/toggle', requireAuth, requireMonitor, toggleSubjectActive);
router.delete('/subjects/:id', requireAuth, requireMonitor, deleteSubject);

// Enrollments
router.get('/subjects/:id/enrollments', requireAuth, requireMonitor, getSubjectEnrollments);
router.post('/subjects/:id/enrollments/batch', requireAuth, requireMonitor, batchEnrollStudents);
router.post('/subjects/:id/enrollments/drop', requireAuth, requireMonitor, dropStudentEnrollment);

// Directory & Student Management (Import routes must precede :id)
router.get('/students/import/template', requireAuth, requireMonitor, getImportTemplate);
router.post('/students/import', requireAuth, requireMonitor, importStudents);
router.get('/students', requireAuth, requireMonitor, getStudentsDirectory);
router.post('/students', requireAuth, requireMonitor, createStudent);
router.get('/students/:id', requireAuth, requireMonitor, getStudentById);
router.put('/students/:id', requireAuth, requireMonitor, updateStudent);
router.delete('/students/:id', requireAuth, requireMonitor, deleteStudent);
router.patch('/students/:id/status', requireAuth, requireMonitor, toggleStudentStatus);
router.patch('/students/:id/sub-monitor', requireAuth, requireMonitor, toggleStudentSubMonitor);
router.post('/students/:id/reset-temporary-password', requireAuth, requireMonitor, resetStudentTemporaryPassword);
router.post('/students/:id/resend-invitation', requireAuth, requireMonitor, resendInvitation);

// University Holidays & Exam Weeks Calendar
router.get('/holidays', requireAuth, getHolidays);
router.post('/holidays', requireAuth, requireMonitor, createHoliday);
router.put('/holidays/:id', requireAuth, requireMonitor, updateHoliday);
router.delete('/holidays/:id', requireAuth, requireMonitor, deleteHoliday);

export default router;
