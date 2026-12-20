import nodemailer from 'nodemailer';
import { ENV } from '../config/env.js';

let transporter = null;

export function isEmailConfigured() {
  return Boolean(
    (ENV.SMTP_HOST && ENV.SMTP_USER && ENV.SMTP_PASS) ||
      (ENV.GMAIL_USER && ENV.GMAIL_APP_PASSWORD)
  );
}

function getTransporter() {
  if (transporter) return transporter;

  // 1. Try standard SMTP configuration
  if (ENV.SMTP_HOST && ENV.SMTP_USER && ENV.SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: ENV.SMTP_HOST,
      port: Number(ENV.SMTP_PORT) || 587,
      secure: Number(ENV.SMTP_PORT) === 465,
      auth: {
        user: ENV.SMTP_USER,
        pass: ENV.SMTP_PASS,
      },
    });
    return transporter;
  }

  // 2. Try Gmail Service
  if (ENV.GMAIL_USER && ENV.GMAIL_APP_PASSWORD) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: ENV.GMAIL_USER,
        pass: ENV.GMAIL_APP_PASSWORD,
      },
    });
    return transporter;
  }

  return null;
}

/**
 * Sends a student account verification link for initial self-service activation
 */
export async function sendStudentVerificationEmail(
  recipientEmail,
  studentName = 'Student',
  verificationLink,
  expiryMinutes = 15
) {
  const mailer = getTransporter();

  if (!mailer) {
    const errorMsg =
      'Email delivery is not configured. Please set GMAIL_USER and GMAIL_APP_PASSWORD (or SMTP_HOST, SMTP_USER, and SMTP_PASS) in your environment Secrets.';
    console.warn(`[EmailService] ${errorMsg}`);

    if (ENV.NODE_ENV === 'test') {
      console.log(`\n================= [DEV EMAIL EMULATION] =================`);
      console.log(`To: ${recipientEmail} (${studentName})`);
      console.log(`Subject: Verify Your Student Account - ES3 Monitor`);
      console.log(`Verification Link: ${verificationLink}`);
      console.log(`Expires in: ${expiryMinutes} minutes`);
      console.log(`=========================================================\n`);
      return {
        sent: false,
        simulated: true,
        verificationLink,
        message: 'SMTP credentials not configured; verification link simulated in test mode.',
      };
    }

    throw new Error(errorMsg);
  }

  const mailOptions = {
    from: ENV.EMAIL_FROM,
    to: recipientEmail,
    subject: 'Verify Your Student Account - ES3 Monitor',
    text: `Hello,\n\nWe received a request to activate your student attendance account.\n\nPlease click the link below to verify your email address and continue setting up your account:\n${verificationLink}\n\nThis link will expire in ${expiryMinutes} minutes.\n\nIf you did not request this, you can ignore this email.\n\nRegards,\nES3 Monitor`,
    html: `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px; border: 1px solid #E2E8F0; border-radius: 12px; background-color: #ffffff; color: #1E293B;">
        <h2 style="color: #0F172A; margin-top: 0; font-size: 20px;">ES3 Monitor</h2>
        <p style="font-size: 15px; line-height: 1.5; color: #334155;">Hello,</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569;">We received a request to activate your student attendance account.</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569;">Please click the button below to verify your email address and continue setting up your account.</p>
        <div style="margin: 28px 0; text-align: center;">
          <a href="${verificationLink}" style="display: inline-block; background-color: #00C896; color: #07090D; text-decoration: none; padding: 13px 30px; font-weight: 700; font-size: 14px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">Verify Email Address</a>
        </div>
        <p style="font-size: 13px; line-height: 1.5; color: #64748B;">This link will expire in <strong>${expiryMinutes} minutes</strong>.</p>
        <p style="font-size: 12px; line-height: 1.4; color: #94A3B8; word-break: break-all;">If the button does not work, visit: <br/><a href="${verificationLink}" style="color: #3B82F6;">${verificationLink}</a></p>
        <p style="font-size: 13px; color: #64748B; margin-top: 24px;">If you did not request this, you can ignore this email.</p>
        <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 24px 0;" />
        <p style="color: #64748B; font-size: 13px; margin: 0;">Regards,<br/><strong>ES3 Monitor</strong></p>
      </div>
    `,
  };

  try {
    const info = await mailer.sendMail(mailOptions);
    console.log(`[EmailService] Verification email sent to ${recipientEmail} (ID: ${info.messageId})`);
    return { sent: true, messageId: info.messageId, verificationLink };
  } catch (err) {
    console.error(`[EmailService] Failed to send verification email:`, err.message);
    throw new Error(`Email delivery failed: ${err.message}`);
  }
}

/**
 * Sends a password reset link and optional 6-digit verification code to a verified email address
 */
export async function sendPasswordResetLinkEmail(
  recipientEmail,
  studentName = 'Student',
  resetLink,
  expiryMinutes = 15,
  otpCode = null
) {
  const mailer = getTransporter();

  if (!mailer) {
    const errorMsg =
      'Email delivery is not configured. Please set GMAIL_USER and GMAIL_APP_PASSWORD (or SMTP_HOST, SMTP_USER, and SMTP_PASS) in your environment Secrets.';
    console.warn(`[EmailService] ${errorMsg}`);

    if (ENV.NODE_ENV === 'test') {
      console.log(`\n================= [DEV EMAIL EMULATION] =================`);
      console.log(`To: ${recipientEmail} (${studentName})`);
      console.log(`Subject: Reset Your Password - ES3 Monitor`);
      console.log(`Reset Link: ${resetLink}`);
      console.log(`Expires in: ${expiryMinutes} minutes`);
      console.log(`=========================================================\n`);
      return {
        sent: false,
        simulated: true,
        resetLink,
        message: 'SMTP credentials not configured; reset link simulated in test mode.',
      };
    }

    throw new Error(errorMsg);
  }

  const otpTextSection = otpCode
    ? `\nAlternatively, enter this 6-digit verification code in the app:\n${otpCode}\n`
    : '';
  const otpHtmlSection = otpCode
    ? `
        <div style="margin: 20px 0; padding: 14px; background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 8px; text-align: center;">
          <div style="font-size: 12px; color: #64748B; margin-bottom: 6px;">Or enter this 6-digit verification code:</div>
          <div style="font-family: monospace; font-size: 24px; font-weight: 700; letter-spacing: 6px; color: #0F172A;">${otpCode}</div>
        </div>
      `
    : '';

  const mailOptions = {
    from: ENV.EMAIL_FROM,
    to: recipientEmail,
    subject: 'Reset Your Password - ES3 Monitor',
    text: `Hello!\n\nYou are receiving this email because we received a password reset request for your account.\n\nPlease click the link below to reset your password:\n${resetLink}\n${otpTextSection}\nThis password reset request will expire in ${expiryMinutes} minutes.\n\nIf you did not request a password reset, no further action is required.\n\nRegards,\nES3 Monitor`,
    html: `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 520px; margin: 0 auto; padding: 28px; border: 1px solid #E2E8F0; border-radius: 12px; background-color: #ffffff; color: #1E293B;">
        <h2 style="color: #0F172A; margin-top: 0; font-size: 20px;">ES3 Monitor</h2>
        <p style="font-size: 15px; line-height: 1.5; color: #334155;">Hello!</p>
        <p style="font-size: 14px; line-height: 1.6; color: #475569;">You are receiving this email because we received a password reset request for your account.</p>
        <div style="margin: 28px 0; text-align: center;">
          <a href="${resetLink}" style="display: inline-block; background-color: #3B82F6; color: #ffffff; text-decoration: none; padding: 13px 30px; font-weight: 700; font-size: 14px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">Reset Password</a>
        </div>
        ${otpHtmlSection}
        <p style="font-size: 13px; line-height: 1.5; color: #64748B;">This password reset link will expire in <strong>${expiryMinutes} minutes</strong>.</p>
        <p style="font-size: 12px; line-height: 1.4; color: #94A3B8; word-break: break-all;">If the button does not work, visit: <br/><a href="${resetLink}" style="color: #3B82F6;">${resetLink}</a></p>
        <p style="font-size: 13px; color: #64748B; margin-top: 24px;">If you did not request a password reset, no further action is required.</p>
        <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 24px 0;" />
        <p style="color: #64748B; font-size: 13px; margin: 0;">Regards,<br/><strong>ES3 Monitor</strong></p>
      </div>
    `,
  };

  try {
    const info = await mailer.sendMail(mailOptions);
    console.log(`[EmailService] Reset link sent to ${recipientEmail} (ID: ${info.messageId})`);
    return { sent: true, messageId: info.messageId, resetLink };
  } catch (err) {
    console.error(`[EmailService] Failed to send reset email:`, err.message);
    throw new Error(`Email delivery failed: ${err.message}`);
  }
}

/**
 * Backward-compatible helper for OTP resets
 */
export async function sendPasswordResetEmail(recipientEmail, otpCode, expiryMinutes = 15) {
  const mailer = getTransporter();

  if (!mailer) {
    if (ENV.NODE_ENV === 'test') {
      console.log(`[EmailService - Dev Emulation] Verification OTP for ${recipientEmail}: ${otpCode} (Expires in ${expiryMinutes}m)`);
      return {
        sent: false,
        simulated: true,
        message: 'SMTP credentials not configured; OTP generated in test mode.',
      };
    }
    throw new Error(
      'Email delivery is not configured. Please set GMAIL_USER and GMAIL_APP_PASSWORD (or SMTP_HOST, SMTP_USER, and SMTP_PASS) in your environment Secrets.'
    );
  }

  const mailOptions = {
    from: ENV.EMAIL_FROM,
    to: recipientEmail,
    subject: 'ES3 Monitor: Your Password Reset Verification Code',
    text: `Your single-use password reset verification code is: ${otpCode}. It expires in ${expiryMinutes} minutes.`,
  };

  return mailer.sendMail(mailOptions);
}

/**
 * Backward-compatible helper for Monitor-sent invitation links
 */
export async function sendStudentInvitationEmail(recipientEmail, studentName, activationLink, expiryHours = 48) {
  return sendStudentVerificationEmail(recipientEmail, studentName, activationLink, expiryHours * 60);
}
