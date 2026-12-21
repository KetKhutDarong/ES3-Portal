import jwt from "jsonwebtoken";
import { db } from "../config/db.js";
import { ENV, resolvePublicAppUrl } from "../config/env.js";
import { ROLES } from "../constants/roles.js";
import {
  hashPassword,
  comparePassword,
  generateNumericOtp,
  hashToken,
  generateSecureToken,
  safeStringEqual,
} from "../utils/hash.js";
import { normalizePhone } from "../utils/phone.js";
import {
  isEmailConfigured,
  sendStudentVerificationEmail,
  sendPasswordResetLinkEmail,
} from "../services/emailService.js";
import { successResponse, errorResponse } from "../utils/apiResponse.js";
import {
  validatePasswordStrength,
  PASSWORD_POLICY_MESSAGE,
} from "../validators/authValidators.js";

// OTP in-memory rate-limiter tracker (timestamp of last request per email)
const otpRequestCooldown = new Map();

// Activation attempt tracker (timestamp of failed attempts by IP/Student ID)
const activationAttemptTracker = new Map();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

function shouldExposeDevTokens() {
  return ENV.NODE_ENV === "test" || ENV.ENABLE_DEV_AUTH_PREVIEW === true;
}

// Helper to sign JWT
function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      nameEnglish: user.nameEnglish || user.name,
      studentId: user.studentId,
      role: user.role,
      tokenVersion: user.tokenVersion || 1,
    },
    ENV.JWT_SECRET,
    { algorithm: "HS256", expiresIn: ENV.JWT_EXPIRES_IN },
  );
}

// POST /api/auth/register - Public Student Registration disabled per Path A requirements
export async function registerStudent(req, res) {
  return errorResponse(
    res,
    "Public student registration is disabled. Student accounts must be created and invited by the Class Monitor.",
    403,
  );
}

/**
 * POST /api/auth/activate/request
 * Step 2 & 3: Student requests activation link to their personal email
 */
export async function requestAccountActivation(req, res) {
  try {
    const { studentId, email, dateOfBirth } = req.body;

    if (
      !studentId ||
      typeof studentId !== "string" ||
      !studentId.trim() ||
      studentId.length > 64
    ) {
      return errorResponse(res, "Student ID is required.", 400);
    }

    if (
      !email ||
      typeof email !== "string" ||
      email.length > 254 ||
      !EMAIL_REGEX.test(email.trim())
    ) {
      return errorResponse(
        res,
        "A valid personal email address is required.",
        400,
      );
    }

    const cleanId = studentId.trim().toUpperCase();
    const cleanEmail = email.trim().toLowerCase();
    const clientIp = req.ip || req.socket?.remoteAddress || "unknown-ip";
    const trackerKey = `${clientIp}_${cleanId}`;

    if (ENV.NODE_ENV !== "test" && !isEmailConfigured()) {
      return errorResponse(
        res,
        "Email delivery is not configured yet on the server. Please add GMAIL_USER and GMAIL_APP_PASSWORD (or SMTP_HOST, SMTP_USER, and SMTP_PASS) in Secrets so activation links can be sent to your email.",
        503,
      );
    }

    // 1. Find student record
    const student = db.findUserByStudentId(cleanId);
    if (!student) {
      return errorResponse(
        res,
        `Student ID "${cleanId}" was not found in the university roster. Please verify with your Class Monitor.`,
        404,
      );
    }

    // 2. Check account status
    if (student.accountStatus === "ACTIVE") {
      return errorResponse(
        res,
        "This account is already active. If you have forgotten your password, please use the Password Recovery option.",
        400,
      );
    }

    if (
      student.accountStatus === "SUSPENDED" ||
      student.accountStatus === "DEACTIVATED" ||
      student.isActive === false
    ) {
      return errorResponse(
        res,
        "This student account is suspended or deactivated. Please contact your Class Monitor for assistance.",
        403,
      );
    }

    // 3. Check per-account & per-IP lockouts before verifying identity
    if (
      student.activationLockedUntil &&
      new Date() < new Date(student.activationLockedUntil)
    ) {
      const remainingMinutes = Math.ceil(
        (new Date(student.activationLockedUntil).getTime() - Date.now()) /
          (60 * 1000),
      );
      return errorResponse(
        res,
        `Too many failed activation attempts. Activation for this Student ID is locked for ${remainingMinutes} more minute(s). Please contact your Class Monitor.`,
        429,
      );
    }

    const tracker = activationAttemptTracker.get(trackerKey) || {
      count: 0,
      firstAttempt: Date.now(),
      lockedUntil: 0,
    };
    if (tracker.lockedUntil && Date.now() < tracker.lockedUntil) {
      return errorResponse(
        res,
        "Too many activation attempts. For your security, requests for this Student ID are temporarily locked for 15 minutes.",
        429,
      );
    }
    if (Date.now() - tracker.firstAttempt > LOCKOUT_DURATION_MS) {
      tracker.count = 0;
      tracker.firstAttempt = Date.now();
      tracker.lockedUntil = 0;
    }

    // 4. Email collision check with another ACTIVE or pending-verified account
    const existingOwner = db
      .getUsers()
      .find(
        (u) =>
          u.id !== student.id &&
          ((u.email &&
            u.email.toLowerCase() === cleanEmail &&
            u.accountStatus === "ACTIVE") ||
            (u.pendingEmail && u.pendingEmail.toLowerCase() === cleanEmail)),
      );
    if (existingOwner) {
      return errorResponse(
        res,
        "This email address is already registered or pending verification on another student account. Please use your own personal email.",
        400,
      );
    }

    // 5. Strict Identity Assurance Policy Check (No checkbox bypass)
    const hasPreassignedEmail = Boolean(student.email && student.email.trim());
    const emailMatchesPreassigned =
      hasPreassignedEmail && student.email.trim().toLowerCase() === cleanEmail;

    if (!emailMatchesPreassigned) {
      if (!student.dateOfBirth || !String(student.dateOfBirth).trim()) {
        return errorResponse(
          res,
          "Date of Birth is not yet recorded on your university roster profile. Please contact your Class Monitor to update your Date of Birth before activating your account.",
          400,
        );
      }

      const providedDob =
        typeof dateOfBirth === "string" ? dateOfBirth.trim() : "";
      const storedDob = String(student.dateOfBirth).trim();

      if (!providedDob || providedDob !== storedDob) {
        const nextFailedAttempts = (student.failedActivationAttempts || 0) + 1;
        tracker.count += 1;

        if (
          nextFailedAttempts >= MAX_LOGIN_ATTEMPTS ||
          tracker.count >= MAX_LOGIN_ATTEMPTS
        ) {
          const lockedUntilIso = new Date(
            Date.now() + LOCKOUT_DURATION_MS,
          ).toISOString();
          tracker.lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
          activationAttemptTracker.set(trackerKey, tracker);
          db.updateUser(student.id, {
            failedActivationAttempts: nextFailedAttempts,
            activationLockedUntil: lockedUntilIso,
          });
          return errorResponse(
            res,
            "Too many failed identity verification attempts. Account activation is locked for 15 minutes. Please contact your Class Monitor.",
            429,
          );
        }

        activationAttemptTracker.set(trackerKey, tracker);
        db.updateUser(student.id, {
          failedActivationAttempts: nextFailedAttempts,
        });

        return errorResponse(
          res,
          "Identity verification failed. Your Student ID and Date of Birth do not match our university records.",
          400,
        );
      }
    }

    // 6. Rate limiting cooldown on successful verification dispatches (max 5 requests per 15 min)
    tracker.count += 1;
    activationAttemptTracker.set(trackerKey, tracker);
    if (tracker.count > 5) {
      return errorResponse(
        res,
        "Too many activation requests. For your security, requests for this Student ID are temporarily locked for 15 minutes.",
        429,
      );
    }

    // 7. Generate cryptographically secure, random, single-use activation token
    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken);
    const expiryMinutes = ENV.ACTIVATION_TOKEN_EXPIRY_MINUTES || 15;
    const expiresAt = new Date(
      Date.now() + expiryMinutes * 60 * 1000,
    ).toISOString();

    db.updateUser(student.id, {
      pendingEmail: cleanEmail,
      activationTokenHash: tokenHash,
      activationTokenExpires: expiresAt,
      activationTokenExpiresAt: expiresAt,
      failedActivationAttempts: 0,
      activationLockedUntil: null,
      updatedAt: new Date().toISOString(),
    });

    await db.flush();

    // 8. Send verification email
    const appBaseUrl = resolvePublicAppUrl(req);
    const verificationLink = `${appBaseUrl}/?activate=1&token=${rawToken}`;
    await sendStudentVerificationEmail(
      cleanEmail,
      student.nameEnglish || student.name,
      verificationLink,
      expiryMinutes,
    );

    // 9. Audit log
    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "STUDENT_ACTIVATION_LINK_SENT",
      actorId: student.id,
      targetStudentId: student.id,
      previousStatus: student.accountStatus || "PENDING_ACTIVATION",
      newStatus: "PENDING_ACTIVATION",
      reason: `Verification link dispatched to personal email ${cleanEmail} (Identity Assurance: ${
        emailMatchesPreassigned ? "PREASSIGNED_EMAIL" : "DOB_VERIFIED"
      })`,
      timestamp: new Date().toISOString(),
    });

    const responseData = {
      studentId: student.studentId,
      email: cleanEmail,
      expiresInMinutes: expiryMinutes,
    };

    if (shouldExposeDevTokens()) {
      responseData.devPreview = {
        verificationLink,
        token: rawToken,
      };
    }

    return successResponse(
      res,
      "A verification link has been sent to your personal email address. Please click the link within 15 minutes to set up your password.",
      responseData,
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

/**
 * GET /api/auth/activate/verify
 * Step 4: Verifies the email activation token before rendering password setup page
 */
export async function verifyActivationToken(req, res) {
  try {
    const token = req.query.token || req.body?.token;
    if (!token || typeof token !== "string" || !token.trim()) {
      return errorResponse(res, "Activation token is required.", 400);
    }

    const tokenHash = hashToken(token.trim());
    let user = db.findUserByActivationToken(tokenHash);
    if (!user) {
      await db.ensureFreshFromMongo(true);
      user = db.findUserByActivationToken(tokenHash);
    }

    if (!user) {
      return errorResponse(
        res,
        "Invalid or expired activation link. The link may have already been used. Please request a new verification link.",
        404,
      );
    }

    if (user.accountStatus === "ACTIVE") {
      return errorResponse(
        res,
        "This account has already been activated. Please log in directly with your Student ID and password.",
        400,
      );
    }

    if (
      user.accountStatus === "SUSPENDED" ||
      user.accountStatus === "DEACTIVATED" ||
      user.isActive === false
    ) {
      return errorResponse(
        res,
        "This student account is suspended or deactivated. Please contact your Class Monitor for assistance.",
        403,
      );
    }

    const expiry = user.activationTokenExpires || user.activationTokenExpiresAt;
    if (expiry && new Date() > new Date(expiry)) {
      return errorResponse(
        res,
        "This verification link has expired (15-minute validity limit). Please request a new verification link.",
        410,
      );
    }

    return successResponse(res, "Verification token is valid.", {
      student: {
        id: user.id,
        studentId: user.studentId,
        nameEnglish: user.nameEnglish || user.name,
        nameKhmer: user.nameKhmer || "",
        email: user.pendingEmail || user.email,
        major: user.major,
        year: user.year,
        department: user.department,
        classGroup: user.classGroup,
      },
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

/**
 * POST /api/auth/activate/complete
 * Step 4 completion: Consumes token, sets personal password, marks account ACTIVE with verified email
 */
export async function completeAccountActivation(req, res) {
  try {
    const { token, email, password, confirmPassword } = req.body;

    if (!token || typeof token !== "string" || !token.trim()) {
      return errorResponse(res, "Activation token is required.", 400);
    }

    if (!password || !validatePasswordStrength(password)) {
      return errorResponse(res, PASSWORD_POLICY_MESSAGE, 400);
    }

    if (typeof confirmPassword !== "string" || password !== confirmPassword) {
      return errorResponse(
        res,
        "Passwords do not match. Please verify your password confirmation.",
        400,
      );
    }

    const tokenHash = hashToken(token.trim());
    let user = db.findUserByActivationToken(tokenHash);
    if (!user) {
      await db.ensureFreshFromMongo(true);
      user = db.findUserByActivationToken(tokenHash);
    }

    if (!user) {
      return errorResponse(
        res,
        "Invalid or expired activation token. Please request a new verification link.",
        404,
      );
    }

    if (user.accountStatus === "ACTIVE") {
      return errorResponse(
        res,
        "This account has already been activated. Please log in directly with your Student ID and password.",
        400,
      );
    }

    if (
      user.accountStatus === "SUSPENDED" ||
      user.accountStatus === "DEACTIVATED" ||
      user.isActive === false
    ) {
      return errorResponse(
        res,
        "This student account is suspended or deactivated. Please contact your Class Monitor.",
        403,
      );
    }

    const expiry = user.activationTokenExpires || user.activationTokenExpiresAt;
    if (expiry && new Date() > new Date(expiry)) {
      return errorResponse(
        res,
        "This activation token has expired. Please request a new verification link.",
        410,
      );
    }

    const emailCandidate =
      typeof email === "string" ? email.toLowerCase().trim() : "";
    const verifiedEmail = (
      user.pendingEmail ||
      user.email ||
      emailCandidate ||
      ""
    )
      .toLowerCase()
      .trim();

    if (emailCandidate && verifiedEmail && emailCandidate !== verifiedEmail) {
      return errorResponse(
        res,
        "Email address must match the verified email associated with this activation request.",
        400,
      );
    }

    if (verifiedEmail) {
      const emailTaken = db
        .getUsers()
        .find(
          (u) =>
            u.id !== user.id &&
            u.email &&
            u.email.toLowerCase() === verifiedEmail &&
            u.accountStatus === "ACTIVE",
        );
      if (emailTaken) {
        return errorResponse(
          res,
          "This email address is already bound to another active student account.",
          400,
        );
      }
    }

    // Save hashed password, activate account, mark email verified, and invalidate token
    const newPasswordHash = hashPassword(password);
    const updatedUser = db.updateUser(user.id, {
      email: verifiedEmail,
      pendingEmail: null,
      emailVerified: true,
      accountStatus: "ACTIVE",
      isActive: true,
      passwordHash: newPasswordHash,
      activatedAt: new Date().toISOString(),
      activationTokenHash: null, // Consumed: prevent token reuse
      activationTokenExpires: null,
      activationTokenExpiresAt: null,
      invitationTokenHash: null,
      invitationExpiresAt: null,
      mustChangePassword: false,
      failedActivationAttempts: 0,
      activationLockedUntil: null,
      failedLoginAttempts: 0,
      loginLockedUntil: null,
      tokenVersion: (user.tokenVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    });

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "STUDENT_ACCOUNT_ACTIVATED",
      actorId: user.id,
      targetStudentId: user.id,
      previousStatus: user.accountStatus || "PENDING_ACTIVATION",
      newStatus: "ACTIVE",
      reason: `Student completed account activation and verified email (${verifiedEmail})`,
      timestamp: new Date().toISOString(),
    });

    await db.flush();
    const authToken = signToken(updatedUser);

    return successResponse(
      res,
      "Your student account has been successfully activated and your password is set! You may now sign in using your Student ID.",
      {
        token: authToken,
        user: {
          id: updatedUser.id,
          nameEnglish: updatedUser.nameEnglish || updatedUser.name,
          name: updatedUser.nameEnglish || updatedUser.name,
          nameKhmer: updatedUser.nameKhmer || "",
          studentId: updatedUser.studentId,
          email: updatedUser.email,
          phone: updatedUser.phone || "",
          gender: updatedUser.gender,
          role: updatedUser.role,
          major: updatedUser.major,
          year: updatedUser.year,
          classGroup: updatedUser.classGroup || "",
          dateOfBirth: updatedUser.dateOfBirth || null,
          profilePicture: updatedUser.profilePicture || null,
          mustChangePassword: Boolean(updatedUser.mustChangePassword),
          accountStatus: "ACTIVE",
          emailVerified: true,
        },
      },
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

/**
 * POST /api/auth/activation/verify
 * Step 1 of Student Self-Service Account Activation:
 * Verifies Student ID and Date of Birth against Class Monitor enrolled record.
 */
export async function verifyActivationCredentials(req, res) {
  try {
    const { studentId, dateOfBirth } = req.body;

    if (
      !studentId ||
      typeof studentId !== "string" ||
      !studentId.trim() ||
      !dateOfBirth ||
      typeof dateOfBirth !== "string" ||
      !dateOfBirth.trim()
    ) {
      return errorResponse(
        res,
        "Student ID and Date of Birth are required to activate your account.",
        400,
      );
    }

    const cleanId = studentId.trim().toUpperCase();
    const cleanDob = dateOfBirth.trim();
    const clientIp = req.ip || req.socket?.remoteAddress || "unknown-ip";
    const trackerKey = `${clientIp}_${cleanId}`;

    // Generic error message to prevent enumeration or field leakage
    const GENERIC_VERIFY_ERROR =
      "Invalid Student ID or Date of Birth. If you are having trouble activating, please contact your Class Monitor.";

    // Check IP-level and account-level lockouts
    const user = db.findUserByStudentId(cleanId);

    if (
      user &&
      user.activationLockedUntil &&
      new Date() < new Date(user.activationLockedUntil)
    ) {
      const remainingMinutes = Math.ceil(
        (new Date(user.activationLockedUntil).getTime() - Date.now()) /
          (60 * 1000),
      );
      return errorResponse(
        res,
        `Too many failed activation attempts. Account activation is locked for ${remainingMinutes} more minute(s). Please contact your Class Monitor.`,
        429,
      );
    }

    const ipAttempts = activationAttemptTracker.get(trackerKey) || {
      count: 0,
      lockedUntil: 0,
    };
    if (ipAttempts.lockedUntil && Date.now() < ipAttempts.lockedUntil) {
      return errorResponse(
        res,
        "Too many failed activation attempts from this network. Account activation is temporarily locked for 15 minutes.",
        429,
      );
    }

    if (!user || user.role !== ROLES.STUDENT) {
      ipAttempts.count += 1;
      if (ipAttempts.count >= 5) {
        ipAttempts.lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
      }
      activationAttemptTracker.set(trackerKey, ipAttempts);
      return errorResponse(res, GENERIC_VERIFY_ERROR, 400);
    }

    if (user.accountStatus === "ACTIVE") {
      return errorResponse(
        res,
        "Account is already active. Please log in directly with your Student ID and password.",
        400,
      );
    }

    if (
      user.accountStatus === "SUSPENDED" ||
      user.accountStatus === "DEACTIVATED" ||
      user.isActive === false
    ) {
      return errorResponse(
        res,
        "Account has been deactivated. Please contact your Class Monitor.",
        403,
      );
    }

    // Verify submitted DOB against stored DOB (normalized YYYY-MM-DD)
    const storedDob = (user.dateOfBirth || "").trim();
    if (!storedDob || storedDob !== cleanDob) {
      user.failedActivationAttempts = (user.failedActivationAttempts || 0) + 1;
      ipAttempts.count += 1;

      if (user.failedActivationAttempts >= 5 || ipAttempts.count >= 5) {
        user.activationLockedUntil = new Date(
          Date.now() + LOCKOUT_DURATION_MS,
        ).toISOString();
        ipAttempts.lockedUntil = Date.now() + LOCKOUT_DURATION_MS;
        db.updateUser(user.id, {
          failedActivationAttempts: user.failedActivationAttempts,
          activationLockedUntil: user.activationLockedUntil,
        });
        activationAttemptTracker.set(trackerKey, ipAttempts);
        return errorResponse(
          res,
          "Too many failed activation attempts. Account activation locked for 15 minutes. Please contact your Class Monitor.",
          429,
        );
      }

      db.updateUser(user.id, {
        failedActivationAttempts: user.failedActivationAttempts,
      });
      activationAttemptTracker.set(trackerKey, ipAttempts);
      return errorResponse(res, GENERIC_VERIFY_ERROR, 400);
    }

    // DOB verified successfully! Reset failed attempts
    activationAttemptTracker.delete(trackerKey);

    const rawActivationToken = generateSecureToken(32);
    const tokenHash = hashToken(rawActivationToken);
    const tokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(); // 10 minutes

    db.updateUser(user.id, {
      failedActivationAttempts: 0,
      activationLockedUntil: null,
      activationTokenHash: tokenHash,
      activationTokenExpiresAt: tokenExpiresAt,
      updatedAt: new Date().toISOString(),
    });

    return successResponse(
      res,
      "Student identity verified successfully. Please create your personal password (minimum 12 characters).",
      {
        activationToken: rawActivationToken,
        expiresInSeconds: 600,
        student: {
          id: user.id,
          studentId: user.studentId,
          nameEnglish: user.nameEnglish || user.name,
          nameKhmer: user.nameKhmer || "",
          major: user.major || "Computer Science",
          year: user.year || 3,
          department: user.department || "Computer Science & Engineering",
          classGroup: user.classGroup || "",
        },
      },
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

/**
 * POST /api/auth/activation/create-password
 * Step 2 of Student Self-Service Account Activation:
 * Sets personal password (>=12 chars), consumes activation token, and marks account ACTIVE.
 */
export async function createActivationPassword(req, res) {
  try {
    const { activationToken, password, confirmPassword } = req.body;

    if (
      !activationToken ||
      typeof activationToken !== "string" ||
      !activationToken.trim()
    ) {
      return errorResponse(res, "Activation token is required.", 400);
    }

    if (!password || !validatePasswordStrength(password, 12)) {
      return errorResponse(
        res,
        "Password must be 12–128 characters long and include an uppercase letter, lowercase letter, number, and special character.",
        400,
      );
    }

    if (typeof confirmPassword !== "string" || password !== confirmPassword) {
      return errorResponse(
        res,
        "Passwords do not match. Please verify your password confirmation.",
        400,
      );
    }

    const tokenHash = hashToken(activationToken.trim());
    const user = db.findUserByActivationToken(tokenHash);

    if (!user) {
      return errorResponse(
        res,
        "Invalid or expired activation token. Please verify your Student ID and Date of Birth again.",
        404,
      );
    }

    if (user.accountStatus === "ACTIVE") {
      return errorResponse(
        res,
        "Account is already active. Please log in directly with your Student ID and password.",
        400,
      );
    }

    if (
      user.accountStatus === "SUSPENDED" ||
      user.accountStatus === "DEACTIVATED" ||
      user.isActive === false
    ) {
      return errorResponse(
        res,
        "This student account is suspended or deactivated. Please contact your Class Monitor.",
        403,
      );
    }

    if (
      user.activationTokenExpiresAt &&
      new Date() > new Date(user.activationTokenExpiresAt)
    ) {
      return errorResponse(
        res,
        "Activation token has expired (10-minute validity limit). Please verify your Student ID and Date of Birth again.",
        410,
      );
    }

    const newPasswordHash = hashPassword(password);
    const updatedUser = db.updateUser(user.id, {
      passwordHash: newPasswordHash,
      accountStatus: "ACTIVE",
      isActive: true,
      activatedAt: new Date().toISOString(),
      activationTokenHash: null, // Consumed: prevent reuse
      activationTokenExpiresAt: null,
      invitationTokenHash: null,
      invitationExpiresAt: null,
      mustChangePassword: false,
      failedActivationAttempts: 0,
      activationLockedUntil: null,
      failedLoginAttempts: 0,
      loginLockedUntil: null,
      tokenVersion: (user.tokenVersion || 0) + 1,
      updatedAt: new Date().toISOString(),
    });

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "STUDENT_ACCOUNT_ACTIVATED",
      actorId: user.id,
      targetStudentId: user.id,
      previousStatus: user.accountStatus || "PENDING_ACTIVATION",
      newStatus: "ACTIVE",
      reason:
        "Student self-activated account via Student ID & DOB verification and initialized personal password (>=12 chars)",
      timestamp: new Date().toISOString(),
    });

    const authToken = signToken(updatedUser);

    return successResponse(
      res,
      "Your student account has been successfully activated and your personal password is set! You may now sign in.",
      {
        token: authToken,
        user: {
          id: updatedUser.id,
          nameEnglish: updatedUser.nameEnglish || updatedUser.name,
          name: updatedUser.nameEnglish || updatedUser.name,
          nameKhmer: updatedUser.nameKhmer || "",
          studentId: updatedUser.studentId,
          email: updatedUser.email,
          phone: updatedUser.phone,
          gender: updatedUser.gender,
          role: updatedUser.role,
          major: updatedUser.major,
          year: updatedUser.year,
          classGroup: updatedUser.classGroup || "ES3",
          dateOfBirth: updatedUser.dateOfBirth || null,
          profilePicture: updatedUser.profilePicture || null,
          accountStatus: "ACTIVE",
          emailVerified: true,
        },
      },
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

// GET /api/auth/invitation/verify?token=... (Backward-compatible support)
export async function verifyInvitation(req, res) {
  try {
    const { token } = req.query;
    if (!token || typeof token !== "string" || !token.trim()) {
      return errorResponse(res, "Invitation token is required.", 400);
    }
    const tokenHash = hashToken(token.trim());
    const user = db.findUserByActivationToken(tokenHash);

    if (!user) {
      return errorResponse(
        res,
        "Invalid or expired invitation token. It may have already been used.",
        404,
      );
    }

    if (user.accountStatus === "ACTIVE") {
      return errorResponse(
        res,
        "This invitation has already been accepted and activated. Please log in directly.",
        400,
      );
    }

    if (
      user.accountStatus === "SUSPENDED" ||
      user.accountStatus === "DEACTIVATED" ||
      user.isActive === false
    ) {
      return errorResponse(
        res,
        "This account is suspended or deactivated. Please contact your Class Monitor.",
        403,
      );
    }

    const expiry = user.activationTokenExpiresAt || user.invitationExpiresAt;
    if (expiry && new Date() > new Date(expiry)) {
      return errorResponse(
        res,
        "Invitation link has expired. Please contact your Class Monitor.",
        410,
      );
    }

    return successResponse(res, "Invitation token is valid.", {
      student: {
        id: user.id,
        studentId: user.studentId,
        email: user.email,
        nameEnglish: user.nameEnglish || user.name,
        nameKhmer: user.nameKhmer || "",
        major: user.major,
        year: user.year,
        department: user.department,
        classGroup: user.classGroup,
      },
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

// POST /api/auth/invitation/activate (Backward-compatible support)
export async function activateStudentAccount(req, res) {
  req.body.activationToken = req.body.token || req.body.activationToken;
  return createActivationPassword(req, res);
}

// POST /api/auth/complete-password-change - Mandatory first login password change
export async function completeMandatoryPasswordChange(req, res) {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    const userId = req.user?.id;

    if (!userId) {
      return errorResponse(res, "Authentication required.", 401);
    }

    const user = db.findUserById(userId);
    if (!user) {
      return errorResponse(res, "User account not found.", 404);
    }

    if (!currentPassword || typeof currentPassword !== "string") {
      return errorResponse(res, "Current temporary password is required.", 400);
    }

    if (!newPassword || !validatePasswordStrength(newPassword, 12)) {
      return errorResponse(
        res,
        "New password must be 12–128 characters long and include an uppercase letter, lowercase letter, number, and special character.",
        400,
      );
    }

    if (
      typeof confirmPassword !== "string" ||
      newPassword !== confirmPassword
    ) {
      return errorResponse(res, "New passwords do not match.", 400);
    }

    const isMatch = comparePassword(currentPassword, user.passwordHash);
    if (!isMatch) {
      return errorResponse(
        res,
        "Current temporary password is incorrect.",
        400,
      );
    }

    if (comparePassword(newPassword, user.passwordHash)) {
      return errorResponse(
        res,
        "New password must be different from your temporary password.",
        400,
      );
    }

    const newPasswordHash = hashPassword(newPassword);
    const updatedUser = db.updateUser(user.id, {
      passwordHash: newPasswordHash,
      mustChangePassword: false,
      failedLoginAttempts: 0,
      loginLockedUntil: null,
      tokenVersion: (user.tokenVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    });

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "STUDENT_MANDATORY_PASSWORD_CHANGED",
      actorId: user.id,
      targetStudentId: user.id,
      previousStatus: user.accountStatus || "ACTIVE",
      newStatus: "ACTIVE",
      reason:
        "Student completed mandatory password change after temporary password reset",
      timestamp: new Date().toISOString(),
    });

    const newToken = signToken(updatedUser);

    return successResponse(
      res,
      "Password changed successfully! You may now access your student portal.",
      {
        token: newToken,
        user: {
          id: updatedUser.id,
          nameEnglish: updatedUser.nameEnglish || updatedUser.name,
          name: updatedUser.nameEnglish || updatedUser.name,
          studentId: updatedUser.studentId,
          email: updatedUser.email,
          phone: updatedUser.phone,
          role: updatedUser.role,
          mustChangePassword: false,
        },
      },
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

// POST /api/auth/login - Email, Student ID, or Phone login with identical safe error & per-account lockout
export async function login(req, res) {
  const { identifier, password } = req.body;

  if (
    !identifier ||
    typeof identifier !== "string" ||
    !password ||
    typeof password !== "string" ||
    identifier.length > 254 ||
    password.length > 128
  ) {
    return errorResponse(res, "Identifier and password are required.", 400);
  }

  const raw = identifier.trim();
  let user = null;

  if (raw.includes("@")) {
    user = db.findUserByEmailOrPhone(raw.toLowerCase());
  } else {
    user = db.findUserByStudentId(raw);
    if (!user) {
      const normalized = normalizePhone(raw);
      const users = db.getUsers();
      user = users.find(
        (u) => u.phone && normalizePhone(u.phone) === normalized,
      );
      if (!user) {
        user = db.findUserByEmailOrPhone(raw);
      }
    }
  }

  // Safe error: Return identical message for non-existent account or wrong password
  const GENERIC_AUTH_ERROR =
    "Invalid email/phone number, student ID, or password.";

  if (!user) {
    return errorResponse(res, GENERIC_AUTH_ERROR, 401);
  }

  if (
    user.isActive === false ||
    user.accountStatus === "DEACTIVATED" ||
    user.accountStatus === "SUSPENDED" ||
    user.accountStatus === "PENDING_ACTIVATION" ||
    user.accountStatus === "INVITED"
  ) {
    const freshUser = await db.refreshUserFromMongo(user.id);
    if (freshUser) user = freshUser;
  }

  if (
    user.isActive === false ||
    user.accountStatus === "DEACTIVATED" ||
    user.accountStatus === "SUSPENDED"
  ) {
    return errorResponse(
      res,
      "This account has been suspended or deactivated. Please contact your Class Monitor.",
      403,
    );
  }

  if (
    user.accountStatus === "PENDING_ACTIVATION" ||
    user.accountStatus === "INVITED"
  ) {
    return errorResponse(
      res,
      "This student account has not been activated yet. Please activate your account first.",
      403,
    );
  }

  // Check per-account login lockout
  if (user.loginLockedUntil && new Date() < new Date(user.loginLockedUntil)) {
    const remainingMinutes = Math.ceil(
      (new Date(user.loginLockedUntil).getTime() - Date.now()) / (60 * 1000),
    );
    return errorResponse(
      res,
      `Too many failed sign-in attempts. This account is temporarily locked for ${remainingMinutes} more minute(s). Please try again later or reset your password.`,
      429,
    );
  }

  const isValidPassword = comparePassword(password, user.passwordHash);
  if (!isValidPassword) {
    const nextFailedAttempts = (user.failedLoginAttempts || 0) + 1;

    if (nextFailedAttempts >= MAX_LOGIN_ATTEMPTS) {
      const lockedUntilIso = new Date(
        Date.now() + LOCKOUT_DURATION_MS,
      ).toISOString();
      db.updateUser(user.id, {
        failedLoginAttempts: nextFailedAttempts,
        loginLockedUntil: lockedUntilIso,
      });
      db.addAuditLog({
        id: `audit-${Date.now()}`,
        action: "ACCOUNT_LOGIN_LOCKED",
        actorId: user.id,
        targetStudentId: user.id,
        previousStatus: user.accountStatus || "ACTIVE",
        newStatus: user.accountStatus || "ACTIVE",
        reason: `Account locked for 15 minutes after ${nextFailedAttempts} consecutive failed sign-in attempts`,
        timestamp: new Date().toISOString(),
      });
      return errorResponse(
        res,
        "Too many failed sign-in attempts. This account is temporarily locked for 15 minutes.",
        429,
      );
    }

    db.updateUser(user.id, {
      failedLoginAttempts: nextFailedAttempts,
    });
    return errorResponse(res, GENERIC_AUTH_ERROR, 401);
  }

  // Clear any prior failed attempt counters on valid sign-in
  if (user.failedLoginAttempts > 0 || user.loginLockedUntil) {
    user = db.updateUser(user.id, {
      failedLoginAttempts: 0,
      loginLockedUntil: null,
    });
  }

  const token = signToken(user);

  return successResponse(res, "Signed in successfully.", {
    token,
    mustChangePassword: Boolean(user.mustChangePassword),
    user: {
      id: user.id,
      nameEnglish: user.nameEnglish || user.name,
      name: user.nameEnglish || user.name,
      nameKhmer: user.nameKhmer || "",
      studentId: user.studentId,
      email: user.email,
      phone: user.phone,
      gender: user.gender,
      role: user.role,
      major: user.major,
      year: user.year,
      classGroup: user.classGroup || "",
      dateOfBirth: user.dateOfBirth || null,
      profilePicture: user.profilePicture || null,
      mustChangePassword: Boolean(user.mustChangePassword),
      emailVerified: user.emailVerified ?? false,
    },
  });
}

// GET /api/auth/me - Authenticated user profile
export async function getCurrentUser(req, res) {
  const user = db.findUserById(req.user.id);
  if (!user) {
    return errorResponse(res, "User account not found", 404);
  }

  return successResponse(res, "Profile retrieved", {
    user: {
      id: user.id,
      nameEnglish: user.nameEnglish || user.name,
      name: user.nameEnglish || user.name,
      nameKhmer: user.nameKhmer || "",
      studentId: user.studentId,
      email: user.email,
      phone: user.phone,
      gender: user.gender,
      role: user.role,
      major: user.major,
      year: user.year,
      classGroup: user.classGroup || "",
      dateOfBirth: user.dateOfBirth || null,
      profilePicture: user.profilePicture || null,
      emailVerified: user.emailVerified ?? false,
      createdAt: user.createdAt,
    },
  });
}

// POST /api/auth/logout - Revoke active JWT via tokenVersion increment
export async function logout(req, res) {
  if (req.user?.id) {
    const user = db.findUserById(req.user.id);
    if (user) {
      db.updateUser(user.id, {
        tokenVersion: (user.tokenVersion || 1) + 1,
        updatedAt: new Date().toISOString(),
      });
      db.addAuditLog({
        id: `audit-${Date.now()}`,
        action: "USER_LOGGED_OUT",
        actorId: user.id,
        targetStudentId: user.id,
        previousStatus: user.accountStatus || "ACTIVE",
        newStatus: user.accountStatus || "ACTIVE",
        reason: "User signed out and active session token was revoked",
        timestamp: new Date().toISOString(),
      });
    }
  }
  return successResponse(res, "Logged out successfully");
}

// POST /api/auth/forgot-password - Issues time-limited reset link or OTP to verified email
export async function forgotPassword(req, res) {
  try {
    const { studentId, email } = req.body;
    if (ENV.NODE_ENV !== "test" && !isEmailConfigured()) {
      return errorResponse(
        res,
        "Email delivery is not configured yet on the server. Please add GMAIL_USER and GMAIL_APP_PASSWORD (or SMTP_HOST, SMTP_USER, and SMTP_PASS) in Secrets, or ask your Class Monitor to issue a temporary password reset.",
        503,
      );
    }

    let user = null;

    if (studentId && typeof studentId === "string" && studentId.trim()) {
      const cleanId = studentId.trim().toUpperCase();
      user = db.findUserByStudentId(cleanId);
    } else if (email && typeof email === "string" && email.trim()) {
      const cleanEmail = email.trim().toLowerCase();
      user = db
        .getUsers()
        .find((u) => u.email && u.email.toLowerCase() === cleanEmail);
    } else {
      return errorResponse(
        res,
        "Student ID or university email is required.",
        400,
      );
    }

    const GENERIC_RESPONSE =
      "If an active account with a verified email is associated with these credentials, a password reset link and 6-digit verification code have been dispatched to your email address.";

    // Privacy & Anti-enumeration: If account does not exist, is not ACTIVE, or has no verified email, return generic response
    if (
      !user ||
      user.isActive === false ||
      user.accountStatus !== "ACTIVE" ||
      !user.email
    ) {
      return successResponse(res, GENERIC_RESPONSE);
    }

    // Rate limiting: 60-second cooldown per user
    const trackerKey = `reset_${user.id}`;
    const lastRequest = otpRequestCooldown.get(trackerKey);
    const now = Date.now();
    if (lastRequest && now - lastRequest < 60 * 1000) {
      const waitSec = Math.ceil((60 * 1000 - (now - lastRequest)) / 1000);
      return errorResponse(
        res,
        `Please wait ${waitSec} seconds before requesting another password reset.`,
        429,
      );
    }
    otpRequestCooldown.set(trackerKey, now);

    // Generate cryptographically secure random reset token
    const rawResetToken = generateSecureToken(32);
    const tokenHash = hashToken(rawResetToken);
    const expiryMinutes = ENV.RESET_TOKEN_EXPIRY_MINUTES || 15;
    const expiresAt = new Date(
      Date.now() + expiryMinutes * 60 * 1000,
    ).toISOString();

    // Generate numeric OTP as well for OTP verification endpoints
    const rawOtp = generateNumericOtp();
    const hashedOtp = hashToken(rawOtp);
    db.saveOtp(user.email, hashedOtp, expiryMinutes * 60 * 1000);

    // Store token hash in user record
    db.updateUser(user.id, {
      resetTokenHash: tokenHash,
      resetPasswordTokenHash: tokenHash,
      resetTokenExpires: expiresAt,
      resetPasswordExpires: expiresAt,
      updatedAt: new Date().toISOString(),
    });

    // Send reset email with reset link and 6-digit code
    const appBaseUrl = resolvePublicAppUrl(req);
    const resetLink = `${appBaseUrl}/?resetToken=${rawResetToken}`;
    await sendPasswordResetLinkEmail(
      user.email,
      user.nameEnglish || user.name,
      resetLink,
      expiryMinutes,
      rawOtp,
    );

    // Record audit log
    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "STUDENT_PASSWORD_RESET_LINK_SENT",
      actorId: user.id,
      targetStudentId: user.id,
      previousStatus: user.accountStatus || "ACTIVE",
      newStatus: "ACTIVE",
      reason: `Password reset link dispatched to verified email ${user.email}`,
      timestamp: new Date().toISOString(),
    });

    const responseData = {};
    if (shouldExposeDevTokens()) {
      responseData.resetLink = resetLink;
      responseData.token = rawResetToken;
      responseData.demoOtp = rawOtp;
    }

    return successResponse(res, GENERIC_RESPONSE, responseData);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

/**
 * GET /api/auth/reset-password/verify
 * Step 3: Verifies password reset token before rendering Reset Your Password page
 */
export async function verifyResetPasswordToken(req, res) {
  try {
    const token = req.query.token || req.body?.token;
    if (!token || typeof token !== "string" || !token.trim()) {
      return errorResponse(res, "Reset token is required.", 400);
    }

    const tokenHash = hashToken(token.trim());
    const user = db.findUserByResetToken(tokenHash);

    if (!user || user.isActive === false || user.accountStatus !== "ACTIVE") {
      return errorResponse(
        res,
        "Invalid or expired password reset link. It may have already been used. Please request a new reset link.",
        404,
      );
    }

    const expiry = user.resetPasswordExpires || user.resetTokenExpires;
    if (expiry && new Date() > new Date(expiry)) {
      return errorResponse(
        res,
        "This password reset link has expired. Please request a new link.",
        410,
      );
    }

    return successResponse(res, "Reset token is valid.", {
      student: {
        studentId: user.studentId,
        email: user.email,
        nameEnglish: user.nameEnglish || user.name,
      },
      email: user.email,
      studentId: user.studentId,
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

/**
 * POST /api/auth/reset-password
 * Step 3 & 4: Consumes reset token, hashes new password, revokes older sessions
 */
export async function completeResetPassword(req, res) {
  try {
    const { token, password, confirmPassword } = req.body;

    if (!token || typeof token !== "string" || !token.trim()) {
      return errorResponse(res, "Reset token is required.", 400);
    }

    if (!password || !validatePasswordStrength(password)) {
      return errorResponse(res, PASSWORD_POLICY_MESSAGE, 400);
    }

    if (typeof confirmPassword !== "string" || password !== confirmPassword) {
      return errorResponse(
        res,
        "Passwords do not match. Please verify your password confirmation.",
        400,
      );
    }

    const tokenHash = hashToken(token.trim());
    const user = db.findUserByResetToken(tokenHash);

    if (!user || user.isActive === false || user.accountStatus !== "ACTIVE") {
      return errorResponse(
        res,
        "Invalid or expired password reset link. Please request a new reset link.",
        404,
      );
    }

    const expiry = user.resetPasswordExpires || user.resetTokenExpires;
    if (expiry && new Date() > new Date(expiry)) {
      return errorResponse(
        res,
        "This password reset link has expired. Please request a new reset link.",
        410,
      );
    }

    if (user.passwordHash && comparePassword(password, user.passwordHash)) {
      return errorResponse(
        res,
        "New password must be different from your current password.",
        400,
      );
    }

    const newPasswordHash = hashPassword(password);
    db.updateUser(user.id, {
      passwordHash: newPasswordHash,
      resetTokenHash: null, // Consumed: prevent token reuse
      resetPasswordTokenHash: null,
      resetTokenExpires: null,
      resetPasswordExpires: null,
      failedLoginAttempts: 0,
      loginLockedUntil: null,
      tokenVersion: (user.tokenVersion || 1) + 1, // Revoke existing sessions
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    });

    if (user.email) {
      db.invalidateOtpsForEmail(user.email);
    }

    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "STUDENT_PASSWORD_RESET_COMPLETED",
      actorId: user.id,
      targetStudentId: user.id,
      previousStatus: user.accountStatus || "ACTIVE",
      newStatus: "ACTIVE",
      reason:
        "Student successfully reset password via verified email reset link",
      timestamp: new Date().toISOString(),
    });

    return successResponse(
      res,
      "Your password has been successfully reset! You can now log in using your Student ID and new password.",
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

// POST /api/auth/verify-reset-password - Verifies OTP hash and updates password
export async function verifyResetPassword(req, res) {
  const { email, otp, newPassword } = req.body;
  if (
    !email ||
    typeof email !== "string" ||
    !otp ||
    typeof otp !== "string" ||
    !newPassword
  ) {
    return errorResponse(
      res,
      "Email, verification code, and new password are required.",
      400,
    );
  }

  if (!validatePasswordStrength(newPassword)) {
    return errorResponse(res, PASSWORD_POLICY_MESSAGE, 400);
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanOtp = otp.trim();

  const user = db
    .getUsers()
    .find((u) => u.email && u.email.toLowerCase() === cleanEmail);
  if (!user || user.isActive === false || user.accountStatus !== "ACTIVE") {
    return errorResponse(res, "Invalid or expired verification code.", 400);
  }

  // Hash the incoming OTP and compare against stored hash
  const incomingHash = hashToken(cleanOtp);
  const isValid = db.verifyAndConsumeOtp(cleanEmail, incomingHash);

  if (!isValid) {
    return errorResponse(
      res,
      "Invalid or expired verification code. Please check and try again.",
      400,
    );
  }

  if (user.passwordHash && comparePassword(newPassword, user.passwordHash)) {
    return errorResponse(
      res,
      "New password must be different from your current password.",
      400,
    );
  }

  // Update password hash, clear reset tokens & lockouts, and increment tokenVersion (invalidates all older sessions)
  const newPasswordHash = hashPassword(newPassword);
  db.updateUser(user.id, {
    passwordHash: newPasswordHash,
    resetTokenHash: null,
    resetPasswordTokenHash: null,
    resetTokenExpires: null,
    resetPasswordExpires: null,
    failedLoginAttempts: 0,
    loginLockedUntil: null,
    mustChangePassword: false,
    tokenVersion: (user.tokenVersion || 1) + 1,
    emailVerified: true, // Successfully verified email via OTP
    updatedAt: new Date().toISOString(),
  });

  db.addAuditLog({
    id: `audit-${Date.now()}`,
    action: "STUDENT_PASSWORD_RESET_OTP_COMPLETED",
    actorId: user.id,
    targetStudentId: user.id,
    previousStatus: user.accountStatus || "ACTIVE",
    newStatus: "ACTIVE",
    reason: "User successfully reset password via OTP verification",
    timestamp: new Date().toISOString(),
  });

  return successResponse(
    res,
    "Password has been reset successfully. You can now sign in with your new password.",
  );
}

// POST /api/auth/bootstrap-monitor - One-time server-side Class Monitor bootstrap
export async function bootstrapMonitor(req, res) {
  const { secret, name, nameEnglish, email, phone, password, studentId } =
    req.body;

  const users = db.getUsers();
  const monitorExists = users.some((u) => u.role === ROLES.CLASS_MONITOR);

  if (monitorExists) {
    return errorResponse(
      res,
      "Class Monitor has already been initialized. Repeated initialization is strictly prohibited.",
      403,
    );
  }

  if (!ENV.INITIAL_MONITOR_SECRET) {
    return errorResponse(
      res,
      "Monitor bootstrap secret is not configured on the server.",
      403,
    );
  }

  if (
    !secret ||
    typeof secret !== "string" ||
    !safeStringEqual(secret, ENV.INITIAL_MONITOR_SECRET)
  ) {
    return errorResponse(res, "Invalid bootstrap secret key.", 401);
  }

  const cleanEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";
  const monitorName = (
    typeof nameEnglish === "string"
      ? nameEnglish
      : typeof name === "string"
        ? name
        : ""
  ).trim();

  if (
    !monitorName ||
    !cleanEmail ||
    !EMAIL_REGEX.test(cleanEmail) ||
    !password
  ) {
    return errorResponse(
      res,
      "Name, valid email, and password are required for monitor bootstrap.",
      400,
    );
  }

  if (!validatePasswordStrength(password)) {
    return errorResponse(res, PASSWORD_POLICY_MESSAGE, 400);
  }

  const monitor = {
    id: `usr-cm-${Date.now()}`,
    nameEnglish: monitorName,
    name: monitorName,
    nameKhmer: "",
    studentId: (typeof studentId === "string" && studentId.trim()
      ? studentId
      : "CM-2026-01"
    ).trim(),
    email: cleanEmail,
    phone: phone ? normalizePhone(phone) : "+855 12 000 000",
    gender: "PREFER_NOT_TO_SAY",
    passwordHash: hashPassword(password),
    role: ROLES.CLASS_MONITOR,
    accountStatus: "ACTIVE",
    isActive: true,
    emailVerified: true,
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  db.addUser(monitor);
  db.setBootstrapInitialized(true);

  const token = signToken(monitor);
  return successResponse(
    res,
    "Class Monitor account bootstrapped successfully.",
    {
      token,
      user: {
        id: monitor.id,
        nameEnglish: monitor.nameEnglish,
        name: monitor.nameEnglish,
        studentId: monitor.studentId,
        email: monitor.email,
        role: monitor.role,
      },
    },
    201,
  );
}

// PUT /api/auth/profile - Student self-profile edit (only permitted fields)
export async function updateProfile(req, res) {
  try {
    const userId = req.user.id;
    const user = db.findUserById(userId);
    if (!user) {
      return errorResponse(res, "User account not found.", 404);
    }

    const {
      email,
      nameEnglish,
      nameKhmer,
      phone,
      gender,
      major,
      classGroup,
      year,
      department,
      profilePicture,
    } = req.body;
    const isStudent = user.role === ROLES.STUDENT;

    // Students may ONLY update their email address and profilePicture (password is updated via /change-password)
    if (isStudent) {
      const restrictedChanges =
        (typeof nameEnglish === "string" &&
          nameEnglish.trim() !==
            (user.nameEnglish || user.name || "").trim()) ||
        (typeof nameKhmer === "string" &&
          nameKhmer.trim() !== (user.nameKhmer || "").trim()) ||
        (typeof phone === "string" &&
          phone.trim() !== (user.phone || "").trim()) ||
        (typeof gender === "string" &&
          gender !== (user.gender || "PREFER_NOT_TO_SAY")) ||
        (typeof major === "string" &&
          major.trim() !== (user.major || "").trim()) ||
        (typeof classGroup === "string" &&
          classGroup.trim() !== (user.classGroup || "").trim()) ||
        (typeof department === "string" &&
          department.trim() !== (user.department || "").trim()) ||
        (year !== undefined && Number(year) !== Number(user.year));

      if (restrictedChanges) {
        return errorResponse(
          res,
          "Students can only update their email address, profile photo, and password. Contact your Class Monitor to change roster information.",
          403,
        );
      }
    }

    let nextEmail = user.email;
    if (typeof email === "string") {
      const cleanEmail = email.trim().toLowerCase();
      if (
        !cleanEmail ||
        cleanEmail.length > 254 ||
        !EMAIL_REGEX.test(cleanEmail)
      ) {
        return errorResponse(res, "Please provide a valid email address.", 400);
      }
      if (cleanEmail !== (user.email || "").toLowerCase()) {
        const duplicateEmail = db
          .getUsers()
          .find(
            (u) =>
              u.id !== userId &&
              ((u.email && u.email.toLowerCase() === cleanEmail) ||
                (u.pendingEmail &&
                  u.pendingEmail.toLowerCase() === cleanEmail)),
          );
        if (duplicateEmail) {
          return errorResponse(
            res,
            `Email "${cleanEmail}" is already registered to another account.`,
            400,
          );
        }
        nextEmail = cleanEmail;
      }
    }

    // Validate phone uniqueness if changing (Monitor only)
    if (!isStudent && phone) {
      if (typeof phone !== "string") {
        return errorResponse(res, "Phone number must be a valid string.", 400);
      }
      const cleanPhone = phone.trim();
      const duplicatePhone = db
        .getUsers()
        .find(
          (u) => u.id !== userId && u.phone && u.phone.trim() === cleanPhone,
        );
      if (duplicatePhone) {
        return errorResponse(
          res,
          `Phone number "${cleanPhone}" is already registered to another account.`,
          400,
        );
      }
    }

    let nextProfilePicture = user.profilePicture || null;
    if (profilePicture !== undefined) {
      if (
        profilePicture === null ||
        (typeof profilePicture === "string" && profilePicture.trim() === "")
      ) {
        nextProfilePicture = null;
      } else if (typeof profilePicture === "string") {
        const trimmed = profilePicture.trim();
        const isValidImageUrl =
          /^data:image\/(png|jpe?g|webp|gif|bmp);base64,[a-zA-Z0-9+/=]+$/i.test(
            trimmed,
          ) || /^https?:\/\/\S+$/i.test(trimmed);
        if (!isValidImageUrl) {
          return errorResponse(
            res,
            "Invalid profile picture format. Please upload a valid PNG, JPG, GIF, or WebP image.",
            400,
          );
        }
        if (trimmed.length > 4 * 1024 * 1024) {
          return errorResponse(
            res,
            "Profile picture is too large after encoding. Please choose a smaller image.",
            400,
          );
        }
        nextProfilePicture = trimmed;
      }
    }

    // Strictly whitelist permitted fields (studentId, role, passwordHash CANNOT be modified here; students locked to email + profilePicture)
    const updates = {
      email: nextEmail,
      nameEnglish:
        !isStudent && typeof nameEnglish === "string" && nameEnglish.trim()
          ? nameEnglish.trim()
          : user.nameEnglish || user.name,
      name:
        !isStudent && typeof nameEnglish === "string" && nameEnglish.trim()
          ? nameEnglish.trim()
          : user.name,
      nameKhmer:
        !isStudent && typeof nameKhmer === "string"
          ? nameKhmer.trim()
          : user.nameKhmer,
      phone:
        !isStudent && typeof phone === "string" && phone.trim()
          ? phone.trim()
          : user.phone,
      gender:
        !isStudent && gender ? gender : user.gender || "PREFER_NOT_TO_SAY",
      major:
        !isStudent && typeof major === "string" && major.trim()
          ? major.trim()
          : user.major,
      profilePicture: nextProfilePicture,
      updatedAt: new Date().toISOString(),
    };

    const updated = db.updateUser(userId, updates);

    // Record audit event
    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "SELF_PROFILE_UPDATED",
      actorId: userId,
      targetStudentId: userId,
      previousStatus: "ACTIVE",
      newStatus: "ACTIVE",
      reason: `User updated profile credentials (Email: ${updated.email || "unchanged"})`,
      timestamp: new Date().toISOString(),
    });

    return successResponse(res, "Profile updated successfully.", {
      user: {
        id: updated.id,
        nameEnglish: updated.nameEnglish,
        nameKhmer: updated.nameKhmer,
        name: updated.nameEnglish,
        studentId: updated.studentId,
        email: updated.email,
        phone: updated.phone,
        gender: updated.gender,
        role: updated.role,
        major: updated.major,
        year: updated.year,
        classGroup: updated.classGroup || "",
        dateOfBirth: updated.dateOfBirth || null,
        profilePicture: updated.profilePicture || null,
        emailVerified: updated.emailVerified,
      },
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}

// POST /api/auth/change-password - Secure password change requiring current password
export async function changePassword(req, res) {
  try {
    const userId = req.user.id;
    const user = db.findUserById(userId);
    if (!user) {
      return errorResponse(res, "User account not found.", 404);
    }

    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (
      !currentPassword ||
      typeof currentPassword !== "string" ||
      !newPassword ||
      typeof newPassword !== "string"
    ) {
      return errorResponse(
        res,
        "Current password and new password are required.",
        400,
      );
    }

    // Verify current password
    const isCurrentValid = comparePassword(currentPassword, user.passwordHash);
    if (!isCurrentValid) {
      return errorResponse(
        res,
        "The current password you entered is incorrect.",
        401,
      );
    }

    if (!validatePasswordStrength(newPassword)) {
      return errorResponse(res, PASSWORD_POLICY_MESSAGE, 400);
    }

    if (
      currentPassword === newPassword ||
      comparePassword(newPassword, user.passwordHash)
    ) {
      return errorResponse(
        res,
        "New password must be different from your current password.",
        400,
      );
    }

    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return errorResponse(
        res,
        "New password and confirmation do not match.",
        400,
      );
    }

    // Hash new password and invalidate previous tokens
    const newHash = hashPassword(newPassword);
    const updatedUser = db.updateUser(userId, {
      passwordHash: newHash,
      failedLoginAttempts: 0,
      loginLockedUntil: null,
      tokenVersion: (user.tokenVersion || 1) + 1,
      updatedAt: new Date().toISOString(),
    });

    // Record audit event
    db.addAuditLog({
      id: `audit-${Date.now()}`,
      action: "PASSWORD_CHANGED",
      actorId: userId,
      targetStudentId: userId,
      previousStatus: "ACTIVE",
      newStatus: "ACTIVE",
      reason:
        "User successfully changed account password with current credential validation",
      timestamp: new Date().toISOString(),
    });

    const newToken = signToken(
      updatedUser || { ...user, tokenVersion: (user.tokenVersion || 1) + 1 },
    );

    return successResponse(
      res,
      "Password changed successfully. Please keep your credentials secure.",
      {
        token: newToken,
      },
    );
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
}
