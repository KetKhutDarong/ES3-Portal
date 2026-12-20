import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { db } from '../config/db.js';
import { ROLES } from '../constants/roles.js';
import { ATTENDANCE_STATUS, STATUS_CODE_MAP, STATUS_DESCRIPTIONS } from '../constants/status.js';
import {
  exportAttendanceReportExcel,
  exportAttendanceReportPdf,
  exportAttendanceReportCsv,
} from './reportController.js';

/**
 * Formula Injection Protection:
 * Spreadsheet software (Excel, LibreOffice, Google Sheets) interprets cells starting with
 * '=', '+', '-', or '@' as executable formulas. Prepending a single quote prevents CSV/Excel injection.
 */
function sanitizeFormulaInjection(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Prepare attendance report data based on report type & filters
 */
function compileReportDataset(type, params, currentUser) {
  const { sessionId, subjectId, semesterId, month, studentId } = params;
  const isStudent = currentUser.role === ROLES.STUDENT;

  // Security enforcement: Students can ONLY export their own records
  if (isStudent && type !== 'student') {
    throw new Error('Access denied. Students are only authorized to export their own individual attendance transcript.');
  }

  const targetStudentId = isStudent ? currentUser.id : studentId;

  const users = db.getUsers();
  const subjects = db.getSubjects();
  const semesters = db.getSemesters();
  let sessions = db.getSessions().filter((s) => s.status !== 'CANCELLED');
  let records = db.getAttendanceRecords();

  if (semesterId) {
    sessions = sessions.filter((s) => s.semesterId === semesterId);
  }
  if (subjectId) {
    sessions = sessions.filter((s) => s.subjectId === subjectId);
  }
  if (month) {
    sessions = sessions.filter((s) => s.sessionDate.startsWith(month));
  }

  sessions.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));

  // 1. SESSION-SPECIFIC REPORT
  if (type === 'session' && sessionId) {
    const session = db.findSessionById(sessionId);
    if (!session) throw new Error('Session not found');

    const subject = subjects.find((s) => s.id === session.subjectId);
    const semester = semesters.find((s) => s.id === session.semesterId);
    const enrollments = db.getEnrollmentsBySubject(session.subjectId);
    const sessionRecords = records.filter((r) => r.sessionId === session.id);

    const rows = enrollments.map((enr, idx) => {
      const student = users.find((u) => u.id === enr.studentId);
      const rec = sessionRecords.find((r) => r.studentId === enr.studentId);
      const isBeforeJoin = Boolean(student?.joinedDate && session.sessionDate < student.joinedDate);
      const statusCode = rec
        ? STATUS_CODE_MAP[rec.status] || 'A'
        : isBeforeJoin
        ? '-'
        : session.status === 'CLOSED'
        ? 'A'
        : '-';
      const statusLabel = rec
        ? STATUS_DESCRIPTIONS[statusCode] || rec.status
        : isBeforeJoin
        ? 'Not Yet Joined'
        : session.status === 'CLOSED'
        ? 'Absent'
        : 'Unmarked';

      return {
        no: idx + 1,
        studentId: sanitizeFormulaInjection(student?.studentId || 'N/A'),
        nameKhmer: sanitizeFormulaInjection(student?.nameKhmer || ''),
        nameEnglish: sanitizeFormulaInjection(student?.nameEnglish || student?.name || 'Unknown'),
        gender: sanitizeFormulaInjection(student?.gender || 'N/A'),
        subjectCode: sanitizeFormulaInjection(subject?.code || 'N/A'),
        subjectName: sanitizeFormulaInjection(subject?.name || 'Class'),
        sessionDate: session.sessionDate,
        sessionTitle: sanitizeFormulaInjection(session.topic),
        statusCode,
        statusLabel,
        checkInTime: rec?.checkInTime ? new Date(rec.checkInTime).toLocaleTimeString() : '-',
        method: rec?.method || '-',
      };
    });

    return {
      title: `Session Attendance: ${subject?.code || 'Class'} - ${session.sessionDate}`,
      subtitle: `${subject?.name || ''} · ${semester?.name || ''} · Room: ${subject?.room || 'TBA'}`,
      filename: `Attendance_Session_${subject?.code || 'Class'}_${session.sessionDate}`,
      rows,
      summary: {
        total: rows.length,
        present: rows.filter((r) => r.statusCode === 'Pr').length,
        permission: rows.filter((r) => r.statusCode === 'P').length,
        excused: rows.filter((r) => r.statusCode === 'E').length,
        absent: rows.filter((r) => r.statusCode === 'A').length,
      },
    };
  }

  // 2. STUDENT TRANSCRIPT REPORT
  if (type === 'student' && targetStudentId) {
    const student = users.find((u) => u.id === targetStudentId);
    if (!student) throw new Error('Student not found');

    const studentRecords = records.filter((r) => r.studentId === targetStudentId);
    const rows = sessions.map((s, idx) => {
      const sub = subjects.find((sb) => sb.id === s.subjectId);
      const rec = studentRecords.find((r) => r.sessionId === s.id);
      const isBeforeJoin = Boolean(student?.joinedDate && s.sessionDate < student.joinedDate);
      const statusCode = rec
        ? STATUS_CODE_MAP[rec.status] || 'A'
        : isBeforeJoin
        ? '-'
        : s.status === 'CLOSED'
        ? 'A'
        : '-';
      const statusLabel = rec
        ? STATUS_DESCRIPTIONS[statusCode] || rec.status
        : isBeforeJoin
        ? 'Not Yet Joined'
        : s.status === 'CLOSED'
        ? 'Absent'
        : 'Unmarked';

      return {
        no: idx + 1,
        studentId: sanitizeFormulaInjection(student.studentId || 'N/A'),
        nameKhmer: sanitizeFormulaInjection(student.nameKhmer || ''),
        nameEnglish: sanitizeFormulaInjection(student.nameEnglish || student.name),
        gender: sanitizeFormulaInjection(student.gender || 'N/A'),
        subjectCode: sanitizeFormulaInjection(sub?.code || 'N/A'),
        subjectName: sanitizeFormulaInjection(sub?.name || 'Class'),
        sessionDate: s.sessionDate,
        sessionTitle: sanitizeFormulaInjection(s.topic),
        statusCode,
        statusLabel,
        checkInTime: rec?.checkInTime ? new Date(rec.checkInTime).toLocaleTimeString() : '-',
        method: rec?.method || '-',
      };
    });

    const prCount = rows.filter((r) => r.statusCode === 'Pr').length;
    const closedCount = rows.filter((r) => r.statusCode !== '-').length;
    const rate = closedCount > 0 ? Math.round((prCount / closedCount) * 100) : 100;

    return {
      title: `Student Attendance Transcript: ${student.nameEnglish || student.name}`,
      subtitle: `Student ID: ${student.studentId || 'N/A'} · Major: ${student.major || 'Computer Science'}`,
      filename: `Attendance_Student_${student.studentId || 'ID'}_${Date.now()}`,
      rows,
      summary: {
        total: rows.length,
        present: prCount,
        permission: rows.filter((r) => r.statusCode === 'P').length,
        excused: rows.filter((r) => r.statusCode === 'E').length,
        absent: rows.filter((r) => r.statusCode === 'A').length,
        attendanceRate: `${rate}%`,
      },
    };
  }

  // 3. CLASS-WIDE SEMESTER / SUBJECT / MONTHLY MATRIX
  const enrolledStudents = users.filter((u) => u.role === ROLES.STUDENT);

  const rows = [];
  let rowNo = 1;

  enrolledStudents.forEach((stu) => {
    sessions.forEach((s) => {
      const sub = subjects.find((sb) => sb.id === s.subjectId);
      const rec = records.find((r) => r.sessionId === s.id && r.studentId === stu.id);
      const isBeforeJoin = Boolean(stu.joinedDate && s.sessionDate < stu.joinedDate);
      const statusCode = rec
        ? STATUS_CODE_MAP[rec.status] || 'A'
        : isBeforeJoin
        ? '-'
        : s.status === 'CLOSED'
        ? 'A'
        : '-';
      const statusLabel = rec
        ? STATUS_DESCRIPTIONS[statusCode] || rec.status
        : isBeforeJoin
        ? 'Not Yet Joined'
        : s.status === 'CLOSED'
        ? 'Absent'
        : 'Unmarked';

      rows.push({
        no: rowNo++,
        studentId: sanitizeFormulaInjection(stu.studentId || 'N/A'),
        nameKhmer: sanitizeFormulaInjection(stu.nameKhmer || ''),
        nameEnglish: sanitizeFormulaInjection(stu.nameEnglish || stu.name),
        gender: sanitizeFormulaInjection(stu.gender || 'N/A'),
        subjectCode: sanitizeFormulaInjection(sub?.code || 'N/A'),
        subjectName: sanitizeFormulaInjection(sub?.name || 'Class'),
        sessionDate: s.sessionDate,
        sessionTitle: sanitizeFormulaInjection(s.topic),
        statusCode,
        statusLabel,
        checkInTime: rec?.checkInTime ? new Date(rec.checkInTime).toLocaleTimeString() : '-',
        method: rec?.method || '-',
      });
    });
  });

  const matrixSummary = enrolledStudents.map((stu) => {
    const stuRecs = records.filter((r) => r.studentId === stu.id && sessions.some((s) => s.id === r.sessionId));
    const pr = stuRecs.filter((r) => r.status === ATTENDANCE_STATUS.PRESENT).length;
    const p = stuRecs.filter((r) => r.status === ATTENDANCE_STATUS.PERMISSION).length;
    const e = stuRecs.filter((r) => r.status === ATTENDANCE_STATUS.EXCUSED).length;
    const recordedSessionIds = new Set(stuRecs.map((r) => r.sessionId));
    const eligibleClosedSessions = sessions.filter(
      (s) => s.status === 'CLOSED' && (!stu.joinedDate || s.sessionDate >= stu.joinedDate)
    );
    const missingEligibleClosed = eligibleClosedSessions.filter((s) => !recordedSessionIds.has(s.id)).length;
    const a = stuRecs.filter((r) => r.status === ATTENDANCE_STATUS.ABSENT).length + missingEligibleClosed;
    const totalEligibleCount = Math.max(eligibleClosedSessions.length, pr + p + e + a);
    const rate = totalEligibleCount > 0 ? Math.round((pr / totalEligibleCount) * 100) : 100;

    return {
      'Student ID': sanitizeFormulaInjection(stu.studentId || 'N/A'),
      'Student Name (EN)': sanitizeFormulaInjection(stu.nameEnglish || stu.name),
      'Student Name (KH)': sanitizeFormulaInjection(stu.nameKhmer || ''),
      'Gender': sanitizeFormulaInjection(stu.gender || 'N/A'),
      'Total Sessions': totalEligibleCount,
      'Present (Pr)': pr,
      'Permission (P)': p,
      'Excused (E)': e,
      'Absent (A)': a,
      'Attendance Rate': `${rate}%`,
    };
  });

  return {
    title: 'University Class Attendance Register',
    subtitle: `Total Students: ${enrolledStudents.length} · Total Sessions: ${sessions.length}`,
    filename: `Attendance_Report_${month || semesterId || 'All'}_${Date.now()}`,
    rows,
    matrixSummary,
    summary: {
      total: rows.length,
      present: rows.filter((r) => r.statusCode === 'Pr').length,
      permission: rows.filter((r) => r.statusCode === 'P').length,
      excused: rows.filter((r) => r.statusCode === 'E').length,
      absent: rows.filter((r) => r.statusCode === 'A').length,
    },
  };
}

// ==========================================
// EXCEL EXPORT (.xlsx)
// ==========================================

export async function exportExcel(req, res) {
  try {
    const { type = 'semester', report } = req.query;
    if (type === 'student_report' || report === 'student_attendance') {
      return exportAttendanceReportExcel(req, res);
    }
    const dataset = compileReportDataset(type, req.query, req.user);

    const workbook = XLSX.utils.book_new();

    // Sheet 1: Detailed Records
    const detailData = dataset.rows.map((r) => ({
      'No.': r.no,
      'Student ID': r.studentId,
      'Khmer Name': r.nameKhmer,
      'English Name': r.nameEnglish,
      'Gender': r.gender,
      'Subject Code': r.subjectCode,
      'Subject Name': r.subjectName,
      'Session Date': r.sessionDate,
      'Session Title': r.sessionTitle,
      'Status Code': r.statusCode,
      'Status Description': r.statusLabel,
      'Check-in Time': r.checkInTime,
      'Method': r.method,
    }));

    const worksheet = XLSX.utils.json_to_sheet(detailData);

    // Set proper column widths
    worksheet['!cols'] = [
      { wch: 6 },  // No
      { wch: 14 }, // Student ID
      { wch: 18 }, // Khmer Name
      { wch: 22 }, // English Name
      { wch: 10 }, // Gender
      { wch: 14 }, // Subject Code
      { wch: 28 }, // Subject Name
      { wch: 14 }, // Date
      { wch: 28 }, // Title
      { wch: 12 }, // Code
      { wch: 20 }, // Description
      { wch: 16 }, // Time
      { wch: 16 }, // Method
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Attendance Records');

    // Sheet 2: Matrix Summary if available
    if (dataset.matrixSummary && dataset.matrixSummary.length > 0) {
      const summarySheet = XLSX.utils.json_to_sheet(dataset.matrixSummary);
      summarySheet['!cols'] = [
        { wch: 14 },
        { wch: 22 },
        { wch: 18 },
        { wch: 10 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 14 },
        { wch: 16 },
      ];
      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Roster Performance Summary');
    }

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${dataset.filename}.xlsx"`);
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// ==========================================
// CSV EXPORT (RFC 4180 with UTF-8 BOM)
// ==========================================

export async function exportCsv(req, res) {
  try {
    const { type = 'semester', report } = req.query;
    if (type === 'student_report' || report === 'student_attendance') {
      return exportAttendanceReportCsv(req, res);
    }
    const dataset = compileReportDataset(type, req.query, req.user);

    const columns = [
      'No.',
      'Student ID',
      'Khmer Name',
      'English Name',
      'Gender',
      'Subject Code',
      'Subject Name',
      'Session Date',
      'Session Title',
      'Status Code',
      'Status Description',
      'Check-in Time',
      'Method',
    ];

    const escapeCsv = (val) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    // Columns definition
    const csvLines = [columns.map(escapeCsv).join(',')];

    dataset.rows.forEach((r) => {
      const row = [
        r.no,
        r.studentId,
        r.nameKhmer,
        r.nameEnglish,
        r.gender,
        r.subjectCode,
        r.subjectName,
        r.sessionDate,
        r.sessionTitle,
        r.statusCode,
        r.statusLabel,
        r.checkInTime,
        r.method,
      ];
      csvLines.push(row.map(escapeCsv).join(','));
    });

    const csvContent = csvLines.join('\r\n');
    // Prepend UTF-8 BOM (0xEF, 0xBB, 0xBF) as raw binary bytes for Microsoft Excel and Khmer character encoding compatibility
    const bomBuffer = Buffer.from([0xEF, 0xBB, 0xBF]);
    const fileBuffer = Buffer.concat([bomBuffer, Buffer.from(csvContent, 'utf-8')]);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${dataset.filename}.csv"`);
    res.send(fileBuffer);
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// ==========================================
// PDF EXPORT
// ==========================================

export async function exportPdf(req, res) {
  try {
    const { type = 'semester', report } = req.query;
    if (type === 'student_report' || report === 'student_attendance') {
      return exportAttendanceReportPdf(req, res);
    }
    const dataset = compileReportDataset(type, req.query, req.user);

    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: 'a4',
    });

    // Header
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text(dataset.title.toUpperCase(), 14, 15);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139); // slate-500
    doc.text(dataset.subtitle, 14, 21);
    doc.text(`Official Academic Class Export · Generated on: ${new Date().toLocaleString()}`, 14, 26);

    const headers = [
      'No.',
      'Student ID',
      'Name',
      'Course',
      'Date',
      'Topic',
      'Status',
      'Time',
      'Method',
    ];

    const body = dataset.rows.map((r) => [
      r.no,
      r.studentId,
      r.nameEnglish,
      r.subjectCode,
      r.sessionDate,
      r.sessionTitle.slice(0, 20),
      r.statusCode,
      r.checkInTime,
      r.method,
    ]);

    autoTable(doc, {
      startY: 30,
      head: [headers],
      body,
      theme: 'grid',
      styles: {
        fontSize: 8,
        cellPadding: 2,
        font: 'helvetica',
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
      },
      columnStyles: {
        0: { cellWidth: 10, halign: 'center' },
        1: { cellWidth: 24, fontStyle: 'bold' },
        2: { cellWidth: 38 },
        3: { cellWidth: 20 },
        4: { cellWidth: 24 },
        6: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 6) {
          const val = data.cell.raw;
          if (val === 'Pr') {
            data.cell.styles.textColor = [22, 101, 52];
            data.cell.styles.fillColor = [240, 253, 244];
          } else if (val === 'P') {
            data.cell.styles.textColor = [3, 105, 161];
            data.cell.styles.fillColor = [240, 249, 255];
          } else if (val === 'E') {
            data.cell.styles.textColor = [180, 83, 9];
            data.cell.styles.fillColor = [254, 252, 232];
          } else if (val === 'A') {
            data.cell.styles.textColor = [190, 18, 60];
            data.cell.styles.fillColor = [255, 241, 242];
          }
        }
      },
    });

    const pdfBuffer = Buffer.from(doc.output('arraybuffer'));

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${dataset.filename}.pdf"`);
    res.send(pdfBuffer);
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
}

// Matrix Data for Frontend Preview
export async function getMatrixData(req, res) {
  try {
    const { semesterId } = req.query;
    const dataset = compileReportDataset('semester', { semesterId }, req.user);
    res.json({
      success: true,
      title: dataset.title,
      summary: dataset.summary,
      matrixSummary: dataset.matrixSummary,
      rows: dataset.rows,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
}
