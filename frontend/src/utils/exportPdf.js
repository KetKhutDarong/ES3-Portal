import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export function generateAttendancePdf(data) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(23, 50, 77); // Deep Navy #17324D
  doc.text('UNIVERSITY STUDENT ATTENDANCE REPORT', 14, 15);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  const semesterStr = data.semesterName || 'Academic Year 2025-2026 · Semester 1';
  doc.text(`Official Academic Class Register · ${semesterStr}`, 14, 21);
  doc.text(`Generated: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}`, 14, 26);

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

  const rows = data.matrix.map((row) => [
    row['Student ID'],
    row['Student Name'],
    ...data.sessionHeaders.map((sh) => row[sh.label] || '-'),
    row['Total Present (Pr)'],
    row['Total Permission (P)'],
    row['Total Excused (E)'],
    row['Total Absent (A)'],
    row['Attendance %'],
  ]);

  autoTable(doc, {
    startY: 32,
    head: [headers],
    body: rows,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2,
      font: 'helvetica',
      textColor: [32, 43, 56],
      lineColor: [226, 232, 240],
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: [23, 50, 77], // Deep Navy
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center',
    },
    columnStyles: {
      0: { cellWidth: 24, fontStyle: 'bold' },
      1: { cellWidth: 38 },
      [headers.length - 5]: { halign: 'center', fontStyle: 'bold' },
      [headers.length - 4]: { halign: 'center' },
      [headers.length - 3]: { halign: 'center' },
      [headers.length - 2]: { halign: 'center' },
      [headers.length - 1]: { halign: 'center', fontStyle: 'bold' },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body') {
        const text = hookData.cell.raw;
        if (text === 'Pr') {
          hookData.cell.styles.textColor = [22, 132, 91]; // #16845B
          hookData.cell.styles.fillColor = [240, 253, 244];
          hookData.cell.styles.fontStyle = 'bold';
        } else if (text === 'P') {
          hookData.cell.styles.textColor = [53, 106, 154]; // #356A9A
          hookData.cell.styles.fillColor = [240, 249, 255];
        } else if (text === 'E') {
          hookData.cell.styles.textColor = [183, 121, 31]; // #B7791F
          hookData.cell.styles.fillColor = [254, 252, 232];
        } else if (text === 'A') {
          hookData.cell.styles.textColor = [194, 65, 65]; // #C24141
          hookData.cell.styles.fillColor = [255, 241, 242];
          hookData.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  const finalY = doc.lastAutoTable.finalY + 10;
  const pageHeight = doc.internal.pageSize.height;

  if (finalY < pageHeight - 30) {
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text('Attendance Status Legend:', 14, finalY);

    doc.setFont('helvetica', 'normal');
    doc.text(
      'Pr = Present (QR check-in / verified)  |  P = Permission (Prior leave)  |  E = Excused (Medical waiver)  |  A = Absent',
      14,
      finalY + 5
    );

    const sigY = finalY + 18;
    doc.setDrawColor(203, 213, 225);
    doc.line(14, sigY, 74, sigY);
    doc.text('Class Monitor Signature & Date', 14, sigY + 5);

    doc.line(220, sigY, 280, sigY);
    doc.text('Course Lecturer Signature & Date', 220, sigY + 5);
  }

  doc.save(`attendance-matrix-${Date.now()}.pdf`);
}
