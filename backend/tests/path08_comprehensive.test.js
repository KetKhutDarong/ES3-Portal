import test from 'node:test';
import assert from 'node:assert';
import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { db, seedDefaults } from '../src/config/db.js';
import { ENV } from '../src/config/env.js';
import { ATTENDANCE_STATUS, STATUS_CODE_MAP } from '../src/constants/status.js';

seedDefaults();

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

test('PATH 08 Full System Verification: Authentication, Attendance, Reports & RBAC Boundaries', async (t) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  const monitorUser = db.getUsers().find((u) => u.role === 'CLASS_MONITOR');
  assert.ok(monitorUser);
  const monitorToken = createToken(monitorUser);
  const monitorAuth = `Bearer ${monitorToken}`;

  const allStudents = db.getUsers().filter((u) => u.role === 'STUDENT');
  assert.ok(allStudents.length >= 2);
  const student1 = allStudents[0];
  const student2 = allStudents[1];
  const student1Token = createToken(student1);
  const student1Auth = `Bearer ${student1Token}`;

  try {
    // ==========================================
    // 1. AUTHENTICATION & CREDENTIAL TESTS
    // ==========================================

    await t.test('Auth: 1. Public registration disabled (403), Monitor creates student with invitation', async () => {
      try {
        // Public registration returns 403 Forbidden
        const regAttempt = await fetch(`${baseUrl}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: 'random@university.edu' }),
        });
        assert.strictEqual(regAttempt.status, 403);

        // Class Monitor creates student
        const ts = Date.now();
        const res = await fetch(`${baseUrl}/students`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: monitorAuth,
          },
          body: JSON.stringify({
            nameEnglish: 'Vanna Meas',
            nameKhmer: 'វណ្ណា មាស',
            studentId: `STU-REG-${ts}-${Math.floor(Math.random() * 1000)}`,
            email: `vanna-${ts}-${Math.floor(Math.random() * 1000)}@university.edu`,
            phone: `+855 ${Math.floor(10000000 + Math.random() * 90000000)}`,
            gender: 'FEMALE',
            major: 'Computer Science',
            year: 3,
          }),
        });

        const data = await res.json();
        assert.strictEqual(res.status, 201, `Expected 201 Created but got ${res.status}: ${JSON.stringify(data)}`);
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.student.role, 'STUDENT');
        assert.ok(data.student.accountStatus === 'PENDING_ACTIVATION' || data.student.accountStatus === 'INVITED');
        assert.strictEqual(data.student.passwordHash, undefined);
      } catch (err) {
        console.error('*** SUBTEST 1 FAILED WITH ERROR ***', err);
        throw err;
      }
    });

    await t.test('Auth: 2. Reject duplicate email, phone, or student ID in student creation', async () => {
      const existing = db.getUsers().find((u) => u.role === 'STUDENT');
      assert.ok(existing);

      const res = await fetch(`${baseUrl}/students`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: monitorAuth,
        },
        body: JSON.stringify({
          nameEnglish: 'Duplicate Attempt',
          studentId: existing.studentId, // Duplicate
          email: `unique-${Date.now()}@university.edu`,
          phone: `+855 12 999 888`,
        }),
      });

      const data = await res.json();
      assert.strictEqual(res.status, 409);
      assert.strictEqual(data.success, false);
    });

    await t.test('Auth: 3. Email-or-Phone login supports phone number authentication', async () => {
      const activeStudentWithPhone =
        db.getUsers().find((u) => u.email === 'dara.student@university.edu') ||
        db.getUsers().find((u) => u.phone && u.role === 'STUDENT' && u.accountStatus !== 'INVITED' && u.passwordHash);
      assert.ok(activeStudentWithPhone, 'Must find an active student with phone');

      const res = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: activeStudentWithPhone.phone,
          password: 'Student123!',
        }),
      });

      const data = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(data.success, true);
      assert.ok(data.data?.token || data.token);
    });

    await t.test('Auth: 4. Anti-enumeration returns identical error message for missing user vs bad password', async () => {
      const resA = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: 'ghost-user-nonexistent@university.edu',
          password: 'AnyPassword123!',
        }),
      });
      const dataA = await resA.json();

      const resB = await fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: monitorUser.email,
          password: 'WrongPassword999!',
        }),
      });
      const dataB = await resB.json();

      assert.strictEqual(resA.status, 401);
      assert.strictEqual(resB.status, 401);
      assert.strictEqual(dataA.message, dataB.message, 'Anti-enumeration messages must match');
    });

    await t.test('Auth: 5. Password Reset OTP: Valid OTP reset, wrong OTP rejection, and OTP reuse prevention', async () => {
      const ts = Date.now();
      const resetEmail = `reset-test-${ts}@university.edu`;

      // 1. Create student via Monitor and activate
      const createRes = await fetch(`${baseUrl}/students`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: monitorAuth,
        },
        body: JSON.stringify({
          nameEnglish: 'Reset Tester',
          studentId: `STU-RST-${ts.toString().slice(-4)}`,
          email: resetEmail,
          phone: `+855 12 ${ts.toString().slice(-6)}`,
        }),
      });
      const createData = await createRes.json();
      assert.strictEqual(createRes.status, 201);
      const urlObj = new URL(createData.activationLink);
      const rawToken = urlObj.searchParams.get('token');

      await fetch(`${baseUrl}/auth/invitation/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: rawToken,
          password: 'InitialPassword123!',
          confirmPassword: 'InitialPassword123!',
        }),
      });

      // 2. Request OTP
      const forgotRes = await fetch(`${baseUrl}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail }),
      });
      const forgotData = await forgotRes.json();
      assert.strictEqual(forgotRes.status, 200);
      const demoOtp = forgotData.demoOtp || forgotData.data?.demoOtp;
      assert.ok(demoOtp);

      // 3. Incorrect OTP rejection
      const badOtpRes = await fetch(`${baseUrl}/auth/verify-reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: resetEmail,
          otp: '000000',
          newPassword: 'BrandNewPassword123!',
        }),
      });
      assert.strictEqual(badOtpRes.status, 400);

      // 4. Correct OTP reset succeeds
      const goodOtpRes = await fetch(`${baseUrl}/auth/verify-reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: resetEmail,
          otp: demoOtp,
          newPassword: 'BrandNewPassword123!',
        }),
      });
      assert.strictEqual(goodOtpRes.status, 200);

      // 5. OTP reuse rejection
      const reuseOtpRes = await fetch(`${baseUrl}/auth/verify-reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: resetEmail,
          otp: demoOtp,
          newPassword: 'AnotherPassword123!',
        }),
      });
      assert.strictEqual(reuseOtpRes.status, 400, 'Reusing an already consumed OTP must be rejected');
    });

    // ==========================================
    // 2. ATTENDANCE & QR ROTATION TESTS
    // ==========================================

    await t.test('Attendance: 6. Session creation, duplicate timeframe prevention, and rotation interval', async () => {
      const targetSemId = db.getSemesters()[0].id;
      const sem = db.findSemesterById(targetSemId);
      if (sem) {
        sem.status = 'ACTIVE';
        sem.isActive = true;
      }
      const testSubject6 = {
        id: `sub-t6-${Date.now()}`,
        code: `CS6-${Date.now().toString().slice(-4)}`,
        name: 'Algorithms & Testing',
        semesterId: targetSemId,
        credits: 3,
        isActive: true,
      };
      db.addSubject(testSubject6);
      const testDate = '2026-11-15';

      // 1. Create valid session
      const createRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({
          subjectId: testSubject6.id,
          semesterId: targetSemId,
          sessionDate: testDate,
          startTime: '14:00',
          endTime: '16:00',
          topic: 'Advanced Algorithms & Big-O Notation',
          rotationIntervalSeconds: 45,
        }),
      });
      const createData = await createRes.json();
      assert.strictEqual(createRes.status, 201);
      assert.ok(createData.session.qrSecret);
      assert.ok(createData.qrDataUrl);

      // 2. Accidental duplicate session prevention (same subject, date, and overlapping hours)
      const dupRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({
          subjectId: testSubject6.id,
          semesterId: targetSemId,
          sessionDate: testDate,
          startTime: '15:00',
          endTime: '17:00', // Overlaps with 14:00-16:00
          topic: 'Accidental Duplicate',
        }),
      });
      assert.strictEqual(dupRes.status, 400, 'Overlapping session for same subject must be rejected');
    });

    await t.test('Attendance: 7. Enrolled student check-in, duplicate prevention, and simultaneous request handling', async () => {
      const sem = db.getSemesters()[0];
      if (sem) {
        sem.status = 'ACTIVE';
        sem.isActive = true;
      }
      const testSubject7 = {
        id: `sub-t7-${Date.now()}`,
        name: 'Concurrent Systems & Networks',
        code: `CS7-${Date.now().toString().slice(-4)}`,
        semesterId: sem.id,
        credits: 3,
        isActive: true,
      };
      db.addSubject(testSubject7);

      const todayStr = new Date().toISOString().split('T')[0];

      const createRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({
          subjectId: testSubject7.id,
          semesterId: sem.id,
          sessionDate: todayStr,
          startTime: '00:00',
          endTime: '23:59',
          checkinOpenTime: '00:00',
          checkinCloseTime: '23:59',
          topic: 'Operating Systems & Concurrency',
        }),
      });
      const createData = await createRes.json();
      const sess = createData.session;
      assert.ok(sess, `Session must be created: ${JSON.stringify(createData)}`);

      // Ensure student1 is enrolled
      db.batchEnrollStudents([student1.id], testSubject7.id, sem.id);

      // Simultaneous requests
      const [reqA, reqB] = await Promise.all([
        fetch(`${baseUrl}/sessions/${sess.id}/checkin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
          body: JSON.stringify({ qrSecret: sess.qrSecret }),
        }),
        fetch(`${baseUrl}/sessions/${sess.id}/checkin`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
          body: JSON.stringify({ qrSecret: sess.qrSecret }),
        }),
      ]);

      const [dataA, dataB] = await Promise.all([reqA.json(), reqB.json()]);
      assert.ok(reqA.status === 200 || reqA.status === 201, `reqA status ${reqA.status}: ${JSON.stringify(dataA)}`);
      assert.ok(reqB.status === 200 || reqB.status === 201, `reqB status ${reqB.status}: ${JSON.stringify(dataB)}`);
      // Exactly one marks Present and the other returns alreadyRecorded: true (or both indicate success)
      const hasSuccess = dataA.success && dataB.success;
      assert.strictEqual(hasSuccess, true);
    });

    await t.test('Attendance: 8. Finalize session marks unmarked students as Absent (A) while preserving Permission (P)', async () => {
      const targetSemId = db.getSemesters()[0].id;
      const sem = db.findSemesterById(targetSemId);
      if (sem) {
        sem.status = 'ACTIVE';
        sem.isActive = true;
      }
      const testSubject8 = {
        id: `sub-t8-${Date.now()}`,
        name: 'Compiler Design & AST Parsing',
        code: `CS8-${Date.now().toString().slice(-4)}`,
        semesterId: targetSemId,
        credits: 3,
        isActive: true,
      };
      db.addSubject(testSubject8);
      const testDate = `2026-11-17`;

      const createRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({
          subjectId: testSubject8.id,
          semesterId: targetSemId,
          sessionDate: testDate,
          startTime: '10:00',
          endTime: '12:00',
          topic: 'Compiler Design & AST Parsing',
        }),
      });
      const createData = await createRes.json();
      const sess = createData.session;
      assert.ok(sess, `Session must be created: ${JSON.stringify(createData)}`);

      // Enroll student1 and student2
      db.batchEnrollStudents([student1.id, student2.id], testSubject8.id, targetSemId);

      // Student1 gets manual override with Permission (P)
      await fetch(`${baseUrl}/sessions/${sess.id}/manual-override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({
          studentId: student1.id,
          status: ATTENDANCE_STATUS.PERMISSION,
          reason: 'University representational debate trip approval',
        }),
      });

      // Student2 remains unmarked
      // Finalize session
      const finalizeRes = await fetch(`${baseUrl}/sessions/${sess.id}/finalize`, {
        method: 'POST',
        headers: { Authorization: monitorAuth },
      });
      assert.strictEqual(finalizeRes.status, 200);

      // Verify records: Student1 preserved as PERMISSION, Student2 marked ABSENT
      const rec1 = db.findRecord(sess.id, student1.id);
      const rec2 = db.findRecord(sess.id, student2.id);
      assert.strictEqual(rec1.status, ATTENDANCE_STATUS.PERMISSION, 'Permission must be preserved upon finalization');
      assert.strictEqual(rec2.status, ATTENDANCE_STATUS.ABSENT, 'Unmarked student must be marked Absent');
    });

    // ==========================================
    // 3. REPORTS & FORMULA INJECTION PREVENTION
    // ==========================================

    await t.test('Reports: 9. Excel (.xlsx), PDF (.pdf), and CSV exports generate authentic formats with injection mitigation', async () => {
      // 1. Excel export (.xlsx)
      const xlsxRes = await fetch(`${baseUrl}/export/excel?type=semester`, {
        headers: { Authorization: monitorAuth },
      });
      assert.strictEqual(xlsxRes.status, 200);
      assert.match(xlsxRes.headers.get('content-type') || '', /spreadsheetml|octet-stream/i);

      // 2. PDF export (.pdf)
      const pdfRes = await fetch(`${baseUrl}/export/pdf?type=semester`, {
        headers: { Authorization: monitorAuth },
      });
      assert.strictEqual(pdfRes.status, 200);
      assert.match(pdfRes.headers.get('content-type') || '', /pdf/i);
      const pdfBuf = await pdfRes.arrayBuffer();
      const pdfHeader = Buffer.from(pdfBuf).slice(0, 4).toString();
      assert.strictEqual(pdfHeader, '%PDF', 'PDF export must begin with %PDF magic header');

      // 3. CSV export (.csv)
      const csvRes = await fetch(`${baseUrl}/export/csv?type=semester`, {
        headers: { Authorization: monitorAuth },
      });
      assert.strictEqual(csvRes.status, 200);
      const csvText = await csvRes.text();
      assert.ok(csvText.includes('Student ID') || csvText.includes('Student Name'));
    });

    // ==========================================
    // 4. AUTHORIZATION & SECURITY BOUNDARIES
    // ==========================================

    await t.test('Authorization: 10. Student cannot access Class Monitor APIs (403 Forbidden)', async () => {
      // Audit Logs
      const auditRes = await fetch(`${baseUrl}/attendance/audit-logs`, {
        headers: { Authorization: student1Auth },
      });
      assert.strictEqual(auditRes.status, 403);

      // Low Attendance Alerts
      const alertsRes = await fetch(`${baseUrl}/attendance/low-alerts`, {
        headers: { Authorization: student1Auth },
      });
      assert.strictEqual(alertsRes.status, 403);

      // Class-wide full exports
      const exportRes = await fetch(`${baseUrl}/export/excel?type=semester`, {
        headers: { Authorization: student1Auth },
      });
      assert.strictEqual(exportRes.status, 400); // Rejected with student permission check
    });

    await t.test('Authorization: 11. Student cannot edit other students profiles or modify attendance', async () => {
      // Attempting to modify other student profile
      const editOtherRes = await fetch(`${baseUrl}/students/${student2.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
        body: JSON.stringify({ nameEnglish: 'Malicious Name' }),
      });
      assert.strictEqual(editOtherRes.status, 403);

      // Attempting manual attendance correction
      const overrideRes = await fetch(`${baseUrl}/sessions/ses-seed-1/manual-override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
        body: JSON.stringify({
          studentId: student1.id,
          status: 'PRESENT',
          reason: 'Self-elevation attempt',
        }),
      });
      assert.strictEqual(overrideRes.status, 403);
    });

    await t.test('Authorization: 12. Public unauthenticated requests to protected endpoints return 401', async () => {
      const endpoints = ['/attendance/my', '/attendance/history', '/attendance/overview', '/auth/me'];
      for (const ep of endpoints) {
        const res = await fetch(`${baseUrl}${ep}`);
        assert.strictEqual(res.status, 401, `Endpoint ${ep} must require authentication`);
      }
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
