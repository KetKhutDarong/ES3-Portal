/**
 * Request logging utility filtering out sensitive credentials
 */

const SENSITIVE_KEYS = ['password', 'passwordHash', 'token', 'secret', 'otp', 'qrSecret', 'authorization'];

export function sanitizeObject(obj) {
  if (!obj || typeof obj !== 'object') return obj;

  const sanitized = Array.isArray(obj) ? [] : {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.some((s) => key.toLowerCase().includes(s))) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeObject(value);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}

export function logRequest(req, _res, next) {
  const timestamp = new Date().toISOString();
  const method = req.method;
  const url = req.originalUrl || req.url;

  if (process.env.NODE_ENV !== 'test' && url.startsWith('/api')) {
    const cleanBody = sanitizeObject(req.body);
    console.log(`[${timestamp}] ${method} ${url} ${Object.keys(cleanBody).length ? JSON.stringify(cleanBody) : ''}`);
  }
  next();
}
