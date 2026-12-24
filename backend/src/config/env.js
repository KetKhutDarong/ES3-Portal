import crypto from 'crypto';
import dotenv from 'dotenv';
dotenv.config();

const EPHEMERAL_JWT_SECRET = crypto.randomBytes(32).toString('hex');
const EPHEMERAL_QR_SECRET = crypto.randomBytes(32).toString('hex');

function isValidPublicUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  if (trimmed.includes('services.vercel-infra.com')) return false;
  if (trimmed.includes('MY_APP_URL')) return false;
  return true;
}

function normalizeBaseUrl(url) {
  return String(url).trim().replace(/\/+$/, '');
}

const rawFrontendUrl = process.env.FRONTEND_URL;
const rawAppUrl = process.env.APP_URL;
const vercelProdUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : '';
const vercelPreviewUrl = process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '';

const resolvedFrontendUrl = normalizeBaseUrl(
  (isValidPublicUrl(rawFrontendUrl) && !rawFrontendUrl.includes('localhost') && rawFrontendUrl) ||
    (isValidPublicUrl(rawAppUrl) && !rawAppUrl.includes('localhost') && rawAppUrl) ||
    (isValidPublicUrl(vercelProdUrl) && vercelProdUrl) ||
    (isValidPublicUrl(vercelPreviewUrl) && vercelPreviewUrl) ||
    (isValidPublicUrl(rawFrontendUrl) && rawFrontendUrl) ||
    'http://localhost:3000'
);

export function resolvePublicAppUrl(req) {
  const originHeader = req?.headers?.origin || req?.get?.('origin');
  if (isValidPublicUrl(originHeader)) {
    return normalizeBaseUrl(originHeader);
  }

  const refererHeader = req?.headers?.referer || req?.get?.('referer');
  if (refererHeader && /^https?:\/\//i.test(refererHeader)) {
    try {
      const refererOrigin = new URL(refererHeader).origin;
      if (isValidPublicUrl(refererOrigin)) {
        return normalizeBaseUrl(refererOrigin);
      }
    } catch {}
  }

  const forwardedHost = req?.get?.('x-forwarded-host');
  const host = forwardedHost || req?.get?.('host');
  if (host) {
    const rawProto = req?.get?.('x-forwarded-proto') || req?.protocol || 'https';
    const proto = String(rawProto).split(',')[0].trim();
    const cleanHost = String(host).split(',')[0].trim();
    if (
      cleanHost &&
      !cleanHost.startsWith('127.0.0.1') &&
      !cleanHost.includes('services.vercel-infra.com')
    ) {
      return normalizeBaseUrl(`${proto}://${cleanHost}`);
    }
  }

  return resolvedFrontendUrl;
}

export const ENV = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/student_attendance_db',
  JWT_SECRET: process.env.JWT_SECRET || EPHEMERAL_JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '30d',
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

  // Telegram Group Alerts (server-side only — never expose token to browser)
  TELEGRAM_BOT_TOKEN: (process.env.TELEGRAM_BOT_TOKEN || '').trim(),
  TELEGRAM_CHAT_ID: (process.env.TELEGRAM_CHAT_ID || '').trim(),
  TELEGRAM_ALERTS_ENABLED: process.env.TELEGRAM_ALERTS_ENABLED !== 'false',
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
