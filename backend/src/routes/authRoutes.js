import { Router } from 'express';
import {
  registerStudent,
  login,
  getCurrentUser,
  logout,
  bootstrapMonitor,
  forgotPassword,
  verifyResetPassword,
  updateProfile,
  changePassword,
  verifyInvitation,
  activateStudentAccount,
  verifyActivationCredentials,
  createActivationPassword,
  completeMandatoryPasswordChange,
  requestAccountActivation,
  verifyActivationToken,
  completeAccountActivation,
  verifyResetPasswordToken,
  completeResetPassword,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter, loginLimiter, recoveryLimiter } from '../middleware/rateLimiter.js';
import {
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
} from '../validators/authValidators.js';

const router = Router();

// Public registration disabled per Path A requirements
router.post('/register', authLimiter, registerStudent);
router.post('/login', authLimiter, loginLimiter, validateLogin, login);
router.get('/me', requireAuth, getCurrentUser);
router.post('/logout', requireAuth, logout);
router.put('/profile', requireAuth, updateProfile);
router.post('/change-password', authLimiter, requireAuth, changePassword);
router.post('/complete-password-change', authLimiter, requireAuth, completeMandatoryPasswordChange);
router.post('/bootstrap-monitor', authLimiter, recoveryLimiter, bootstrapMonitor);

// Student Account Activation via Personal Email
router.post('/activate/request', authLimiter, recoveryLimiter, requestAccountActivation);
router.get('/activate/verify', authLimiter, verifyActivationToken);
router.post('/activate/complete', authLimiter, recoveryLimiter, completeAccountActivation);

// Password Reset via Verified Email Link
router.get('/reset-password/verify', authLimiter, verifyResetPasswordToken);
router.post('/reset-password', authLimiter, recoveryLimiter, completeResetPassword);

// Password Recovery Request (Supports Student ID or Email)
router.post('/forgot-password', authLimiter, recoveryLimiter, validateForgotPassword, forgotPassword);
router.post('/verify-reset-password', authLimiter, recoveryLimiter, validateResetPassword, verifyResetPassword);

// Backward-compatible Student Activation Routes
router.post('/activation/verify', authLimiter, recoveryLimiter, verifyActivationCredentials);
router.post('/activation/create-password', authLimiter, recoveryLimiter, createActivationPassword);
router.get('/invitation/verify', authLimiter, verifyInvitation);
router.post('/invitation/activate', authLimiter, recoveryLimiter, activateStudentAccount);

export default router;
