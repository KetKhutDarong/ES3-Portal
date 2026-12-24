import jwt from 'jsonwebtoken';
import { db } from '../config/db.js';
import { ENV } from '../config/env.js';
import { ROLES } from '../constants/roles.js';
import { errorResponse } from '../utils/apiResponse.js';

/**
 * Authentication Middleware: Verifies Bearer JWT token, checks account active status and token version
 */
export async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return errorResponse(res, 'Access denied. No authentication token provided.', 401);
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ['HS256'] });
    let user = db.findUserById(decoded.id);
    const tokenVer = typeof decoded.tokenVersion === 'number' ? decoded.tokenVersion : 0;

    // Targeted fresh check against MongoDB Atlas whenever cached state would reject
    const cachedUserVer = user && typeof user.tokenVersion === 'number' ? user.tokenVersion : 1;
    const needsFreshCheck =
      !user ||
      user.isActive === false ||
      user.accountStatus === 'PENDING_ACTIVATION' ||
      user.accountStatus === 'INVITED' ||
      user.accountStatus === 'SUSPENDED' ||
      user.accountStatus === 'DEACTIVATED' ||
      tokenVer !== cachedUserVer;

    if (needsFreshCheck) {
      const freshUser = await db.refreshUserFromMongo(decoded.id);
      if (freshUser) {
        user = freshUser;
      }
    }

    if (!user) {
      return errorResponse(res, 'Account associated with token no longer exists.', 401);
    }

    if (
      user.isActive === false ||
      user.accountStatus === 'SUSPENDED' ||
      user.accountStatus === 'DEACTIVATED'
    ) {
      return errorResponse(res, 'Account has been suspended or deactivated.', 403);
    }

    if (user.accountStatus === 'PENDING_ACTIVATION' || user.accountStatus === 'INVITED') {
      return errorResponse(res, 'Account activation is not complete.', 403);
    }

    // Strict token version check to enforce immediate revocation on logout or password reset
    const userVer = typeof user.tokenVersion === 'number' ? user.tokenVersion : 1;
    if (tokenVer !== userVer) {
      return errorResponse(res, 'Session has expired or been revoked. Please sign in again.', 401);
    }

    req.user = {
      id: user.id,
      email: user.email,
      nameEnglish: user.nameEnglish || user.name,
      name: user.nameEnglish || user.name,
      studentId: user.studentId,
      role: user.role,
      isSubMonitor: user.role === ROLES.STUDENT ? Boolean(user.isSubMonitor) : false,
      tokenVersion: user.tokenVersion,
    };

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return errorResponse(res, 'Authentication token has expired. Please sign in again.', 401);
    }
    return errorResponse(res, 'Authentication token is invalid.', 401);
  }
}

/**
 * Role Authorization: Class Monitor only
 */
export function requireMonitor(req, res, next) {
  if (!req.user || req.user.role !== ROLES.CLASS_MONITOR) {
    return errorResponse(res, 'Forbidden. Class Monitor authorization required.', 403);
  }
  next();
}

/**
 * Role Authorization: Class Monitor OR assigned Sub-Monitor student (classroom duty only)
 */
export async function requireMonitorOrSubMonitor(req, res, next) {
  if (!req.user) {
    return errorResponse(res, 'Access denied. Authentication required.', 401);
  }
  if (req.user.role === ROLES.CLASS_MONITOR) {
    return next();
  }
  if (req.user.role === ROLES.STUDENT && req.user.id) {
    const freshUser = await db.refreshUserFromMongo(req.user.id);
    const activeUser = freshUser || db.findUserById(req.user.id);
    const isAllowed =
      activeUser &&
      activeUser.role === ROLES.STUDENT &&
      activeUser.isActive !== false &&
      activeUser.accountStatus !== 'SUSPENDED' &&
      activeUser.accountStatus !== 'DEACTIVATED' &&
      activeUser.isSubMonitor === true;
    req.user.isSubMonitor = Boolean(isAllowed);
    if (isAllowed) {
      return next();
    }
  }
  return errorResponse(res, 'Forbidden. Class Monitor or Sub-Monitor authorization required.', 403);
}

/**
 * Role Authorization: Student only
 */
export function requireStudent(req, res, next) {
  if (!req.user || req.user.role !== ROLES.STUDENT) {
    return errorResponse(res, 'Forbidden. Student account required.', 403);
  }
  next();
}

/**
 * Access Control: Ensure student can only access their own studentId records
 */
export function enforceStudentSelfAccess(req, res, next) {
  if (req.user.role === ROLES.CLASS_MONITOR) {
    return next(); // Monitors have full class oversight
  }

  const targetStudentId = req.params.studentId || req.body.studentId;
  if (targetStudentId && targetStudentId !== req.user.id && targetStudentId !== req.user.studentId) {
    return errorResponse(res, 'Forbidden. You do not have permission to access another student\'s records.', 403);
  }

  next();
}
