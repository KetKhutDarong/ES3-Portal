import { errorResponse } from '../utils/apiResponse.js';
import { isValidPhone } from '../utils/phone.js';

export const PASSWORD_POLICY_MESSAGE =
  'Password must be 8–128 characters long and include an uppercase letter, lowercase letter, number, and special character.';

export function validatePasswordStrength(password, minLength = 8) {
  if (!password || typeof password !== 'string') return false;
  if (password.length < minLength || password.length > 128) return false;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/.test(password);

  return hasUppercase && hasLowercase && hasNumber && hasSpecial;
}

export function validateRegister(req, res, next) {
  const {
    nameEnglish,
    name,
    studentId,
    email,
    phone,
    gender,
    password,
    confirmPassword,
  } = req.body;

  const errors = [];

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!email || typeof email !== 'string' || !emailRegex.test(email.trim())) {
    errors.push('A valid personal email address is required (e.g. name@gmail.com)');
  }

  if (phone && (typeof phone !== 'string' || !isValidPhone(phone))) {
    errors.push('Phone number must be a valid format (e.g. +855 12 345 678 or 012345678)');
  }

  const english = (typeof nameEnglish === 'string' ? nameEnglish : typeof name === 'string' ? name : '').trim();
  if (english.length < 2) {
    errors.push('Name in English is required (at least 2 characters)');
  }

  if (!studentId || typeof studentId !== 'string' || studentId.trim().length < 3) {
    errors.push('Student ID is required (e.g. STU-1001)');
  }

  const validGenders = ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'];
  if (gender && !validGenders.includes(gender)) {
    errors.push(`Gender must be one of: ${validGenders.join(', ')}`);
  }

  if (!password || !validatePasswordStrength(password)) {
    errors.push(PASSWORD_POLICY_MESSAGE);
  }

  if (!confirmPassword || password !== confirmPassword) {
    errors.push('Confirm password does not match the chosen password');
  }

  if (errors.length > 0) {
    return errorResponse(res, 'Registration validation failed', 400, errors);
  }

  next();
}

export function validateLogin(req, res, next) {
  const { identifier, password } = req.body;
  const errors = [];

  if (!identifier || typeof identifier !== 'string' || identifier.trim().length === 0 || identifier.length > 254) {
    errors.push('Student ID, Email, or Phone Number is required');
  }

  if (!password || typeof password !== 'string' || password.length === 0 || password.length > 128) {
    errors.push('Password is required');
  }

  if (errors.length > 0) {
    return errorResponse(res, 'Login validation failed', 400, errors);
  }

  next();
}

export function validateForgotPassword(req, res, next) {
  const { studentId, email } = req.body;
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const hasValidStudentId = studentId && typeof studentId === 'string' && studentId.trim().length >= 3 && studentId.length <= 64;
  const hasValidEmail = email && typeof email === 'string' && email.length <= 254 && emailRegex.test(email.trim());

  if (!hasValidStudentId && !hasValidEmail) {
    return errorResponse(res, 'Please provide a valid Student ID or personal email address', 400);
  }

  next();
}

export function validateResetPassword(req, res, next) {
  const { email, otp, newPassword, confirmPassword } = req.body;
  const errors = [];

  if (!email || typeof email !== 'string' || email.length > 254) {
    errors.push('Email is required');
  }

  if (!otp || typeof otp !== 'string' || !/^\d{6}$/.test(otp.trim())) {
    errors.push('A valid 6-digit verification OTP code is required');
  }

  if (!newPassword || !validatePasswordStrength(newPassword)) {
    errors.push(PASSWORD_POLICY_MESSAGE);
  }

  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    errors.push('Confirm password does not match the new password');
  }

  if (errors.length > 0) {
    return errorResponse(res, 'Password reset validation failed', 400, errors);
  }

  next();
}
