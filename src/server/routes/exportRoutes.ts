import { Router, Response } from 'express';
import * as XLSX from 'xlsx';
import { db, STATUS_CODE_MAP } from '../db.js';
import { requireAuth, requireMonitor, AuthRequest } from '../auth.js';

const router = Router();

interface MatrixRow {
  'Student ID': string;
  'Student Name': string;
  [sessionKey: string]: string | number;
  'Total Present (Pr)': number;
  'Total Permission (P)': number;
  'Total Excused (E)': number;
  'Total Absent (A)': number;
  'Attendance %': string;
}

// Helper to build matrix data
function buildAttendanceMatrix(semesterId?: string) {
  let sessions = db.getSessions();
  if (semesterId) {
    sessions = sessions.filter((s) => s.semesterId === semesterId);
  }
  // Sort sessions chronologically
  sessions.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));

  const subjects = db.getSubjects();
  const students = db.getUsers().filter((u) => u.role === 'STUDENT');
  const allRecords = db.getAttendanceRecords();

  const sessionHeaders = sessions.map((s) => {
    const sub = subjects.find((sb) => sb.id === s.subjectId);
    return {
      id: s.id,
      label: `${s.sessionDate} (${sub?.code || 'Class'})`,
    };
  });

  const matrix: MatrixRow[] = students.map((stu) => {
    const row: MatrixRow = {
      'Student ID': stu.studentId || 'N/A',
      'Student Name': stu.name,
      'Total Present (Pr)': 0,
      'Total Permission (P)': 0,
      'Total Excused (E)': 0,
      'Total Absent (A)': 0,
      'Attendance %': '100%',
    };

    let pr = 0;
    let p = 0;
    let e = 0;
    let a = 0;

    sessionHeaders.forEach((sh) => {
      const rec = allRecords.find((r) => r.sessionId === sh.id && r.studentId === stu.id);
      if (rec) {
        const code = STATUS_CODE_MAP[rec.status];
        row[sh.label] = code;
        if (rec.status === 'PRESENT') pr++;
        else if (rec.status === 'PERMISSION') p++;
        else if (rec.status === 'EXCUSED') e++;
        else if (rec.status === 'ABSENT') a++;
      } else {
        row[sh.label] = '-';
      }
    });

    const totalSessions = sessions.length;
    const rate = totalSessions > 0 ? Math.round((pr / totalSessions) * 100) : 100;

    row['Total Present (Pr)'] = pr;
    row['Total Permission (P)'] = p;
    row['Total Excused (E)'] = e;
    row['Total Absent (A)'] = a;
    row['Attendance %'] = `${rate}%`;

    return row;
  });

  return { sessionHeaders, matrix, totalSessions: sessions.length, totalStudents: students.length };
}

// GET /api/export/matrix-data - JSON for client-side PDF and report display
router.get('/matrix-data', requireAuth, requireMonitor, (req: AuthRequest, res: Response) => {
  const { semesterId } = req.query;
  const data = buildAttendanceMatrix(semesterId as string | undefined);
  res.json({ success: true, ...data });
});

// GET /api/export/csv - CSV format with RFC 4180 escaping and UTF-8 BOM
router.get('/csv', requireAuth, requireMonitor, (req: AuthRequest, res: Response) => {
  const { semesterId } = req.query;
  const { sessionHeaders, matrix } = buildAttendanceMatrix(semesterId as string | undefined);

  // Column headers
  const columns = [
    'Student ID',
    'Student Name',
    ...sessionHeaders.map((sh) => sh.label),
    'Total Present (Pr)',
    'Total Permission (P)',
    'Total Excused (E)',
    'Total Absent (A)',
    'Attendance %',
  ];

  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const csvRows: string[] = [];
  // UTF-8 BOM for Microsoft Excel compatibility
  csvRows.push('\uFEFF' + columns.map(escapeCsv).join(','));

  matrix.forEach((row) => {
    const rowValues = columns.map((col) => escapeCsv(row[col]));
    csvRows.push(rowValues.join(','));
  });

  // Attendance legend at the bottom
  csvRows.push('');
  csvRows.push(escapeCsv('ATTENDANCE STATUS LEGEND:'));
  csvRows.push(escapeCsv('Pr = Present (QR check-in or confirmed by monitor)'));
  csvRows.push(escapeCsv('P = Permission (Prior requested and approved)'));
  csvRows.push(escapeCsv('E = Excused (Documented excuse / medical note)'));
  csvRows.push(escapeCsv('A = Absent (Unexcused missing)'));
  csvRows.push(escapeCsv(`Exported on: ${new Date().toISOString()}`));

  const csvOutput = csvRows.join('\r\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="attendance-report-${Date.now()}.csv"`);
  res.status(200).send(csvOutput);
});

// GET /api/export/excel - Native .xlsx workbook export
router.get('/excel', requireAuth, requireMonitor, (req: AuthRequest, res: Response) => {
  const { semesterId } = req.query;
  const { matrix } = buildAttendanceMatrix(semesterId as string | undefined);

  // Create workbook
  const wb = XLSX.utils.book_new();

  // Sheet 1: Matrix
  const wsMatrix = XLSX.utils.json_to_sheet(matrix);
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Attendance Matrix');

  // Sheet 2: Legend & System Meta
  const legendData = [
    { Code: 'Pr', Status: 'Present', Rule: 'Recorded via QR scan or monitor verification' },
    { Code: 'P', Status: 'Permission', Rule: 'Approved in advance with notice' },
    { Code: 'E', Status: 'Excused', Rule: 'Official medical or administrative waiver' },
    { Code: 'A', Status: 'Absent', Rule: 'Unexcused non-attendance' },
    { Code: '-', Status: 'Not Enrolled / Pre-session', Rule: 'No session held' },
  ];
  const wsLegend = XLSX.utils.json_to_sheet(legendData);
  XLSX.utils.book_append_sheet(wb, wsLegend, 'Status Legend');

  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="attendance-report-${Date.now()}.xlsx"`);
  res.status(200).send(buf);
});

export default router;
