import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { api } from '../services/api.js';
import { useAuth } from '../context/AuthContext.js';
import {
  X,
  Upload,
  FileSpreadsheet,
  FileText,
  Download,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  FileCheck,
} from 'lucide-react';
import { Button } from './common/index.js';

interface StudentImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}

interface ParsedStudentRow {
  rowNum: number;
  studentId: string;
  nameKhmer: string;
  nameEnglish: string;
  gender: string;
  email: string;
  phone: string;
  major: string;
  year: number;
  classGroup: string;
  isValid: boolean;
  validationError?: string;
}

export const StudentImportModal: React.FC<StudentImportModalProps> = ({
  isOpen,
  onClose,
  onImported,
}) => {
  const { showToast, tr } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fileName, setFileName] = useState<string>('');
  const [parsedRows, setParsedRows] = useState<ParsedStudentRow[]>([]);
  const [isParsing, setIsParsing] = useState<boolean>(false);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importResult, setImportResult] = useState<{
    totalProcessed: number;
    successCount: number;
    failedCount: number;
    imported: any[];
    failed: Array<{ rowNum: number; studentId: string; nameEnglish: string; email: string; error: string }>;
  } | null>(null);

  if (!isOpen) return null;

  const handleDownloadTemplate = async (format: 'xlsx' | 'csv') => {
    try {
      await api.downloadAuthenticatedFile(
        `/api/students/import/template?format=${format}`,
        `student_import_template.${format}`
      );
      showToast(tr('Template downloaded.', 'បានទាញយកគំរូឯកសារ។'), 'success');
    } catch (err: any) {
      showToast(err.message || tr('Failed to download template.', 'មិនអាចទាញយកគំរូឯកសារបានទេ។'), 'error');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  };

  const processFile = async (file: File) => {
    try {
      setIsParsing(true);
      setFileName(file.name);
      setImportResult(null);

      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[firstSheetName];
      const rawData = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, { defval: '' });

      if (rawData.length === 0) {
        showToast(tr('The uploaded spreadsheet contains no data rows.', 'ឯកសារតារាងដែលបានបញ្ចូលមិនមានទិន្នន័យទេ។'), 'error');
        setParsedRows([]);
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const seenIds = new Set<string>();
      const seenEmails = new Set<string>();

      const rows: ParsedStudentRow[] = rawData.map((row, idx) => {
        const studentId = String(
          row['Student ID'] || row['studentId'] || row['student_id'] || row['ID'] || ''
        ).trim().toUpperCase();

        const nameEnglish = String(
          row['English Full Name'] || row['nameEnglish'] || row['Name in English'] || row['Name'] || row['name'] || ''
        ).trim();

        const nameKhmer = String(
          row['Khmer Full Name'] || row['nameKhmer'] || row['Name in Khmer'] || ''
        ).trim();

        const genderRaw = String(row['Gender'] || row['gender'] || 'PREFER_NOT_TO_SAY').trim().toUpperCase();
        let gender = 'PREFER_NOT_TO_SAY';
        if (genderRaw === 'M' || genderRaw === 'MALE') gender = 'MALE';
        else if (genderRaw === 'F' || genderRaw === 'FEMALE') gender = 'FEMALE';
        else if (genderRaw === 'OTHER') gender = 'OTHER';

        const email = String(
          row['Email'] || row['email'] || row['Email Address'] || ''
        ).trim().toLowerCase();

        const phone = String(
          row['Phone Number'] || row['phone'] || row['Phone'] || ''
        ).trim();

        const major = String(
          row['Department or Major'] || row['major'] || row['Major'] || row['Department'] || 'Computer Science'
        ).trim();

        const rawYear = Number(row['Academic Year'] || row['year'] || row['Year'] || 3);
        const year = rawYear >= 1 && rawYear <= 6 ? rawYear : 3;

        const classGroup = String(
          row['Class or Group'] || row['classGroup'] || row['Group'] || row['Class'] || ''
        ).trim();

        let isValid = true;
        let validationError = '';

        if (!studentId) {
          isValid = false;
          validationError = tr('Missing Student ID', 'ខ្វះលេខសម្គាល់និស្សិត');
        } else if (!nameEnglish) {
          isValid = false;
          validationError = tr('Missing English Full Name', 'ខ្វះឈ្មោះពេញជាភាសាអង់គ្លេស');
        } else if (!email) {
          isValid = false;
          validationError = tr('Missing Email', 'ខ្វះអ៊ីមែល');
        } else if (!emailRegex.test(email)) {
          isValid = false;
          validationError = tr('Invalid email format', 'ទម្រង់អ៊ីមែលមិនត្រឹមត្រូវ');
        } else if (seenIds.has(studentId)) {
          isValid = false;
          validationError = tr(`Duplicate Student ID in file (${studentId})`, `លេខសម្គាល់និស្សិតស្ទួនក្នុងឯកសារ (${studentId})`);
        } else if (seenEmails.has(email)) {
          isValid = false;
          validationError = tr(`Duplicate Email in file (${email})`, `អ៊ីមែលស្ទួនក្នុងឯកសារ (${email})`);
        }

        if (isValid) {
          seenIds.add(studentId);
          seenEmails.add(email);
        }

        return {
          rowNum: idx + 2, // Excel row index
          studentId,
          nameKhmer,
          nameEnglish,
          gender,
          email,
          phone,
          major,
          year,
          classGroup,
          isValid,
          validationError,
        };
      });

      setParsedRows(rows);
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            'Failed to parse file. Please verify it is a valid Excel or CSV file.',
            'មិនអាចអានឯកសារបានទេ។ សូមពិនិត្យថាវាជាឯកសារ Excel ឬ CSV ត្រឹមត្រូវ។'
          ),
        'error'
      );
    } finally {
      setIsParsing(false);
    }
  };

  const handleConfirmImport = async () => {
    const validRows = parsedRows.filter((r) => r.isValid);
    if (validRows.length === 0) {
      showToast(tr('No valid student records found to import.', 'រកមិនឃើញកំណត់ត្រានិស្សិតត្រឹមត្រូវសម្រាប់នាំចូលទេ។'), 'error');
      return;
    }

    try {
      setIsImporting(true);
      const res = await api.importStudents(validRows);
      if (res.success) {
        setImportResult(res);
        showToast(res.message, 'success');
        onImported();
      } else {
        throw new Error(res.message || tr('Import failed.', 'ការនាំចូលបានបរាជ័យ។'));
      }
    } catch (err: any) {
      showToast(err.message || tr('Failed to complete bulk import.', 'មិនអាចបញ្ចប់ការនាំចូលជាបណ្តុំបានទេ។'), 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const handleDownloadErrorReport = () => {
    if (!importResult || importResult.failed.length === 0) return;

    const headers = ['Row Number', 'Student ID', 'English Name', 'Email', 'Failure Reason'];
    const rows = importResult.failed.map((f) => [
      f.rowNum,
      `"${f.studentId}"`,
      `"${f.nameEnglish}"`,
      `"${f.email}"`,
      `"${f.error.replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\xEF\xBB\xBF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `student_import_error_report_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const validCount = parsedRows.filter((r) => r.isValid).length;
  const invalidCount = parsedRows.filter((r) => !r.isValid).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07090D]/90 backdrop-blur-md">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl border border-[#263247] max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-[#263247] bg-[#07090D] shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#F8FAFC]">
              {tr('Bulk Import Students & Send Invitations', 'នាំចូលនិស្សិតជាបណ្តុំ និងផ្ញើលិខិតអញ្ជើញ')}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {tr(
                'Upload an Excel (.xlsx) or CSV file with student rosters. Invitations will be sent automatically.',
                'ផ្ទុកឡើងឯកសារ Excel (.xlsx) ឬ CSV ដែលមានបញ្ជីឈ្មោះនិស្សិត។ លិខិតអញ្ជើញនឹងត្រូវបានផ្ញើដោយស្វ័យប្រវត្តិ។'
              )}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Step 1: Download Templates */}
          <div className="p-4 bg-[#07090D] border border-[#263247] rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-[#F8FAFC] flex items-center gap-1.5">
                <FileCheck className="w-4 h-4 text-[#3B82F6]" />
                <span>{tr('Step 1: Download Sample Import Template', 'ជំហានទី ១៖ ទាញយកគំរូឯកសារនាំចូល')}</span>
              </div>
              <p className="text-[11px] text-[#94A3B8] mt-0.5">
                {tr(
                  'Pre-formatted template with all required student columns (Student ID, Full Name, Email, Major, etc.)',
                  'គំរូដែលបានរៀបចំរួចជាមួយជួរឈរនិស្សិតចាំបាច់ទាំងអស់ (លេខសម្គាល់ ឈ្មោះពេញ អ៊ីមែល ជំនាញ ។ល។)'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDownloadTemplate('xlsx')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#00C896] hover:bg-[#00B084] text-[#07090D] text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-sm"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadTemplate('csv')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1E293B] hover:bg-[#263247] text-[#F8FAFC] border border-[#263247] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#3B82F6]" />
                <span>CSV (.csv)</span>
              </button>
            </div>
          </div>

          {/* Step 2: Upload File Box */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-[#263247] hover:border-[#3B82F6]/50 bg-[#07090D]/50 hover:bg-[#1E293B]/20 rounded-2xl p-6 text-center cursor-pointer transition-all"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileChange}
              accept=".xlsx,.xls,.csv"
              className="hidden"
            />
            <div className="w-12 h-12 rounded-full bg-[#1E293B] border border-[#263247] text-[#3B82F6] mx-auto flex items-center justify-center mb-2.5 shadow-sm">
              <Upload className="w-5 h-5" />
            </div>
            <div className="text-xs font-semibold text-[#F8FAFC]">
              {fileName ? fileName : tr('Click to select or drag and drop roster file', 'ចុចដើម្បីជ្រើសរើស ឬអូសទម្លាក់ឯកសារបញ្ជីនិស្សិត')}
            </div>
            <p className="text-[11px] text-[#94A3B8] mt-1">
              {tr('Supports Microsoft Excel (.xlsx, .xls) and Comma-Separated Values (.csv)', 'គាំទ្រឯកសារ Microsoft Excel (.xlsx, .xls) និង CSV (.csv)')}
            </p>
          </div>

          {/* Parsing Spinner */}
          {isParsing && (
            <div className="py-6 flex flex-col items-center justify-center gap-2 text-xs text-[#94A3B8]">
              <Loader2 className="w-6 h-6 animate-spin text-[#3B82F6]" />
              <span>
                {tr(
                  'Analyzing spreadsheet columns and validating duplicate records...',
                  'កំពុងវិភាគជួរឈរតារាង និងផ្ទៀងផ្ទាត់ទិន្នន័យស្ទួន...'
                )}
              </span>
            </div>
          )}

          {/* Step 3: Preview Table before Importing */}
          {!isParsing && parsedRows.length > 0 && !importResult && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#F8FAFC]">
                    {tr('File Preview & Validation:', 'ការមើលជាមុន និងផ្ទៀងផ្ទាត់ឯកសារ៖')}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#00C896]/15 text-[#00C896] border border-[#00C896]/30">
                    {validCount} {tr('Ready to Import', 'រួចរាល់សម្រាប់នាំចូល')}
                  </span>
                  {invalidCount > 0 && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
                      {invalidCount} {tr('Invalid / Skipped', 'មិនត្រឹមត្រូវ / រំលង')}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setParsedRows([]);
                    setFileName('');
                  }}
                  className="text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] underline cursor-pointer"
                >
                  {tr('Clear File', 'សម្អាតឯកសារ')}
                </button>
              </div>

              <div className="border border-[#263247] rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#07090D] border-b border-[#263247] text-[#94A3B8] font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">{tr('Row', 'ជួរ')}</th>
                      <th className="py-2.5 px-3">{tr('Student ID', 'លេខសម្គាល់')}</th>
                      <th className="py-2.5 px-3">{tr('Name', 'ឈ្មោះ')}</th>
                      <th className="py-2.5 px-3">{tr('Email', 'អ៊ីមែល')}</th>
                      <th className="py-2.5 px-3">{tr('Program', 'កម្មវិធីសិក្សា')}</th>
                      <th className="py-2.5 px-3 text-right">{tr('Validation', 'ការផ្ទៀងផ្ទាត់')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#263247] bg-[#0D1424]">
                    {parsedRows.map((r, idx) => (
                      <tr
                        key={idx}
                        className={r.isValid ? 'hover:bg-[#1E293B]/40' : 'bg-rose-500/5 hover:bg-rose-500/10'}
                      >
                        <td className="py-2 px-3 font-mono text-[#94A3B8] text-[11px]">{r.rowNum}</td>
                        <td className="py-2 px-3 font-mono font-semibold text-[#3B82F6]">{r.studentId || '—'}</td>
                        <td className="py-2 px-3 text-[#F8FAFC]">
                          <div className="font-semibold">{r.nameEnglish || '—'}</div>
                          {r.nameKhmer && <div className="text-[10px] text-[#94A3B8] font-khmer">{r.nameKhmer}</div>}
                        </td>
                        <td className="py-2 px-3 text-[#94A3B8] text-[11px]">{r.email || '—'}</td>
                        <td className="py-2 px-3 text-[#94A3B8] text-[11px]">
                          {r.major} ({tr('Yr', 'ឆ្នាំទី')} {r.year})
                        </td>
                        <td className="py-2 px-3 text-right">
                          {r.isValid ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00C896]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{tr('Valid', 'ត្រឹមត្រូវ')}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-400" title={r.validationError}>
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate max-w-[130px]">{r.validationError}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Step 4: Import Result Summary */}
          {importResult && (
            <div className="p-4 bg-[#07090D] border border-[#263247] rounded-xl space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-[#00C896]" />
                  <span className="text-xs font-bold text-[#F8FAFC]">
                    {tr('Bulk Import Complete', 'ការនាំចូលជាបណ្តុំបានបញ្ចប់')}
                  </span>
                </div>
                {importResult.failedCount > 0 && (
                  <button
                    type="button"
                    onClick={handleDownloadErrorReport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold rounded-lg transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{tr('Download Error Report (.csv)', 'ទាញយករបាយការណ៍កំហុស (.csv)')}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-2.5 bg-[#0D1424] rounded-lg border border-[#263247]">
                  <div className="text-[10px] text-[#94A3B8]">{tr('Total Processed', 'បានដំណើរការសរុប')}</div>
                  <div className="text-base font-bold text-[#F8FAFC]">{importResult.totalProcessed}</div>
                </div>
                <div className="p-2.5 bg-[#0D1424] rounded-lg border border-[#00C896]/30">
                  <div className="text-[10px] text-[#00C896]">{tr('Successfully Invited', 'បានអញ្ជើញដោយជោគជ័យ')}</div>
                  <div className="text-base font-bold text-[#00C896]">{importResult.successCount}</div>
                </div>
                <div className="p-2.5 bg-[#0D1424] rounded-lg border border-rose-500/30">
                  <div className="text-[10px] text-rose-400">{tr('Failed / Duplicates', 'បរាជ័យ / ស្ទួន')}</div>
                  <div className="text-base font-bold text-rose-400">{importResult.failedCount}</div>
                </div>
              </div>

              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                {tr(
                  'All successfully created students have been enrolled into the directory with status INVITED. Single-use invitation emails have been generated and dispatched.',
                  'និស្សិតទាំងអស់ដែលបានបង្កើតដោយជោគជ័យត្រូវបានបញ្ចូលក្នុងបញ្ជី។ អ៊ីមែលអញ្ជើញប្រើបានម្តងត្រូវបានបង្កើត និងផ្ញើចេញរួចរាល់។'
                )}
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-[#263247] bg-[#07090D] flex items-center justify-between shrink-0">
          <div className="text-[11px] text-[#94A3B8]">
            {tr(
              'Valid records will receive invitation emails to activate their accounts.',
              'កំណត់ត្រាត្រឹមត្រូវនឹងទទួលបានអ៊ីមែលអញ្ជើញដើម្បីធ្វើឱ្យគណនីសកម្ម។'
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={onClose} disabled={isImporting}>
              {importResult ? tr('Close', 'បិទ') : tr('Cancel', 'បោះបង់')}
            </Button>
            {!importResult && (
              <Button
                variant="primary"
                size="sm"
                onClick={handleConfirmImport}
                disabled={validCount === 0 || isImporting || isParsing}
                isLoading={isImporting}
                leftIcon={<Upload className="w-4 h-4" />}
              >
                {validCount > 0
                  ? tr(`Import ${validCount} Students`, `នាំចូលនិស្សិត ${validCount} នាក់`)
                  : tr('Import', 'នាំចូល')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
