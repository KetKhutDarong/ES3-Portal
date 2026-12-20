import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface PdfExportData {
  sessionHeaders: Array<{ id: string; label: string }>;
  matrix: any[];
  semesterName?: string;
}

export function generateAttendancePdf(data: PdfExportData) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  // Header Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text('UNIVERSITY STUDENT ATTENDANCE REPORT', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // slate-500
  const semesterStr = data.semesterName || 'Academic Year 2025-2026 · Semester 1';
  doc.text(`Official Academic Class Register · ${semesterStr}`, 14, 21);
  doc.text(`Export Generated: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 14, 26);

  // Table Columns
  const headers = [
    'Student ID',
    'Student Name',
    ...data.sessionHeaders.map((sh) => sh.label),
    'Pr',
    'P',
    'E',
    'A',
    'Rate %',
  ];

  // Table Rows
  const rows = data.matrix.map((row) => {
    return [
      row['Student ID'],
      row['Student Name'],
      ...data.sessionHeaders.map((sh) => row[sh.label] || '-'),
      row['Total Present (Pr)'],
      row['Total Permission (P)'],
      row['Total Excused (E)'],
      row['Total Absent (A)'],
      row['Attendance %'],
    ];
  });

  autoTable(doc, {
    startY: 32,
    head: [headers],
    body: rows,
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
      fontSize: 8,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 24, fontStyle: 'bold' },
      1: { cellWidth: 38 },
      // Last columns
      [headers.length - 5]: { halign: 'center', fontStyle: 'bold' },
      [headers.length - 4]: { halign: 'center' },
      [headers.length - 3]: { halign: 'center' },
      [headers.length - 2]: { halign: 'center' },
      [headers.length - 1]: { halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (hookData) => {
      // Color-code the attendance status cells
      if (hookData.section === 'body') {
        const text = hookData.cell.raw;
        if (text === 'Pr') {
          hookData.cell.styles.textColor = [22, 101, 52]; // emerald-800
          hookData.cell.styles.fillColor = [240, 253, 244]; // emerald-50
          hookData.cell.styles.fontStyle = 'bold';
        } else if (text === 'P') {
          hookData.cell.styles.textColor = [3, 105, 161]; // sky-800
          hookData.cell.styles.fillColor = [240, 249, 255]; // sky-50
        } else if (text === 'E') {
          hookData.cell.styles.textColor = [180, 83, 9]; // amber-800
          hookData.cell.styles.fillColor = [254, 252, 232]; // amber-50
        } else if (text === 'A') {
          hookData.cell.styles.textColor = [190, 18, 60]; // rose-700
          hookData.cell.styles.fillColor = [255, 241, 242]; // rose-50
          hookData.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  // Footer Legend & Signatures
  const finalY = (doc as any).lastAutoTable.finalY + 10;
  const pageHeight = doc.internal.pageSize.height;

  if (finalY < pageHeight - 35) {
    // Legend
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text('Attendance Status Legend:', 14, finalY);

    doc.setFont('helvetica', 'normal');
    doc.text(
      'Pr = Present (QR check-in / verified)  |  P = Permission (Prior approved leave)  |  E = Excused (Medical / Official waiver)  |  A = Absent',
      14,
      finalY + 5
    );

    // Signatures
    const sigY = finalY + 18;
    doc.setDrawColor(203, 213, 225);
    doc.line(14, sigY, 74, sigY);
    doc.text('Class Monitor Signature & Date', 14, sigY + 5);

    doc.line(220, sigY, 280, sigY);
    doc.text('Course Lecturer Signature & Date', 220, sigY + 5);
  }

  doc.save(`student-attendance-matrix-${Date.now()}.pdf`);
}
