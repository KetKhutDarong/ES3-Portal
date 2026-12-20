import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import path from 'path';
import fs from 'fs';
import { db } from '../config/db.js';
import { ROLES } from '../constants/roles.js';
import { ATTENDANCE_STATUS } from '../constants/status.js';

const FONT_REGULAR = path.resolve('backend/src/assets/fonts/NotoSansKhmer-Regular.ttf');
const FONT_BOLD = path.resolve('backend/src/assets/fonts/NotoSansKhmer-Bold.ttf');

// Official Norton University ES3 subject display order & color palette (print-friendly)
const PREFERRED_SUBJECT_ORDER = ['RMPW', 'SST', 'AWD', 'SE', 'BI'];
const SUBJECT_PALETTE = [
  { headerHex: '#1E3A5F', headerArgb: 'FF1E3A5F', subBgHex: '#EFF6FF', subBgArgb: 'FFEFF6FF', labelHex: '#FFFFFF' }, // Navy-Blue (RMPW)
  { headerHex: '#115E59', headerArgb: 'FF115E59', subBgHex: '#F0FDFA', subBgArgb: 'FFF0FDFA', labelHex: '#FFFFFF' }, // Deep Teal (SST)
  { headerHex: '#1D4ED8', headerArgb: 'FF1D4ED8', subBgHex: '#EEF2FF', subBgArgb: 'FFEEF2FF', labelHex: '#FFFFFF' }, // Royal Blue (AWD)
  { headerHex: '#5B21B6', headerArgb: 'FF5B21B6', subBgHex: '#F5F3FF', subBgArgb: 'FFF5F3FF', labelHex: '#FFFFFF' }, // Deep Violet (SE)
  { headerHex: '#065F46', headerArgb: 'FF065F46', subBgHex: '#ECFDF5', subBgArgb: 'FFECFDF5', labelHex: '#FFFFFF' }, // Deep Emerald (BI)
  { headerHex: '#9A3412', headerArgb: 'FF9A3412', subBgHex: '#FFF7ED', subBgArgb: 'FFFFF7ED', labelHex: '#FFFFFF' }, // Deep Amber (Extra)
];

function formatGenderShort(gender) {
  if (!gender) return '';
  const g = String(gender).trim().toUpperCase();
  if (g === 'MALE' || g === 'M') return 'M';
  if (g === 'FEMALE' || g === 'F') return 'F';
  if (g === 'OTHER' || g === 'O') return 'O';
  return String(gender).slice(0, 1).toUpperCase();
}

function sanitizeFormulaInjection(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function formatCompactSessionDate(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[1]}/${parts[2]}`;
}

function sortSubjectsOfficial(subjects) {
  return [...subjects].sort((a, b) => {
    const codeA = String(a.code || '').toUpperCase();
    const codeB = String(b.code || '').toUpperCase();
    const idxA = PREFERRED_SUBJECT_ORDER.indexOf(codeA);
    const idxB = PREFERRED_SUBJECT_ORDER.indexOf(codeB);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return codeA.localeCompare(codeB);
  });
}

function isValidCalendarDateStr(dateStr) {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [yr, mo, dy] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(yr, mo - 1, dy));
  return dt.getUTCFullYear() === yr && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === dy;
}

/**
 * Compile Full Semester All-Subjects Combined Attendance Report dataset
 * Includes ONLY finalized (CLOSED) sessions; CANCELLED and ACTIVE sessions are excluded.
 * Respects student joinedDate (late transfers) so pre-join cells render as '-' and never count as Absent.
 */
export function compileCombinedSemesterReport(params = {}, currentUser) {
  if (currentUser && currentUser.role === ROLES.STUDENT) {
    throw new Error('Access denied. Only Class Monitors and faculty can generate class-wide attendance reports.');
  }

  const { semesterId, academicYear, startDate, endDate, subjectIds } = params;

  const cleanStart = startDate ? String(startDate).trim() : '';
  const cleanEnd = endDate ? String(endDate).trim() : '';
  if (cleanStart && !isValidCalendarDateStr(cleanStart)) {
    throw new Error('Invalid startDate format. Expected YYYY-MM-DD.');
  }
  if (cleanEnd && !isValidCalendarDateStr(cleanEnd)) {
    throw new Error('Invalid endDate format. Expected YYYY-MM-DD.');
  }
  if (cleanStart && cleanEnd && cleanStart > cleanEnd) {
    throw new Error('startDate must be on or before endDate.');
  }

  const allSemesters = db.getSemesters();
  let targetSemester = semesterId ? allSemesters.find((s) => s.id === semesterId) : null;
  if (!targetSemester && academicYear) {
    targetSemester =
      allSemesters.find((s) => s.academicYear === academicYear && s.isActive) ||
      allSemesters.find((s) => s.academicYear === academicYear) ||
      null;
  }
  if (!targetSemester) {
    targetSemester = allSemesters.find((s) => s.isActive) || allSemesters[0] || null;
  }

  const allSubjects = db.getSubjects().filter((s) => {
    if (targetSemester && s.semesterId && s.semesterId !== targetSemester.id) return false;
    return s.isActive !== false;
  });

  const allowedSubjectIdSet =
    typeof subjectIds === 'string' && subjectIds.trim()
      ? new Set(
          subjectIds
            .split(',')
            .map((id) => id.trim())
            .filter(Boolean)
        )
      : Array.isArray(subjectIds) && subjectIds.length > 0
      ? new Set(subjectIds.map((id) => String(id).trim()).filter(Boolean))
      : null;

  const candidateSubjects = sortSubjectsOfficial(
    allSubjects.filter((s) => !allowedSubjectIdSet || allowedSubjectIdSet.has(s.id))
  );

  // Gather ONLY finalized (CLOSED) sessions within date range per candidate subject
  const allSessions = db.getSessions();
  const subjectGroups = [];
  const flatSessions = [];

  for (const sub of candidateSubjects) {
    let subSessions = allSessions.filter(
      (ses) =>
        ses.subjectId === sub.id &&
        ses.status === 'CLOSED' &&
        (!targetSemester || ses.semesterId === targetSemester.id)
    );
    if (cleanStart) {
      subSessions = subSessions.filter((ses) => ses.sessionDate >= cleanStart);
    }
    if (cleanEnd) {
      subSessions = subSessions.filter((ses) => ses.sessionDate <= cleanEnd);
    }
    if (subSessions.length === 0) continue; // Skip subjects with 0 finalized sessions (e.g., TEST101)

    subSessions.sort((a, b) => {
      const dateCmp = String(a.sessionDate || '').localeCompare(String(b.sessionDate || ''));
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = String(a.startTime || '').localeCompare(String(b.startTime || ''));
      if (timeCmp !== 0) return timeCmp;
      return String(a.lectureNumber || '').localeCompare(String(b.lectureNumber || ''));
    });

    // Check if any date repeats inside this subject so we show compact P1/P2 label only when helpful
    const dateCounts = new Map();
    for (const ses of subSessions) {
      dateCounts.set(ses.sessionDate, (dateCounts.get(ses.sessionDate) || 0) + 1);
    }

    const palette = SUBJECT_PALETTE[subjectGroups.length % SUBJECT_PALETTE.length];
    const startColIndex = flatSessions.length;

    const mappedSessions = subSessions.map((ses) => {
      const shortDate = formatCompactSessionDate(ses.sessionDate);
      const hasMultiSameDay = (dateCounts.get(ses.sessionDate) || 0) > 1;
      const pTag = hasMultiSameDay && ses.lectureNumber ? ses.lectureNumber : '';
      const entry = {
        id: ses.id,
        subjectId: sub.id,
        subjectCode: sub.code || 'SUB',
        sessionDate: ses.sessionDate,
        startTime: ses.startTime,
        endTime: ses.endTime,
        lectureNumber: ses.lectureNumber || '',
        shortDate,
        shortLabel: pTag ? `${shortDate}\n${pTag}` : shortDate,
        compactLabel: pTag ? `${shortDate} ${pTag}` : shortDate,
        isMakeUp: Boolean(ses.isMakeUp),
      };
      flatSessions.push(entry);
      return entry;
    });

    subjectGroups.push({
      id: sub.id,
      code: sub.code || 'SUB',
      name: sub.name || sub.code || 'Subject',
      lecturer: sub.lecturer || '',
      sessionCount: mappedSessions.length,
      startColIndex,
      endColIndex: startColIndex + mappedSessions.length - 1,
      palette,
      sessions: mappedSessions,
    });
  }

  const includedSubjectIds = new Set(subjectGroups.map((g) => g.id));
  const includedSessionIds = new Set(flatSessions.map((s) => s.id));

  // Build enrollment & record lookups in O(N)
  const allEnrollments = db.getEnrollments();
  const enrolledBySubject = new Map();
  const includedStudentIds = new Set();

  for (const enr of allEnrollments) {
    if (enr.status !== 'ENROLLED') continue;
    if (!includedSubjectIds.has(enr.subjectId)) continue;
    let set = enrolledBySubject.get(enr.subjectId);
    if (!set) {
      set = new Set();
      enrolledBySubject.set(enr.subjectId, set);
    }
    set.add(enr.studentId);
    includedStudentIds.add(enr.studentId);
  }

  const recordMap = new Map(); // `${sessionId}::${studentId}` -> record
  for (const rec of db.getAttendanceRecords()) {
    if (!includedSessionIds.has(rec.sessionId)) continue;
    recordMap.set(`${rec.sessionId}::${rec.studentId}`, rec);
    includedStudentIds.add(rec.studentId);
  }

  const eligibleStudents = db
    .getUsers()
    .filter((u) => u.role === ROLES.STUDENT && includedStudentIds.has(u.id))
    .sort((a, b) => {
      const idA = a.studentId || a.nameEnglish || a.name || '';
      const idB = b.studentId || b.nameEnglish || b.name || '';
      return idA.localeCompare(idB);
    });

  // Column total accumulators per session
  const columnTotals = flatSessions.map((ses) => ({
    sessionId: ses.id,
    subjectCode: ses.subjectCode,
    sessionDate: ses.sessionDate,
    pr: 0,
    p: 0,
    e: 0,
    a: 0,
    na: 0,
  }));

  let grandTotalPr = 0;
  let grandTotalP = 0;
  let grandTotalE = 0;
  let grandTotalA = 0;

  const rows = eligibleStudents.map((stu, stuIdx) => {
    let pr = 0;
    let p = 0;
    let e = 0;
    let a = 0;

    const cells = [];
    const bySubjectMap = new Map();
    for (const grp of subjectGroups) {
      bySubjectMap.set(grp.id, {
        subjectId: grp.id,
        code: grp.code,
        pr: 0,
        p: 0,
        e: 0,
        a: 0,
        totalEligible: 0,
        rate: null,
        rateFormatted: 'N/A',
      });
    }

    flatSessions.forEach((ses, colIdx) => {
      const rec = recordMap.get(`${ses.id}::${stu.id}`);
      const subStats = bySubjectMap.get(ses.subjectId);
      const isEnrolled = enrolledBySubject.get(ses.subjectId)?.has(stu.id) || false;
      const isBeforeJoin = Boolean(stu.joinedDate && ses.sessionDate < stu.joinedDate);

      let symbol = '-';
      if (rec?.status === ATTENDANCE_STATUS.PRESENT) {
        symbol = '✓';
        pr++;
        subStats.pr++;
        columnTotals[colIdx].pr++;
      } else if (rec?.status === ATTENDANCE_STATUS.PERMISSION) {
        symbol = 'P';
        p++;
        subStats.p++;
        columnTotals[colIdx].p++;
      } else if (rec?.status === ATTENDANCE_STATUS.EXCUSED) {
        symbol = 'E';
        e++;
        subStats.e++;
        columnTotals[colIdx].e++;
      } else if (rec?.status === ATTENDANCE_STATUS.ABSENT) {
        if (isBeforeJoin) {
          symbol = '-';
          columnTotals[colIdx].na++;
        } else {
          symbol = 'A';
          a++;
          subStats.a++;
          columnTotals[colIdx].a++;
        }
      } else if (isEnrolled && !isBeforeJoin) {
        // Enrolled & joined by session date with no record in a finalized session => Absent
        symbol = 'A';
        a++;
        subStats.a++;
        columnTotals[colIdx].a++;
      } else {
        symbol = '-';
        columnTotals[colIdx].na++;
      }

      cells.push(symbol);
    });

    const subjectTotals = subjectGroups.map((grp) => {
      const st = bySubjectMap.get(grp.id);
      st.totalEligible = st.pr + st.p + st.e + st.a;
      if (st.totalEligible > 0) {
        st.rate = Math.round((st.pr / st.totalEligible) * 10000) / 100;
        st.rateFormatted = `${st.rate.toFixed(1)}%`;
      }
      return st;
    });

    grandTotalPr += pr;
    grandTotalP += p;
    grandTotalE += e;
    grandTotalA += a;

    const totalEligible = pr + p + e + a;
    const attendanceRate = totalEligible > 0 ? Math.round((pr / totalEligible) * 10000) / 100 : null;
    const attendanceRateFormatted = attendanceRate !== null ? `${attendanceRate.toFixed(1)}%` : 'N/A';

    return {
      no: stuIdx + 1,
      id: stu.id,
      studentId: stu.studentId || 'N/A',
      nameKhmer: stu.nameKhmer || '',
      nameEnglish: stu.nameEnglish || stu.name || '',
      gender: formatGenderShort(stu.gender),
      joinedDate: stu.joinedDate || null,
      cells,
      subjectTotals,
      pr,
      p,
      e,
      a,
      totalEligible,
      attendanceRate,
      attendanceRateFormatted,
    };
  });

  const totalEligibleRecords = grandTotalPr + grandTotalP + grandTotalE + grandTotalA;
  const overallAttendanceRateNum =
    totalEligibleRecords > 0 ? Math.round((grandTotalPr / totalEligibleRecords) * 10000) / 100 : null;
  const overallAttendanceRate =
    overallAttendanceRateNum !== null ? `${overallAttendanceRateNum.toFixed(2)}%` : 'N/A';

  const academicYearText = targetSemester?.academicYear || academicYear || '2026-2027';
  const semesterText = targetSemester?.name || 'Semester 1';
  const cleanYear = String(academicYearText).replace(/[^a-zA-Z0-9]+/g, '-');
  const semMatch = semesterText.match(/Semester\s*(\d+)/i);
  const cleanSemTag = semMatch
    ? `Sem${semMatch[1]}`
    : semesterText.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20) || 'Term';
  const dateTag =
    cleanStart && cleanEnd
      ? `_${cleanStart}_to_${cleanEnd}`
      : cleanStart
      ? `_from_${cleanStart}`
      : cleanEnd
      ? `_until_${cleanEnd}`
      : '';
  const filename = `Combined_Attendance_${cleanYear}_${cleanSemTag}${dateTag}`;
  const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);

  return {
    title: 'Full Semester Combined Attendance Report',
    university: 'Norton University · Faculty of Computer Science',
    academicYear: academicYearText,
    semesterId: targetSemester?.id || '',
    semesterName: semesterText,
    startDate: cleanStart || null,
    endDate: cleanEnd || null,
    subjectGroups,
    sessions: flatSessions,
    rows,
    columnTotals,
    totalSubjects: subjectGroups.length,
    totalSessions: flatSessions.length,
    totalStudents: rows.length,
    summary: {
      grandTotalPr,
      grandTotalP,
      grandTotalE,
      grandTotalA,
      totalEligibleRecords,
      overallAttendanceRate,
      overallAttendanceRateNum,
    },
    generatedAt,
    filename,
  };
}

/**
 * Generate Landscape Excel (.xlsx) workbook combining ALL subjects onto one official sheet
 * plus a second "Subject Summary" breakdown worksheet.
 */
export async function generateCombinedSemesterExcel(reportData) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'ES3 Attendance Management System';
  workbook.lastModifiedBy = 'Class Monitor';
  workbook.created = new Date();
  workbook.modified = new Date();

  const fixedLeftCount = 5; // No., ID, Name (Khmer), Name (English), Sex
  const sessionCount = reportData.sessions.length;
  const fixedRightCount = 5; // ✓, P, E, A, Rate %
  const totalCols = fixedLeftCount + sessionCount + fixedRightCount;

  const sheet = workbook.addWorksheet('Combined Attendance', {
    views: [{ state: 'frozen', xSplit: fixedLeftCount, ySplit: 6 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4 Landscape
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '5:6',
      margins: { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.15, footer: 0.15 },
    },
  });

  // Row 1: Title Banner
  sheet.mergeCells(1, 1, 1, totalCols);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = 'NORTON UNIVERSITY — FULL SEMESTER COMBINED ATTENDANCE REPORT';
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D1424' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 30;

  // Row 2: Semester / Metadata
  const subjectListStr = reportData.subjectGroups.map((g) => `${g.code} (${g.sessionCount})`).join('  ·  ');
  sheet.mergeCells(2, 1, 2, totalCols);
  const metaCell = sheet.getCell(2, 1);
  metaCell.value = `${reportData.semesterName}   |   Subjects: ${subjectListStr || 'None'}   |   Students: ${reportData.totalStudents}   |   Finalized Sessions: ${reportData.totalSessions}   |   Overall Rate: ${reportData.summary.overallAttendanceRate}   |   Generated: ${reportData.generatedAt}`;
  metaCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF1E293B' } };
  metaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 20;

  // Row 3: Legend
  sheet.mergeCells(3, 1, 3, totalCols);
  const legendCell = sheet.getCell(3, 1);
  legendCell.value =
    'Legend:   ✓ = Present (Pr)    |    P = Permission (Approved Leave)    |    E = Excused    |    A = Absent    |    - = Not Enrolled / Pre-Join (Late Transfer)    (Cancelled & active sessions are excluded)';
  legendCell.font = { name: 'Arial', size: 8.5, italic: true, color: { argb: 'FF475569' } };
  legendCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
  legendCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(3).height = 17;

  // Row 4: Thin spacer
  sheet.getRow(4).height = 6;

  // Row 5 & Row 6: Double Header Row (Subject Group merged row + Date row)
  const leftLabels = ['No.', 'ID', 'Name in Khmer', 'Name in English', 'Sex'];
  leftLabels.forEach((lbl, idx) => {
    const col = idx + 1;
    sheet.mergeCells(5, col, 6, col);
    const cell = sheet.getCell(5, col);
    cell.value = lbl;
    cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
    sheet.getCell(6, col).border = {
      left: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  });

  // Grouped Subject Headers
  for (const grp of reportData.subjectGroups) {
    const startCol = fixedLeftCount + grp.startColIndex + 1;
    const endCol = fixedLeftCount + grp.endColIndex + 1;
    if (endCol > startCol) {
      sheet.mergeCells(5, startCol, 5, endCol);
    }
    const grpCell = sheet.getCell(5, startCol);
    grpCell.value = grp.sessionCount >= 4 ? `${grp.code} — ${grp.name}` : grp.code;
    grpCell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    grpCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: grp.palette.headerArgb } };
    grpCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    for (let c = startCol; c <= endCol; c++) {
      sheet.getCell(5, c).border = {
        top: { style: 'thin', color: { argb: 'FF0F172A' } },
        left: { style: c === startCol ? 'medium' : 'thin', color: { argb: 'FFFFFFFF' } },
        bottom: { style: 'thin', color: { argb: 'FFFFFFFF' } },
        right: { style: c === endCol ? 'medium' : 'thin', color: { argb: 'FFFFFFFF' } },
      };
    }

    grp.sessions.forEach((ses, sIdx) => {
      const col = startCol + sIdx;
      const cell = sheet.getCell(6, col);
      cell.value = ses.compactLabel;
      cell.font = { name: 'Arial', size: 7.5, bold: true, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: grp.palette.subBgArgb } };
      cell.alignment = { vertical: 'middle', horizontal: 'center', textRotation: 90, wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF94A3B8' } },
        left: { style: sIdx === 0 ? 'medium' : 'thin', color: { argb: sIdx === 0 ? 'FF334155' : 'FFCBD5E1' } },
        bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
        right: { style: sIdx === grp.sessions.length - 1 ? 'medium' : 'thin', color: { argb: sIdx === grp.sessions.length - 1 ? 'FF334155' : 'FFCBD5E1' } },
      };
    });
  }

  // Right Summary Columns Header
  const rightLabels = [
    { label: '✓', color: 'FF166534' },
    { label: 'P', color: 'FF0369A1' },
    { label: 'E', color: 'FFB45309' },
    { label: 'A', color: 'FFBE123C' },
    { label: 'Rate %', color: 'FF0F172A' },
  ];
  const rightStartCol = fixedLeftCount + sessionCount + 1;
  if (fixedRightCount > 1) {
    sheet.mergeCells(5, rightStartCol, 5, totalCols);
  }
  const sumBanner = sheet.getCell(5, rightStartCol);
  sumBanner.value = 'TOTAL';
  sumBanner.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
  sumBanner.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  sumBanner.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = rightStartCol; c <= totalCols; c++) {
    sheet.getCell(5, c).border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: c === rightStartCol ? 'medium' : 'thin', color: { argb: 'FFFFFFFF' } },
      bottom: { style: 'thin', color: { argb: 'FFFFFFFF' } },
      right: { style: 'thin', color: { argb: 'FF334155' } },
    };
  }
  rightLabels.forEach((info, idx) => {
    const col = rightStartCol + idx;
    const cell = sheet.getCell(6, col);
    cell.value = info.label;
    cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: info.color } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = {
      left: { style: idx === 0 ? 'medium' : 'thin', color: { argb: idx === 0 ? 'FF334155' : 'FF94A3B8' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      right: { style: 'thin', color: { argb: 'FF94A3B8' } },
    };
  });

  sheet.getRow(5).height = 22;
  sheet.getRow(6).height = 42;

  // Column widths
  sheet.getColumn(1).width = 5;
  sheet.getColumn(2).width = 12.5;
  sheet.getColumn(3).width = 20;
  sheet.getColumn(4).width = 22;
  sheet.getColumn(5).width = 5;
  for (let c = 1; c <= sessionCount; c++) {
    sheet.getColumn(fixedLeftCount + c).width = 4.2;
  }
  sheet.getColumn(rightStartCol).width = 5.5;
  sheet.getColumn(rightStartCol + 1).width = 5;
  sheet.getColumn(rightStartCol + 2).width = 5;
  sheet.getColumn(rightStartCol + 3).width = 5;
  sheet.getColumn(rightStartCol + 4).width = 9;

  // Track group boundary columns for crisp vertical dividers
  const groupStartCols = new Set(reportData.subjectGroups.map((g) => fixedLeftCount + g.startColIndex + 1));

  // Student Data Rows
  let currentRowNum = 7;
  reportData.rows.forEach((row, rIdx) => {
    const excelRow = sheet.getRow(currentRowNum);
    excelRow.height = 19;
    const isEven = rIdx % 2 === 0;
    const baseBg = isEven ? 'FFFFFFFF' : 'FFF8FAFC';

    const leftVals = [
      row.no,
      sanitizeFormulaInjection(row.studentId),
      sanitizeFormulaInjection(row.nameKhmer),
      sanitizeFormulaInjection(row.nameEnglish),
      row.gender,
    ];
    leftVals.forEach((val, idx) => {
      const col = idx + 1;
      const cell = excelRow.getCell(col);
      cell.value = val;
      cell.font = {
        name: col === 3 ? 'Khmer OS Siemreap' : 'Arial',
        size: 8.5,
        bold: col === 2,
        color: { argb: 'FF0F172A' },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseBg } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: col === 3 || col === 4 ? 'left' : 'center',
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: col === fixedLeftCount ? 'FF64748B' : 'FFE2E8F0' } },
      };
    });

    row.cells.forEach((sym, sIdx) => {
      const col = fixedLeftCount + sIdx + 1;
      const cell = excelRow.getCell(col);
      cell.value = sym;
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      if (sym === '✓') {
        cell.font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF16A34A' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseBg } };
      } else if (sym === 'A') {
        cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: 'FFBE123C' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF1F2' } };
      } else if (sym === 'P') {
        cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: 'FF0369A1' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0F9FF' } };
      } else if (sym === 'E') {
        cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: 'FFB45309' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
      } else {
        cell.font = { name: 'Arial', size: 8, color: { argb: 'FF94A3B8' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: baseBg } };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: groupStartCols.has(col) ? 'medium' : 'thin', color: { argb: groupStartCols.has(col) ? 'FF64748B' : 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });

    const rightVals = [
      row.pr,
      row.p,
      row.e,
      row.a,
      row.attendanceRate !== null ? row.attendanceRate / 100 : 'N/A',
    ];
    const rightColors = ['FF166534', 'FF0369A1', 'FFB45309', 'FFBE123C', 'FF0F172A'];
    rightVals.forEach((val, idx) => {
      const col = rightStartCol + idx;
      const cell = excelRow.getCell(col);
      cell.value = val;
      cell.font = { name: 'Arial', size: 8.5, bold: idx === 0 || idx === 3 || idx === 4, color: { argb: rightColors[idx] } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: idx === 4 && row.attendanceRate !== null && row.attendanceRate < 75 ? 'FFFFE4E6' : baseBg } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      if (idx < 4) cell.numFmt = '#,##0';
      else if (typeof val === 'number') cell.numFmt = '0.0%';
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: idx === 0 ? 'medium' : 'thin', color: { argb: idx === 0 ? 'FF334155' : 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });

    currentRowNum++;
  });

  // Bottom Column Totals Rows (Total ✓, Total P, Total E, Total A)
  const totalDefs = [
    { key: 'pr', label: 'Total Present (✓)', grand: reportData.summary.grandTotalPr, bg: 'FFDCFCE7', fg: 'FF166534' },
    { key: 'p', label: 'Total Permission (P)', grand: reportData.summary.grandTotalP, bg: 'FFE0F2FE', fg: 'FF0369A1' },
    { key: 'e', label: 'Total Excused (E)', grand: reportData.summary.grandTotalE, bg: 'FFFEF3C7', fg: 'FFB45309' },
    { key: 'a', label: 'Total Absent (A)', grand: reportData.summary.grandTotalA, bg: 'FFFFE4E6', fg: 'FFBE123C' },
  ];

  totalDefs.forEach((def, tIdx) => {
    const tRow = sheet.getRow(currentRowNum);
    tRow.height = 19;
    sheet.mergeCells(currentRowNum, 1, currentRowNum, fixedLeftCount);
    const lblCell = tRow.getCell(1);
    lblCell.value = def.label;
    lblCell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: def.fg } };
    lblCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: def.bg } };
    lblCell.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
    for (let c = 1; c <= fixedLeftCount; c++) {
      tRow.getCell(c).border = {
        top: { style: tIdx === 0 ? 'medium' : 'thin', color: { argb: tIdx === 0 ? 'FF0F172A' : 'FFCBD5E1' } },
        bottom: { style: tIdx === 3 ? 'double' : 'thin', color: { argb: tIdx === 3 ? 'FF0F172A' : 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: c === fixedLeftCount ? 'medium' : 'thin', color: { argb: 'FF64748B' } },
      };
    }

    reportData.columnTotals.forEach((ct, sIdx) => {
      const col = fixedLeftCount + sIdx + 1;
      const cell = tRow.getCell(col);
      cell.value = Number(ct[def.key] || 0);
      cell.numFmt = '#,##0';
      cell.font = { name: 'Arial', size: 8, bold: true, color: { argb: def.fg } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: def.bg } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.border = {
        top: { style: tIdx === 0 ? 'medium' : 'thin', color: { argb: tIdx === 0 ? 'FF0F172A' : 'FFCBD5E1' } },
        bottom: { style: tIdx === 3 ? 'double' : 'thin', color: { argb: tIdx === 3 ? 'FF0F172A' : 'FFCBD5E1' } },
        left: { style: groupStartCols.has(col) ? 'medium' : 'thin', color: { argb: groupStartCols.has(col) ? 'FF64748B' : 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });

    // Right grand totals alignment
    for (let idx = 0; idx < fixedRightCount; idx++) {
      const col = rightStartCol + idx;
      const cell = tRow.getCell(col);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: def.bg } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: def.fg } };
      if (idx === tIdx) {
        cell.value = Number(def.grand || 0);
        cell.numFmt = '#,##0';
      } else if (idx === 4 && tIdx === 0 && reportData.summary.overallAttendanceRateNum !== null) {
        cell.value = reportData.summary.overallAttendanceRateNum / 100;
        cell.numFmt = '0.00%';
        cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: 'FF0F172A' } };
      }
      cell.border = {
        top: { style: tIdx === 0 ? 'medium' : 'thin', color: { argb: tIdx === 0 ? 'FF0F172A' : 'FFCBD5E1' } },
        bottom: { style: tIdx === 3 ? 'double' : 'thin', color: { argb: tIdx === 3 ? 'FF0F172A' : 'FFCBD5E1' } },
        left: { style: idx === 0 ? 'medium' : 'thin', color: { argb: idx === 0 ? 'FF334155' : 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    }

    currentRowNum++;
  });

  // Second Worksheet: Subject Summary (clean per-subject breakdown per student)
  const sumSheet = workbook.addWorksheet('Subject Summary', {
    views: [{ state: 'frozen', xSplit: 5, ySplit: 4 }],
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '4:4',
    },
  });
  const sumColsCount = 5 + reportData.subjectGroups.length + 5;
  sumSheet.mergeCells(1, 1, 1, sumColsCount);
  const sTitle = sumSheet.getCell(1, 1);
  sTitle.value = `SUBJECT-BY-SUBJECT ATTENDANCE SUMMARY — ${reportData.semesterName}`;
  sTitle.font = { name: 'Arial', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  sTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0D1424' } };
  sTitle.alignment = { vertical: 'middle', horizontal: 'center' };
  sumSheet.getRow(1).height = 28;

  sumSheet.mergeCells(2, 1, 2, sumColsCount);
  const sMeta = sumSheet.getCell(2, 1);
  sMeta.value = `Academic Year: ${reportData.academicYear}   |   Overall Attendance Rate: ${reportData.summary.overallAttendanceRate}   |   Generated: ${reportData.generatedAt}`;
  sMeta.font = { name: 'Arial', size: 9, color: { argb: 'FF334155' } };
  sMeta.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF1F5F9' } };
  sMeta.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sumSheet.getRow(2).height = 19;

  sumSheet.getRow(3).height = 6;
  const sHeaders = [
    'No.',
    'ID',
    'Name in Khmer',
    'Name in English',
    'Sex',
    ...reportData.subjectGroups.map((g) => `${g.code} (Pr/Total)`),
    'Total ✓',
    'Total P',
    'Total E',
    'Total A',
    'Overall %',
  ];
  const sHeaderRow = sumSheet.getRow(4);
  sHeaderRow.values = sHeaders;
  sHeaderRow.height = 26;
  sHeaderRow.eachCell((cell) => {
    cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF475569' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF475569' } },
      right: { style: 'thin', color: { argb: 'FF475569' } },
    };
  });

  sumSheet.getColumn(1).width = 6;
  sumSheet.getColumn(2).width = 13;
  sumSheet.getColumn(3).width = 22;
  sumSheet.getColumn(4).width = 24;
  sumSheet.getColumn(5).width = 6;
  reportData.subjectGroups.forEach((_, idx) => {
    sumSheet.getColumn(6 + idx).width = 16;
  });
  const sRightStart = 6 + reportData.subjectGroups.length;
  for (let i = 0; i < 4; i++) sumSheet.getColumn(sRightStart + i).width = 9;
  sumSheet.getColumn(sRightStart + 4).width = 12;

  reportData.rows.forEach((row, rIdx) => {
    const r = sumSheet.getRow(5 + rIdx);
    r.height = 20;
    const vals = [
      row.no,
      sanitizeFormulaInjection(row.studentId),
      sanitizeFormulaInjection(row.nameKhmer),
      sanitizeFormulaInjection(row.nameEnglish),
      row.gender,
      ...row.subjectTotals.map((st) =>
        st.totalEligible > 0 ? `${st.pr}/${st.totalEligible} (${st.rateFormatted})` : '-'
      ),
      row.pr,
      row.p,
      row.e,
      row.a,
      row.attendanceRate !== null ? row.attendanceRate / 100 : 'N/A',
    ];
    r.values = vals;
    const bg = rIdx % 2 === 0 ? 'FFFFFFFF' : 'FFF8FAFC';
    r.eachCell((cell, colNumber) => {
      cell.font = { name: colNumber === 3 ? 'Khmer OS Siemreap' : 'Arial', size: 8.5, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = { vertical: 'middle', horizontal: colNumber === 3 || colNumber === 4 ? 'left' : 'center' };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
      if (colNumber >= sRightStart && colNumber < sRightStart + 4) {
        cell.numFmt = '#,##0';
        cell.font = { name: 'Arial', size: 8.5, bold: colNumber === sRightStart || colNumber === sRightStart + 3, color: { argb: colNumber === sRightStart ? 'FF166534' : colNumber === sRightStart + 3 ? 'FFBE123C' : 'FF0F172A' } };
      } else if (colNumber === sRightStart + 4 && typeof cell.value === 'number') {
        cell.numFmt = '0.00%';
        cell.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: 'FF0F172A' } };
      }
    });
  });

  const sGrandIdx = 5 + reportData.rows.length;
  const sGrand = sumSheet.getRow(sGrandIdx);
  sGrand.height = 24;
  sumSheet.mergeCells(sGrandIdx, 1, sGrandIdx, 5 + reportData.subjectGroups.length);
  sGrand.getCell(1).value = 'GRAND TOTAL';
  sGrand.getCell(1).font = { name: 'Arial', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
  sGrand.getCell(1).alignment = { vertical: 'middle', horizontal: 'right', indent: 1 };
  sGrand.getCell(sRightStart).value = reportData.summary.grandTotalPr;
  sGrand.getCell(sRightStart + 1).value = reportData.summary.grandTotalP;
  sGrand.getCell(sRightStart + 2).value = reportData.summary.grandTotalE;
  sGrand.getCell(sRightStart + 3).value = reportData.summary.grandTotalA;
  if (reportData.summary.overallAttendanceRateNum !== null) {
    sGrand.getCell(sRightStart + 4).value = reportData.summary.overallAttendanceRateNum / 100;
    sGrand.getCell(sRightStart + 4).numFmt = '0.00%';
  } else {
    sGrand.getCell(sRightStart + 4).value = 'N/A';
  }
  for (let c = 1; c <= sumColsCount; c++) {
    const cell = sGrand.getCell(c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.border = {
      top: { style: 'medium', color: { argb: 'FF0F172A' } },
      bottom: { style: 'double', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
    if (c >= sRightStart) {
      cell.font = { name: 'Arial', size: 9, bold: true, color: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
      if (c < sRightStart + 4) cell.numFmt = '#,##0';
    }
  }

  return await workbook.xlsx.writeBuffer();
}

/**
 * Draw crisp vector checkmark inside a PDF cell (independent of font glyph availability)
 */
function drawVectorCheckmark(doc, x, y, w, h, color = '#15803D') {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const size = Math.min(w, h) * 0.28;
  doc
    .save()
    .lineWidth(0.95)
    .lineCap('round')
    .lineJoin('round')
    .strokeColor(color)
    .moveTo(cx - size * 1.15, cy + size * 0.05)
    .lineTo(cx - size * 0.25, cy + size * 0.95)
    .lineTo(cx + size * 1.2, cy - size * 0.9)
    .stroke()
    .restore();
}

/**
 * Generate A4 Landscape PDF combining ALL subjects onto one official register sheet
 * with embedded Khmer Unicode fonts, vector ✓ checkmarks, A/P/E/- cells, row totals, and bottom column totals.
 */
export async function generateCombinedSemesterPdf(reportData) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        layout: 'landscape',
        margins: { top: 20, bottom: 20, left: 20, right: 20 },
        bufferPages: true,
      });

      const buffers = [];
      doc.on('data', (chunk) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err) => reject(err));

      const hasRegular = fs.existsSync(FONT_REGULAR);
      const hasBold = fs.existsSync(FONT_BOLD);
      if (hasRegular && hasBold) {
        doc.registerFont('Khmer', FONT_REGULAR);
        doc.registerFont('Khmer-Bold', FONT_BOLD);
      } else {
        doc.registerFont('Khmer', 'Helvetica');
        doc.registerFont('Khmer-Bold', 'Helvetica-Bold');
      }

      const pageW = 841.89;
      const pageH = 595.28;
      const marginX = 20;
      const tableW = pageW - marginX * 2; // 801.89 pt

      // Fixed left identity columns (224pt) & right summary columns (104pt)
      const leftCols = [
        { label: 'No.', width: 17, align: 'center' },
        { label: 'ID', width: 42, align: 'center' },
        { label: 'Name in Khmer', width: 72, align: 'left' },
        { label: 'Name in English', width: 77, align: 'left' },
        { label: 'Sex', width: 16, align: 'center' },
      ];
      const leftW = leftCols.reduce((s, c) => s + c.width, 0); // 224 pt

      const rightCols = [
        { label: 'Pr', width: 20, color: '#166534' },
        { label: 'P', width: 17, color: '#0369A1' },
        { label: 'E', width: 17, color: '#B45309' },
        { label: 'A', width: 18, color: '#BE123C' },
        { label: 'Rate', width: 32, color: '#0F172A' },
      ];
      const rightW = rightCols.reduce((s, c) => s + c.width, 0); // 104 pt

      const sessionCount = Math.max(1, reportData.sessions.length);
      const sessAreaW = tableW - leftW - rightW; // 473.89 pt
      const sessColW = reportData.sessions.length > 0 ? sessAreaW / sessionCount : sessAreaW;
      const sessFontSize = sessColW < 10.5 ? 4.8 : sessColW < 13 ? 5.4 : 6.0;

      function drawTopBanner() {
        doc.rect(marginX, 16, tableW, 44).fill('#0D1424');
        doc.font('Khmer-Bold').fontSize(11.5).fillColor('#FFFFFF').text(
          'NORTON UNIVERSITY  ·  FULL SEMESTER COMBINED ATTENDANCE REPORT',
          marginX + 10,
          21,
          { width: tableW - 20, align: 'left' }
        );
        const subSummary = reportData.subjectGroups.map((g) => `${g.code}(${g.sessionCount})`).join(' · ');
        doc.font('Khmer').fontSize(7.2).fillColor('#93C5FD').text(
          `${reportData.semesterName}   |   ${subSummary || 'No Finalized Sessions'}`,
          marginX + 10,
          36,
          { width: tableW - 200, align: 'left', lineBreak: false, ellipsis: true }
        );
        doc.font('Khmer').fontSize(7).fillColor('#CBD5E1').text(
          `Students: ${reportData.totalStudents}  ·  Sessions: ${reportData.totalSessions}  ·  Overall: ${reportData.summary.overallAttendanceRate}`,
          marginX + tableW - 200,
          36,
          { width: 190, align: 'right', lineBreak: false }
        );
        doc.font('Khmer').fontSize(6.2).fillColor('#94A3B8').text(
          `Generated: ${reportData.generatedAt}   |   Cancelled & active sessions excluded`,
          marginX + 10,
          47,
          { width: tableW - 20, align: 'left' }
        );
      }

      function drawTableHeader(y) {
        const topRowH = 14;
        const botRowH = 22;
        const totalH = topRowH + botRowH;

        // Left identity headers
        let x = marginX;
        leftCols.forEach((col) => {
          doc.rect(x, y, col.width, totalH).fill('#0F172A');
          doc.rect(x, y, col.width, totalH).strokeColor('#334155').lineWidth(0.4).stroke();
          doc.font('Khmer-Bold').fontSize(6.2).fillColor('#FFFFFF').text(col.label, x + 1, y + totalH / 2 - 4, {
            width: col.width - 2,
            align: col.align,
            lineBreak: false,
            ellipsis: true,
          });
          x += col.width;
        });

        // Subject group merged bands + date sub-headers
        if (reportData.subjectGroups.length === 0) {
          doc.rect(x, y, sessAreaW, totalH).fill('#1E293B');
          doc.font('Khmer').fontSize(7).fillColor('#CBD5E1').text('No finalized sessions', x, y + 14, {
            width: sessAreaW,
            align: 'center',
          });
          x += sessAreaW;
        } else {
          reportData.subjectGroups.forEach((grp) => {
            const grpW = grp.sessionCount * sessColW;
            doc.rect(x, y, grpW, topRowH).fill(grp.palette.headerHex);
            doc.rect(x, y, grpW, topRowH).strokeColor('#FFFFFF').lineWidth(0.6).stroke();
            const bandLabel = grpW >= 95 ? `${grp.code} · ${grp.name}` : grp.code;
            doc.font('Khmer-Bold').fontSize(6.2).fillColor('#FFFFFF').text(bandLabel, x + 2, y + 3.5, {
              width: grpW - 4,
              align: 'center',
              lineBreak: false,
              ellipsis: true,
            });

            grp.sessions.forEach((ses, sIdx) => {
              const sx = x + sIdx * sessColW;
              doc.rect(sx, y + topRowH, sessColW, botRowH).fill(grp.palette.subBgHex);
              doc.rect(sx, y + topRowH, sessColW, botRowH).strokeColor('#CBD5E1').lineWidth(0.3).stroke();
              if (sIdx === 0) {
                doc.save().strokeColor('#334155').lineWidth(0.8).moveTo(sx, y + topRowH).lineTo(sx, y + totalH).stroke().restore();
              }
              const [mm, dd] = ses.shortDate.split('/');
              doc.font('Khmer-Bold').fontSize(sessFontSize).fillColor('#0F172A');
              doc.text(mm || '', sx, y + topRowH + 2.5, { width: sessColW, align: 'center', lineBreak: false });
              doc.text(dd || '', sx, y + topRowH + 9.5, { width: sessColW, align: 'center', lineBreak: false });
              if (ses.lectureNumber && ses.shortLabel.includes('\n')) {
                doc.font('Khmer').fontSize(4.1).fillColor('#475569').text(ses.lectureNumber, sx, y + topRowH + 16, {
                  width: sessColW,
                  align: 'center',
                  lineBreak: false,
                });
              }
            });

            x += grpW;
          });
        }

        // Right summary header
        doc.rect(x, y, rightW, topRowH).fill('#0F172A');
        doc.rect(x, y, rightW, topRowH).strokeColor('#FFFFFF').lineWidth(0.6).stroke();
        doc.font('Khmer-Bold').fontSize(6.2).fillColor('#FFFFFF').text('TOTAL', x, y + 3.5, {
          width: rightW,
          align: 'center',
          lineBreak: false,
        });
        let rx = x;
        rightCols.forEach((col, idx) => {
          doc.rect(rx, y + topRowH, col.width, botRowH).fill('#E2E8F0');
          doc.rect(rx, y + topRowH, col.width, botRowH).strokeColor('#94A3B8').lineWidth(0.4).stroke();
          if (idx === 0) {
            doc.save().strokeColor('#0F172A').lineWidth(0.9).moveTo(rx, y + topRowH).lineTo(rx, y + totalH).stroke().restore();
            drawVectorCheckmark(doc, rx, y + topRowH, col.width, botRowH, '#166534');
          } else {
            doc.font('Khmer-Bold').fontSize(6.2).fillColor(col.color).text(col.label, rx, y + topRowH + 7.5, {
              width: col.width,
              align: 'center',
              lineBreak: false,
            });
          }
          rx += col.width;
        });

        return y + totalH;
      }

      const groupBoundaryX = new Set();
      let accX = marginX + leftW;
      reportData.subjectGroups.forEach((g) => {
        groupBoundaryX.add(accX);
        accX += g.sessionCount * sessColW;
      });

      drawTopBanner();
      let curY = drawTableHeader(64);
      const rowH = 12.6;
      const bottomLimit = pageH - 28;

      reportData.rows.forEach((row, rIdx) => {
        if (curY + rowH > bottomLimit) {
          doc.addPage();
          drawTopBanner();
          curY = drawTableHeader(64);
        }

        const bg = rIdx % 2 === 0 ? '#FFFFFF' : '#F8FAFC';
        doc.rect(marginX, curY, tableW, rowH).fill(bg);
        doc.rect(marginX, curY, tableW, rowH).strokeColor('#E2E8F0').lineWidth(0.25).stroke();

        // Left identity values
        let x = marginX;
        const leftVals = [String(row.no), row.studentId, row.nameKhmer || '-', row.nameEnglish, row.gender];
        leftCols.forEach((col, cIdx) => {
          doc.font(cIdx === 1 ? 'Khmer-Bold' : 'Khmer').fontSize(cIdx === 2 ? 5.6 : 5.7).fillColor('#0F172A');
          doc.text(leftVals[cIdx], x + (col.align === 'left' ? 2 : 0.5), curY + 2.6, {
            width: col.width - (col.align === 'left' ? 3 : 1),
            align: col.align,
            lineBreak: false,
            ellipsis: true,
          });
          doc.save().strokeColor(cIdx === leftCols.length - 1 ? '#475569' : '#E2E8F0').lineWidth(cIdx === leftCols.length - 1 ? 0.65 : 0.25).moveTo(x + col.width, curY).lineTo(x + col.width, curY + rowH).stroke().restore();
          x += col.width;
        });

        // Session cells
        row.cells.forEach((sym, sIdx) => {
          const sx = x + sIdx * sessColW;
          if (sym === 'A') {
            doc.rect(sx, curY, sessColW, rowH).fill('#FFF1F2');
          } else if (sym === 'P') {
            doc.rect(sx, curY, sessColW, rowH).fill('#F0F9FF');
          } else if (sym === 'E') {
            doc.rect(sx, curY, sessColW, rowH).fill('#FFFBEB');
          }
          if (sym === '✓') {
            drawVectorCheckmark(doc, sx, curY, sessColW, rowH, '#16A34A');
          } else {
            const color =
              sym === 'A' ? '#BE123C' : sym === 'P' ? '#0369A1' : sym === 'E' ? '#B45309' : '#94A3B8';
            doc.font(sym === 'A' || sym === 'P' || sym === 'E' ? 'Khmer-Bold' : 'Khmer').fontSize(5.5).fillColor(color);
            doc.text(sym, sx, curY + 3, { width: sessColW, align: 'center', lineBreak: false });
          }
          doc
            .save()
            .strokeColor(groupBoundaryX.has(sx) ? '#475569' : '#E2E8F0')
            .lineWidth(groupBoundaryX.has(sx) ? 0.65 : 0.2)
            .moveTo(sx, curY)
            .lineTo(sx, curY + rowH)
            .stroke()
            .restore();
        });
        x += reportData.sessions.length > 0 ? reportData.sessions.length * sessColW : sessAreaW;

        // Right summary columns
        const rVals = [String(row.pr), String(row.p), String(row.e), String(row.a), row.attendanceRateFormatted];
        rightCols.forEach((col, rColIdx) => {
          if (rColIdx === 4 && row.attendanceRate !== null && row.attendanceRate < 75) {
            doc.rect(x, curY, col.width, rowH).fill('#FFE4E6');
          }
          doc
            .font(rColIdx === 0 || rColIdx === 3 || rColIdx === 4 ? 'Khmer-Bold' : 'Khmer')
            .fontSize(5.6)
            .fillColor(col.color)
            .text(rVals[rColIdx], x, curY + 3, { width: col.width, align: 'center', lineBreak: false });
          doc
            .save()
            .strokeColor(rColIdx === 0 ? '#0F172A' : '#E2E8F0')
            .lineWidth(rColIdx === 0 ? 0.8 : 0.25)
            .moveTo(x, curY)
            .lineTo(x, curY + rowH)
            .stroke()
            .restore();
          x += col.width;
        });

        curY += rowH;
      });

      // Bottom Column Totals Block (4 rows) + Legend + Signatures
      const totalsBlockH = 4 * 12.6 + 64;
      if (curY + totalsBlockH > pageH - 24) {
        doc.addPage();
        drawTopBanner();
        curY = drawTableHeader(64);
      }

      const totalRows = [
        { key: 'pr', label: 'Total Present (Pr)', bg: '#DCFCE7', fg: '#166534', grand: reportData.summary.grandTotalPr },
        { key: 'p', label: 'Total Permission (P)', bg: '#E0F2FE', fg: '#0369A1', grand: reportData.summary.grandTotalP },
        { key: 'e', label: 'Total Excused (E)', bg: '#FEF3C7', fg: '#B45309', grand: reportData.summary.grandTotalE },
        { key: 'a', label: 'Total Absent (A)', bg: '#FFE4E6', fg: '#BE123C', grand: reportData.summary.grandTotalA },
      ];

      totalRows.forEach((tr, tIdx) => {
        doc.rect(marginX, curY, tableW, rowH).fill(tr.bg);
        doc.rect(marginX, curY, tableW, rowH).strokeColor(tIdx === 0 ? '#0F172A' : '#CBD5E1').lineWidth(tIdx === 0 ? 0.8 : 0.3).stroke();

        doc.font('Khmer-Bold').fontSize(5.9).fillColor(tr.fg).text(tr.label, marginX + 4, curY + 3, {
          width: leftW - 8,
          align: 'right',
          lineBreak: false,
        });

        let sx = marginX + leftW;
        reportData.columnTotals.forEach((ct) => {
          doc.font('Khmer-Bold').fontSize(5.1).fillColor(tr.fg).text(String(ct[tr.key] || 0), sx, curY + 3.2, {
            width: sessColW,
            align: 'center',
            lineBreak: false,
          });
          doc
            .save()
            .strokeColor(groupBoundaryX.has(sx) ? '#475569' : '#CBD5E1')
            .lineWidth(groupBoundaryX.has(sx) ? 0.65 : 0.2)
            .moveTo(sx, curY)
            .lineTo(sx, curY + rowH)
            .stroke()
            .restore();
          sx += sessColW;
        });

        let rx = marginX + leftW + sessAreaW;
        rightCols.forEach((col, cIdx) => {
          doc
            .save()
            .strokeColor(cIdx === 0 ? '#0F172A' : '#CBD5E1')
            .lineWidth(cIdx === 0 ? 0.8 : 0.25)
            .moveTo(rx, curY)
            .lineTo(rx, curY + rowH)
            .stroke()
            .restore();
          if (cIdx === tIdx) {
            doc.font('Khmer-Bold').fontSize(5.6).fillColor(tr.fg).text(String(tr.grand), rx, curY + 3, {
              width: col.width,
              align: 'center',
              lineBreak: false,
            });
          } else if (cIdx === 4 && tIdx === 0) {
            doc.font('Khmer-Bold').fontSize(5.6).fillColor('#0F172A').text(reportData.summary.overallAttendanceRate, rx, curY + 3, {
              width: col.width,
              align: 'center',
              lineBreak: false,
            });
          }
          rx += col.width;
        });

        curY += rowH;
      });

      // Legend & Signatures
      const legY = curY + 8;
      doc.font('Khmer-Bold').fontSize(6.5).fillColor('#334155').text('Legend: ', marginX, legY, { continued: true });
      doc.font('Khmer').fontSize(6.5).fillColor('#475569').text(
        'Checkmark = Present (Pr)   |   P = Permission (Approved Leave)   |   E = Excused   |   A = Absent   |   - = Not Enrolled / Pre-Join (Late Transfer)'
      );

      const sigY = legY + 28;
      doc.strokeColor('#94A3B8').lineWidth(0.6);
      doc.moveTo(marginX + 20, sigY).lineTo(marginX + 180, sigY).stroke();
      doc.font('Khmer').fontSize(6.8).fillColor('#475569').text('Class Monitor Signature & Date', marginX + 20, sigY + 3, {
        width: 160,
        align: 'center',
      });

      doc.moveTo(marginX + tableW / 2 - 80, sigY).lineTo(marginX + tableW / 2 + 80, sigY).stroke();
      doc.text('Academic Coordinator / Lecturer', marginX + tableW / 2 - 80, sigY + 3, {
        width: 160,
        align: 'center',
      });

      doc.moveTo(marginX + tableW - 180, sigY).lineTo(marginX + tableW - 20, sigY).stroke();
      doc.text('Head of Department Approval', marginX + tableW - 180, sigY + 3, {
        width: 160,
        align: 'center',
      });

      // Footer page numbers (avoid auto page-break when stamping below content bottom margin)
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const savedBottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        doc.font('Khmer').fontSize(6.5).fillColor('#94A3B8').text(
          `Official Combined Semester Attendance Register  ·  ${reportData.semesterName}  ·  Page ${i + 1} of ${range.count}`,
          marginX,
          pageH - 16,
          { width: tableW, align: 'center', lineBreak: false }
        );
        doc.page.margins.bottom = savedBottomMargin;
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
