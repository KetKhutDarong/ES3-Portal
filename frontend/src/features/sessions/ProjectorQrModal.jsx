import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { RefreshCw, CheckCircle, X, Users, Clock, Maximize2 } from 'lucide-react';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';

export const ProjectorQrModal = ({ sessionId, onClose, onSessionUpdated }) => {
  const { showToast } = useAuth();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isFinalizing, setIsFinalizing] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const fetchSession = async () => {
    try {
      const res = await api.getSessionDetail(sessionId);
      if (res.success) {
        setData(res);
        const expires = new Date(res.session.qrExpiresAt).getTime();
        const diff = Math.max(0, Math.floor((expires - Date.now()) / 1000));
        setRemainingSeconds(diff);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load session details', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
    const interval = setInterval(fetchSession, 4000);
    return () => clearInterval(interval);
  }, [sessionId]);

  useEffect(() => {
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleRefreshQr = async () => {
    try {
      setIsRefreshing(true);
      const res = await api.refreshSessionQr(sessionId, 15);
      if (res.success) {
        showToast('QR code refreshed and timer extended by 15 mins.', 'success');
        await fetchSession();
        onSessionUpdated?.();
      }
    } catch (err) {
      showToast(err.message || 'Failed to refresh QR code', 'error');
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleFinalize = async () => {
    try {
      setIsFinalizing(true);
      const res = await api.finalizeSession(sessionId);
      if (res.success) {
        showToast(res.message, 'success');
        await fetchSession();
        onSessionUpdated?.();
      }
    } catch (err) {
      showToast(err.message || 'Failed to finalize session', 'error');
    } finally {
      setIsFinalizing(false);
    }
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (isLoading || !data) {
    return (
      <div className="fixed inset-0 z-50 bg-[#17324D]/80 flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded-lg text-xs text-[#64748B]">Loading projector view...</div>
      </div>
    );
  }

  const { session, qrDataUrl, summary, roster } = data;
  const isExpired = remainingSeconds <= 0;
  const isClosed = session.status === 'CLOSED';

  const recentCheckIns = roster
    .filter((r) => r.status === 'PRESENT' && r.checkInTime)
    .sort((a, b) => (b.checkInTime || '').localeCompare(a.checkInTime || ''))
    .slice(0, 5);

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#17324D]/90 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto ${
        isFullscreen ? 'p-0' : 'p-4'
      }`}
    >
      <div
        className={`bg-white rounded-xl shadow-2xl flex flex-col overflow-hidden w-full transition-all border border-[#E2E8F0] ${
          isFullscreen ? 'w-screen h-screen rounded-none' : 'max-w-4xl max-h-[92vh]'
        }`}
      >
        {/* Header Bar */}
        <div className="px-6 py-4 bg-[#17324D] text-white flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono tracking-wider uppercase text-emerald-400 font-semibold">
                {isClosed ? 'Session Closed' : isExpired ? 'QR Expired' : 'Live Attendance Session'}
              </span>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs text-slate-300 font-mono">{session.sessionDate}</span>
            </div>
            <h2 className="text-lg font-bold text-white tracking-tight mt-0.5">
              {session.subjectCode} · {session.subjectName}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-2 text-slate-300 hover:text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              title="Toggle Fullscreen"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-300 hover:text-white rounded-md hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close View"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Left Column: QR Code */}
          <div className="md:col-span-7 flex flex-col items-center justify-center bg-[#F5F7FA] border border-[#E2E8F0] rounded-lg p-6 text-center">
            {isClosed ? (
              <div className="py-12 flex flex-col items-center">
                <CheckCircle className="w-16 h-16 text-[#16845B] mb-3" />
                <h3 className="text-lg font-bold text-[#202B38]">Session Finalized & Closed</h3>
                <p className="text-xs text-[#64748B] max-w-xs mt-1">
                  Attendance is locked. Unmarked enrolled students have been marked Absent.
                </p>
              </div>
            ) : qrDataUrl ? (
              <div className="relative group">
                <img
                  src={qrDataUrl}
                  alt="Session Attendance QR Code"
                  className={`w-64 h-64 sm:w-80 sm:h-80 mx-auto bg-white p-3 rounded-lg border shadow-sm transition-opacity ${
                    isExpired ? 'opacity-40 grayscale' : 'opacity-100'
                  }`}
                />
                {isExpired && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-4">
                    <span className="text-xs font-semibold px-3 py-1 bg-[#C24141] text-white rounded-full shadow-md mb-2">
                      QR Expired
                    </span>
                    <button
                      onClick={handleRefreshQr}
                      disabled={isRefreshing}
                      className="px-4 py-2 bg-[#17324D] hover:bg-[#356A9A] text-white text-xs font-medium rounded-md shadow-sm transition-colors cursor-pointer"
                    >
                      {isRefreshing ? 'Refreshing...' : 'Generate New QR'}
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs text-[#64748B]">No QR Code generated.</div>
            )}

            {!isClosed && (
              <div className="mt-4 flex items-center justify-center gap-6 text-xs text-[#64748B]">
                <div className="flex items-center gap-1.5 font-mono text-sm">
                  <Clock className="w-4 h-4 text-slate-500" />
                  <span className={isExpired ? 'text-[#C24141] font-bold' : 'text-[#202B38] font-semibold'}>
                    {isExpired ? 'EXPIRED' : formatTime(remainingSeconds)}
                  </span>
                </div>
                <div className="text-xs">
                  Scan to mark <span className="font-semibold text-[#16845B]">Present (Pr)</span>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Attendance Status & Live Feed */}
          <div className="md:col-span-5 flex flex-col justify-between space-y-6">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
                <span className="text-xs font-bold tracking-wider uppercase text-[#64748B]">
                  Live Attendance Check
                </span>
                <span className="text-xs font-mono font-semibold text-[#202B38] flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  {summary.present} / {summary.totalStudents} checked in
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-4 text-xs">
                <div className="p-2.5 rounded-md border border-emerald-200 bg-emerald-50/50">
                  <div className="text-[#16845B] font-medium">Pr · Present</div>
                  <div className="text-lg font-bold font-mono text-emerald-900 tabular-nums">
                    {summary.present}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-sky-200 bg-sky-50/50">
                  <div className="text-[#356A9A] font-medium">P · Permission</div>
                  <div className="text-lg font-bold font-mono text-sky-900 tabular-nums">
                    {summary.permission}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-amber-200 bg-amber-50/50">
                  <div className="text-[#B7791F] font-medium">E · Excused</div>
                  <div className="text-lg font-bold font-mono text-amber-900 tabular-nums">
                    {summary.excused}
                  </div>
                </div>
                <div className="p-2.5 rounded-md border border-slate-200 bg-slate-50">
                  <div className="text-[#64748B] font-medium">Unchecked / Absent</div>
                  <div className="text-lg font-bold font-mono text-[#202B38] tabular-nums">
                    {summary.unmarked + summary.absent}
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <h4 className="text-xs font-semibold text-[#202B38] uppercase tracking-wider mb-2">
                  Recent Check-ins
                </h4>
                {recentCheckIns.length === 0 ? (
                  <p className="text-xs text-[#64748B] italic">No check-ins yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {recentCheckIns.map((stu) => (
                      <div
                        key={stu.studentId}
                        className="flex items-center justify-between p-2 rounded-md bg-[#F5F7FA] border border-[#E2E8F0] text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <StatusBadge status="Pr" size="sm" />
                          <span className="font-medium text-[#202B38]">{stu.name}</span>
                          <span className="text-[11px] font-mono text-[#64748B]">{stu.studentCode}</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#64748B]">
                          {stu.checkInTime ? new Date(stu.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-[#E2E8F0] flex flex-col gap-2">
              {!isClosed && (
                <>
                  <button
                    onClick={handleRefreshQr}
                    disabled={isRefreshing}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#202B38] bg-white border border-[#E2E8F0] rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                    <span>{isRefreshing ? 'Refreshing...' : 'Extend Timer & Refresh QR'}</span>
                  </button>

                  <button
                    onClick={handleFinalize}
                    disabled={isFinalizing}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#17324D] rounded-md hover:bg-[#356A9A] transition-colors cursor-pointer"
                  >
                    <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{isFinalizing ? 'Finalizing...' : 'Finalize Session (Mark Absentees)'}</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
