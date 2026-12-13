import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_QR_SECRET = crypto.randomBytes(32).toString('hex');

const rawFrontendUrl = process.env.FRONTEND_URL;
const resolvedFrontendUrl =
  rawFrontendUrl && !rawFrontendUrl.includes('localhost')
    ? rawFrontendUrl
    : process.env.APP_URL || rawFrontendUrl || 'http://localhost:3000';

export const ENV = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/student_attendance_db',
  JWT_SECRET: process.env.JWT_SECRET || EPHEMERAL_JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '12h',
  FRONTEND_URL: resolvedFrontendUrl,

  // Standard SMTP Configuration
  SMTP_HOST: process.env.SMTP_HOST || '',
  SMTP_PORT: Number(process.env.SMTP_PORT) || 587,
  SMTP_USER: process.env.SMTP_USER || process.env.GMAIL_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '',
  EMAIL_FROM: process.env.EMAIL_FROM || (process.env.SMTP_USER || process.env.GMAIL_USER ? `"ES3 Monitor" <${process.env.SMTP_USER || process.env.GMAIL_USER}>` : '"ES3 Monitor" <no-reply@university.edu>'),

  // Legacy Gmail SMTP support
  GMAIL_USER: process.env.GMAIL_USER || '',
  GMAIL_APP_PASSWORD: process.env.GMAIL_APP_PASSWORD || '',

  // Identity Assurance & Security Policy
  IDENTITY_ASSURANCE_POLICY: process.env.IDENTITY_ASSURANCE_POLICY || 'STRICT',
  ENABLE_SELF_SERVICE_EMAIL_ACTIVATION: process.env.ENABLE_SELF_SERVICE_EMAIL_ACTIVATION !== 'false',
  ENABLE_DEV_AUTH_PREVIEW: process.env.ENABLE_DEV_AUTH_PREVIEW === 'true' && process.env.NODE_ENV === 'development',
  ACTIVATION_TOKEN_EXPIRY_MINUTES: Number(process.env.ACTIVATION_TOKEN_EXPIRY_MINUTES) || 15,
  RESET_TOKEN_EXPIRY_MINUTES: Number(process.env.RESET_TOKEN_EXPIRY_MINUTES) || 15,

  OTP_EXPIRY_MINUTES: Number(process.env.OTP_EXPIRY_MINUTES) || 15,
  QR_TOKEN_SECRET: process.env.QR_TOKEN_SECRET || EPHEMERAL_QR_SECRET,
  INITIAL_MONITOR_SECRET: process.env.INITIAL_MONITOR_SECRET || '',
};

export function validateEnv() {
  const missing = [];
  if (ENV.NODE_ENV === 'production') {
    if (!process.env.JWT_SECRET) missing.push('JWT_SECRET');
    if (!process.env.MONGODB_URI) missing.push('MONGODB_URI');
    if (!process.env.QR_TOKEN_SECRET) missing.push('QR_TOKEN_SECRET');
  }

  if (missing.length > 0) {
    throw new Error(`[Config] Fatal: Missing required production environment variables: ${missing.join(', ')}`);
  }
}
