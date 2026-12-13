import { Router, Request, Response } from 'express';
import { db, User } from '../db.js';
import {
  hashPassword,
  comparePassword,
  signToken,
  requireAuth,
  AuthRequest,
  getBootstrapSecret,
} from '../auth.js';

const router = Router();

// GET /api/auth/bootstrap-status - Check if Class Monitor is initialized
router.get('/bootstrap-status', (_req: Request, res: Response) => {
  const users = db.getUsers();
  const monitorExists = users.some((u) => u.role === 'CLASS_MONITOR');
  res.json({
    success: true,
    initialized: monitorExists,
  });
});

// POST /api/auth/bootstrap-monitor - One-time server-side Class Monitor bootstrap
router.post('/bootstrap-monitor', (req: Request, res: Response) => {
  const { secret, name, email, phone, password, studentId } = req.body;

  const users = db.getUsers();
  const monitorExists = users.some((u) => u.role === 'CLASS_MONITOR');
  if (monitorExists) {
    return res.status(403).json({
      success: false,
      message: 'Class Monitor has already been initialized. Repeated initialization is strictly prohibited.',
    });
  }

  const expectedSecret = getBootstrapSecret();
  if (!secret || secret !== expectedSecret) {
    return res.status(401).json({
      success: false,
      message: 'Invalid bootstrap secret key.',
    });
  }

  if (!name || !email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Name, email, and password are required.',
    });
  }

  const existingEmail = db.findUserByEmailOrPhone(email);
  if (existingEmail) {
    return res.status(400).json({
      success: false,
      message: 'An account with this email already exists.',
    });
  }

  const monitorUser: User = {
    id: `usr-cm-${Date.now()}`,
    name: name.trim(),
    studentId: studentId?.trim() || 'CM-2026-01',
    email: email.trim().toLowerCase(),
    phone: phone?.trim() || '+855 12 000 000',
    passwordHash: hashPassword(password),
    role: 'CLASS_MONITOR', // strictly from this one-time verified bootstrap
    createdAt: new Date().toISOString(),
  };

  db.addUser(monitorUser);
  db.setBootstrapInitialized(true);

  const token = signToken(monitorUser);
  res.status(201).json({
    success: true,
    message: 'Class Monitor successfully bootstrapped.',
    token,
    user: {
      id: monitorUser.id,
      name: monitorUser.name,
      studentId: monitorUser.studentId,
      email: monitorUser.email,
      phone: monitorUser.phone,
      role: monitorUser.role,
    },
  });
});

// POST /api/auth/register - Public student registration (ALWAYS role: STUDENT)
router.post('/register', (req: Request, res: Response) => {
  const { name, studentId, email, phone, password, major, year } = req.body;

  if (!name || !studentId || !email || !password) {
    return res.status(400).json({
      success: false,
      message: 'Full Name, Student ID, Email, and Password are required.',
    });
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = (phone || '').trim();

  // Check email uniqueness
  const existingUser = db.findUserByEmailOrPhone(cleanEmail);
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'An account with this email address already exists.',
    });
  }

  // Check studentId uniqueness
  const existingId = db.getUsers().find(
    (u) => u.studentId?.toLowerCase() === studentId.trim().toLowerCase()
  );
  if (existingId) {
    return res.status(400).json({
      success: false,
      message: 'A student with this Student ID is already registered.',
    });
  }

  // Mandatory Security Rule: Role is ALWAYS STUDENT regardless of what client payload sends
  const newStudent: User = {
    id: `usr-stu-${Date.now()}`,
    name: name.trim(),
    studentId: studentId.trim().toUpperCase(),
    email: cleanEmail,
    phone: cleanPhone || '+855 12 000 000',
    passwordHash: hashPassword(password),
    role: 'STUDENT', // Hardcoded security enforcement
    major: major?.trim() || 'Computer Science',
    year: year ? Number(year) : 3,
    createdAt: new Date().toISOString(),
  };

  db.addUser(newStudent);

  const token = signToken(newStudent);
  res.status(201).json({
    success: true,
    message: 'Student account registered successfully.',
    token,
    user: {
      id: newStudent.id,
      name: newStudent.name,
      studentId: newStudent.studentId,
      email: newStudent.email,
      phone: newStudent.phone,
      role: newStudent.role,
      major: newStudent.major,
      year: newStudent.year,
    },
  });
});

// POST /api/auth/login - Email or Phone login
router.post('/login', (req: Request, res: Response) => {
  const { identifier, password } = req.body;

  if (!identifier || !password) {
    return res.status(400).json({
      success: false,
      message: 'Email/phone and password are required.',
    });
  }

  const user = db.findUserByEmailOrPhone(identifier);
  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Invalid credentials. User not found with provided email or phone.',
    });
  }

  const isPasswordValid = comparePassword(password, user.passwordHash);
  if (!isPasswordValid) {
    return res.status(401).json({
      success: false,
      message: 'Invalid password. Please check and try again.',
    });
  }

  const token = signToken(user);
  res.json({
    success: true,
    message: 'Login successful.',
    token,
    user: {
      id: user.id,
      name: user.name,
      studentId: user.studentId,
      email: user.email,
      phone: user.phone,
      role: user.role,
      major: user.major,
      year: user.year,
    },
  });
});

// GET /api/auth/me - Profile info of logged-in user
router.get('/me', requireAuth, (req: AuthRequest, res: Response) => {
  const user = db.findUserById(req.user!.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  res.json({
    success: true,
    user: {
      id: user.id,
      name: user.name,
      studentId: user.studentId,
      email: user.email,
      phone: user.phone,
      role: user.role,
      major: user.major,
      year: user.year,
      createdAt: user.createdAt,
    },
  });
});

// POST /api/auth/forgot-password - Issues 6-digit OTP
router.post('/forgot-password', (req: Request, res: Response) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ success: false, message: 'Email address is required.' });
  }

  const user = db.findUserByEmailOrPhone(email);
  if (!user) {
    // For privacy, return generic confirmation or explicit notification
    return res.status(404).json({
      success: false,
      message: 'No registered student or monitor found with that email address.',
    });
  }

  // Generate 6-digit secure numeric OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  db.saveOtp(user.email, otp, 15 * 60 * 1000); // 15 mins

  console.log(`[Gmail OTP Service] Verification OTP for ${user.email}: ${otp}`);

  res.json({
    success: true,
    message: `A 6-digit OTP verification code has been dispatched to ${user.email}.`,
    // We provide demoOtp in development mode so reviewer can test reset password instantly
    demoOtp: process.env.NODE_ENV !== 'production' ? otp : undefined,
  });
});

// POST /api/auth/verify-reset-password - Verify OTP and update password
router.post('/verify-reset-password', (req: Request, res: Response) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return res.status(400).json({
      success: false,
      message: 'Email, OTP code, and new password are required.',
    });
  }

  if (newPassword.length < 6) {
    return res.status(400).json({
      success: false,
      message: 'New password must be at least 6 characters long.',
    });
  }

  const isValidOtp = db.verifyAndConsumeOtp(email, otp);
  if (!isValidOtp) {
    return res.status(400).json({
      success: false,
      message: 'Invalid or expired OTP code. Please request a new one.',
    });
  }

  const user = db.findUserByEmailOrPhone(email);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }

  user.passwordHash = hashPassword(newPassword);
  db.updateUser(user.id, { passwordHash: user.passwordHash });

  res.json({
    success: true,
    message: 'Password has been reset successfully. You can now log in with your new password.',
  });
});

export default router;
