import crypto from 'crypto';
import bcrypt from 'bcryptjs';

/**
 * Hash password with bcryptjs (cost factor 12)
 */
export function hashPassword(plainPassword) {
  return bcrypt.hashSync(plainPassword, 12);
}

/**
 * Compare password with bcryptjs
 */
export function comparePassword(plainPassword, hashedPassword) {
  if (!plainPassword || !hashedPassword || typeof plainPassword !== 'string') return false;
  return bcrypt.compareSync(plainPassword, hashedPassword);
}

/**
 * Generate cryptographically secure random token
 */
export function generateSecureToken(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('hex');
}

/**
 * Hash token or OTP with SHA-256
 */
export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

/**
 * Constant-time string comparison
 */
export function safeStringEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verify token against hash using constant-time comparison
 */
export function verifyToken(token, hash) {
  if (!token || !hash) return false;
  return safeStringEqual(hashToken(token), String(hash));
}

/**
 * Generate cryptographically random 6-digit numeric OTP
 */
export function generateNumericOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}
