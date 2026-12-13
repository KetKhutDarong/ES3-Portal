import test from 'node:test';
import assert from 'node:assert';
import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { db, seedDefaults } from '../src/config/db.js';
import { ENV } from '../src/config/env.js';
import { ATTENDANCE_STATUS, STATUS_CODE_MAP } from '../src/constants/status.js';

seedDefaults();

function createAuthHeader(user) {
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      studentId: user.studentId,
      tokenVersion: user.tokenVersion || 1,
    },
    ENV.JWT_SECRET,
    { expiresIn: '1d' }
  );
  return `Bearer ${token}`;
}

test('PATH 03 Attendance Engine - Complete Lifecycle & Security Verification', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Prepare test users
    const monitorUser = db.getUsers().find((u) => u.role === 'CLASS_MONITOR');
    assert.ok(monitorUser, 'Monitor user must exist');
    monitorUser.isActive = true;
    const monitorAuth = createAuthHeader(monitorUser);

    const student1 = db.getUsers().find((u) => u.role === 'STUDENT');
    assert.ok(student1, 'Student user must exist');
    student1.isActive = true;
    const student1Auth = createAuthHeader(student1);

    const unenrolledStudent = {
      id: `usr-unenrolled-${Date.now()}`,
      name: 'Unenrolled Student',
      email: `unenrolled-${Date.now()}@university.edu`,
      studentId: `UNR-${Date.now().toString().slice(-4)}`,
      phone: `+855 12 ${Date.now().toString().slice(-6)}`,
      role: 'STUDENT',
      accountStatus: 'ACTIVE',
      isActive: true,
    };
    db.addUser(unenrolledStudent);
    const unenrolledAuth = createAuthHeader(unenrolledStudent);

    // 2. Setup test subject & semester
    const testSemId = `sem-test-${Date.now()}`;
    db.addSemester({
      id: testSemId,
      name: 'Test Academic Semester 2026',
      academicYear: '2025-2026',
      startDate: '2026-01-01',
      endDate: '2026-06-30',
      status: 'ACTIVE',
      isActive: true,
    });

    const testSubId = `sub-test-${Date.now()}`;
    db.addSubject({
      id: testSubId,
      code: `TEST${Date.now().toString().slice(-3)}`,
      name: 'Test Systems Engineering',
      lecturer: 'Prof. Test',
      semesterId: testSemId,
      isActive: true,
    });

    // Enroll student1 in test course
    db.batchEnrollStudents([student1.id], testSubId, testSemId);

    const today = new Date().toISOString().split('T')[0];
    const createRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({
        subjectId: testSubId,
        semesterId: testSemId,
        sessionDate: today,
        startTime: '00:00',
        endTime: '23:59',
        checkinOpenTime: '00:00',
        checkinCloseTime: '23:59',
        topic: 'Test Lecture: QR Rotation',
        rotationIntervalSeconds: 45,
      }),
    });

    const createData = await createRes.json();
    assert.strictEqual(createRes.status, 201, 'Should create session with 201');
    assert.strictEqual(createData.success, true);
    assert.ok(createData.session.id);
    assert.ok(createData.session.qrSecret);
    assert.ok(createData.qrDataUrl);
    const activeSession = createData.session;

    // Step 2: Enrolled student check-in with valid rotating secret
    const checkinRes = await fetch(`${baseUrl}/sessions/${activeSession.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({
        qrSecret: activeSession.qrSecret,
      }),
    });

    const checkinData = await checkinRes.json();
    assert.strictEqual(checkinRes.status, 201, 'Valid checkin returns 201');
    assert.strictEqual(checkinData.success, true);
    assert.strictEqual(checkinData.record.status, ATTENDANCE_STATUS.PRESENT);
    assert.strictEqual(STATUS_CODE_MAP[checkinData.record.status], 'Pr');
    assert.strictEqual(checkinData.record.method, 'QR_SCAN');

    // Step 3: Duplicate check-in is idempotent
    const duplicateRes = await fetch(`${baseUrl}/sessions/${activeSession.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({
        qrSecret: activeSession.qrSecret,
      }),
    });

    const duplicateData = await duplicateRes.json();
    assert.strictEqual(duplicateRes.status, 200, 'Duplicate check-in returns 200');
    assert.strictEqual(duplicateData.alreadyRecorded, true);

    // Step 4: Unenrolled student check-in rejected with 403 Forbidden
    const unenrolledRes = await fetch(`${baseUrl}/sessions/${activeSession.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: unenrolledAuth,
      },
      body: JSON.stringify({
        qrSecret: activeSession.qrSecret,
      }),
    });

    const unenrolledData = await unenrolledRes.json();
    assert.strictEqual(unenrolledRes.status, 403, 'Unenrolled student rejected with 403');
    assert.strictEqual(unenrolledData.success, false);
    assert.match(unenrolledData.message, /not enrolled/i);

    // Step 5: Invalid QR secret rejected with 400 Bad Request
    const invalidQrRes = await fetch(`${baseUrl}/sessions/${activeSession.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({
        qrSecret: 'invalid-or-expired-secret-token',
      }),
    });

    const invalidQrData = await invalidQrRes.json();
    assert.strictEqual(invalidQrRes.status, 400, 'Invalid token returns 400');
    assert.strictEqual(invalidQrData.success, false);

    // Step 6: Monitored Manual Status Override with Reason
    const student2 = db.getUsers().filter((u) => u.role === 'STUDENT')[1];
    if (student2) {
      db.batchEnrollStudents([student2.id], testSubId, testSemId);

      const overrideRes = await fetch(`${baseUrl}/sessions/${activeSession.id}/manual-override`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: monitorAuth,
        },
        body: JSON.stringify({
          studentId: student2.id,
          status: ATTENDANCE_STATUS.PERMISSION,
          reason: 'University varsity debate competition travel approval',
        }),
      });

      const overrideData = await overrideRes.json();
      assert.strictEqual(overrideRes.status, 200, 'Manual override returns 200');
      assert.strictEqual(overrideData.success, true);
      assert.strictEqual(overrideData.record.status, ATTENDANCE_STATUS.PERMISSION);
      assert.ok(overrideData.auditLog);
      assert.strictEqual(overrideData.auditLog.newStatus, ATTENDANCE_STATUS.PERMISSION);
    }

    // Step 7: Finalize Session assigns Absent (A) to unmarked while preserving Present and Permission
    const student3 = {
      id: `usr-absent-${Date.now()}`,
      name: 'Absent Student',
      email: `absent-${Date.now()}@university.edu`,
      studentId: `ABS-${Date.now().toString().slice(-4)}`,
      phone: `+855 12 ${Date.now().toString().slice(-6)}`,
      role: 'STUDENT',
      isActive: true,
    };
    db.addUser(student3);
    db.batchEnrollStudents([student3.id], testSubId, testSemId);

    const finalizeRes = await fetch(`${baseUrl}/sessions/${activeSession.id}/finalize`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
    });

    const finalizeData = await finalizeRes.json();
    assert.strictEqual(finalizeRes.status, 200, 'Finalize session returns 200');
    assert.strictEqual(finalizeData.session.status, 'CLOSED');

    const rec3 = db.findRecord(activeSession.id, student3.id);
    assert.ok(rec3, 'Unmarked student must receive record upon finalization');
    assert.strictEqual(rec3.status, ATTENDANCE_STATUS.ABSENT, 'Unmarked student assigned Absent (A)');

    const rec1 = db.findRecord(activeSession.id, student1.id);
    assert.strictEqual(rec1.status, ATTENDANCE_STATUS.PRESENT, 'Present student preserved');

    // Step 8: Closed session rejects check-in
    const closedCheckinRes = await fetch(`${baseUrl}/sessions/${activeSession.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({
        qrSecret: activeSession.qrSecret,
      }),
    });

    const closedCheckinData = await closedCheckinRes.json();
    assert.strictEqual(closedCheckinRes.status, 400, 'Closed session rejects check-in with 400');
    assert.match(closedCheckinData.message, /closed/i);

    // Step 9: Subject with historical attendance records cannot be deleted
    const deleteSubjectRes = await fetch(`${baseUrl}/subjects/${testSubId}`, {
      method: 'DELETE',
      headers: {
        Authorization: monitorAuth,
      },
    });

    const deleteSubjectData = await deleteSubjectRes.json();
    assert.strictEqual(deleteSubjectRes.status, 400, 'Deleting subject with records returns 400');
    assert.strictEqual(deleteSubjectData.success, false);
    assert.match(deleteSubjectData.message, /cannot delete subject with/i);

  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
