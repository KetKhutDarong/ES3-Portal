import React, { useState, useEffect } from 'react';
import { Maximize2, Minimize2, Copy, Check, RefreshCw, Clock } from 'lucide-react';
import { Button } from '../common/Button.js';
import { useAuth } from '../../context/AuthContext.js';
import { copyToClipboard } from '../../utils/clipboard.js';

export interface QrDisplayProps {
  qrDataUrl: string;
  backupCode?: string;
  subjectCode: string;
  subjectName: string;
  sessionTopic: string;
  room?: string;
  expiresInSeconds?: number;
  totalDurationSeconds?: number;
  presentCount?: number;
  totalStudents?: number;
  onRefresh?: () => void;
  isLoading?: boolean;
  className?: string;
}

export const QrDisplay: React.FC<QrDisplayProps> = ({
  qrDataUrl,
  backupCode,
  subjectCode,
  subjectName,
  sessionTopic,
  room,
  expiresInSeconds = 30,
  totalDurationSeconds = 30,
  presentCount = 0,
  totalStudents = 0,
  onRefresh,
  isLoading = false,
  className = '',
}) => {
  const { tr } = useAuth();
  const [copied, setCopied] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Copy backup code to clipboard
  const handleCopyCode = async () => {
    if (!backupCode) return;
    const ok = await copyToClipboard(backupCode);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
        setIsFullscreen(false);
      }
    }
  };

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const progressPercent = Math.max(
    0,
    Math.min(100, ((totalDurationSeconds - expiresInSeconds) / totalDurationSeconds) * 100)
  );

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col items-center text-center ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none p-12 justify-center' : ''
      } ${className}`}
    >
      {/* Session Header */}
      <div className="mb-4">
        <div className="text-xs font-semibold text-[#159A9C] uppercase tracking-wider mb-1">
          {subjectCode} · {room || tr('Classroom', 'បន្ទប់រៀន')}
        </div>
        <h2 className="text-lg font-bold text-[#202B38] tracking-tight">{subjectName}</h2>
        <p className="text-xs text-[#64748B] mt-0.5">{sessionTopic}</p>
      </div>

      {/* QR Code Container with High Contrast Border */}
      <div className="relative p-4 bg-white rounded-2xl border-2 border-slate-900 shadow-md mb-4 inline-block">
        <img
          src={qrDataUrl}
          alt={tr('Session Attendance QR Code', 'កូដ QR វត្តមានវគ្គសិក្សា')}
          className="w-56 h-56 sm:w-64 sm:h-64 object-contain"
        />

        {/* Live Rotation Progress Bar on bottom of QR */}
        <div className="absolute inset-x-4 bottom-2 h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ${
              expiresInSeconds <= 5 ? 'bg-[#C24141]' : 'bg-[#159A9C]'
            }`}
            style={{ width: `${100 - progressPercent}%` }}
          />
        </div>
      </div>

      {/* Timer and Rotation Indicator */}
      <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] mb-3">
        <Clock className={`w-4 h-4 ${expiresInSeconds <= 5 ? 'text-[#C24141] animate-pulse' : 'text-[#159A9C]'}`} />
        <span>
          {tr('Refreshes in', 'ប្ដូរកូដថ្មីក្នុង')} <span className="text-[#202B38] font-bold">{expiresInSeconds}s</span>
        </span>
      </div>

      {/* Backup Code */}
      {backupCode && (
        <div className="mb-4 p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-3">
          <div className="text-left">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
              {tr('Backup Manual Code', 'កូដសម្ងាត់បម្រុង')}
            </div>
            <div className="font-mono text-base font-bold tracking-widest text-[#17324D]">
              {backupCode}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="p-1.5 rounded-lg border border-slate-200 text-[#64748B] hover:text-[#202B38] hover:bg-white transition-colors cursor-pointer"
            aria-label={tr('Copy backup code', 'ចម្លងកូដបម្រុង')}
          >
            {copied ? <Check className="w-4 h-4 text-[#16845B]" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      )}

      {/* Attendance KPI badge & projector actions */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <div className="px-3 py-1.5 rounded-lg bg-slate-100 text-xs font-medium text-[#202B38]">
          {tr('Checked In:', 'បានចុះវត្តមាន៖')}{' '}
          <span className="font-bold text-[#16845B]">{presentCount}</span>
          {totalStudents > 0 && <span className="text-slate-400"> / {totalStudents}</span>}
        </div>

        {onRefresh && (
          <Button
            variant="outline"
            size="xs"
            onClick={onRefresh}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
          >
            {tr('Rotate Code', 'ប្តូរកូដ')}
          </Button>
        )}

        <Button
          variant="ghost"
          size="xs"
          onClick={toggleFullscreen}
          leftIcon={
            isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />
          }
        >
          {isFullscreen ? tr('Exit Fullscreen', 'ចាកចេញពីពេញអេក្រង់') : tr('Projector View', 'មើលលើម៉ាស៊ីនបញ្ចាំង')}
        </Button>
      </div>
    </div>
  );
};
