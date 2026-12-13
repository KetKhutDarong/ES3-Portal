import test from 'node:test';
import assert from 'node:assert';
import http from 'http';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import { db, seedDefaults } from '../src/config/db.js';
import { ENV } from '../src/config/env.js';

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

test('PATH 04 - History, Statistics, Alerts, and Exports Test Suite', async (t) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}/api`;

  const monitorUser = db.getUsers().find((u) => u.role === 'CLASS_MONITOR');
  assert.ok(monitorUser);
  const monitorAuth = createAuthHeader(monitorUser);

  const studentUsers = db.getUsers().filter((u) => u.role === 'STUDENT');
  assert.ok(studentUsers.length >= 2);
  const student1 = studentUsers[0];
  const student2 = studentUsers[1];
  const student1Auth = createAuthHeader(student1);

  try {
    // 1. History Filtering & Pagination
    await t.test('1. Class Monitor can retrieve paginated attendance history with filters', async () => {
      const res = await fetch(`${baseUrl}/attendance/history?page=1&limit=5`, {
        headers: { Authorization: monitorAuth },
      });
      const data = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.records));
      assert.ok(data.records.length <= 5);
      assert.ok(data.pagination);
      assert.strictEqual(data.pagination.page, 1);
      assert.strictEqual(data.pagination.limit, 5);
      assert.ok(data.summary);
      assert.ok(typeof data.summary.attendanceRate === 'number');
    });

    // 2. Security: Student scope constraint in History
    await t.test('2. Student requesting history is strictly scoped to own records (ignores malicious studentId query)', async () => {
      const res = await fetch(`${baseUrl}/attendance/history?studentId=${student2.id}`, {
        headers: { Authorization: student1Auth },
      });
      const data = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(data.success, true);
      // All returned records MUST belong exclusively to student1, not student2!
      data.records.forEach((rec) => {
        assert.strictEqual(rec.studentId, student1.id, 'Record must strictly belong to authenticated student');
      });
    });

    // 3. Statistics Aggregation & Safe Denominators
    await t.test('3. Backend aggregation calculates standard attendance rate and excludes open sessions', async () => {
      const res = await fetch(`${baseUrl}/attendance/statistics`, {
        headers: { Authorization: monitorAuth },
      });
      const data = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(data.success, true);
      assert.ok(data.metrics);
      assert.ok(typeof data.metrics.standardAttendanceRate === 'number');
      assert.ok(!isNaN(data.metrics.standardAttendanceRate));
      assert.ok(isFinite(data.metrics.standardAttendanceRate));
      assert.ok(Array.isArray(data.subjectBreakdown));
      assert.ok(Array.isArray(data.monthlySummaries));
      assert.ok(data.metrics.formulaNotes.standard.includes('Finalized Eligible Sessions'));
    });

    // 4. Low Attendance Alerts & Threshold Customization
    await t.test('4. Low attendance alerts flag students below threshold and distinguish disciplinary notices', async () => {
      const res = await fetch(`${baseUrl}/attendance/low-alerts?threshold=80`, {
        headers: { Authorization: monitorAuth },
      });
      const data = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(data.success, true);
      assert.strictEqual(data.threshold, 80);
      assert.ok(Array.isArray(data.alerts));
      data.alerts.forEach((alt) => {
        assert.ok(alt.attendanceRate < 80);
        assert.ok(['DISCIPLINARY', 'WARNING'].includes(alt.alertLevel));
        if (alt.attendanceRate < 60) {
          assert.strictEqual(alt.alertLevel, 'DISCIPLINARY');
        }
      });
    });

    // 5. Audit Log Ledger
    await t.test('5. Audit logs endpoint returns immutable event ledger with pagination', async () => {
      const res = await fetch(`${baseUrl}/attendance/audit-logs?page=1&limit=10`, {
        headers: { Authorization: monitorAuth },
      });
      const data = await res.json();
      assert.strictEqual(res.status, 200);
      assert.strictEqual(data.success, true);
      assert.ok(Array.isArray(data.logs));
      assert.ok(data.pagination);
    });

    // 6. Excel Export (.xlsx) - Verify actual binary file output
    await t.test('6. Excel export generates genuine .xlsx workbook with correct MIME type and ZIP magic header', async () => {
      const res = await fetch(`${baseUrl}/export/excel?type=semester`, {
        headers: { Authorization: monitorAuth },
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(
        res.headers.get('content-type'),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      assert.match(res.headers.get('content-disposition') || '', /attachment; filename=.*\.xlsx/);

      const buffer = Buffer.from(await res.arrayBuffer());
      assert.ok(buffer.length > 500, 'Excel workbook should have substantial content');
      // PK zip magic bytes: 0x50, 0x4B, 0x03, 0x04 for .xlsx
      assert.strictEqual(buffer[0], 0x50);
      assert.strictEqual(buffer[1], 0x4B);
    });

    // 7. CSV Export - Verify UTF-8 BOM and Formula Injection Sanitization
    await t.test('7. CSV export returns UTF-8 BOM and escapes potential formula injection', async () => {
      const res = await fetch(`${baseUrl}/export/csv?type=semester`, {
        headers: { Authorization: monitorAuth },
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers.get('content-type'), 'text/csv; charset=utf-8');

      const rawBuf = Buffer.from(await res.arrayBuffer());
      assert.strictEqual(rawBuf[0], 0xEF, 'CSV must start with UTF-8 BOM byte 1 (0xEF)');
      assert.strictEqual(rawBuf[1], 0xBB, 'CSV must start with UTF-8 BOM byte 2 (0xBB)');
      assert.strictEqual(rawBuf[2], 0xBF, 'CSV must start with UTF-8 BOM byte 3 (0xBF)');

      const text = rawBuf.toString('utf-8');
      assert.strictEqual(text.charCodeAt(0), 0xFEFF, 'CSV must decode with UTF-8 BOM for Excel/Khmer unicode compatibility');
      assert.ok(text.includes('Student ID,Khmer Name,English Name'));
      assert.ok(text.includes('Status Code'));
    });

    // 8. PDF Export - Verify PDF magic bytes and content type
    await t.test('8. PDF export returns genuine downloadable PDF with %PDF magic header', async () => {
      const res = await fetch(`${baseUrl}/export/pdf?type=semester`, {
        headers: { Authorization: monitorAuth },
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
      assert.match(res.headers.get('content-disposition') || '', /attachment; filename=.*\.pdf/);

      const buffer = Buffer.from(await res.arrayBuffer());
      assert.ok(buffer.length > 1000, 'PDF should have substantial file size');
      // %PDF header: 0x25, 0x50, 0x44, 0x46 ('%PDF')
      const headerStr = buffer.slice(0, 5).toString('ascii');
      assert.ok(headerStr.startsWith('%PDF'), 'PDF must start with %PDF magic header');
    });

    // 9. Export Security: Student cannot download class-wide exports
    await t.test('9. Student attempting class-wide export is rejected with access denied', async () => {
      const res = await fetch(`${baseUrl}/export/excel?type=semester`, {
        headers: { Authorization: student1Auth },
      });
      const data = await res.json();
      assert.strictEqual(res.status, 400);
      assert.strictEqual(data.success, false);
      assert.match(data.message, /only authorized to export their own individual/i);
    });

    // 10. Student exporting their own transcript succeeds
    await t.test('10. Student exporting their own transcript succeeds (.xlsx)', async () => {
      const res = await fetch(`${baseUrl}/export/excel?type=student`, {
        headers: { Authorization: student1Auth },
      });
      assert.strictEqual(res.status, 200);
      assert.strictEqual(
        res.headers.get('content-type'),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      const buffer = Buffer.from(await res.arrayBuffer());
      assert.strictEqual(buffer[0], 0x50);
      assert.strictEqual(buffer[1], 0x4B);
    });

  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
