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

test('Path A Security Rule: Public student registration must be disabled (returns 403 Forbidden)', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    const timestamp = Date.now();
    const payload = {
      nameEnglish: 'Unauthorized Register Attempt',
      studentId: `STU-NOREG-${timestamp.toString().slice(-4)}`,
      email: `test-${timestamp}@university.edu`,
      phone: `+855 12 ${timestamp.toString().slice(-6)}`,
      password: 'StrongPassword123!',
      confirmPassword: 'StrongPassword123!',
    };

    const res = await fetch(`http://127.0.0.1:${port}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    assert.strictEqual(res.status, 403, 'Public registration endpoint MUST return 403 Forbidden');
    assert.strictEqual(data.success, false);
    assert.ok(
      data.message.includes('Public student registration is disabled'),
      'Should explain that only Class Monitor can create accounts'
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Path A Student Account Creation & Activation Flow: Class Monitor invites, Student activates', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    const monitor = db.getUsers().find((u) => u.role === 'CLASS_MONITOR');
    assert.ok(monitor, 'Monitor must exist');
    const monitorToken = createToken(monitor);

    const timestamp = Date.now();
    const newStudentData = {
      studentId: `STU-INV-${timestamp.toString().slice(-4)}`,
      nameEnglish: 'Sokha Chea',
      nameKhmer: 'ជា សុខា',
      gender: 'MALE',
      email: `sokha-${timestamp}@university.edu`,
      phone: `+855 12 ${timestamp.toString().slice(-6)}`,
      department: 'Computer Science',
      major: 'Computer Science',
      year: 3,
      classGroup: 'CS-G1',
    };

    // 1. Class Monitor creates student
    const createRes = await fetch(`http://127.0.0.1:${port}/api/students`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${monitorToken}`,
      },
      body: JSON.stringify(newStudentData),
    });

    const createData = await createRes.json();
    assert.strictEqual(createRes.status, 201);
    assert.strictEqual(createData.success, true);
    assert.strictEqual(createData.student.role, 'STUDENT');
    assert.ok(
      createData.student.accountStatus === 'PENDING_ACTIVATION' ||
      createData.student.accountStatus === 'INVITED',
      'Should be PENDING_ACTIVATION'
    );
    assert.ok(createData.activationLink, 'Should return activation link in dev mode');

    // 2. Unactivated student attempts to login -> blocked
    const loginAttemptRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: newStudentData.email,
        password: 'AnyPassword123!',
      }),
    });
    const loginAttemptData = await loginAttemptRes.json();
    assert.strictEqual(loginAttemptRes.status, 403);
    assert.ok(
      loginAttemptData.message.includes('activated') ||
      loginAttemptData.message.includes('invitation')
    );

    // Extract raw token from activation link
    const urlObj = new URL(createData.activationLink);
    const rawToken = urlObj.searchParams.get('token');
    assert.ok(rawToken, 'Raw token should be in activation link');

    // 3. Verify invitation token
    const verifyRes = await fetch(`http://127.0.0.1:${port}/api/auth/invitation/verify?token=${rawToken}`);
    const verifyData = await verifyRes.json();
    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyData.success, true);
    assert.strictEqual(verifyData.student.email, newStudentData.email);

    // 4. Activate student account by setting password
    const activateRes = await fetch(`http://127.0.0.1:${port}/api/auth/invitation/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: rawToken,
        password: 'SokhaSecurePassword123!',
        confirmPassword: 'SokhaSecurePassword123!',
      }),
    });
    const activateData = await activateRes.json();
    assert.strictEqual(activateRes.status, 200);
    assert.strictEqual(activateData.success, true);
    const activatedUser = activateData.data?.user || activateData.user;
    assert.ok(activatedUser, 'User profile should be returned');
    assert.strictEqual(activatedUser.accountStatus, 'ACTIVE');
    assert.ok(activateData.data?.token || activateData.token, 'Should return JWT token upon activation');

    // 5. Reusing the token must fail (Single-use token)
    const reuseRes = await fetch(`http://127.0.0.1:${port}/api/auth/invitation/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: rawToken,
        password: 'AnotherPassword123!',
        confirmPassword: 'AnotherPassword123!',
      }),
    });
    assert.ok(
      reuseRes.status === 400 || reuseRes.status === 404,
      `Reusing an already consumed token must be rejected (got ${reuseRes.status})`
    );

    // 6. Student can now log in using Student ID and their new password
    const loginSuccessRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: newStudentData.studentId,
        password: 'SokhaSecurePassword123!',
      }),
    });
    const loginSuccessData = await loginSuccessRes.json();
    assert.strictEqual(loginSuccessRes.status, 200);
    assert.strictEqual(loginSuccessData.success, true);
    assert.strictEqual(loginSuccessData.data.user.email, newStudentData.email);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Auth: Login with valid email, phone number, or Student ID returns JWT token', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    // 1. Login with Email
    const emailRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'monitor@university.edu',
        password: 'Monitor123!',
      }),
    });
    const emailData = await emailRes.json();
    assert.strictEqual(emailRes.status, 200);
    assert.strictEqual(emailData.success, true);
    assert.ok(emailData.data.token, 'Should return JWT token');
    assert.strictEqual(emailData.data.user.role, 'CLASS_MONITOR');
    assert.strictEqual(emailData.data.user.passwordHash, undefined);

    // 2. Login with Phone Number
    const phoneRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: '+855 12 345 678',
        password: 'Monitor123!',
      }),
    });
    const phoneData = await phoneRes.json();
    assert.strictEqual(phoneRes.status, 200);
    assert.strictEqual(phoneData.success, true);
    assert.strictEqual(phoneData.data.user.email, 'monitor@university.edu');

    // 3. Login with Student ID (using seeded student)
    const activeStudent =
      db.getUsers().find((u) => u.email === 'dara.student@university.edu') ||
      db.getUsers().find((u) => u.role === 'STUDENT' && u.studentId && u.accountStatus !== 'INVITED');
    if (activeStudent) {
      const stuIdRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: activeStudent.studentId,
          password: 'Student123!',
        }),
      });
      const stuIdData = await stuIdRes.json();
      assert.strictEqual(stuIdRes.status, 200);
      assert.strictEqual(stuIdData.success, true);
      assert.strictEqual(stuIdData.data.user.id, activeStudent.id);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Security Rule: Anti-enumeration on Login (identical error for missing user vs bad password)', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    // Missing user
    const noUserRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'nonexistent-person-999@university.edu',
        password: 'Monitor123!',
      }),
    });
    const noUserData = await noUserRes.json();
    assert.strictEqual(noUserRes.status, 401);

    // Wrong password
    const wrongPassRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'monitor@university.edu',
        password: 'CompletelyWrongPassword123!',
      }),
    });
    const wrongPassData = await wrongPassRes.json();
    assert.strictEqual(wrongPassRes.status, 401);

    // Error messages MUST be identical to prevent user enumeration
    assert.strictEqual(
      noUserData.message,
      wrongPassData.message,
      'Error message must be identical for unknown accounts and wrong passwords'
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Password Reset & Gmail OTP: Anti-enumeration, verification, and token invalidation', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;

  try {
    // 1. Anti-enumeration: requesting OTP for non-existent email gives same success-like response
    const noEmailRes = await fetch(`http://127.0.0.1:${port}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ghost-student-404@university.edu' }),
    });
    const noEmailData = await noEmailRes.json();
    assert.strictEqual(noEmailRes.status, 200);
    assert.strictEqual(noEmailData.success, true);

    // 2. Create isolated student for password reset test
    const timestamp = Date.now();
    const testEmail = `pwd-reset-${timestamp}@university.edu`;
    const initialHash = '$2b$10$wT282W2W5L4vXQzK0b6t3e8u6Q5h1rYgJb5b7b9b1b3b5b7b9b1b3'; // sample bcrypt hash
    db.addUser({
      id: `usr-reset-${timestamp}`,
      nameEnglish: 'OTP Tester',
      email: testEmail,
      phone: `+855 ${Math.floor(10000000 + Math.random() * 90000000)}`,
      passwordHash: initialHash,
      role: 'STUDENT',
      accountStatus: 'ACTIVE',
      isActive: true,
      emailVerified: true,
    });

    // Request reset OTP
    const otpRes = await fetch(`http://127.0.0.1:${port}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: testEmail }),
    });
    const otpData = await otpRes.json();
    assert.strictEqual(otpRes.status, 200);
    const demoOtp = otpData.data?.demoOtp || otpData.demoOtp;
    assert.ok(demoOtp, 'Demo OTP should be returned in development/test environment');

    // 3. Attempt reset with wrong OTP fails
    const badOtpRes = await fetch(`http://127.0.0.1:${port}/api/auth/verify-reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        otp: '000000',
        newPassword: 'BrandNewPassword123!',
      }),
    });
    assert.strictEqual(badOtpRes.status, 400);

    // 4. Reset with valid OTP succeeds
    const resetRes = await fetch(`http://127.0.0.1:${port}/api/auth/verify-reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: testEmail,
        otp: demoOtp,
        newPassword: 'BrandNewPassword123!',
      }),
    });
    const resetData = await resetRes.json();
    assert.strictEqual(resetRes.status, 200);
    assert.strictEqual(resetData.success, true);

    // 5. Login with new password works
    const newLoginRes = await fetch(`http://127.0.0.1:${port}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testEmail,
        password: 'BrandNewPassword123!',
      }),
    });
    assert.strictEqual(newLoginRes.status, 200);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Self-Service Student Activation & Monitor Password Reset Flow', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    const monitor = db.getUsers().find((u) => u.role === 'CLASS_MONITOR');
    const monitorToken = createToken(monitor);

    const ts = Date.now();
    const testStudentId = `STU-ACT-${ts.toString().slice(-4)}`;
    const testDob = '2004-08-16';

    // 1. Class Monitor creates student without email or phone (strictly ID, Name, Gender, DOB)
    const createRes = await fetch(`${baseUrl}/students`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${monitorToken}`,
      },
      body: JSON.stringify({
        studentId: testStudentId,
        nameEnglish: 'Kosal Heng',
        nameKhmer: 'ហេង កុសល',
        gender: 'MALE',
        dateOfBirth: testDob,
        major: 'Computer Science',
      }),
    });
    const createData = await createRes.json();
    assert.strictEqual(createRes.status, 201);
    assert.strictEqual(createData.student.accountStatus, 'PENDING_ACTIVATION');
    assert.strictEqual(createData.student.dateOfBirth, testDob);

    // 2. Student cannot login prior to activation
    const prematureLogin = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testStudentId,
        password: 'AnyPassword123!',
      }),
    });
    assert.strictEqual(prematureLogin.status, 403);

    // 3. Step 1: Verification with wrong DOB returns generic anti-enumeration error
    const wrongDobRes = await fetch(`${baseUrl}/auth/activation/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: testStudentId,
        dateOfBirth: '1999-01-01',
      }),
    });
    assert.strictEqual(wrongDobRes.status, 400);
    const wrongDobData = await wrongDobRes.json();
    assert.ok(wrongDobData.message.includes('Invalid Student ID or Date of Birth'));

    // 4. Verification with valid DOB succeeds and returns 10-minute token
    const validVerifyRes = await fetch(`${baseUrl}/auth/activation/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: testStudentId,
        dateOfBirth: testDob,
      }),
    });
    assert.strictEqual(validVerifyRes.status, 200);
    const verifyData = await validVerifyRes.json();
    assert.ok(verifyData.activationToken, 'Activation token must be provided');
    assert.strictEqual(verifyData.student.studentId, testStudentId);

    // 5. Step 2: Password < 12 characters must be rejected
    const weakPassRes = await fetch(`${baseUrl}/auth/activation/create-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        activationToken: verifyData.activationToken,
        password: 'Short12!',
        confirmPassword: 'Short12!',
      }),
    });
    assert.strictEqual(weakPassRes.status, 400);

    // 6. Step 2: Valid >= 12 character password succeeds
    const strongPassword = 'MySecretPassphrase2026!';
    const setPassRes = await fetch(`${baseUrl}/auth/activation/create-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        activationToken: verifyData.activationToken,
        password: strongPassword,
        confirmPassword: strongPassword,
      }),
    });
    assert.strictEqual(setPassRes.status, 200);
    const setPassData = await setPassRes.json();
    assert.strictEqual(setPassData.user.accountStatus, 'ACTIVE');

    // 7. Token reuse rejected
    const reuseRes = await fetch(`${baseUrl}/auth/activation/create-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        activationToken: verifyData.activationToken,
        password: strongPassword,
        confirmPassword: strongPassword,
      }),
    });
    assert.ok(reuseRes.status === 400 || reuseRes.status === 404);

    // 8. Re-verifying an already active account returns 400
    const reVerifyRes = await fetch(`${baseUrl}/auth/activation/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: testStudentId,
        dateOfBirth: testDob,
      }),
    });
    assert.strictEqual(reVerifyRes.status, 400);
    const reVerifyData = await reVerifyRes.json();
    assert.ok(reVerifyData.message.includes('already active'));

    // 9. Login with Student ID + personal password works
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testStudentId,
        password: strongPassword,
      }),
    });
    assert.strictEqual(loginRes.status, 200);
    const loginData = await loginRes.json();
    assert.strictEqual(loginData.mustChangePassword, false);

    // 10. Class Monitor Temporary Password Reset
    const resetRes = await fetch(`${baseUrl}/students/${createData.student.id}/reset-temporary-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${monitorToken}`,
      },
    });
    assert.strictEqual(resetRes.status, 200);
    const resetData = await resetRes.json();
    assert.ok(resetData.temporaryPassword, 'Must provide temporary password');
    assert.ok(resetData.temporaryPassword.length >= 12, 'Temporary password must be >= 12 chars');

    // 11. Student logs in with temporary password -> flagged mustChangePassword: true
    const tempLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testStudentId,
        password: resetData.temporaryPassword,
      }),
    });
    assert.strictEqual(tempLoginRes.status, 200);
    const tempLoginData = await tempLoginRes.json();
    assert.strictEqual(tempLoginData.mustChangePassword, true);
    const studentTempToken = tempLoginData.token;

    // 12. Student completes mandatory password change
    const nextPassword = 'NextStrongPassphrase2026!';
    const changeRes = await fetch(`${baseUrl}/auth/complete-password-change`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentTempToken}`,
      },
      body: JSON.stringify({
        currentPassword: resetData.temporaryPassword,
        newPassword: nextPassword,
        confirmPassword: nextPassword,
      }),
    });
    assert.strictEqual(changeRes.status, 200);

    // 13. Student logs in with new password -> mustChangePassword is false
    const finalLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: testStudentId,
        password: nextPassword,
      }),
    });
    assert.strictEqual(finalLoginRes.status, 200);
    const finalLoginData = await finalLoginRes.json();
    assert.strictEqual(finalLoginData.mustChangePassword, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
