import {
  compileStudentAttendanceReport,
  generateStudentAttendanceExcel,
  generateStudentAttendancePdf,
  generateStudentAttendanceCsv,
} from '../services/reportExportService.js';
import {
  compileCombinedSemesterReport,
  generateCombinedSemesterExcel,
  generateCombinedSemesterPdf,
} from '../services/combinedReportService.js';

export async function getAttendanceReport(req, res) {
  try {
    const reportData = compileStudentAttendanceReport(req.query, req.user);
    res.json({
      success: true,
      report: reportData,
      ...reportData,
    });
  } catch (err) {
    res.status(err.message.includes('Access denied') ? 403 : 400).json({
      success: false,
      message: err.message,
    });
  }
}

export async function exportAttendanceReportExcel(req, res) {
  try {
    const reportData = compileStudentAttendanceReport(req.query, req.user);
    const buffer = await generateStudentAttendanceExcel(reportData);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${reportData.filename}.xlsx"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(err.message.includes('Access denied') ? 403 : 400).json({
      success: false,
      message: err.message,
    });
  }
}

export async function exportAttendanceReportPdf(req, res) {
  try {
    const reportData = compileStudentAttendanceReport(req.query, req.user);
    const buffer = await generateStudentAttendancePdf(reportData);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${reportData.filename}.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(err.message.includes('Access denied') ? 403 : 400).json({
      success: false,
      message: err.message,
    });
  }
}

export async function exportAttendanceReportCsv(req, res) {
  try {
    const reportData = compileStudentAttendanceReport(req.query, req.user);
    const buffer = generateStudentAttendanceCsv(reportData);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${reportData.filename}.csv"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(err.message.includes('Access denied') ? 403 : 400).json({
      success: false,
      message: err.message,
    });
  }
}

export async function getCombinedReport(req, res) {
  try {
    const reportData = compileCombinedSemesterReport(req.query, req.user);
    res.json({
      success: true,
      report: reportData,
      ...reportData,
    });
  } catch (err) {
    res.status(err.message.includes('Access denied') ? 403 : 400).json({
      success: false,
      message: err.message,
    });
  }
}

export async function exportCombinedReportExcel(req, res) {
  try {
    const reportData = compileCombinedSemesterReport(req.query, req.user);
    const buffer = await generateCombinedSemesterExcel(reportData);

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${reportData.filename}.xlsx"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(err.message.includes('Access denied') ? 403 : 400).json({
      success: false,
      message: err.message,
    });
  }
}

export async function exportCombinedReportPdf(req, res) {
  try {
    const reportData = compileCombinedSemesterReport(req.query, req.user);
    const buffer = await generateCombinedSemesterPdf(reportData);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${reportData.filename}.pdf"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(err.message.includes('Access denied') ? 403 : 400).json({
      success: false,
      message: err.message,
    });
  }
}
