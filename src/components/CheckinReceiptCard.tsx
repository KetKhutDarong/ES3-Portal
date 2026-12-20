import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Check,
  Download,
  ShieldCheck,
  X,
  Clock,
  MapPin,
  BookOpen,
  User,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.js';
import { Button } from './common/Button.js';
import { copyToClipboard } from '../utils/clipboard.js';

export interface CheckinReceiptData {
  receiptCode: string;
  status?: 'PRESENT' | 'PERMISSION' | 'EXCUSED' | 'ABSENT';
  alreadyRecorded?: boolean;
  message?: string;
  studentName: string;
  studentId?: string;
  subjectCode?: string;
  subjectName: string;
  topic?: string;
  room?: string;
  sessionDate?: string;
  startTime?: string;
  endTime?: string;
  lecturer?: string;
  checkInTime: string;
  method?: string;
  reviewStatus?: string;
}

interface CheckinReceiptCardProps {
  receipt: CheckinReceiptData;
  primaryAction?: React.ReactNode;
  secondaryAction?: React.ReactNode;
}

function formatMethodLabel(method?: string, tr?: (en: string, km: string) => string): string {
  const translate = tr || ((en: string) => en);
  switch ((method || '').toUpperCase()) {
    case 'DEEP_LINK':
      return translate('One-Tap Phone Camera Link', 'តំណភ្ជាប់កាមេរ៉ាទូរស័ព្ទ');
    case 'SECRET_CODE':
      return translate('6-Digit Secret Code', 'កូដសម្ងាត់ ៦ ខ្ទង់');
    case 'MANUAL_MONITOR':
      return translate('Monitor Verified', 'ផ្ទៀងផ្ទាត់ដោយប្រធានថ្នាក់');
    case 'LEAVE_REQUEST':
      return translate('Approved Leave Request', 'ច្បាប់សុំអនុញ្ញាត');
    default:
      return translate('Classroom QR Verification', 'ផ្ទៀងផ្ទាត់ QR ក្នុងថ្នាក់');
  }
}

export const CheckinReceiptCard: React.FC<CheckinReceiptCardProps> = ({
  receipt,
  primaryAction,
  secondaryAction,
}) => {
  const { showToast, tr } = useAuth();
  const [copied, setCopied] = useState(false);
  const [isSavingPng, setIsSavingPng] = useState(false);

  const statusCode =
    receipt.status === 'PERMISSION'
      ? 'P'
      : receipt.status === 'EXCUSED'
      ? 'E'
      : receipt.status === 'ABSENT'
      ? 'A'
      : 'Pr';

  const isFlagged = receipt.reviewStatus === 'FLAGGED';
  const statusTitle =
    receipt.alreadyRecorded
      ? tr('Attendance Already Recorded', 'វត្តមានត្រូវបានកត់ត្រារួចហើយ')
      : isFlagged
      ? tr('Present — Pending Review (Pr)', 'វត្តមាន — រង់ចាំត្រួតពិនិត្យ (Pr)')
      : receipt.status === 'PERMISSION'
      ? tr('Official Permission Verified (P)', 'ច្បាប់សុំអនុញ្ញាតត្រូវបានបញ្ជាក់ (P)')
      : receipt.status === 'EXCUSED'
      ? tr('Excused Waiver Verified (E)', 'ការលើកលែងត្រូវបានបញ្ជាក់ (E)')
      : tr('Present Verified (Pr)', 'វត្តមានត្រូវបានបញ្ជាក់ (Pr)');

  const formattedTimestamp = receipt.checkInTime
    ? new Date(receipt.checkInTime).toLocaleString([], {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : '-';

  const scheduleLine = [
    receipt.sessionDate,
    receipt.startTime && receipt.endTime ? `${receipt.startTime}–${receipt.endTime}` : receipt.startTime,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleCopySummary = async () => {
    const lines = [
      'ES3 PORTAL — ATTENDANCE RECEIPT',
      `Receipt Ref: ${receipt.receiptCode}`,
      `Status: ${receipt.status || 'PRESENT'} (${statusCode})`,
      `Student: ${receipt.studentName}${receipt.studentId ? ` (${receipt.studentId})` : ''}`,
      `Course: ${receipt.subjectCode ? `${receipt.subjectCode} · ` : ''}${receipt.subjectName}`,
      receipt.topic ? `Topic: ${receipt.topic}` : null,
      receipt.room ? `Room: ${receipt.room}` : null,
      scheduleLine ? `Session: ${scheduleLine}` : null,
      receipt.lecturer ? `Lecturer: ${receipt.lecturer}` : null,
      `Verified At: ${formattedTimestamp}`,
      `Method: ${formatMethodLabel(receipt.method)}`,
    ].filter(Boolean);

    const ok = await copyToClipboard(lines.join('\n'));
    if (ok) {
      setCopied(true);
      showToast(tr('Receipt copied to clipboard.', 'បានចម្លងបង្កាន់ដៃទៅក្ដារតម្បៀតខ្ទាស់។'), 'success');
      setTimeout(() => setCopied(false), 2000);
    } else {
      showToast(tr('Could not access clipboard.', 'មិនអាចចម្លងបានទេ។'), 'error');
    }
  };

  const handleSavePng = () => {
    try {
      setIsSavingPng(true);
      const scale = 2;
      const width = 640;
      const height = 740;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('Canvas unavailable');
      }

      ctx.scale(scale, scale);

      // Background
      ctx.fillStyle = '#07090D';
      ctx.fillRect(0, 0, width, height);

      // Card container
      const cardX = 32;
      const cardY = 28;
      const cardW = width - 64;
      const cardH = height - 56;
      ctx.fillStyle = '#0D1424';
      ctx.strokeStyle = '#263247';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 16);
      ctx.fill();
      ctx.stroke();

      // Header bar
      ctx.fillStyle = '#111A2E';
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, 96, [16, 16, 0, 0]);
      ctx.fill();

      ctx.fillStyle = isFlagged ? '#F59E0B' : '#00C896';
      ctx.font = 'bold 13px monospace';
      ctx.fillText('ES3 PORTAL · ATTENDANCE VERIFICATION RECEIPT', cardX + 28, cardY + 38);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(
        isFlagged
          ? 'Present — Pending Review (Pr)'
          : receipt.status === 'PERMISSION'
          ? 'Permission Verified (P)'
          : receipt.status === 'EXCUSED'
          ? 'Excused Verified (E)'
          : 'Present Verified (Pr)',
        cardX + 28,
        cardY + 72
      );

      // Receipt Reference Box
      ctx.fillStyle = '#07090D';
      ctx.strokeStyle = '#00C896';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cardX + 28, cardY + 116, cardW - 56, 68, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 11px sans-serif';
      ctx.fillText('CRYPTOGRAPHIC RECEIPT REFERENCE', cardX + 46, cardY + 140);

      ctx.fillStyle = '#00C896';
      ctx.font = 'bold 22px monospace';
      ctx.fillText(receipt.receiptCode, cardX + 46, cardY + 168);

      // Dashed divider
      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = '#263247';
      ctx.beginPath();
      ctx.moveTo(cardX + 24, cardY + 206);
      ctx.lineTo(cardX + cardW - 24, cardY + 206);
      ctx.stroke();
      ctx.restore();

      // Metadata rows
      const rows: Array<[string, string]> = [
        ['Student', `${receipt.studentName}${receipt.studentId ? ` (${receipt.studentId})` : ''}`],
        ['Course', `${receipt.subjectCode ? `${receipt.subjectCode} · ` : ''}${receipt.subjectName}`],
        ['Topic', receipt.topic || 'Class Session'],
        ['Room / Hall', receipt.room || 'TBA'],
        ['Session Window', scheduleLine || '-'],
        ['Lecturer', receipt.lecturer || 'TBA'],
        ['Check-in Time', formattedTimestamp],
        ['Verification Method', formatMethodLabel(receipt.method)],
      ];

      let y = cardY + 242;
      rows.forEach(([label, value]) => {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '600 13px sans-serif';
        ctx.fillText(label, cardX + 28, y);

        ctx.fillStyle = '#F8FAFC';
        ctx.font = '600 14px sans-serif';
        const truncated = value.length > 42 ? `${value.slice(0, 39)}...` : value;
        ctx.fillText(truncated, cardX + 190, y);

        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cardX + 28, y + 14);
        ctx.lineTo(cardX + cardW - 28, y + 14);
        ctx.stroke();

        y += 46;
      });

      // Footer
      ctx.fillStyle = '#64748B';
      ctx.font = '12px monospace';
      ctx.fillText(
        `Signed by ES3 Attendance Verification Service · ${receipt.receiptCode}`,
        cardX + 28,
        cardY + cardH - 26
      );

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `ES3-Receipt-${receipt.receiptCode}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      showToast(tr('Receipt image downloaded.', 'បានទាញយករូបភាពបង្កាន់ដៃ។'), 'success');
    } catch {
      showToast(tr('Failed to generate PNG receipt.', 'មិនអាចបង្កើតរូបភាពបង្កាន់ដៃបានទេ។'), 'error');
    } finally {
      setIsSavingPng(false);
    }
  };

  return (
    <div className="w-full max-w-md mx-auto bg-[#07090D] border border-[#263247] rounded-xl overflow-hidden text-left">
      {/* Receipt Header */}
      <div className="px-5 py-4 bg-[#0D1424] border-b border-[#263247] flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isFlagged
                ? 'bg-[#F59E0B]/15 border-[#F59E0B]/30 text-[#F59E0B]'
                : 'bg-[#00C896]/15 border-[#00C896]/30 text-[#00C896]'
            }`}
          >
            {isFlagged ? <AlertTriangle className="w-5 h-5" /> : <CheckCircle2 className="w-5 h-5" />}
          </div>
          <div>
            <div
              className={`text-xs font-mono uppercase tracking-wider font-bold ${
                isFlagged ? 'text-[#F59E0B]' : 'text-[#00C896]'
              }`}
            >
              {statusTitle}
            </div>
            <h4 className="text-base font-bold text-[#F8FAFC] mt-0.5 leading-snug">
              {receipt.subjectCode ? `${receipt.subjectCode} · ` : ''}
              {receipt.subjectName}
            </h4>
            {receipt.message && (
              <p className="text-xs text-[#94A3B8] mt-1">{receipt.message}</p>
            )}
          </div>
        </div>
      </div>

      {/* Cryptographic Reference Strip */}
      <div className="px-5 py-3.5 bg-[#07090D] border-b border-dashed border-[#263247] flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8] block">
            {tr('Verification Receipt ID', 'លេខកូដបង្កាន់ដៃផ្ទៀងផ្ទាត់')}
          </span>
          <span className="text-base font-bold font-mono tracking-wider text-[#00C896] tabular-nums select-all">
            {receipt.receiptCode}
          </span>
        </div>
        <ShieldCheck className="w-5 h-5 text-[#3B82F6] shrink-0" />
      </div>

      {/* Metadata Ledger */}
      <div className="px-5 py-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8] flex items-center gap-1.5 shrink-0">
            <User className="w-3.5 h-3.5 text-[#3B82F6]" />
            {tr('Student', 'និស្សិត')}
          </span>
          <span className="font-semibold text-[#F8FAFC] text-right truncate">
            {receipt.studentName}
            {receipt.studentId ? (
              <span className="font-mono text-[#94A3B8] ml-1.5">· {receipt.studentId}</span>
            ) : null}
          </span>
        </div>

        {receipt.topic && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[#94A3B8] flex items-center gap-1.5 shrink-0">
              <BookOpen className="w-3.5 h-3.5 text-[#3B82F6]" />
              {tr('Topic', 'ប្រធានបទ')}
            </span>
            <span className="text-[#F8FAFC] text-right truncate">{receipt.topic}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8] flex items-center gap-1.5 shrink-0">
            <MapPin className="w-3.5 h-3.5 text-[#3B82F6]" />
            {tr('Room & Session', 'បន្ទប់ និងវេនសិក្សា')}
          </span>
          <span className="text-[#F8FAFC] font-mono tabular-nums text-right truncate">
            {receipt.room || 'TBA'}
            {scheduleLine ? ` · ${scheduleLine}` : ''}
          </span>
        </div>

        {receipt.lecturer && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[#94A3B8] shrink-0">{tr('Lecturer', 'សាស្ត្រាចារ្យ')}</span>
            <span className="text-[#F8FAFC] text-right truncate">{receipt.lecturer}</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#263247]/60">
          <span className="text-[#94A3B8] flex items-center gap-1.5 shrink-0">
            <Clock className="w-3.5 h-3.5 text-[#00C896]" />
            {tr('Verified Timestamp', 'ពេលវេលាបញ្ជាក់')}
          </span>
          <span className="font-mono tabular-nums text-[#00C896] text-right">
            {formattedTimestamp}
          </span>
        </div>

        <div className="flex items-center justify-between gap-3">
          <span className="text-[#94A3B8] shrink-0">{tr('Method', 'វិធីសាស្ត្រ')}</span>
          <span className="text-[#94A3B8] text-right">{formatMethodLabel(receipt.method, tr)}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="px-5 py-3.5 bg-[#0D1424] border-t border-[#263247] flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={handleCopySummary}
          leftIcon={copied ? <Check className="w-3.5 h-3.5 text-[#00C896]" /> : <Copy className="w-3.5 h-3.5" />}
        >
          {copied ? tr('Copied', 'បានចម្លង') : tr('Copy Receipt', 'ចម្លងបង្កាន់ដៃ')}
        </Button>

        <Button
          type="button"
          variant="secondary"
          size="xs"
          onClick={handleSavePng}
          isLoading={isSavingPng}
          leftIcon={<Download className="w-3.5 h-3.5 text-[#3B82F6]" />}
        >
          {tr('Save PNG', 'រក្សាទុក PNG')}
        </Button>

        {(secondaryAction || primaryAction) && (
          <div className="ml-auto flex items-center gap-2">
            {secondaryAction}
            {primaryAction}
          </div>
        )}
      </div>
    </div>
  );
};

interface CheckinReceiptModalProps {
  receipt: CheckinReceiptData;
  onClose: () => void;
}

export const CheckinReceiptModal: React.FC<CheckinReceiptModalProps> = ({ receipt, onClose }) => {
  const { tr } = useAuth();
  return (
    <div
      className="fixed inset-0 z-50 bg-[#07090D]/85 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md relative"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-end mb-2">
          <button
            type="button"
            onClick={onClose}
            aria-label={tr('Close receipt', 'បិទបង្កាន់ដៃ')}
            className="p-1.5 rounded-lg bg-[#0D1424] border border-[#263247] text-[#94A3B8] hover:text-[#F8FAFC] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <CheckinReceiptCard
          receipt={receipt}
          primaryAction={
            <Button type="button" variant="primary" size="xs" onClick={onClose}>
              {tr('Close', 'បិទ')}
            </Button>
          }
        />
      </div>
    </div>
  );
};
