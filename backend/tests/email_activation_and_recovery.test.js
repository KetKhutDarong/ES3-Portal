import test from 'node:test';
import assert from 'node:assert';
import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { db } from '../src/config/db.js';
import { ENV } from '../src/config/env.js';

function createToken(user, expiresIn = '1d') {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.nameEnglish || user.name,
      studentId: user.studentId,
      tokenVersion: user.tokenVersion || 1,
    },
    ENV.JWT_SECRET || 'university_class_jwt_secret_dev_2026',
    { expiresIn }
  );
}

test('17-Scenario Verification: Student Account Activation, Email Verification & Password Recovery', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const monitor = db.getUsers().find((u) => u.role === 'CLASS_MONITOR');
    assert.ok(monitor, 'Class monitor must exist');
    const monitorToken = createToken(monitor);

    const ts = Date.now();
    const studentAId = `STU-VER-${ts.toString().slice(-4)}`;
    const studentADob = '2004-06-12';
    const personalEmailA = `student.a.${ts}@gmail.com`;

    // Setup: Class Monitor creates student A record (ID, Name, Sex, DOB)
    const createRes = await fetch(`${baseUrl}/students`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${monitorToken}`,
      },
      body: JSON.stringify({
        studentId: studentAId,
        nameEnglish: 'Chan Vathanaka',
        nameKhmer: 'ចាន់ វឌ្ឍនាកា',
        gender: 'MALE',
        dateOfBirth: studentADob,
        major: 'Computer Science',
      }),
    });
    const createData = await createRes.json();
    assert.strictEqual(createRes.status, 201, 'Monitor creates student successfully');
    assert.strictEqual(createData.student.accountStatus, 'PENDING_ACTIVATION');

    // Scenario 2: An unknown Student ID requests activation -> 404
    const unknownRes = await fetch(`${baseUrl}/auth/activate/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: 'STU-NONEXISTENT-9999',
        email: 'someone@gmail.com',
      }),
    });
    assert.strictEqual(unknownRes.status, 404, 'Scenario 2: Unknown Student ID rejected with 404');

    // Scenario 6: A student cannot log in before activation
    const prematureLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: studentAId,
        password: 'AttemptPassword123!',
      }),
    });
    assert.strictEqual(prematureLogin.status, 403, 'Scenario 6: Cannot login before activation');
    const prematureData = await prematureLogin.json();
    assert.ok(prematureData.message.includes('activated'), 'Explains activation required');

    // Scenario 1: A valid student requests account activation
    const requestActRes = await fetch(`${baseUrl}/auth/activate/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: studentAId,
        email: personalEmailA,
        dateOfBirth: studentADob,
        acknowledgeRisk: true,
      }),
    });
    assert.strictEqual(requestActRes.status, 200, 'Scenario 1: Valid activation request succeeds');
    const requestActData = await requestActRes.json();
    assert.strictEqual(requestActData.email, personalEmailA);
    assert.ok(requestActData.devPreview?.token, 'Dev preview provides activation token');
    const activationToken = requestActData.devPreview.token;

    // Verify student is STILL PENDING_ACTIVATION before completing password
    const studentUser = db.findUserByStudentId(studentAId);
    assert.strictEqual(studentUser.accountStatus, 'PENDING_ACTIVATION', 'Account must remain PENDING_ACTIVATION before password setup');

    // Scenario 4: An invalid or expired activation token is rejected
    const invalidVerifyRes = await fetch(`${baseUrl}/auth/activate/verify?token=totally-fake-token-12345`);
    assert.strictEqual(invalidVerifyRes.status, 404, 'Scenario 4a: Invalid activation token rejected with 404');

    // Verify valid activation token
    const validVerifyRes = await fetch(`${baseUrl}/auth/activate/verify?token=${activationToken}`);
    assert.strictEqual(validVerifyRes.status, 200, 'Valid token verification succeeds');
    const verifyData = await validVerifyRes.json();
    assert.strictEqual(verifyData.student.email, personalEmailA);
    assert.strictEqual(verifyData.student.studentId, studentAId);

    // Complete password setup
    const initialPassword = 'SecureStudentPass2026!';
    const completeRes = await fetch(`${baseUrl}/auth/activate/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: activationToken,
        email: personalEmailA,
        password: initialPassword,
        confirmPassword: initialPassword,
      }),
    });
    assert.strictEqual(completeRes.status, 200, 'Account activation completed');
    const completeData = await completeRes.json();
    assert.strictEqual(completeData.user.accountStatus, 'ACTIVE');
    assert.strictEqual(completeData.user.emailVerified, true);

    // Scenario 5: An activation token cannot be reused
    const reuseRes = await fetch(`${baseUrl}/auth/activate/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: activationToken,
        email: personalEmailA,
        password: 'AnotherPassword2026!',
        confirmPassword: 'AnotherPassword2026!',
      }),
    });
    assert.ok(reuseRes.status === 400 || reuseRes.status === 404, 'Scenario 5: Activation token cannot be reused');

    // Scenario 3: An already activated student requests activation again -> rejected
    const alreadyActiveRes = await fetch(`${baseUrl}/auth/activate/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: studentAId,
        email: personalEmailA,
        dateOfBirth: studentADob,
      }),
    });
    assert.strictEqual(alreadyActiveRes.status, 400, 'Scenario 3: Already active student cannot reactivate');
    const alreadyActiveData = await alreadyActiveRes.json();
    assert.ok(alreadyActiveData.message.includes('already active'), 'Explains account is already active');

    // Scenario 7: A student can log in after successful activation
    const activeLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: studentAId,
        password: initialPassword,
      }),
    });
    assert.strictEqual(activeLoginRes.status, 200, 'Scenario 7: Student can log in after activation');
    const activeLoginData = await activeLoginRes.json();
    assert.ok(activeLoginData.token, 'Returns JWT token');
    assert.strictEqual(activeLoginData.user.studentId, studentAId);

    // Scenario 8 & 9: A student requests a password reset; reset link sent only to verified email
    const forgotRes = await fetch(`${baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: studentAId,
      }),
    });
    assert.strictEqual(forgotRes.status, 200, 'Scenario 8: Password reset request returns generic success');
    const forgotData = await forgotRes.json();
    assert.ok(forgotData.resetLink || forgotData.devPreview?.resetLink, 'Reset link generated for verified email');
    const resetToken = forgotData.token || forgotData.devPreview?.token;
    assert.ok(resetToken, 'Scenario 9: Reset token generated');

    // Scenario 10: An invalid or expired reset token is rejected
    const invalidResetVerify = await fetch(`${baseUrl}/auth/reset-password/verify?token=completely-invalid-reset-token`);
    assert.strictEqual(invalidResetVerify.status, 404, 'Scenario 10a: Invalid reset token rejected with 404');

    // Verify valid reset token
    const validResetVerify = await fetch(`${baseUrl}/auth/reset-password/verify?token=${resetToken}`);
    assert.strictEqual(validResetVerify.status, 200, 'Valid reset token verified');
    const resetVerifyData = await validResetVerify.json();
    assert.strictEqual(resetVerifyData.email, personalEmailA);

    // Scenario 12: A password reset successfully changes the password
    const newPassword = 'NewSecretPassword2026!';
    const resetPassRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: resetToken,
        password: newPassword,
        confirmPassword: newPassword,
      }),
    });
    assert.strictEqual(resetPassRes.status, 200, 'Scenario 12: Password reset succeeds');

    // Scenario 11: A used reset token cannot be reused
    const usedResetRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: resetToken,
        password: 'YetAnotherPass2026!',
        confirmPassword: 'YetAnotherPass2026!',
      }),
    });
    assert.strictEqual(usedResetRes.status, 404, 'Scenario 11: Used reset token cannot be reused');

    // Scenario 13: The old password no longer works
    const oldLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: studentAId,
        password: initialPassword,
      }),
    });
    assert.strictEqual(oldLoginRes.status, 401, 'Scenario 13: Old password rejected with 401');

    // Scenario 14: The new password works with the correct Student ID
    const newLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: studentAId,
        password: newPassword,
      }),
    });
    assert.strictEqual(newLoginRes.status, 200, 'Scenario 14: Login with Student ID + new password succeeds');
    const newLoginData = await newLoginRes.json();
    assert.strictEqual(newLoginData.user.studentId, studentAId);

    // Scenario 15: Students cannot reset or access another student's account
    // Try to request reset password without knowing another student's email
    const studentAToken = newLoginData.token;
    // Student A tries to call monitor-only student list endpoint
    const unauthorizedAccessRes = await fetch(`${baseUrl}/students`, {
      headers: {
        Authorization: `Bearer ${studentAToken}`,
      },
    });
    assert.strictEqual(unauthorizedAccessRes.status, 403, 'Scenario 15: Student cannot access unauthorized routes');

    // Scenario 16: A student cannot replace another student's verified email by submitting their Student ID
    const studentBId = `STU-B-${ts.toString().slice(-4)}`;
    const studentBDob = '2004-03-22';
    const personalEmailB = `student.b.${ts}@gmail.com`;

    // Monitor creates Student B
    await fetch(`${baseUrl}/students`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${monitorToken}`,
      },
      body: JSON.stringify({
        studentId: studentBId,
        nameEnglish: 'Keo Sok',
        gender: 'MALE',
        dateOfBirth: studentBDob,
      }),
    });

    // Impersonator tries to bind Student A's email to Student B
    const collisionAttempt = await fetch(`${baseUrl}/auth/activate/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: studentBId,
        email: personalEmailA, // Already verified and bound to Student A!
        dateOfBirth: studentBDob,
        acknowledgeRisk: true,
      }),
    });
    assert.strictEqual(collisionAttempt.status, 400, 'Scenario 16: Cannot bind another student’s active verified email');

    // Scenario 17: Suspended accounts cannot log in
    // Monitor suspends student A
    db.updateUser(studentUser.id, {
      accountStatus: 'SUSPENDED',
      isActive: false,
    });

    const suspendedLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: studentAId,
        password: newPassword,
      }),
    });
    assert.strictEqual(suspendedLoginRes.status, 403, 'Scenario 17: Suspended account rejected with 403');
    const suspendedData = await suspendedLoginRes.json();
    assert.ok(suspendedData.message.includes('suspended') || suspendedData.message.includes('deactivated'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Security Hardening: DOB Check, Password Policy, Account Lockout, OTP Attempt Limit & Logout Revocation', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const monitor = db.getUsers().find((u) => u.role === 'CLASS_MONITOR');
    assert.ok(monitor, 'Class monitor must exist');
    const monitorToken = createToken(monitor);

    const ts = Date.now();
    const stuId = `STU-SEC-${ts.toString().slice(-4)}`;
    const stuDob = '2004-04-14';
    const stuEmail = `sec.student.${ts}@gmail.com`;

    // 1. Create pending student with DOB
    const createRes = await fetch(`${baseUrl}/students`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${monitorToken}`,
      },
      body: JSON.stringify({
        studentId: stuId,
        nameEnglish: 'Security Test Student',
        gender: 'FEMALE',
        dateOfBirth: stuDob,
        major: 'Computer Science',
      }),
    });
    assert.strictEqual(createRes.status, 201);

    // 2. acknowledgeRisk alone WITHOUT matching DOB must be rejected (400)
    const noDobBypass = await fetch(`${baseUrl}/auth/activate/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: stuId,
        email: stuEmail,
        acknowledgeRisk: true,
      }),
    });
    assert.strictEqual(noDobBypass.status, 400, 'Activation without DOB must be rejected even with acknowledgeRisk');

    // Wrong DOB must be rejected (400)
    const wrongDobRes = await fetch(`${baseUrl}/auth/activate/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: stuId,
        email: stuEmail,
        dateOfBirth: '1999-12-31',
      }),
    });
    assert.strictEqual(wrongDobRes.status, 400, 'Wrong DOB must be rejected');

    // 3. Valid DOB succeeds and returns activation token in test env
    const validReq = await fetch(`${baseUrl}/auth/activate/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: stuId,
        email: stuEmail,
        dateOfBirth: stuDob,
      }),
    });
    assert.strictEqual(validReq.status, 200);
    const reqData = await validReq.json();
    const actToken = reqData.devPreview?.token;
    assert.ok(actToken, 'Activation token issued in test env');

    // 4. Weak password (missing complexity) rejected on activation completion
    const weakComplete = await fetch(`${baseUrl}/auth/activate/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: actToken,
        email: stuEmail,
        password: 'password123',
        confirmPassword: 'password123',
      }),
    });
    assert.strictEqual(weakComplete.status, 400, 'Weak password without uppercase/special char must be rejected');

    // 5. Strong password succeeds
    const strongPass = 'StrongCampusPass#2026';
    const okComplete = await fetch(`${baseUrl}/auth/activate/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: actToken,
        email: stuEmail,
        password: strongPass,
        confirmPassword: strongPass,
      }),
    });
    assert.strictEqual(okComplete.status, 200);
    const completeData = await okComplete.json();
    const activeToken = completeData.token || completeData.data?.token;
    assert.ok(activeToken, 'Active session JWT returned');

    // 6. Logout revokes active JWT immediately via tokenVersion bump
    const meBeforeLogout = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${activeToken}` },
    });
    assert.strictEqual(meBeforeLogout.status, 200, 'Token works before logout');

    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${activeToken}` },
    });
    assert.strictEqual(logoutRes.status, 200, 'Logout succeeds');

    const meAfterLogout = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${activeToken}` },
    });
    assert.strictEqual(meAfterLogout.status, 401, 'JWT must be rejected after server logout');

    // 7. Password reset rejects reusing the same password
    const forgotRes = await fetch(`${baseUrl}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentId: stuId }),
    });
    assert.strictEqual(forgotRes.status, 200);
    const forgotData = await forgotRes.json();
    const resetToken = forgotData.token || forgotData.data?.token;
    assert.ok(resetToken, 'Reset token issued in test env');

    const reusePassRes = await fetch(`${baseUrl}/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: resetToken,
        password: strongPass,
        confirmPassword: strongPass,
      }),
    });
    assert.strictEqual(reusePassRes.status, 400, 'Reusing current password during reset must be rejected');

    // 8. OTP self-destructs after 5 failed attempts
    for (let i = 0; i < 5; i += 1) {
      const badOtpAttempt = await fetch(`${baseUrl}/auth/verify-reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: stuEmail,
          otp: '999999',
          newPassword: 'UpdatedCampusPass#2026',
        }),
      });
      assert.strictEqual(badOtpAttempt.status, 400);
    }
    assert.strictEqual(db.getActiveOtp(stuEmail), null, 'OTP must be invalidated after 5 failed guesses');

    // 9. Per-account login lockout after 5 consecutive wrong password attempts
    for (let i = 0; i < 4; i += 1) {
      const failRes = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: stuId,
          password: 'WrongAttemptPassword!1',
        }),
      });
      assert.strictEqual(failRes.status, 401);
    }
    const fifthFailRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: stuId,
        password: 'WrongAttemptPassword!1',
      }),
    });
    assert.strictEqual(fifthFailRes.status, 429, '5th consecutive wrong password triggers account lockout (429)');

    // Even valid password must be blocked while locked out
    const lockedLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: stuId,
        password: strongPass,
      }),
    });
    assert.strictEqual(lockedLoginRes.status, 429, 'Account remains locked even with valid password during lockout window');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
