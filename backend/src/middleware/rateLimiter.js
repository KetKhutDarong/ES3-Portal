import rateLimit from 'express-rate-limit';

function extractAccountKey(req) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const raw = body.identifier ?? body.email ?? body.studentId ?? body.phone ?? '';
  const cleaned = typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 120) : '';
  return `${req.ip || 'unknown'}:${cleaned || 'anon'}`;
}

/**
 * Standard API rate limiter: 2000 requests per 15 minutes per IP
 * Sized for 50+ students sharing one university classroom Wi-Fi IP during live check-in.
 */
export const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 2000,
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    xForwardedForHeader: false,
    forwardedHeader: false,
    default: true,
  },
  message: {
    success: false,
    message: 'Too many requests from this network, please try again after 15 minutes',
  },
  skip: () => process.env.NODE_ENV === 'test',
});

/**
 * Shared-network auth limiter: 150 requests per 15 minutes per IP
 * Allows an entire class to sign in or activate accounts on campus Wi-Fi without blocking peers.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    xForwardedForHeader: false,
    forwardedHeader: false,
    default: true,
  },
  message: {
    success: false,
    message: 'Too many authentication requests from this network, please try again after 15 minutes',
  },
  skip: () => process.env.NODE_ENV === 'test',
});

/**
 * Strict login brute-force limiter: 12 attempts per 15 minutes per IP + account identifier
 * Stops repeated password guessing on any single account without locking out classmates on the same Wi-Fi.
 */
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  keyGenerator: extractAccountKey,
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    keyGeneratorIpFallback: false,
    xForwardedForHeader: false,
    forwardedHeader: false,
    default: true,
  },
  message: {
    success: false,
    message: 'Too many sign-in attempts for this account. Please try again after 15 minutes.',
  },
  skip: () => process.env.NODE_ENV === 'test',
});

/**
 * Recovery/activation limiter: 8 attempts per 15 minutes per IP + account identifier
 * Protects individual student accounts from email/token spam while letting all 50+ classmates activate on campus Wi-Fi.
 */
export const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  keyGenerator: extractAccountKey,
  standardHeaders: true,
  legacyHeaders: false,
  validate: {
    keyGeneratorIpFallback: false,
    xForwardedForHeader: false,
    forwardedHeader: false,
    default: true,
  },
  message: {
    success: false,
    message: 'Too many verification or recovery requests for this account. Please wait 15 minutes before trying again.',
  },
  skip: () => process.env.NODE_ENV === 'test',
});
