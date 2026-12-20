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

    // Step 10: ACTIVE session accepts QR scan even outside checkinCloseTime, supports 2-min rotation grace & SECRET_CODE
    const testSubId2 = `sub-test2-${Date.now()}`;
    db.addSubject({
      id: testSubId2,
      code: `TST2${Date.now().toString().slice(-3)}`,
      name: 'Past Window Course',
      lecturer: 'Prof. Test',
      semesterId: testSemId,
      isActive: true,
    });
    const student4 = {
      id: `usr-active-code-${Date.now()}`,
      name: 'Active Code Student',
      email: `activecode-${Date.now()}@university.edu`,
      studentId: `ACT-${Date.now().toString().slice(-4)}`,
      phone: `+855 12 ${Date.now().toString().slice(-6)}`,
      role: 'STUDENT',
      accountStatus: 'ACTIVE',
      isActive: true,
    };
    db.addUser(student4);
    db.batchEnrollStudents([student1.id, student4.id], testSubId2, testSemId);

    const pastWindowRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: today,
        startTime: '07:00',
        endTime: '08:00',
        checkinOpenTime: '07:00',
        checkinCloseTime: '08:00',
        topic: 'Past Window Active Session',
        rotationIntervalSeconds: 45,
      }),
    });
    const pastWindowData = await pastWindowRes.json();
    assert.strictEqual(pastWindowRes.status, 201, `Create past-window session failed: ${JSON.stringify(pastWindowData)}`);
    const sess2 = pastWindowData.session;
    const oldQrSecret = sess2.qrSecret;

    // Rotate QR immediately; student1 using oldQrSecret within 2-min grace still succeeds
    const rotateRes = await fetch(`${baseUrl}/sessions/${sess2.id}/refresh-qr`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({ rotationSeconds: 45 }),
    });
    const rotateData = await rotateRes.json();
    assert.strictEqual(rotateRes.status, 200);

    const graceCheckinRes = await fetch(`${baseUrl}/sessions/${sess2.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({
        qrSecret: oldQrSecret,
        source: 'QR_SCAN',
      }),
    });
    const graceCheckinData = await graceCheckinRes.json();
    assert.strictEqual(
      graceCheckinRes.status,
      201,
      `Active session check-in should succeed despite past checkinCloseTime & recent rotation: ${JSON.stringify(graceCheckinData)}`
    );

    // Student4 using SECRET_CODE without passing latest qrSecret also succeeds
    const stu4Auth = createAuthHeader(student4);
    const codeOnlyRes = await fetch(`${baseUrl}/sessions/${sess2.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: stu4Auth,
      },
      body: JSON.stringify({
        qrSecret: oldQrSecret,
        secretCode: rotateData.secretCode,
        source: 'SECRET_CODE',
      }),
    });
    const codeOnlyData = await codeOnlyRes.json();
    assert.strictEqual(
      codeOnlyRes.status,
      201,
      `SECRET_CODE check-in should succeed: ${JSON.stringify(codeOnlyData)}`
    );

    // 11. Dual-Period P1 & P2 creation + 1-scan auto-marks both Present + P2 remains independently overridable
    console.log('Step 11: Testing dual-period P1 + P2 linked sessions and 1-scan auto-sync...');
    const dualRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: '2026-12-20',
        startTime: '17:30',
        endTime: '20:30',
        topic: 'Dual Period Integration Lecture',
        createBothPeriods: true,
        autoSyncLinkedSessions: true,
      }),
    });
    const dualData = await dualRes.json();
    assert.strictEqual(dualRes.status, 201, `Dual session creation should succeed: ${JSON.stringify(dualData)}`);
    assert.ok(Array.isArray(dualData.sessions) && dualData.sessions.length === 2, 'Should create 2 linked sessions (P1 & P2)');
    const p1Session = dualData.sessions[0];
    const p2Session = dualData.sessions[1];
    assert.strictEqual(p1Session.lectureNumber, 'P1');
    assert.strictEqual(p2Session.lectureNumber, 'P2');
    assert.strictEqual(p1Session.autoSyncLinkedSessions, true);
    assert.ok(p1Session.linkedSessionIds.includes(p2Session.id));

    // Student1 scans ONLY P1 QR -> both P1 and P2 become PRESENT (Pr)
    const dualScanRes = await fetch(`${baseUrl}/sessions/${p1Session.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({
        qrSecret: p1Session.qrSecret,
        source: 'QR_SCAN',
      }),
    });
    const dualScanData = await dualScanRes.json();
    assert.strictEqual(dualScanRes.status, 201);
    assert.deepStrictEqual(dualScanData.syncedPeriods, ['P1', 'P2']);

    // Verify P2 summary now shows 1 Present automatically
    const p2DetailRes = await fetch(`${baseUrl}/sessions/${p2Session.id}`, {
      headers: { Authorization: monitorAuth },
    });
    const p2DetailData = await p2DetailRes.json();
    assert.strictEqual(p2DetailData.summary.present, 1, 'P2 should automatically have 1 Present student');

    // Monitor overrides Student1 in P2 to ABSENT (left at break) without changing P1
    const p2OverrideRes = await fetch(`${baseUrl}/sessions/${p2Session.id}/manual-override`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({
        studentId: student1.id,
        status: 'ABSENT',
        reason: 'Left during break after Period 1',
      }),
    });
    assert.strictEqual(p2OverrideRes.status, 200);

    const p1VerifyRes = await fetch(`${baseUrl}/sessions/${p1Session.id}`, {
      headers: { Authorization: monitorAuth },
    });
    const p1VerifyData = await p1VerifyRes.json();
    assert.strictEqual(p1VerifyData.summary.present, 1, 'P1 should remain Present when P2 is overridden to Absent');

    // Verify GET /api/sessions orders P1 before P2 for same subject & date
    const listRes = await fetch(`${baseUrl}/sessions?subjectId=${testSubId2}`, {
      headers: { Authorization: monitorAuth },
    });
    const listData = await listRes.json();
    assert.strictEqual(listRes.status, 200);
    const p1ListIdx = listData.sessions.findIndex((s) => s.id === p1Session.id);
    const p2ListIdx = listData.sessions.findIndex((s) => s.id === p2Session.id);
    assert.ok(p1ListIdx !== -1 && p2ListIdx !== -1 && p1ListIdx < p2ListIdx, 'GET /sessions should sort P1 before P2');

    // Verify toggling autoSyncLinkedSessions ON with syncExistingPresent backfills existing Present students into P2
    const manualDualRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: '2026-12-21',
        startTime: '17:30',
        endTime: '20:30',
        topic: 'Backfill Toggle Test',
        createBothPeriods: true,
        autoSyncLinkedSessions: false,
      }),
    });
    const manualDualData = await manualDualRes.json();
    assert.strictEqual(manualDualRes.status, 201);
    const manualP1 = manualDualData.sessions[0];
    const manualP2 = manualDualData.sessions[1];

    const manualScanRes = await fetch(`${baseUrl}/sessions/${manualP1.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({ qrSecret: manualP1.qrSecret, source: 'QR_SCAN' }),
    });
    assert.strictEqual(manualScanRes.status, 201);

    const toggleSyncRes = await fetch(`${baseUrl}/sessions/${manualP1.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({ autoSyncLinkedSessions: true, syncExistingPresent: true }),
    });
    const toggleSyncData = await toggleSyncRes.json();
    assert.strictEqual(toggleSyncRes.status, 200);
    assert.strictEqual(toggleSyncData.syncedCount, 1, 'Toggling autoSyncLinkedSessions should backfill 1 existing check-in');

    const manualP2DetailRes = await fetch(`${baseUrl}/sessions/${manualP2.id}`, {
      headers: { Authorization: monitorAuth },
    });
    const manualP2Detail = await manualP2DetailRes.json();
    assert.strictEqual(manualP2Detail.summary.present, 1, 'Backfilled P2 should show 1 Present');

    // Deleting manualP1 cleans its ID out of manualP2.linkedSessionIds
    const deleteP1Res = await fetch(`${baseUrl}/sessions/${manualP1.id}`, {
      method: 'DELETE',
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(deleteP1Res.status, 200);
    const afterDeleteP2Res = await fetch(`${baseUrl}/sessions/${manualP2.id}`, {
      headers: { Authorization: monitorAuth },
    });
    const afterDeleteP2Data = await afterDeleteP2Res.json();
    assert.ok(
      !(afterDeleteP2Data.session.linkedSessionIds || []).includes(manualP1.id),
      'Deleting P1 should remove its reference from P2.linkedSessionIds'
    );

    // 12. Lecturer Leave / CANCELLED session lifecycle, guards, purge & report exclusion
    console.log('Step 12: Testing CANCELLED (Lecturer Leave / No Class) session lifecycle...');
    const statsBeforeRes = await fetch(`${baseUrl}/attendance/statistics?subjectId=${testSubId2}&semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    const statsBefore = await statsBeforeRes.json();
    assert.strictEqual(statsBeforeRes.status, 200);
    const finalizedBefore = statsBefore.metrics.finalizedEligibleSessions;

    // 12a. Create pre-cancelled dual-period session with announcement
    const preCancelRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: '2026-12-22',
        startTime: '17:30',
        endTime: '20:30',
        topic: 'Software Engineering — No Class',
        createBothPeriods: true,
        status: 'CANCELLED',
        cancellationReason: 'Lecturer Mork Ratha took leave (សុំច្បាប់មិនបានមកបង្រៀន)',
        postAnnouncement: true,
      }),
    });
    const preCancelData = await preCancelRes.json();
    assert.strictEqual(preCancelRes.status, 201, `Pre-cancelled creation failed: ${JSON.stringify(preCancelData)}`);
    assert.strictEqual(preCancelData.qrDataUrl, null, 'Cancelled sessions must not return a QR code');
    assert.ok(Array.isArray(preCancelData.sessions) && preCancelData.sessions.length === 2);
    assert.strictEqual(preCancelData.sessions[0].status, 'CANCELLED');
    assert.strictEqual(preCancelData.sessions[1].status, 'CANCELLED');
    const cancelledP1 = preCancelData.sessions[0];

    // Verify announcement was posted
    const annListRes = await fetch(`${baseUrl}/announcements?category=CANCELLATION`, {
      headers: { Authorization: student1Auth },
    });
    const annListData = await annListRes.json();
    assert.strictEqual(annListRes.status, 200);
    assert.ok(
      annListData.announcements.some(
        (a) => a.category === 'CANCELLATION' && a.subjectId === testSubId2 && a.effectiveDate === '2026-12-22'
      ),
      'CANCELLATION announcement should be created for students'
    );

    // 12b. Guards reject checkin, refresh-qr, manual-override, and finalize on CANCELLED session
    const cancelCheckinRes = await fetch(`${baseUrl}/sessions/${cancelledP1.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({ qrSecret: cancelledP1.qrSecret || 'none', source: 'QR_SCAN' }),
    });
    assert.strictEqual(cancelCheckinRes.status, 400, 'Cancelled session must reject check-in');

    const cancelRefreshRes = await fetch(`${baseUrl}/sessions/${cancelledP1.id}/refresh-qr`, {
      method: 'POST',
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(cancelRefreshRes.status, 400, 'Cancelled session must reject QR refresh');

    const cancelOverrideRes = await fetch(`${baseUrl}/sessions/${cancelledP1.id}/manual-override`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({ studentId: student1.id, status: 'PRESENT', reason: 'Should fail' }),
    });
    assert.strictEqual(cancelOverrideRes.status, 400, 'Cancelled session must reject manual override');

    const cancelFinalizeRes = await fetch(`${baseUrl}/sessions/${cancelledP1.id}/finalize`, {
      method: 'POST',
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(cancelFinalizeRes.status, 400, 'Cancelled session must reject finalize');

    // 12c. Cancelling an ACTIVE dual-period session cancels linked partner and purges partial records
    const activeToCancelRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: '2026-12-23',
        startTime: '17:30',
        endTime: '20:30',
        topic: 'Active Then Cancelled Lecture',
        createBothPeriods: true,
        autoSyncLinkedSessions: true,
      }),
    });
    const activeToCancelData = await activeToCancelRes.json();
    assert.strictEqual(activeToCancelRes.status, 201);
    const activeP1 = activeToCancelData.sessions[0];
    const activeP2 = activeToCancelData.sessions[1];

    const partialScanRes = await fetch(`${baseUrl}/sessions/${activeP1.id}/checkin`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: student1Auth,
      },
      body: JSON.stringify({ qrSecret: activeP1.qrSecret, source: 'QR_SCAN' }),
    });
    assert.strictEqual(partialScanRes.status, 201);
    assert.strictEqual(db.getRecordsBySession(activeP1.id).length, 1);
    assert.strictEqual(db.getRecordsBySession(activeP2.id).length, 1);

    const cancelActiveRes = await fetch(`${baseUrl}/sessions/${activeP1.id}/cancel`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: monitorAuth,
      },
      body: JSON.stringify({
        reason: 'Lecturer called in sick before lecture',
        cancelLinkedSessions: true,
        postAnnouncement: false,
      }),
    });
    const cancelActiveData = await cancelActiveRes.json();
    assert.strictEqual(cancelActiveRes.status, 200, `Cancel active session failed: ${JSON.stringify(cancelActiveData)}`);
    assert.strictEqual(cancelActiveData.session.status, 'CANCELLED');
    assert.strictEqual(db.findSessionById(activeP2.id).status, 'CANCELLED', 'Linked P2 must also become CANCELLED');
    assert.strictEqual(db.getRecordsBySession(activeP1.id).length, 0, 'Partial P1 records must be purged');
    assert.strictEqual(db.getRecordsBySession(activeP2.id).length, 0, 'Partial P2 records must be purged');

    // 12d. Cancelled sessions do not increase finalizedEligibleSessions or appear in matrix headers
    const statsAfterRes = await fetch(`${baseUrl}/attendance/statistics?subjectId=${testSubId2}&semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    const statsAfter = await statsAfterRes.json();
    assert.strictEqual(statsAfter.metrics.finalizedEligibleSessions, finalizedBefore);

    const reportRes = await fetch(`${baseUrl}/reports/attendance?subjectId=${testSubId2}&semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    const reportData = await reportRes.json();
    assert.strictEqual(reportRes.status, 200);
    assert.ok(
      !(reportData.sessions || []).some((h) => h.id === cancelledP1.id || h.id === activeP1.id || h.id === activeP2.id),
      'Cancelled sessions must be excluded from Student Attendance Report'
    );

    const matrixRes = await fetch(`${baseUrl}/export/matrix-data?semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    const matrixData = await matrixRes.json();
    assert.strictEqual(matrixRes.status, 200);
    const matrixSessions = matrixData?.matrixSummary?.sessions || [];
    assert.ok(
      !matrixSessions.some((h) => h.id === cancelledP1.id || h.id === activeP1.id || h.id === activeP2.id),
      'Cancelled sessions must be excluded from exported attendance matrices'
    );

    // 12e. Restore cancelled session (Undo Lecturer Leave) -> restores linked P1/P2, clears announcement, starts fresh QR
    const studentRestoreRes = await fetch(`${baseUrl}/sessions/${cancelledP1.id}/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
    });
    assert.strictEqual(studentRestoreRes.status, 403, 'Students must not restore cancelled sessions');

    const restoreRes = await fetch(`${baseUrl}/sessions/${cancelledP1.id}/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({ restoreLinked: true, removeCancellationAnnouncement: true }),
    });
    const restoreData = await restoreRes.json();
    assert.strictEqual(restoreRes.status, 200, `Restore cancelled session failed: ${JSON.stringify(restoreData)}`);
    assert.strictEqual(restoreData.session.status, 'ACTIVE');
    assert.ok(restoreData.session.qrSecret && restoreData.secretCode, 'Restored session must generate fresh QR & secret code');
    assert.strictEqual(restoreData.session.cancellationReason, null);
    assert.ok(!restoreData.session.topic.includes('Cancelled'), 'Restored topic must strip Cancelled suffix');
    assert.ok(!restoreData.session.topic.includes('No Class'), 'Restored topic must strip No Class label before period suffix');
    assert.ok(restoreData.removedAnnouncementsCount >= 1, 'Matching CANCELLATION announcement must be removed on restore');
    assert.ok(
      db.getAuditLogs().some((l) => l.action === 'SESSION_RESTORED' && l.sessionId === cancelledP1.id),
      'Restore must write SESSION_RESTORED audit log'
    );
    if (preCancelData.sessions.length > 1) {
      assert.strictEqual(db.findSessionById(preCancelData.sessions[1].id).status, 'ACTIVE', 'Linked P2 must also be restored');
    }

    // Restoring an already ACTIVE session returns 400
    const restoreAgainRes = await fetch(`${baseUrl}/sessions/${cancelledP1.id}/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
    });
    assert.strictEqual(restoreAgainRes.status, 400);

    // Student can check in immediately using the restored session's fresh QR secret
    const postRestoreCheckinRes = await fetch(`${baseUrl}/sessions/${cancelledP1.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
      body: JSON.stringify({
        qrSecret: restoreData.session.qrSecret,
        source: 'QR_SCAN',
        deviceId: 'device-restore-check-0001',
      }),
    });
    assert.strictEqual(postRestoreCheckinRes.status, 201, 'Student must be able to check in after session restore');

    // 13. Anti-Proxy Check-In Protection: 1-Device Lock + GPS Toggle (FLAG/STRICT) + Monitor Review
    console.log('Step 13: Testing anti-proxy 1-device lock, GPS modes, and monitor review...');
    const proxyStudentB = {
      id: `usr-proxy-b-${Date.now()}`,
      name: 'Proxy Test Student B',
      email: `proxyb-${Date.now()}@university.edu`,
      studentId: `PRX-${Date.now().toString().slice(-4)}`,
      phone: `+855 12 ${Date.now().toString().slice(-6)}`,
      role: 'STUDENT',
      accountStatus: 'ACTIVE',
      isActive: true,
    };
    db.addUser(proxyStudentB);
    db.batchEnrollStudents([student1.id, proxyStudentB.id], testSubId2, testSemId);
    const proxyBAuth = createAuthHeader(proxyStudentB);

    // 13a. Create session with GPS FLAG mode (Norton University area coords, 200m radius)
    const gpsFlagRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: '2026-12-24',
        startTime: '17:30',
        endTime: '19:00',
        topic: 'Anti-Proxy GPS Flag Test',
        gpsCheckMode: 'FLAG',
        gpsLat: 11.5867,
        gpsLng: 104.9315,
        gpsRadiusMeters: 200,
      }),
    });
    const gpsFlagData = await gpsFlagRes.json();
    assert.strictEqual(gpsFlagRes.status, 201);
    const flagSess = gpsFlagData.session;

    // Student view does NOT leak exact gpsLat/gpsLng, QR secrets, live 6-digit code, QR image, or classmates' PII
    const stuViewDetailRes = await fetch(`${baseUrl}/sessions/${flagSess.id}`, {
      headers: { Authorization: student1Auth },
    });
    const stuViewDetail = await stuViewDetailRes.json();
    assert.strictEqual(stuViewDetailRes.status, 200);
    assert.strictEqual(stuViewDetail.session.gpsLat, undefined, 'Student detail must not leak gpsLat');
    assert.strictEqual(stuViewDetail.session.gpsLng, undefined, 'Student detail must not leak gpsLng');
    assert.strictEqual(stuViewDetail.session.qrSecret, undefined, 'Student detail must not leak qrSecret');
    assert.strictEqual(stuViewDetail.session.secretCode, undefined, 'Student detail must not leak secretCode');
    assert.strictEqual(stuViewDetail.session.secretCodeHash, undefined, 'Student detail must not leak secretCodeHash');
    assert.strictEqual(stuViewDetail.qrDataUrl, null, 'Student detail must not leak live QR image');
    assert.strictEqual(stuViewDetail.qrPayload, null, 'Student detail must not leak qrPayload');
    assert.strictEqual(stuViewDetail.checkinUrl, null, 'Student detail must not leak checkinUrl');
    assert.ok(
      stuViewDetail.roster.every((r) => r.studentId === student1.id),
      'Student detail roster must not leak other students PII'
    );
    assert.strictEqual(stuViewDetail.session.gpsCheckEnabled, true);

    const stuSessionsListRes = await fetch(`${baseUrl}/sessions`, {
      headers: { Authorization: student1Auth },
    });
    const stuSessionsList = await stuSessionsListRes.json();
    assert.strictEqual(stuSessionsListRes.status, 200);
    const listedFlagSess = stuSessionsList.sessions.find((s) => s.id === flagSess.id);
    assert.ok(listedFlagSess, 'Student should see active session metadata');
    assert.strictEqual(listedFlagSess.qrSecret, undefined, 'Student session list must not leak qrSecret');
    assert.strictEqual(listedFlagSess.secretCode, undefined, 'Student session list must not leak secretCode');
    assert.strictEqual(listedFlagSess.secretCodeHash, undefined, 'Student session list must not leak secretCodeHash');

    // Student1 checks in from far away -> allowed but FLAGGED
    const farFlagRes = await fetch(`${baseUrl}/sessions/${flagSess.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
      body: JSON.stringify({
        qrSecret: flagSess.qrSecret,
        source: 'QR_SCAN',
        deviceId: 'device-shared-test-0001',
        location: { lat: 11.6, lng: 104.94, accuracyMeters: 15 },
      }),
    });
    const farFlagData = await farFlagRes.json();
    assert.strictEqual(farFlagRes.status, 201);
    assert.strictEqual(farFlagData.reviewStatus, 'FLAGGED');
    assert.strictEqual(farFlagData.record.deviceHash, undefined, 'Check-in response must not leak deviceHash');
    assert.strictEqual(farFlagData.record.ipHash, undefined, 'Check-in response must not leak ipHash');
    assert.ok(farFlagData.antiProxyFlags.some((f) => f.code === 'OUT_OF_RANGE'));

    // StudentB tries to use the EXACT SAME device -> hard-blocked with 403 DEVICE_ALREADY_USED
    const sameDeviceRes = await fetch(`${baseUrl}/sessions/${flagSess.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: proxyBAuth },
      body: JSON.stringify({
        qrSecret: flagSess.qrSecret,
        source: 'QR_SCAN',
        deviceId: 'device-shared-test-0001',
        location: { lat: 11.5867, lng: 104.9315, accuracyMeters: 10 },
      }),
    });
    const sameDeviceData = await sameDeviceRes.json();
    assert.strictEqual(sameDeviceRes.status, 403);
    assert.strictEqual(sameDeviceData.code, 'DEVICE_ALREADY_USED');

    // StudentB uses their own device with no location in FLAG mode -> allowed, flagged GPS_UNAVAILABLE
    const ownDeviceNoGpsRes = await fetch(`${baseUrl}/sessions/${flagSess.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: proxyBAuth },
      body: JSON.stringify({
        qrSecret: flagSess.qrSecret,
        source: 'QR_SCAN',
        deviceId: 'device-own-phone-0002',
      }),
    });
    const ownDeviceNoGpsData = await ownDeviceNoGpsRes.json();
    assert.strictEqual(ownDeviceNoGpsRes.status, 201);
    assert.strictEqual(ownDeviceNoGpsData.reviewStatus, 'FLAGGED');
    assert.ok(ownDeviceNoGpsData.antiProxyFlags.some((f) => f.code === 'GPS_UNAVAILABLE'));

    // Monitor checks session detail -> sees 2 flagged + 1 blocked attempt
    const monDetailRes = await fetch(`${baseUrl}/sessions/${flagSess.id}`, {
      headers: { Authorization: monitorAuth },
    });
    const monDetail = await monDetailRes.json();
    assert.strictEqual(monDetail.summary.flagged, 2);
    assert.strictEqual(monDetail.summary.blockedAttempts, 1);
    assert.strictEqual(monDetail.blockedAttempts[0].code, 'DEVICE_ALREADY_USED');

    // Monitor approves Student1 & rejects StudentB to ABSENT
    const approveRes = await fetch(`${baseUrl}/sessions/${flagSess.id}/records/${student1.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({ action: 'APPROVE' }),
    });
    const approveData = await approveRes.json();
    assert.strictEqual(approveRes.status, 200);
    assert.strictEqual(approveData.record.reviewStatus, 'VERIFIED');
    assert.strictEqual(approveData.record.status, 'PRESENT');
    assert.strictEqual(approveData.record.deviceHash, undefined, 'Review response must not leak deviceHash');
    assert.strictEqual(approveData.record.ipHash, undefined, 'Review response must not leak ipHash');

    const rejectRes = await fetch(`${baseUrl}/sessions/${flagSess.id}/records/${proxyStudentB.id}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({ action: 'MARK_ABSENT' }),
    });
    const rejectData = await rejectRes.json();
    assert.strictEqual(rejectRes.status, 200);
    assert.strictEqual(rejectData.record.reviewStatus, 'REJECTED');
    assert.strictEqual(rejectData.record.status, 'ABSENT');
    assert.strictEqual(rejectData.record.deviceHash, undefined, 'Review response must not leak deviceHash');
    assert.strictEqual(rejectData.record.ipHash, undefined, 'Review response must not leak ipHash');

    // 13b. Switch session to STRICT GPS mode: missing -> 400 GPS_REQUIRED, out-of-range -> 403 OUT_OF_RANGE, inside -> 201 CLEAR
    const strictRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: '2026-12-25',
        startTime: '17:30',
        endTime: '19:00',
        topic: 'Anti-Proxy GPS Strict Test',
        gpsCheckMode: 'STRICT',
        gpsLat: 11.5867,
        gpsLng: 104.9315,
        gpsRadiusMeters: 200,
      }),
    });
    const strictData = await strictRes.json();
    assert.strictEqual(strictRes.status, 201);
    const strictSess = strictData.session;

    const noLocStrictRes = await fetch(`${baseUrl}/sessions/${strictSess.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
      body: JSON.stringify({ qrSecret: strictSess.qrSecret, deviceId: 'device-strict-0001' }),
    });
    const noLocStrictData = await noLocStrictRes.json();
    assert.strictEqual(noLocStrictRes.status, 400);
    assert.strictEqual(noLocStrictData.code, 'GPS_REQUIRED');

    const farStrictRes = await fetch(`${baseUrl}/sessions/${strictSess.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
      body: JSON.stringify({
        qrSecret: strictSess.qrSecret,
        deviceId: 'device-strict-0001',
        location: { lat: 11.6, lng: 104.94, accuracyMeters: 12 },
      }),
    });
    const farStrictData = await farStrictRes.json();
    assert.strictEqual(farStrictRes.status, 403);
    assert.strictEqual(farStrictData.code, 'OUT_OF_RANGE');

    const insideStrictRes = await fetch(`${baseUrl}/sessions/${strictSess.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
      body: JSON.stringify({
        qrSecret: strictSess.qrSecret,
        deviceId: 'device-strict-0001',
        location: { lat: 11.5869, lng: 104.9316, accuracyMeters: 10 },
      }),
    });
    const insideStrictData = await insideStrictRes.json();
    assert.strictEqual(insideStrictRes.status, 201);
    assert.strictEqual(insideStrictData.reviewStatus, 'CLEAR');

    // Step 14: Student Join Date (Late Transfers)
    // 14a. Invalid joinedDate format returns 400
    const badJoinRes = await fetch(`${baseUrl}/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        studentId: 'STU-BAD-JOIN',
        nameEnglish: 'Bad Join Date',
        gender: 'MALE',
        dateOfBirth: '2004-01-01',
        joinedDate: '2026-13-40',
      }),
    });
    assert.strictEqual(badJoinRes.status, 400);

    // 14b. Create late-transfer student with joinedDate 2026-12-27 and enroll in testSubId2
    const transferRes = await fetch(`${baseUrl}/students`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        studentId: 'STU-TRANSFER-01',
        nameEnglish: 'Late Transfer Student',
        gender: 'MALE',
        dateOfBirth: '2004-02-02',
        joinedDate: '2026-12-27',
      }),
    });
    const transferData = await transferRes.json();
    assert.strictEqual(transferRes.status, 201);
    assert.strictEqual(transferData.student.joinedDate, '2026-12-27');
    const transferStu = transferData.student;

    const enrollTransferRes = await fetch(`${baseUrl}/subjects/${testSubId2}/enrollments/batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({ studentIds: [transferStu.id] }),
    });
    assert.strictEqual(enrollTransferRes.status, 200);

    // 14c. Create & finalize a session BEFORE joinedDate (2026-12-26)
    const preJoinCreateRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: '2026-12-26',
        startTime: '17:30',
        endTime: '19:00',
        topic: 'Pre-Join Session Test',
      }),
    });
    const preJoinSess = (await preJoinCreateRes.json()).session;

    const preJoinFinalizeRes = await fetch(`${baseUrl}/sessions/${preJoinSess.id}/finalize`, {
      method: 'POST',
      headers: { Authorization: monitorAuth },
    });
    const preJoinFinalizeData = await preJoinFinalizeRes.json();
    assert.strictEqual(preJoinFinalizeRes.status, 200);
    assert.ok(preJoinFinalizeData.skippedPreJoinCount >= 1);

    const preJoinDetailRes = await fetch(`${baseUrl}/sessions/${preJoinSess.id}`, {
      headers: { Authorization: monitorAuth },
    });
    const preJoinDetail = await preJoinDetailRes.json();
    const transferRosterEntry = preJoinDetail.roster.find((r) => r.studentId === transferStu.id);
    assert.ok(transferRosterEntry);
    assert.strictEqual(transferRosterEntry.status, 'UNMARKED');
    assert.strictEqual(transferRosterEntry.isBeforeJoinDate, true);
    assert.strictEqual(transferRosterEntry.joinedDate, '2026-12-27');
    assert.ok(preJoinDetail.summary.notJoined >= 1);

    // 14d. Reports & Matrix Export must NOT mark pre-join session as Absent
    const transferReportBeforeRes = await fetch(
      `${baseUrl}/reports/attendance?subjectId=${testSubId2}&semesterId=${testSemId}`,
      { headers: { Authorization: monitorAuth } }
    );
    const transferReportBefore = await transferReportBeforeRes.json();
    const transferRowBefore = (transferReportBefore.rows || transferReportBefore.data?.rows || []).find(
      (r) => r.studentId === 'STU-TRANSFER-01'
    );
    assert.ok(transferRowBefore);
    assert.strictEqual(transferRowBefore.joinedDate, '2026-12-27');
    assert.strictEqual(transferRowBefore.a, 0);

    const transferMatrixBeforeRes = await fetch(
      `${baseUrl}/export/matrix-data?semesterId=${testSemId}`,
      { headers: { Authorization: monitorAuth } }
    );
    const transferMatrixBefore = await transferMatrixBeforeRes.json();
    const preJoinMatrixRow = transferMatrixBefore.rows.find(
      (r) => r.studentId === 'STU-TRANSFER-01' && r.sessionDate === '2026-12-26'
    );
    assert.ok(preJoinMatrixRow);
    assert.strictEqual(preJoinMatrixRow.statusCode, '-');
    assert.strictEqual(preJoinMatrixRow.statusLabel, 'Not Yet Joined');
    const transferMatrixSummaryBefore = transferMatrixBefore.matrixSummary.find(
      (r) => r['Student ID'] === 'STU-TRANSFER-01'
    );
    assert.ok(transferMatrixSummaryBefore);
    assert.strictEqual(transferMatrixSummaryBefore['Absent (A)'], 0);
    assert.strictEqual(transferMatrixSummaryBefore['Total Sessions'], 0);

    // 14e. Create & finalize a session AFTER joinedDate (2026-12-28) -> MUST auto-mark Absent
    const postJoinCreateRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        subjectId: testSubId2,
        semesterId: testSemId,
        sessionDate: '2026-12-28',
        startTime: '17:30',
        endTime: '19:00',
        topic: 'Post-Join Session Test',
      }),
    });
    const postJoinSess = (await postJoinCreateRes.json()).session;

    const postJoinFinalizeRes = await fetch(`${baseUrl}/sessions/${postJoinSess.id}/finalize`, {
      method: 'POST',
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(postJoinFinalizeRes.status, 200);

    const postJoinDetailRes = await fetch(`${baseUrl}/sessions/${postJoinSess.id}`, {
      headers: { Authorization: monitorAuth },
    });
    const postJoinDetail = await postJoinDetailRes.json();
    const transferPostEntry = postJoinDetail.roster.find((r) => r.studentId === transferStu.id);
    assert.strictEqual(transferPostEntry.status, 'ABSENT');
    assert.strictEqual(transferPostEntry.isBeforeJoinDate, false);

    const transferReportAfterRes = await fetch(
      `${baseUrl}/reports/attendance?subjectId=${testSubId2}&semesterId=${testSemId}`,
      { headers: { Authorization: monitorAuth } }
    );
    const transferReportAfter = await transferReportAfterRes.json();
    const transferRowAfter = (transferReportAfter.rows || transferReportAfter.data?.rows || []).find(
      (r) => r.studentId === 'STU-TRANSFER-01'
    );
    assert.strictEqual(transferRowAfter.a, 1);

    // 14f. Updating and clearing joinedDate via PUT /students/:id
    const updateJoinRes = await fetch(`${baseUrl}/students/${transferStu.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({ joinedDate: '2026-12-25' }),
    });
    const updateJoinData = await updateJoinRes.json();
    assert.strictEqual(updateJoinRes.status, 200);
    assert.strictEqual(updateJoinData.student.joinedDate, '2026-12-25');

    const clearJoinRes = await fetch(`${baseUrl}/students/${transferStu.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({ joinedDate: '' }),
    });
    const clearJoinData = await clearJoinRes.json();
    assert.strictEqual(clearJoinRes.status, 200);
    assert.strictEqual(clearJoinData.student.joinedDate, null);

    // Step 15: Holiday / Exam Week Calendar
    // 15a. Read today's Cambodia date from monitor overview
    const baseOverviewRes = await fetch(`${baseUrl}/attendance/overview`, {
      headers: { Authorization: monitorAuth },
    });
    const baseOverview = await baseOverviewRes.json();
    assert.strictEqual(baseOverviewRes.status, 200);
    const todayDate = baseOverview.todayDate;
    assert.ok(todayDate);

    // 15b. Validation: endDate < startDate -> 400
    const badHolidayRes = await fetch(`${baseUrl}/holidays`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        title: 'Invalid Range',
        type: 'HOLIDAY',
        startDate: '2026-12-20',
        endDate: '2026-12-19',
      }),
    });
    assert.strictEqual(badHolidayRes.status, 400);

    // 15c. RBAC: Student cannot create holiday (403)
    const stuCreateHolRes = await fetch(`${baseUrl}/holidays`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
      body: JSON.stringify({
        title: 'Fake Student Holiday',
        type: 'HOLIDAY',
        startDate: todayDate,
      }),
    });
    assert.strictEqual(stuCreateHolRes.status, 403);

    // 15d. Monitor creates holiday covering today
    const createHolRes = await fetch(`${baseUrl}/holidays`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        title: 'Water Festival (Bon Om Touk)',
        type: 'HOLIDAY',
        startDate: todayDate,
        endDate: todayDate,
        description: 'National holiday — skip classes automatically.',
      }),
    });
    const createHolData = await createHolRes.json();
    assert.strictEqual(createHolRes.status, 201);
    const holId = createHolData.holiday.id;

    // 15e. Duplicate exact holiday -> 409
    const dupHolRes = await fetch(`${baseUrl}/holidays`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        title: 'Water Festival (Bon Om Touk)',
        type: 'HOLIDAY',
        startDate: todayDate,
        endDate: todayDate,
      }),
    });
    assert.strictEqual(dupHolRes.status, 409);

    // 15f. Monitor overview automatically skips scheduled classes on today's holiday
    const holOverviewRes = await fetch(`${baseUrl}/attendance/overview`, {
      headers: { Authorization: monitorAuth },
    });
    const holOverview = await holOverviewRes.json();
    assert.strictEqual(holOverviewRes.status, 200);
    assert.strictEqual(holOverview.todayHoliday?.id, holId);
    assert.strictEqual(holOverview.todayScheduledSubjects.length, 0);

    // 15g. Student can read holidays and sees todayHoliday
    const stuGetHolRes = await fetch(`${baseUrl}/holidays?upcomingOnly=true`, {
      headers: { Authorization: student1Auth },
    });
    const stuGetHolData = await stuGetHolRes.json();
    assert.strictEqual(stuGetHolRes.status, 200);
    assert.strictEqual(stuGetHolData.todayHoliday?.id, holId);

    // 15h. Update holiday to EXAM_WEEK
    const updateHolRes = await fetch(`${baseUrl}/holidays/${holId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({ title: 'Final Exam Week', type: 'EXAM_WEEK' }),
    });
    const updateHolData = await updateHolRes.json();
    assert.strictEqual(updateHolRes.status, 200);
    assert.strictEqual(updateHolData.holiday.type, 'EXAM_WEEK');
    assert.strictEqual(updateHolData.holiday.title, 'Final Exam Week');

    // 15i. Delete holiday -> overview clears todayHoliday
    const delHolRes = await fetch(`${baseUrl}/holidays/${holId}`, {
      method: 'DELETE',
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(delHolRes.status, 200);

    const postDelOverviewRes = await fetch(`${baseUrl}/attendance/overview`, {
      headers: { Authorization: monitorAuth },
    });
    const postDelOverview = await postDelOverviewRes.json();
    assert.strictEqual(postDelOverview.todayHoliday, null);

    // Step 16: Make-Up Class Linking (for Lecturer Leave)
    // 16a. Create an ACTIVE session and verify scheduling make-up on it returns 400
    const activeForMuRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        subjectId: testSubId,
        semesterId: testSemId,
        sessionDate: '2026-12-26',
        startTime: '17:30',
        endTime: '19:00',
        topic: 'Active Guard Lecture',
      }),
    });
    const activeForMuData = await activeForMuRes.json();
    assert.strictEqual(activeForMuRes.status, 201);
    const activeForMuId = activeForMuData.session.id;

    const muOnActiveRes = await fetch(`${baseUrl}/sessions/${activeForMuId}/schedule-makeup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        sessionDate: '2026-12-28',
        startTime: '17:30',
        endTime: '19:00',
      }),
    });
    assert.strictEqual(muOnActiveRes.status, 400);

    // 16b. Cancel that session (Lecturer Leave)
    const cancelForMuRes = await fetch(`${baseUrl}/sessions/${activeForMuId}/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        reason: 'Lecturer medical leave',
        postAnnouncement: false,
      }),
    });
    assert.strictEqual(cancelForMuRes.status, 200);

    // 16c. RBAC: Student cannot schedule make-up (403)
    const stuMuRes = await fetch(`${baseUrl}/sessions/${activeForMuId}/schedule-makeup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
      body: JSON.stringify({
        sessionDate: '2026-12-28',
        startTime: '17:30',
        endTime: '19:00',
      }),
    });
    assert.strictEqual(stuMuRes.status, 403);

    // 16d. Validation: startTime >= endTime -> 400
    const badTimeMuRes = await fetch(`${baseUrl}/sessions/${activeForMuId}/schedule-makeup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        sessionDate: '2026-12-28',
        startTime: '19:00',
        endTime: '17:30',
      }),
    });
    assert.strictEqual(badTimeMuRes.status, 400);

    // 16d2. Validation: invalid calendar date (2026-02-31) -> 400
    const badDateMuRes = await fetch(`${baseUrl}/sessions/${activeForMuId}/schedule-makeup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        sessionDate: '2026-02-31',
        startTime: '17:30',
        endTime: '19:00',
      }),
    });
    assert.strictEqual(badDateMuRes.status, 400);

    // 16e. Monitor schedules make-up with auto-announcement -> 201
    const baselineReportRes = await fetch(`${baseUrl}/reports/attendance?subjectId=${testSubId}&semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    const baselineReport = await baselineReportRes.json();
    const baselineFinalized = baselineReport.totalFinalizedSessions;
    const baselineTotalSessions = baselineReport.totalSessions;

    const createMuRes = await fetch(`${baseUrl}/sessions/${activeForMuId}/schedule-makeup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        sessionDate: '2026-12-28',
        startTime: '17:30',
        endTime: '19:00',
        room: 'Lab-204',
        note: 'Please arrive 10 minutes early.',
        postAnnouncement: true,
      }),
    });
    const createMuData = await createMuRes.json();
    assert.strictEqual(createMuRes.status, 201);
    assert.ok(createMuData.session?.id);
    assert.strictEqual(createMuData.session.isMakeUp, true);
    assert.strictEqual(createMuData.session.makeUpForSessionId, activeForMuId);
    assert.strictEqual(createMuData.session.makeUpForDate, '2026-12-26');
    assert.ok(createMuData.announcement?.id);
    assert.ok(createMuData.announcement.title.includes('Make-Up'));
    const muSessionId = createMuData.session.id;

    // 16f. Duplicate make-up on same cancelled session -> 409
    const dupMuRes = await fetch(`${baseUrl}/sessions/${activeForMuId}/schedule-makeup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        sessionDate: '2026-12-29',
        startTime: '17:30',
        endTime: '19:00',
      }),
    });
    assert.strictEqual(dupMuRes.status, 409);

    // 16f2. Cannot restore original cancelled session while its make-up exists -> 409
    const restoreBlockedRes = await fetch(`${baseUrl}/sessions/${activeForMuId}/restore`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({ restoreLinked: true }),
    });
    assert.strictEqual(restoreBlockedRes.status, 409);

    // 16g. Bidirectional enrichment via GET /api/sessions/:id
    const origDetailRes = await fetch(`${baseUrl}/sessions/${activeForMuId}`, {
      headers: { Authorization: monitorAuth },
    });
    const origDetail = await origDetailRes.json();
    assert.strictEqual(origDetail.session.status, 'CANCELLED');
    assert.strictEqual(origDetail.session.makeUpSessionId, muSessionId);
    assert.strictEqual(origDetail.session.makeUpSession?.id, muSessionId);
    assert.strictEqual(origDetail.session.makeUpSession?.sessionDate, '2026-12-28');

    const muDetailRes = await fetch(`${baseUrl}/sessions/${muSessionId}`, {
      headers: { Authorization: monitorAuth },
    });
    const muDetail = await muDetailRes.json();
    assert.strictEqual(muDetail.session.isMakeUp, true);
    assert.strictEqual(muDetail.session.makeUpForSession?.id, activeForMuId);

    // 16h. Finalizing the make-up session counts +1 conducted session (cancelled stays excluded)
    const finMuRes = await fetch(`${baseUrl}/sessions/${muSessionId}/finalize`, {
      method: 'POST',
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(finMuRes.status, 200);

    const postMuReportRes = await fetch(`${baseUrl}/reports/attendance?subjectId=${testSubId}&semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    const postMuReport = await postMuReportRes.json();
    assert.strictEqual(postMuReport.totalFinalizedSessions, baselineFinalized + 1);
    assert.strictEqual(postMuReport.totalSessions, baselineTotalSessions + 1);

    // 16i. Deleting the make-up session clears makeUpSessionId on the original cancelled session
    const delMuRes = await fetch(`${baseUrl}/sessions/${muSessionId}`, {
      method: 'DELETE',
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(delMuRes.status, 200);

    const origAfterDelRes = await fetch(`${baseUrl}/sessions/${activeForMuId}`, {
      headers: { Authorization: monitorAuth },
    });
    const origAfterDel = await origAfterDelRes.json();
    assert.strictEqual(origAfterDel.session.makeUpSessionId, null);
    assert.strictEqual(origAfterDel.session.makeUpSession, null);

    // Cleanup temporary cancelled session and announcement
    await fetch(`${baseUrl}/sessions/${activeForMuId}`, {
      method: 'DELETE',
      headers: { Authorization: monitorAuth },
    });
    if (createMuData.announcement?.id) {
      await fetch(`${baseUrl}/announcements/${createMuData.announcement.id}`, {
        method: 'DELETE',
        headers: { Authorization: monitorAuth },
      });
    }

    // 16j. Paired P1 & P2 cancelled -> paired make-up -> deleting P1 make-up clears ONLY P1 link (not P2)
    const pairCancelRes = await fetch(`${baseUrl}/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        subjectId: testSubId,
        semesterId: testSemId,
        sessionDate: '2026-12-30',
        startTime: '17:30',
        endTime: '20:45',
        createBothPeriods: true,
        status: 'CANCELLED',
        cancellationReason: 'Lecturer conference leave',
        postAnnouncement: false,
      }),
    });
    const pairCancelData = await pairCancelRes.json();
    assert.strictEqual(pairCancelRes.status, 201);
    assert.strictEqual(pairCancelData.sessions?.length, 2);
    const origP1Id = pairCancelData.sessions[0].id;
    const origP2Id = pairCancelData.sessions[1].id;

    const pairMuRes = await fetch(`${baseUrl}/sessions/${origP2Id}/schedule-makeup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      body: JSON.stringify({
        sessionDate: '2027-01-02',
        startTime: '17:30',
        endTime: '20:45',
        createBothPeriods: true,
        autoSyncLinkedSessions: true,
        postAnnouncement: false,
      }),
    });
    const pairMuData = await pairMuRes.json();
    assert.strictEqual(pairMuRes.status, 201);
    assert.strictEqual(pairMuData.makeUpSessions?.length, 2);
    const muP1Id = pairMuData.makeUpSessions[0].id;
    const muP2Id = pairMuData.makeUpSessions[1].id;

    // Delete only muP1
    const delMuP1Res = await fetch(`${baseUrl}/sessions/${muP1Id}`, {
      method: 'DELETE',
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(delMuP1Res.status, 200);

    const p1After = await (await fetch(`${baseUrl}/sessions/${origP1Id}`, { headers: { Authorization: monitorAuth } })).json();
    const p2After = await (await fetch(`${baseUrl}/sessions/${origP2Id}`, { headers: { Authorization: monitorAuth } })).json();
    assert.strictEqual(p1After.session.makeUpSessionId, null);
    assert.strictEqual(p2After.session.makeUpSessionId, muP2Id);

    // Cleanup paired test sessions
    for (const cid of [muP2Id, origP1Id, origP2Id]) {
      await fetch(`${baseUrl}/sessions/${cid}`, {
        method: 'DELETE',
        headers: { Authorization: monitorAuth },
      });
    }

    // Step 17: All-Subjects Combined Report Export (JSON, Excel, PDF)
    // 17a. RBAC: Student cannot access combined report endpoints (403)
    const stuCombinedRes = await fetch(`${baseUrl}/reports/combined?semesterId=${testSemId}`, {
      headers: { Authorization: student1Auth },
    });
    assert.strictEqual(stuCombinedRes.status, 403);

    const stuCombinedExcelRes = await fetch(`${baseUrl}/reports/combined/export/excel?semesterId=${testSemId}`, {
      headers: { Authorization: student1Auth },
    });
    assert.strictEqual(stuCombinedExcelRes.status, 403);

    const stuCombinedPdfRes = await fetch(`${baseUrl}/reports/combined/export/pdf?semesterId=${testSemId}`, {
      headers: { Authorization: student1Auth },
    });
    assert.strictEqual(stuCombinedPdfRes.status, 403);

    // 17b. Validation: invalid calendar date & reversed range -> 400
    const badCombinedDateRes = await fetch(
      `${baseUrl}/reports/combined?semesterId=${testSemId}&startDate=2026-02-31`,
      { headers: { Authorization: monitorAuth } }
    );
    assert.strictEqual(badCombinedDateRes.status, 400);

    const reversedCombinedRes = await fetch(
      `${baseUrl}/reports/combined?semesterId=${testSemId}&startDate=2026-12-20&endDate=2026-12-10`,
      { headers: { Authorization: monitorAuth } }
    );
    assert.strictEqual(reversedCombinedRes.status, 400);

    // 17c. Monitor JSON combined report: includes CLOSED sessions across subjects, excludes CANCELLED/ACTIVE, totals match
    const combinedRes = await fetch(`${baseUrl}/reports/combined?semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(combinedRes.status, 200);
    const combinedData = await combinedRes.json();
    assert.ok(Array.isArray(combinedData.subjectGroups) && combinedData.subjectGroups.length >= 1);
    assert.ok(Array.isArray(combinedData.sessions) && combinedData.sessions.length >= 1);
    assert.ok(Array.isArray(combinedData.rows) && combinedData.rows.length >= 1);
    assert.strictEqual(combinedData.sessions.length, combinedData.totalSessions);
    assert.strictEqual(combinedData.rows.length, combinedData.totalStudents);
    assert.strictEqual(combinedData.columnTotals.length, combinedData.totalSessions);
    assert.ok(
      combinedData.sessions.every((s) => s.status === 'CLOSED' || !s.status),
      'Combined report must only include CLOSED sessions'
    );
    const colSumPr = combinedData.columnTotals.reduce((s, c) => s + c.pr, 0);
    const colSumP = combinedData.columnTotals.reduce((s, c) => s + c.p, 0);
    const colSumE = combinedData.columnTotals.reduce((s, c) => s + c.e, 0);
    const colSumA = combinedData.columnTotals.reduce((s, c) => s + c.a, 0);
    assert.strictEqual(colSumPr, combinedData.summary.grandTotalPr);
    assert.strictEqual(colSumP, combinedData.summary.grandTotalP);
    assert.strictEqual(colSumE, combinedData.summary.grandTotalE);
    assert.strictEqual(colSumA, combinedData.summary.grandTotalA);

    // 17d. Monitor Excel export: valid .xlsx (PK magic bytes, > 5KB)
    const combinedExcelRes = await fetch(`${baseUrl}/reports/combined/export/excel?semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(combinedExcelRes.status, 200);
    assert.ok(
      (combinedExcelRes.headers.get('content-type') || '').includes('spreadsheetml.sheet'),
      'Expected XLSX content-type'
    );
    const excelBuf = Buffer.from(await combinedExcelRes.arrayBuffer());
    assert.ok(excelBuf.length > 5000, `Expected Excel size > 5KB, got ${excelBuf.length}`);
    assert.strictEqual(excelBuf.slice(0, 2).toString('ascii'), 'PK');

    // 17e. Monitor PDF export: valid .pdf (%PDF magic bytes, > 5KB)
    const combinedPdfRes = await fetch(`${baseUrl}/reports/combined/export/pdf?semesterId=${testSemId}`, {
      headers: { Authorization: monitorAuth },
    });
    assert.strictEqual(combinedPdfRes.status, 200);
    assert.ok(
      (combinedPdfRes.headers.get('content-type') || '').includes('application/pdf'),
      'Expected PDF content-type'
    );
    const pdfBuf = Buffer.from(await combinedPdfRes.arrayBuffer());
    assert.ok(pdfBuf.length > 5000, `Expected PDF size > 5KB, got ${pdfBuf.length}`);
    assert.strictEqual(pdfBuf.slice(0, 4).toString('ascii'), '%PDF');

    // Step 18: Telegram Group Alerts (RBAC, Settings, HTML Escaping, Event Hooks & No QR Secret Leak)
    const {
      __setTelegramTransportForTest,
      __resetTelegramSettingsForTest,
    } = await import('../src/services/telegramService.js');
    const capturedTelegram = [];
    const capturedPayloads = [];
    __resetTelegramSettingsForTest();
    __setTelegramTransportForTest(async (payload) => {
      capturedTelegram.push(payload.text);
      capturedPayloads.push(payload);
      return { sent: true, skipped: false, messageId: capturedTelegram.length };
    });

    try {
      // 18a. RBAC: Student cannot read status, update settings, or broadcast (403)
      assert.strictEqual(
        (await fetch(`${baseUrl}/telegram/status`, { headers: { Authorization: student1Auth } })).status,
        403
      );
      assert.strictEqual(
        (
          await fetch(`${baseUrl}/telegram/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
            body: JSON.stringify({ enabled: false }),
          })
        ).status,
        403
      );
      assert.strictEqual(
        (
          await fetch(`${baseUrl}/telegram/broadcast`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: student1Auth },
            body: JSON.stringify({ title: 'Fake Alert', message: 'Unauthorized broadcast test' }),
          })
        ).status,
        403
      );

      // 18b. Status never exposes bot token or raw chat ID
      const tgStatusRes = await fetch(`${baseUrl}/telegram/status`, {
        headers: { Authorization: monitorAuth },
      });
      assert.strictEqual(tgStatusRes.status, 200);
      const tgStatus = await tgStatusRes.json();
      assert.strictEqual(tgStatus.botToken, undefined);
      assert.strictEqual(tgStatus.token, undefined);
      assert.strictEqual(tgStatus.chatId, undefined);
      assert.ok(tgStatus.settings);

      // 18c. Validation: non-boolean setting -> 400
      const badTgSettingRes = await fetch(`${baseUrl}/telegram/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({ enabled: 'yes' }),
      });
      assert.strictEqual(badTgSettingRes.status, 400);

      // 18d. Class Started alert sends QR photo + bilingual caption by default (includeQrImage: true)
      capturedTelegram.length = 0;
      capturedPayloads.length = 0;
      const tgSessRes = await fetch(`${baseUrl}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({
          subjectId: testSubId,
          semesterId: testSemId,
          sessionDate: '2027-01-05',
          startTime: '17:30',
          endTime: '19:00',
          room: 'Lab-301',
          topic: 'Telegram Alert Test Lecture',
        }),
      });
      const tgSessData = await tgSessRes.json();
      assert.strictEqual(tgSessRes.status, 201);
      await new Promise((r) => setTimeout(r, 50));
      const startedPayload = capturedPayloads.find((p) => p.text.includes('CLASS STARTED'));
      assert.ok(startedPayload, 'Class Started alert must fire');
      assert.strictEqual(startedPayload.options?.hasPhoto, true, 'Default Class Started must send QR photo');
      assert.ok(
        Buffer.isBuffer(startedPayload.options?.photoBuffer) &&
          startedPayload.options.photoBuffer.length > 500 &&
          startedPayload.options.photoBuffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
        'QR photo must be a valid PNG buffer'
      );
      assert.ok(startedPayload.text.includes('ថ្នាក់រៀនបានចាប់ផ្តើម'), 'Caption must include Khmer header');
      assert.ok(startedPayload.text.includes('Lab-301'), 'Caption must include room');

      // When includeQrImage is turned off, Class Started/Restored sends text-only without qrSecret/secretCode
      await fetch(`${baseUrl}/telegram/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({ includeQrImage: false }),
      });
      capturedTelegram.length = 0;
      capturedPayloads.length = 0;
      await fetch(`${baseUrl}/sessions/${tgSessData.session.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({ reason: 'Temp cancel for text-only check', postAnnouncement: false }),
      });
      const tgRestoreRes = await fetch(`${baseUrl}/sessions/${tgSessData.session.id}/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
      });
      const tgRestoreData = await tgRestoreRes.json();
      assert.strictEqual(tgRestoreRes.status, 200);
      await new Promise((r) => setTimeout(r, 50));
      const restoredPayload = capturedPayloads.find((p) => p.text.includes('CLASS RESTORED'));
      assert.ok(restoredPayload, 'Class Restored alert must fire');
      assert.ok(!restoredPayload.options?.hasPhoto, 'Text-only mode must NOT attach a QR photo');
      assert.ok(!restoredPayload.text.includes(tgRestoreData.session.qrSecret), 'Text-only alert must NEVER leak qrSecret');
      assert.ok(!restoredPayload.text.includes(tgRestoreData.secretCode), 'Text-only alert must NEVER leak live secretCode');
      await fetch(`${baseUrl}/telegram/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({ includeQrImage: true }),
      });

      // 18e. Room Change alert triggers when session room updates
      capturedTelegram.length = 0;
      const tgRoomRes = await fetch(`${baseUrl}/sessions/${tgSessData.session.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({ room: 'G-205 <Floor 2>' }),
      });
      assert.strictEqual(tgRoomRes.status, 200);
      await new Promise((r) => setTimeout(r, 30));
      const roomMsg = capturedTelegram.find((m) => m.includes('ROOM CHANGE'));
      assert.ok(roomMsg, 'Room change alert must fire when room changes');
      assert.ok(roomMsg.includes('&lt;Floor 2&gt;'), 'Dynamic room string must be HTML-escaped');

      // 18f. Lecturer Leave alert triggers on cancel
      capturedTelegram.length = 0;
      const tgCancelRes = await fetch(`${baseUrl}/sessions/${tgSessData.session.id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({ reason: 'Lecturer sick <urgent>', postAnnouncement: false }),
      });
      assert.strictEqual(tgCancelRes.status, 200);
      await new Promise((r) => setTimeout(r, 30));
      const leaveMsg = capturedTelegram.find((m) => m.includes('LECTURER LEAVE'));
      assert.ok(leaveMsg, 'Lecturer Leave alert must fire on cancel');
      assert.ok(leaveMsg.includes('&lt;urgent&gt;'), 'Reason must be HTML-escaped');

      // 18g. Announcement alert respects master enabled toggle & HTML escapes title/message
      capturedTelegram.length = 0;
      const tgAnnRes = await fetch(`${baseUrl}/announcements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({
          title: 'Quiz <Tomorrow> & Review',
          message: 'Bring laptop & charger for <b>lab</b> quiz.',
          category: 'EXAM',
          sendToTelegram: true,
        }),
      });
      const tgAnnData = await tgAnnRes.json();
      assert.strictEqual(tgAnnRes.status, 201);
      assert.strictEqual(tgAnnData.telegramSent, true);
      assert.ok(capturedTelegram[0].includes('Quiz &lt;Tomorrow&gt; &amp; Review'));
      assert.ok(capturedTelegram[0].includes('&lt;b&gt;lab&lt;/b&gt;'));

      // Turn master switch OFF -> announcements do NOT fire Telegram
      await fetch(`${baseUrl}/telegram/settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({ enabled: false }),
      });
      capturedTelegram.length = 0;
      const tgAnnMutedRes = await fetch(`${baseUrl}/announcements`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: monitorAuth },
        body: JSON.stringify({
          title: 'Muted Notice',
          message: 'Should not hit Telegram when master switch is off.',
          category: 'GENERAL',
          sendToTelegram: true,
        }),
      });
      const tgAnnMutedData = await tgAnnMutedRes.json();
      assert.strictEqual(tgAnnMutedRes.status, 201);
      assert.strictEqual(tgAnnMutedData.telegramSent, false);
      assert.strictEqual(capturedTelegram.length, 0);

      // Cleanup Step 18 test records
      await fetch(`${baseUrl}/sessions/${tgSessData.session.id}`, {
        method: 'DELETE',
        headers: { Authorization: monitorAuth },
      });
      if (tgAnnData.announcement?.id) {
        await fetch(`${baseUrl}/announcements/${tgAnnData.announcement.id}`, {
          method: 'DELETE',
          headers: { Authorization: monitorAuth },
        });
      }
      if (tgAnnMutedData.announcement?.id) {
        await fetch(`${baseUrl}/announcements/${tgAnnMutedData.announcement.id}`, {
          method: 'DELETE',
          headers: { Authorization: monitorAuth },
        });
      }

      // 18h. discover-chats is monitor-only (403 for student)
      assert.strictEqual(
        (await fetch(`${baseUrl}/telegram/discover-chats`, { headers: { Authorization: student1Auth } })).status,
        403
      );

      // 18i. Detect when TELEGRAM_CHAT_ID is accidentally set to the bot's own numeric ID
      const prevToken = process.env.TELEGRAM_BOT_TOKEN;
      const prevChat = process.env.TELEGRAM_CHAT_ID;
      try {
        process.env.TELEGRAM_BOT_TOKEN = '999888777:AAFakeTokenForUnitTestOnly';
        process.env.TELEGRAM_CHAT_ID = '999888777';
        const misStatusRes = await fetch(`${baseUrl}/telegram/status`, {
          headers: { Authorization: monitorAuth },
        });
        const misStatus = await misStatusRes.json();
        assert.strictEqual(misStatusRes.status, 200);
        assert.strictEqual(misStatus.configured, false);
        assert.strictEqual(misStatus.configurationIssue, 'CHAT_ID_IS_BOT_ID');
        assert.ok(String(misStatus.configurationHint || '').includes('-100'));
        assert.strictEqual(misStatus.botToken, undefined);

        const misTestRes = await fetch(`${baseUrl}/telegram/test`, {
          method: 'POST',
          headers: { Authorization: monitorAuth },
        });
        assert.strictEqual(misTestRes.status, 400);
        const misTestBody = await misTestRes.json();
        assert.strictEqual(misTestBody.code, 'CHAT_ID_IS_BOT_ID');
      } finally {
        if (prevToken === undefined) delete process.env.TELEGRAM_BOT_TOKEN;
        else process.env.TELEGRAM_BOT_TOKEN = prevToken;
        if (prevChat === undefined) delete process.env.TELEGRAM_CHAT_ID;
        else process.env.TELEGRAM_CHAT_ID = prevChat;
      }
    } finally {
      __setTelegramTransportForTest(null);
      __resetTelegramSettingsForTest();
    }

  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
