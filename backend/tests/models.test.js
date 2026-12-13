import test from 'node:test';
import assert from 'node:assert';
import { User, Subject, Semester, AttendanceRecord } from '../src/models/index.js';

test('User Model: should enforce required English name and conditional passwordHash', () => {
  const emptyUser = new User({});
  const emptyErr = emptyUser.validateSync();
  assert.ok(emptyErr?.errors?.nameEnglish, 'English name should be required');

  const activeNoPass = new User({
    nameEnglish: 'Test Student',
    accountStatus: 'ACTIVE',
  });
  const activeErr = activeNoPass.validateSync();
  assert.ok(activeErr?.errors?.passwordHash, 'Password hash should be required for active accounts');

  const pendingStudent = new User({
    nameEnglish: 'Pending Student',
    studentId: 'STU-PENDING-01',
    accountStatus: 'PENDING_ACTIVATION',
    dateOfBirth: '2004-06-15',
  });
  const pendingErr = pendingStudent.validateSync();
  assert.strictEqual(pendingErr, undefined, 'Pending student without email or password should be valid');
});

test('User Model: should never include passwordHash in JSON serialization', () => {
  const user = new User({
    nameEnglish: 'Test Student',
    email: 'test@university.edu',
    passwordHash: 'secret_hash_value_123',
    role: 'STUDENT',
  });

  const json = user.toJSON();
  assert.strictEqual(json.passwordHash, undefined, 'passwordHash must be stripped from toJSON');
});

test('Semester Model: should fail validation if startDate >= endDate', () => {
  const semester = new Semester({
    name: 'Invalid Semester',
    academicYear: '2025-2026',
    startDate: new Date('2026-05-01'),
    endDate: new Date('2026-01-01'), // Earlier than start!
  });

  const err = semester.validateSync();
  assert.ok(err?.errors?.endDate, 'Should reject inverted date range');
});

test('AttendanceRecord Model: should support exact 4 statuses (Pr, P, E, A)', () => {
  const allowed = ['PRESENT', 'PERMISSION', 'EXCUSED', 'ABSENT'];

  allowed.forEach((status) => {
    const record = new AttendanceRecord({
      sessionId: '507f191e810c19729de860ea',
      studentId: '507f191e810c19729de860eb',
      status,
    });
    const err = record.validateSync();
    assert.strictEqual(err, undefined, `Status ${status} should pass validation`);
  });

  const invalidRecord = new AttendanceRecord({
    sessionId: '507f191e810c19729de860ea',
    studentId: '507f191e810c19729de860eb',
    status: 'UNKNOWN_STATUS',
  });
  const err = invalidRecord.validateSync();
  assert.ok(err?.errors?.status, 'Invalid status should be rejected');
});
