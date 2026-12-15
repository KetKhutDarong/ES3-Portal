import test from "node:test";
import assert from "node:assert";
import http from "http";
import app from "../src/app.js";
import { db } from "../src/config/db.js";

test("Task 1-6 Verification: Student Account Default Status and Activation Request", async (t) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  try {
    // 1. Monitor Login
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "monitor@university.edu",
        password: "Monitor123!",
      }),
    });
    const loginData = await loginRes.json();
    assert.strictEqual(loginRes.status, 200);
    const monitorToken = loginData.token || loginData.data?.token;
    assert.ok(monitorToken);

    const timestamp = Date.now();
    const testStudentId = `STU-DEF-${timestamp.toString().slice(-5)}`;
    const testPersonalEmail = `student-${timestamp}@personal-mail.com`;
    let activationToken = "";

    // Task 6.1: A newly created student account has PENDING_ACTIVATION
    await t.test(
      "1. A newly created student account has PENDING_ACTIVATION by default",
      async () => {
        const createRes = await fetch(`${baseUrl}/students`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${monitorToken}`,
          },
          body: JSON.stringify({
            studentId: testStudentId,
            nameEnglish: "Vibol Sovath",
            nameKhmer: "វិបុល សុវត្ថិ",
            gender: "MALE",
            dateOfBirth: "2004-06-18",
            major: "Computer Science",
            year: 3,
          }),
        });
        const createData = await createRes.json();
        assert.strictEqual(
          createRes.status,
          201,
          `Creation failed: ${JSON.stringify(createData)}`,
        );
        assert.strictEqual(
          createData.student.accountStatus,
          "PENDING_ACTIVATION",
          "Created student response accountStatus must be PENDING_ACTIVATION",
        );

        // Verify in DB
        const studentInDb = db.findUserByStudentId(testStudentId);
        assert.ok(studentInDb, "Student must exist in database");
        assert.strictEqual(
          studentInDb.accountStatus,
          "PENDING_ACTIVATION",
          "Database record must have accountStatus PENDING_ACTIVATION",
        );
        assert.strictEqual(
          studentInDb.passwordHash,
          null,
          "Unactivated account must not have password hash",
        );
        assert.strictEqual(
          studentInDb.emailVerified,
          false,
          "Unactivated account must have emailVerified=false",
        );
      },
    );

    // Task 6.3: An invalid Student ID is rejected
    await t.test("2. An invalid Student ID is rejected (404)", async () => {
      const invalidRes = await fetch(`${baseUrl}/auth/activate/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: "STU-NONEXISTENT-99999",
          email: "random@gmail.com",
        }),
      });
      const invalidData = await invalidRes.json();
      assert.strictEqual(invalidRes.status, 404);
      assert.ok(
        invalidData.message.includes("not found"),
        "Must explain student ID was not found",
      );
    });

    // Task 6.4: An already ACTIVE account cannot start first-time activation
    await t.test(
      "3. An already ACTIVE account cannot start first-time activation",
      async () => {
        const activeRes = await fetch(`${baseUrl}/auth/activate/request`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: "STU-1001",
            email: "dara.personal@gmail.com",
          }),
        });
        const activeData = await activeRes.json();
        assert.strictEqual(activeRes.status, 400);
        assert.ok(
          activeData.message.includes("already active"),
          "Must explain account is already active and direct to Password Recovery",
        );
      },
    );

    // Task 6.2 & 6.5: A valid pending student can request a verification email, and DOES NOT become ACTIVE before completing activation
    await t.test(
      "4. Valid pending student requests verification email and remains PENDING_ACTIVATION",
      async () => {
        const requestRes = await fetch(`${baseUrl}/auth/activate/request`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            studentId: testStudentId,
            email: testPersonalEmail,
            dateOfBirth: "2004-06-18",
            acknowledgeRisk: true,
          }),
        });
        const requestData = await requestRes.json();
        assert.strictEqual(
          requestRes.status,
          200,
          `Request failed: ${JSON.stringify(requestData)}`,
        );
        assert.ok(
          requestData.message.includes("verification link has been sent"),
        );

        // Check DB record
        const studentInDb = db.findUserByStudentId(testStudentId);
        assert.strictEqual(
          studentInDb.accountStatus,
          "PENDING_ACTIVATION",
          "Account status MUST NOT become ACTIVE during activation request",
        );
        assert.strictEqual(studentInDb.pendingEmail, testPersonalEmail);
        assert.ok(
          studentInDb.activationTokenHash,
          "Hashed activation token must be stored",
        );

        activationToken = requestData.devPreview?.token;
        assert.ok(
          activationToken,
          "Token should be returned in development preview",
        );
      },
    );

    // Task 6.6: A successfully activated account becomes ACTIVE and can log in
    await t.test(
      "5. Completed activation transitions account to ACTIVE and allows login",
      async () => {
        // Step A: Verify token
        const verifyRes = await fetch(
          `${baseUrl}/auth/activate/verify?token=${activationToken}`,
        );
        const verifyData = await verifyRes.json();
        assert.strictEqual(verifyRes.status, 200);
        assert.strictEqual(verifyData.student.studentId, testStudentId);

        // Step B: Set password and finalize
        const newPassword = "SecureStudentPass123!";
        const completeRes = await fetch(`${baseUrl}/auth/activate/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: activationToken,
            email: testPersonalEmail,
            password: newPassword,
            confirmPassword: newPassword,
          }),
        });
        const completeData = await completeRes.json();
        assert.strictEqual(
          completeRes.status,
          200,
          `Completion failed: ${JSON.stringify(completeData)}`,
        );
        assert.strictEqual(
          completeData.user.accountStatus,
          "ACTIVE",
          "Activated user accountStatus must be ACTIVE",
        );
        assert.strictEqual(
          completeData.user.emailVerified,
          true,
          "Email must be marked verified",
        );

        // Step C: Verify in DB
        const studentInDb = db.findUserByStudentId(testStudentId);
        assert.strictEqual(
          studentInDb.accountStatus,
          "ACTIVE",
          "DB record must now be ACTIVE",
        );
        assert.strictEqual(studentInDb.emailVerified, true);
        assert.strictEqual(studentInDb.email, testPersonalEmail);
        assert.strictEqual(
          studentInDb.activationTokenHash,
          null,
          "Token must be consumed to prevent reuse",
        );

        // Step D: Verify Monitor directory immediately reflects ACTIVE status
        const directoryRes = await fetch(
          `${baseUrl}/students?search=${encodeURIComponent(testStudentId)}`,
          {
            headers: { Authorization: `Bearer ${monitorToken}` },
          },
        );
        const directoryData = await directoryRes.json();
        assert.strictEqual(directoryRes.status, 200);
        const listed = (directoryData.students || []).find(
          (s) => s.studentId === testStudentId,
        );
        assert.ok(listed, "Activated student must appear in Monitor directory");
        assert.strictEqual(
          listed.accountStatus,
          "ACTIVE",
          "Monitor directory must show ACTIVE immediately",
        );

        // Step E: Student logs in with Student ID and password
        const loginAttemptRes = await fetch(`${baseUrl}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            identifier: testStudentId,
            password: newPassword,
          }),
        });
        const loginAttemptData = await loginAttemptRes.json();
        assert.strictEqual(
          loginAttemptRes.status,
          200,
          `Login failed: ${JSON.stringify(loginAttemptData)}`,
        );
        assert.strictEqual(loginAttemptData.user.studentId, testStudentId);
        assert.strictEqual(loginAttemptData.user.role, "STUDENT");
      },
    );

    // Prevent token reuse
    await t.test(
      "6. Consumed token cannot be reused for second activation",
      async () => {
        const reuseRes = await fetch(`${baseUrl}/auth/activate/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: activationToken,
            password: "AnotherPassword123!",
            confirmPassword: "AnotherPassword123!",
          }),
        });
        assert.strictEqual(reuseRes.status, 404);
      },
    );

    // Monitor can transition an ACTIVE student back to PENDING_ACTIVATION
    await t.test(
      "7. Monitor can change an ACTIVE student back to PENDING_ACTIVATION",
      async () => {
        const studentBefore = db.findUserByStudentId(testStudentId);
        assert.ok(studentBefore);

        const updateRes = await fetch(
          `${baseUrl}/students/${studentBefore.id}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${monitorToken}`,
            },
            body: JSON.stringify({
              nameEnglish: studentBefore.nameEnglish,
              studentId: studentBefore.studentId,
              email: studentBefore.email,
              accountStatus: "PENDING_ACTIVATION",
              isActive: true,
            }),
          },
        );
        const updateData = await updateRes.json();
        assert.strictEqual(
          updateRes.status,
          200,
          `Update failed: ${JSON.stringify(updateData)}`,
        );
        assert.strictEqual(
          updateData.student.accountStatus,
          "PENDING_ACTIVATION",
        );
        assert.strictEqual(updateData.student.activatedAt, null);

        const studentAfter = db.findUserByStudentId(testStudentId);
        assert.strictEqual(studentAfter.accountStatus, "PENDING_ACTIVATION");
        assert.strictEqual(studentAfter.passwordHash, null);
        assert.strictEqual(studentAfter.activatedAt, null);
        assert.strictEqual(studentAfter.emailVerified, false);

        // Student can request activation again now that status is PENDING_ACTIVATION
        const reactivateReqRes = await fetch(
          `${baseUrl}/auth/activate/request`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              studentId: testStudentId,
              email: testPersonalEmail,
              dateOfBirth: "2004-06-18",
              acknowledgeRisk: true,
            }),
          },
        );
        assert.strictEqual(reactivateReqRes.status, 200);
      },
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
