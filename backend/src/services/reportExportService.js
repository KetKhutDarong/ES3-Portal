import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import path from 'path';
import fs from 'fs';
import { db } from '../config/db.js';
import { ROLES } from '../constants/roles.js';
import { ATTENDANCE_STATUS } from '../constants/status.js';

const FONT_REGULAR = path.resolve('backend/src/assets/fonts/NotoSansKhmer-Regular.ttf');
const FONT_BOLD = path.resolve('backend/src/assets/fonts/NotoSansKhmer-Bold.ttf');

/**
 * Format gender for standardized university reports (M / F)
 */
function formatGender(gender) {
  if (!gender) return 'N/A';
  const g = String(gender).trim().toUpperCase();
  if (g === 'MALE' || g === 'M') return 'M';
  if (g === 'FEMALE' || g === 'F') return 'F';
  if (g === 'OTHER' || g === 'O') return 'Other';
  return gender;
}

/**
 * Sanitize strings against spreadsheet formula injection (prepends single quote)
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
 * Compile subject-by-subject student attendance report dataset with real database records
 */
export function compileStudentAttendanceReport(params = {}, currentUser) {
  const { academicYear, academicYearId, semesterId, subjectId, startDate, endDate } = params;

  // Security check: Only Class Monitor and faculty can generate attendance reports
  if (currentUser && currentUser.role === ROLES.STUDENT) {
    throw new Error('Access denied. Only Class Monitors and faculty can generate class-wide attendance reports.');
  }

  // Mandatory Subject selection rule:
  // Each exported file must contain attendance data for ONE selected subject only.
  if (!subjectId || subjectId === 'all') {
    throw new Error('A specific subject must be selected. Exporting across all subjects simultaneously is not permitted.');
  }

  const allSubjects = db.getSubjects();
  const targetSubject = allSubjects.find((s) => s.id === subjectId);
  if (!targetSubject) {
    throw new Error(`Subject with ID "${subjectId}" was not found.`);
  }

  const allSemesters = db.getSemesters();
  let targetSemester = null;

  if (semesterId) {
    targetSemester = allSemesters.find((s) => s.id === semesterId);
    if (!targetSemester) {
      throw new Error(`Semester with ID "${semesterId}" was not found.`);
    }
    // Verify subject belongs to the selected semester
    if (targetSubject.semesterId && targetSubject.semesterId !== targetSemester.id) {
      throw new Error(`Subject "${targetSubject.name}" (${targetSubject.code}) does not belong to semester "${targetSemester.name}".`);
    }
  } else if (targetSubject.semesterId) {
    targetSemester = allSemesters.find((s) => s.id === targetSubject.semesterId);
  }

  if (!targetSemester) {
    targetSemester = allSemesters.find((s) => s.isActive) || allSemesters[0] || null;
  }

  // Cross-check academic year if supplied
  const selectedYear = academicYear || academicYearId;
  if (selectedYear && targetSemester?.academicYear && targetSemester.academicYear !== selectedYear) {
    throw new Error(`Semester "${targetSemester.name}" does not belong to Academic Year "${selectedYear}".`);
  }

  // Filter sessions strictly for this subject (exclude CANCELLED / Lecturer Leave sessions)
  let sessions = db.getSessions().filter((s) => s.subjectId === targetSubject.id && s.status !== 'CANCELLED');
  if (targetSemester) {
    sessions = sessions.filter((s) => s.semesterId === targetSemester.id);
  }
  if (startDate) {
    sessions = sessions.filter((s) => s.sessionDate >= startDate);
  }
  if (endDate) {
    sessions = sessions.filter((s) => s.sessionDate <= endDate);
  }

  sessions.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));
  const sessionIds = new Set(sessions.map((s) => s.id));

  const allRecords = db.getAttendanceRecords();
  const filteredRecords = allRecords.filter((r) => sessionIds.has(r.sessionId));

  // Identify students enrolled in this specific subject
  const allUsers = db.getUsers();
  const allEnrollments = db.getEnrollments();
  const subjectEnrollments = allEnrollments.filter(
    (e) => e.subjectId === targetSubject.id && e.status === 'ENROLLED'
  );
  const enrolledStudentIds = new Set(subjectEnrollments.map((e) => e.studentId));
  const totalEnrolledStudents = enrolledStudentIds.size;

  // Also include any student who attended or has records in this subject's sessions
  const includedStudentIds = new Set(enrolledStudentIds);
  filteredRecords.forEach((r) => includedStudentIds.add(r.studentId));

  const eligibleStudents = allUsers.filter(
    (u) => u.role === ROLES.STUDENT && includedStudentIds.has(u.id)
  );

  // Deterministic sorting by Student ID
  eligibleStudents.sort((a, b) => {
    const idA = a.studentId || a.nameEnglish || a.name || '';
    const idB = b.studentId || b.nameEnglish || b.name || '';
    return idA.localeCompare(idB);
  });

  // Calculate student attendance counts & individual Attendance Rate (%)
  let grandTotalPr = 0;
  let grandTotalP = 0;
  let grandTotalE = 0;
  let grandTotalA = 0;

  const rows = eligibleStudents.map((stu, index) => {
    const stuRecords = filteredRecords.filter((r) => r.studentId === stu.id);
    const sessionStatusMap = new Map();
    stuRecords.forEach((r) => {
      sessionStatusMap.set(r.sessionId, r.status);
    });

    let pr = 0;
    let p = 0;
    let e = 0;
    let a = 0;

    sessions.forEach((sess) => {
      const status = sessionStatusMap.get(sess.id);
      if (status === ATTENDANCE_STATUS.PRESENT) {
        pr++;
      } else if (status === ATTENDANCE_STATUS.PERMISSION) {
        p++;
      } else if (status === ATTENDANCE_STATUS.EXCUSED) {
        e++;
      } else if (status === ATTENDANCE_STATUS.ABSENT) {
        a++;
      } else if (sess.status === 'CLOSED') {
        // Skip sessions held before the student's join date (late transfers)
        if (stu.joinedDate && sess.sessionDate < stu.joinedDate) {
          return;
        }
        // Business Rule: Enrolled students in finalized sessions without records are treated as Absent
        if (enrolledStudentIds.has(stu.id)) {
          a++;
        }
      }
    });

    grandTotalPr += pr;
    grandTotalP += p;
    grandTotalE += e;
    grandTotalA += a;

    // Attendance Rate = (Present Count / Total Finalized Eligible Sessions) * 100
    // Total Finalized Eligible Sessions = Pr + P + E + A
    const totalEligibleSessions = pr + p + e + a;
    let attendanceRateNum = null;
    let attendanceRateFormatted = 'N/A';

    if (totalEligibleSessions > 0) {
      attendanceRateNum = Math.round((pr / totalEligibleSessions) * 10000) / 100;
      attendanceRateFormatted = attendanceRateNum.toFixed(2) + '%';
    }

    return {
      no: index + 1,
      nameKhmer: stu.nameKhmer || '',
      nameEnglish: stu.nameEnglish || stu.name || '',
      studentId: stu.studentId || 'N/A',
      joinedDate: stu.joinedDate || null,
      gender: formatGender(stu.gender),
      pr,
      p,
      e,
      a,
      totalEligibleSessions,
      attendanceRate: attendanceRateNum,
      attendanceRateFormatted,
    };
  });

  // Calculate Overall Subject Attendance Rate
  // Overall Attendance Rate = (Grand Total Pr / Total Finalized Eligible Attendance Records) * 100
  // Denominator = Grand Total Pr + Grand Total P + Grand Total E + Grand Total A
  const totalEligibleAttendanceRecords = grandTotalPr + grandTotalP + grandTotalE + grandTotalA;
  let overallAttendanceRateNum = null;
  let overallAttendanceRateFormatted = 'N/A';

  if (totalEligibleAttendanceRecords > 0) {
    overallAttendanceRateNum = Math.round((grandTotalPr / totalEligibleAttendanceRecords) * 10000) / 100;
    overallAttendanceRateFormatted = overallAttendanceRateNum.toFixed(2) + '%';
  }

  const academicYearText = targetSemester?.academicYear || '2025-2026';
  const semesterText = targetSemester?.name || 'Semester 1';
  const subjectNameText = targetSubject.name;
  const subjectCodeText = targetSubject.code || '';
  const totalFinalizedSessions = sessions.filter((s) => s.status === 'CLOSED').length;

  const cleanSubject = (subjectNameText || targetSubject.code).replace(/[^a-zA-Z0-9]/g, '_');
  const cleanSem = semesterText.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 20);
  const cleanYear = academicYearText.replace(/[^a-zA-Z0-9]/g, '-');
  const filename = `Attendance_Report_${cleanSubject}_${cleanSem}_${cleanYear}`;

  const generatedDate = new Date().toISOString().replace('T', ' ').slice(0, 19);

  return {
    title: 'Student Attendance Report',
    academicYear: academicYearText,
    semester: semesterText,
    semesterName: semesterText,
    semesterId: targetSemester?.id || '',
    subjectId: targetSubject.id,
    subjectName: subjectNameText,
    subjectCode: subjectCodeText,
    subject: `${subjectCodeText ? subjectCodeText + ' - ' : ''}${subjectNameText}`,
    totalEnrolledStudents,
    totalStudents: rows.length,
    totalIncludedStudents: rows.length,
    totalFinalizedSessions,
    totalSessions: sessions.length,
    grandTotalPr,
    grandTotalP,
    grandTotalE,
    grandTotalA,
    overallAttendanceRate: overallAttendanceRateFormatted,
    overallAttendanceRateNum,
    generatedAt: generatedDate,
    filename,
    rows,
    records: rows,
    summary: {
      totalEnrolledStudents,
      totalStudents: rows.length,
      totalPresent: grandTotalPr,
      totalPermission: grandTotalP,
      totalExcused: grandTotalE,
      totalAbsent: grandTotalA,
      grandTotalPr,
      grandTotalP,
      grandTotalE,
      grandTotalA,
      totalEligibleAttendanceRecords,
      overallAttendanceRate: overallAttendanceRateFormatted,
      overallAttendanceRateNum,
    },
  };
}

/**
 * Generate Excel (.xlsx) using ExcelJS for a single subject report
 */
export async function generateStudentAttendanceExcel(reportData) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'University Student Attendance Management System';
  workbook.lastModifiedBy = 'Class Monitor';
  workbook.created = new Date();
  workbook.modified = new Date();

  const worksheet = workbook.addWorksheet('Attendance Report', {
    views: [{ state: 'frozen', ySplit: 7 }],
    pageSetup: { orientation: 'landscape', paperSize: 9 }, // A4 landscape
  });

  // Top Metadata Block (10 Columns A to J)
  worksheet.mergeCells('A1:J1');
  const titleCell = worksheet.getCell('A1');
  titleCell.value = 'STUDENT ATTENDANCE REPORT';
  titleCell.font = { name: 'Arial', size: 16, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF0D1424' },
  };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  worksheet.getRow(1).height = 34;

  // Metadata Subtitle Rows
  const metaRows = [
    `Academic Year: ${reportData.academicYear}    |    Semester: ${reportData.semester}`,
    `Subject: ${reportData.subjectName} (${reportData.subjectCode})`,
    `Total Enrolled Students: ${reportData.totalEnrolledStudents}    |    Total Students in Report: ${reportData.totalStudents}    |    Total Finalized Sessions: ${reportData.totalFinalizedSessions}`,
    `Overall Subject Attendance Rate: ${reportData.overallAttendanceRate}    |    Report Generation Date: ${reportData.generatedAt}`,
  ];

  metaRows.forEach((text, i) => {
    const rowNum = i + 2;
    worksheet.mergeCells(`A${rowNum}:J${rowNum}`);
    const cell = worksheet.getCell(`A${rowNum}`);
    cell.value = text;
    cell.font = { name: 'Arial', size: 10, bold: i === 0 || i === 3, color: { argb: 'FF334155' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF8FAFC' },
    };
    cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    worksheet.getRow(rowNum).height = 20;
  });

  // Blank row
  worksheet.getRow(6).height = 10;

  // Main Column Headers (Row 7) - Exactly 10 columns in order
  const headerRow = worksheet.getRow(7);
  headerRow.values = [
    'No.',
    'Name in Khmer',
    'Name in English',
    'ID',
    'Gender',
    'Pr',
    'P',
    'E',
    'A',
    'Attendance Rate (%)',
  ];
  headerRow.height = 28;

  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF1E293B' },
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF475569' } },
      left: { style: 'thin', color: { argb: 'FF475569' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FF475569' } },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber === 2 || colNumber === 3 ? 'left' : 'center',
    };
  });

  // Set Column Widths (10 columns)
  worksheet.columns = [
    { key: 'no', width: 7 },
    { key: 'nameKhmer', width: 22 },
    { key: 'nameEnglish', width: 26 },
    { key: 'studentId', width: 14 },
    { key: 'gender', width: 10 },
    { key: 'pr', width: 10 },
    { key: 'p', width: 10 },
    { key: 'e', width: 10 },
    { key: 'a', width: 10 },
    { key: 'attendanceRate', width: 22 },
  ];

  // Data Rows
  let currentRow = 8;
  reportData.rows.forEach((row, idx) => {
    const dataRow = worksheet.getRow(currentRow);
    const rateVal = row.attendanceRate !== null ? row.attendanceRate / 100 : 'N/A';

    dataRow.values = [
      row.no,
      row.nameKhmer,
      row.nameEnglish,
      row.studentId,
      row.gender,
      Number(row.pr),
      Number(row.p),
      Number(row.e),
      Number(row.a),
      rateVal,
    ];
    dataRow.height = 22;

    const isEven = idx % 2 === 0;
    const bgArgb = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

    dataRow.eachCell((cell, colNumber) => {
      cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: bgArgb },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (colNumber === 1 || colNumber === 4 || colNumber === 5) {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
      } else if (colNumber === 2 || colNumber === 3) {
        cell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      } else if (colNumber >= 6 && colNumber <= 9) {
        // Attendance counts (Pr, P, E, A)
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        cell.numFmt = '#,##0';
        if (colNumber === 6) cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF16A34A' } }; // Pr: green
        if (colNumber === 7) cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0284C7' } }; // P: blue
        if (colNumber === 8) cell.font = { name: 'Arial', size: 10, color: { argb: 'FFD97706' } }; // E: amber
        if (colNumber === 9) cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFE11D48' } }; // A: red
      } else if (colNumber === 10) {
        // Attendance Rate (%)
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (typeof cell.value === 'number') {
          cell.numFmt = '0.00%';
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF0F172A' } };
        } else {
          cell.font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF64748B' } };
        }
      }
    });

    currentRow++;
  });

  // Grand Total Row at the Bottom
  const grandTotalRow = worksheet.getRow(currentRow);
  worksheet.mergeCells(`A${currentRow}:E${currentRow}`);
  const grandTotalLabel = worksheet.getCell(`A${currentRow}`);
  grandTotalLabel.value = 'Grand Total';
  grandTotalLabel.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF0F172A' } };
  grandTotalLabel.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };

  grandTotalRow.getCell(6).value = Number(reportData.summary.grandTotalPr);
  grandTotalRow.getCell(7).value = Number(reportData.summary.grandTotalP);
  grandTotalRow.getCell(8).value = Number(reportData.summary.grandTotalE);
  grandTotalRow.getCell(9).value = Number(reportData.summary.grandTotalA);

  const overallRateCell = grandTotalRow.getCell(10);
  if (reportData.summary.overallAttendanceRateNum !== null) {
    overallRateCell.value = reportData.summary.overallAttendanceRateNum / 100;
    overallRateCell.numFmt = '0.00%';
  } else {
    overallRateCell.value = 'N/A';
  }

  grandTotalRow.height = 28;

  for (let c = 1; c <= 10; c++) {
    const cell = grandTotalRow.getCell(c);
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFE2E8F0' },
    };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'double', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    if (c >= 6) {
      cell.font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      if (c >= 6 && c <= 9) cell.numFmt = '#,##0';
    }
  }

  return await workbook.xlsx.writeBuffer();
}

/**
 * Generate PDF document using PDFKit with embedded Khmer Unicode fonts for a single subject report
 */
export async function generateStudentAttendancePdf(reportData) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margins: { top: 36, bottom: 36, left: 36, right: 36 },
        bufferPages: true,
      });

      const buffers = [];
      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      // Register Khmer fonts
      const hasRegularFont = fs.existsSync(FONT_REGULAR);
      const hasBoldFont = fs.existsSync(FONT_BOLD);

      if (hasRegularFont && hasBoldFont) {
        doc.registerFont('Khmer', FONT_REGULAR);
        doc.registerFont('Khmer-Bold', FONT_BOLD);
      } else {
        doc.registerFont('Khmer', 'Helvetica');
        doc.registerFont('Khmer-Bold', 'Helvetica-Bold');
      }

      const tableWidth = 841.89 - 72; // 769.89 pt
      const startX = 36;

      function drawHeader() {
        doc.rect(startX, 24, tableWidth, 68).fill('#0D1424');

        doc.font('Khmer-Bold').fontSize(14).fillColor('#FFFFFF').text(
          'STUDENT ATTENDANCE REPORT',
          startX + 14,
          32,
          { width: tableWidth - 28, align: 'left' }
        );

        doc.font('Khmer-Bold').fontSize(10).fillColor('#38BDF8').text(
          `Subject: ${reportData.subjectName} (${reportData.subjectCode})   |   ${reportData.semester} (${reportData.academicYear})`,
          startX + 14,
          50,
          { width: tableWidth - 28, align: 'left' }
        );

        doc.font('Khmer').fontSize(8.5).fillColor('#94A3B8').text(
          `Enrolled: ${reportData.totalEnrolledStudents}   |   Students in Report: ${reportData.totalStudents}   |   Finalized Sessions: ${reportData.totalFinalizedSessions}   |   Overall Attendance Rate: ${reportData.overallAttendanceRate}`,
          startX + 14,
          68,
          { width: tableWidth - 28, align: 'left' }
        );

        doc.font('Khmer').fontSize(8).fillColor('#94A3B8').text(
          `Generated: ${reportData.generatedAt}`,
          startX + 14,
          68,
          { width: tableWidth - 28, align: 'right' }
        );
      }

      drawHeader();

      // Exactly 10 columns totaling 769.89 pt
      const cols = [
        { header: 'No.', width: 32, align: 'center' },
        { header: 'Name in Khmer', width: 145, align: 'left' },
        { header: 'Name in English', width: 150, align: 'left' },
        { header: 'ID', width: 65, align: 'center' },
        { header: 'Gender', width: 45, align: 'center' },
        { header: 'Pr', width: 48, align: 'center' },
        { header: 'P', width: 48, align: 'center' },
        { header: 'E', width: 48, align: 'center' },
        { header: 'A', width: 48, align: 'center' },
        { header: 'Attendance Rate (%)', width: 140.89, align: 'center' },
      ];

      function drawTableHeader(y) {
        doc.rect(startX, y, tableWidth, 22).fill('#1E293B');
        let x = startX;
        doc.font('Khmer-Bold').fontSize(8.5).fillColor('#FFFFFF');
        cols.forEach((col) => {
          doc.text(col.header, x + 2, y + 6, {
            width: col.width - 4,
            align: col.align,
          });
          x += col.width;
        });
        return y + 22;
      }

      let startY = drawTableHeader(100);

      // Data Rows
      const rowHeight = 18;
      reportData.rows.forEach((row, i) => {
        // Page break if row exceeds bottom margin
        if (startY + rowHeight > 530) {
          doc.addPage();
          drawHeader();
          startY = drawTableHeader(100);
        }

        const isEven = i % 2 === 0;
        const bg = isEven ? '#FFFFFF' : '#F8FAFC';
        doc.rect(startX, startY, tableWidth, rowHeight).fill(bg);
        doc.rect(startX, startY, tableWidth, rowHeight).strokeColor('#E2E8F0').lineWidth(0.5).stroke();

        let x = startX;
        const values = [
          row.no,
          row.nameKhmer || '',
          row.nameEnglish,
          row.studentId,
          row.gender,
          row.pr,
          row.p,
          row.e,
          row.a,
          row.attendanceRateFormatted,
        ];

        values.forEach((val, colIdx) => {
          const col = cols[colIdx];
          doc.font('Khmer').fontSize(8);

          if (colIdx === 5) {
            doc.fillColor('#166534').font('Khmer-Bold'); // Pr
          } else if (colIdx === 6) {
            doc.fillColor('#0369A1'); // P
          } else if (colIdx === 7) {
            doc.fillColor('#B45309'); // E
          } else if (colIdx === 8) {
            doc.fillColor('#BE123C').font('Khmer-Bold'); // A
          } else if (colIdx === 9) {
            doc.fillColor('#0F172A').font('Khmer-Bold'); // Attendance Rate
          } else {
            doc.fillColor('#0F172A');
          }

          doc.text(String(val), x + 2, startY + 4.5, {
            width: col.width - 4,
            align: col.align,
          });
          x += col.width;
        });

        startY += rowHeight;
      });

      // Bottom Grand Total Row
      if (startY + 26 > 540) {
        doc.addPage();
        drawHeader();
        startY = 100;
      }

      doc.rect(startX, startY, tableWidth, 24).fill('#E2E8F0');
      doc.rect(startX, startY, tableWidth, 24).strokeColor('#94A3B8').lineWidth(1).stroke();

      const textStartX = startX;
      const first5ColsWidth = cols.slice(0, 5).reduce((sum, c) => sum + c.width, 0);

      doc.font('Khmer-Bold').fontSize(9).fillColor('#0F172A');
      doc.text('Grand Total', textStartX + 6, startY + 7, {
        width: first5ColsWidth - 12,
        align: 'right',
      });

      let sumX = startX + first5ColsWidth;
      const summaryVals = [
        reportData.summary.grandTotalPr,
        reportData.summary.grandTotalP,
        reportData.summary.grandTotalE,
        reportData.summary.grandTotalA,
      ];

      summaryVals.forEach((val, idx) => {
        const colWidth = cols[5 + idx].width;
        doc.font('Khmer-Bold').fontSize(8.5).fillColor('#0F172A').text(String(val), sumX + 2, startY + 7, {
          width: colWidth - 4,
          align: 'center',
        });
        sumX += colWidth;
      });

      // Overall Subject Attendance Rate in Column 10
      const lastColWidth = cols[9].width;
      doc.font('Khmer-Bold').fontSize(8.5).fillColor('#0F172A').text(
        String(reportData.overallAttendanceRate),
        sumX + 2,
        startY + 7,
        {
          width: lastColWidth - 4,
          align: 'center',
        }
      );

      // Add Page Numbers at Bottom
      const range = doc.bufferedPageRange();
      for (let p = range.start; p < range.start + range.count; p++) {
        doc.switchToPage(p);
        doc.font('Khmer').fontSize(8).fillColor('#94A3B8').text(
          `Official Subject Attendance Register  ·  Page ${p + 1} of ${range.count}`,
          startX,
          565,
          { width: tableWidth, align: 'center' }
        );
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Generate CSV with UTF-8 BOM for a single subject report
 */
export function generateStudentAttendanceCsv(reportData) {
  const escapeCsv = (val) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [];

  // Top Metadata Block
  lines.push(`"Report Title",${escapeCsv(reportData.title)}`);
  lines.push(`"Academic Year",${escapeCsv(reportData.academicYear)}`);
  lines.push(`"Semester",${escapeCsv(reportData.semester)}`);
  lines.push(`"Subject Name",${escapeCsv(reportData.subjectName)}`);
  lines.push(`"Subject Code",${escapeCsv(reportData.subjectCode)}`);
  lines.push(`"Total Enrolled Students",${reportData.totalEnrolledStudents}`);
  lines.push(`"Total Students Included in Report",${reportData.totalStudents}`);
  lines.push(`"Total Finalized Sessions",${reportData.totalFinalizedSessions}`);
  lines.push(`"Overall Attendance Rate",${escapeCsv(reportData.overallAttendanceRate)}`);
  lines.push(`"Report Generation Date",${escapeCsv(reportData.generatedAt)}`);
  lines.push(''); // blank line

  // Column Headers (Exactly 10 columns)
  const headers = [
    'No.',
    'Name in Khmer',
    'Name in English',
    'ID',
    'Gender',
    'Pr',
    'P',
    'E',
    'A',
    'Attendance Rate (%)',
  ];
  lines.push(headers.map(escapeCsv).join(','));

  // Data Rows
  reportData.rows.forEach((r) => {
    const row = [
      r.no,
      sanitizeFormulaInjection(r.nameKhmer),
      sanitizeFormulaInjection(r.nameEnglish),
      sanitizeFormulaInjection(r.studentId),
      sanitizeFormulaInjection(r.gender),
      r.pr,
      r.p,
      r.e,
      r.a,
      r.attendanceRateFormatted,
    ];
    lines.push(row.map(escapeCsv).join(','));
  });

  // Bottom Grand Total Row
  lines.push('');
  const grandTotalRow = [
    'Grand Total',
    '',
    '',
    '',
    '',
    reportData.summary.grandTotalPr,
    reportData.summary.grandTotalP,
    reportData.summary.grandTotalE,
    reportData.summary.grandTotalA,
    reportData.overallAttendanceRate,
  ];
  lines.push(grandTotalRow.map(escapeCsv).join(','));

  const csvContent = lines.join('\r\n');
  // Prepend UTF-8 BOM (0xEF, 0xBB, 0xBF)
  const bom = Buffer.from([0xef, 0xbb, 0xbf]);
  return Buffer.concat([bom, Buffer.from(csvContent, 'utf-8')]);
}
