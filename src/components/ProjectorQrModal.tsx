import React, { useState, useEffect, useRef } from "react";
import { api, SessionDetailResponse } from "../services/api.js";
import { useAuth } from "../context/AuthContext.js";
import {
  RefreshCw,
  CheckCircle,
  X,
  Users,
  Clock,
  Maximize2,
  KeyRound,
  Link2,
  Check,
} from "lucide-react";
import { StatusBadge } from "./StatusBadge.js";
import { ConfirmDialog } from "./common/index.js";
import { copyToClipboard } from "../utils/clipboard.js";

interface ProjectorQrModalProps {
  sessionId: string;
  onClose: () => void;
  onSessionUpdated: () => void;
}

export const ProjectorQrModal: React.FC<ProjectorQrModalProps> = ({
  sessionId,
  onClose,
  onSessionUpdated,
}) => {
  const { showToast, tr } = useAuth();
  const [data, setData] = useState<SessionDetailResponse | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isRotating, setIsRotating] = useState<boolean>(false);
  const [isFinalizing, setIsFinalizing] = useState<boolean>(false);
  const [showFinalizeConfirm, setShowFinalizeConfirm] =
    useState<boolean>(false);
  const [rotationInterval, setRotationInterval] = useState<number>(45); // default 45 seconds
  const [remainingSeconds, setRemainingSeconds] = useState<number>(45);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [linkCopied, setLinkCopied] = useState<boolean>(false);
  const [isTogglingAutoSync, setIsTogglingAutoSync] = useState<boolean>(false);

  const rotatingRef = useRef(false);
  const stopPollingRef = useRef(false);

  const fetchSession = async (retryCount = 0) => {
    if (stopPollingRef.current && retryCount === 0) return;
    try {
      const res = await api.getSessionDetail(sessionId);
      if (res.success) {
        stopPollingRef.current = false;
        setLoadError(null);
        setData(res);
        const expires = new Date(res.session.qrExpiresAt).getTime();
        const diff = Math.max(0, Math.floor((expires - Date.now()) / 1000));
        setRemainingSeconds(diff);
        if (
          !rotatingRef.current &&
          typeof res.session.rotationIntervalSeconds === "number"
        ) {
          setRotationInterval(res.session.rotationIntervalSeconds);
        }
      }
    } catch (err: any) {
      if (err?.status === 404 && retryCount < 2) {
        await new Promise((resolve) =>
          setTimeout(resolve, 450 * (retryCount + 1)),
        );
        await fetchSession(retryCount + 1);
        return;
      }
      const message =
        err?.message ||
        tr(
          "Failed to load session details",
          "មិនអាចផ្ទុកព័ត៌មានលម្អិតសម័យប្រជុំបានទេ",
        );
      if (err?.status === 404) {
        stopPollingRef.current = true;
      }
      setLoadError(message);
      showToast(message, "error");
    } finally {
      setIsLoading(false);
    }
  };

  // Initial fetch and polling for live check-ins every 3.5s
  useEffect(() => {
    stopPollingRef.current = false;
    setLoadError(null);
    setIsLoading(true);
    fetchSession();
    const pollInterval = setInterval(() => {
      if (!stopPollingRef.current) {
        fetchSession();
      }
    }, 3500);
    return () => clearInterval(pollInterval);
  }, [sessionId]);

  // Countdown timer and automatic token rotation (disabled when rotationInterval === 0 / static Telegram QR mode)
  useEffect(() => {
    if (rotationInterval === 0) return;
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          // Trigger smooth auto-rotation if active
          if (
            data &&
            data.session.status === "ACTIVE" &&
            !rotatingRef.current
          ) {
            triggerTokenRotation(rotationInterval);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [data?.session.status, rotationInterval]);

  const triggerTokenRotation = async (intervalSec: number) => {
    if (rotatingRef.current) return;
    rotatingRef.current = true;
    setIsRotating(true);
    try {
      const res = await api.refreshSessionQr(sessionId, intervalSec);
      if (res.success) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                session: {
                  ...prev.session,
                  ...res.session,
                  secretCode:
                    res.secretCode ||
                    res.session?.secretCode ||
                    prev.session.secretCode,
                },
                qrDataUrl: res.qrDataUrl,
                qrPayload: res.qrPayload ?? prev.qrPayload,
                checkinUrl: res.checkinUrl ?? res.qrPayload ?? prev.checkinUrl,
              }
            : prev,
        );
        const expires = new Date(res.session.qrExpiresAt).getTime();
        const diff = Math.max(0, Math.floor((expires - Date.now()) / 1000));
        setRemainingSeconds(intervalSec === 0 ? 0 : diff || intervalSec);
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr("Failed to rotate QR token", "មិនអាចប្តូរលេខសម្ងាត់ QR បានទេ"),
        "error",
      );
    } finally {
      setIsRotating(false);
      rotatingRef.current = false;
    }
  };

  const handleManualRotate = () => {
    triggerTokenRotation(rotationInterval);
  };

  const handleIntervalChange = (newSec: number) => {
    setRotationInterval(newSec);
    triggerTokenRotation(newSec);
  };

  const handleCopyCheckinLink = async () => {
    const url = data?.checkinUrl || data?.qrPayload;
    if (!url) return;
    const ok = await copyToClipboard(url);
    if (ok) {
      setLinkCopied(true);
      showToast(
        tr(
          "Check-in deep link copied to clipboard.",
          "បានចម្លងតំណភ្ជាប់ចុះវត្តមាន។",
        ),
        "success",
      );
      setTimeout(() => setLinkCopied(false), 2000);
    } else {
      showToast(
        tr("Could not copy check-in link.", "មិនអាចចម្លងតំណភ្ជាប់បានទេ។"),
        "error",
      );
    }
  };

  const handleFinalize = () => {
    setShowFinalizeConfirm(true);
  };

  const handleConfirmFinalize = async () => {
    try {
      setIsFinalizing(true);
      const res = await api.finalizeSession(sessionId);
      if (res.success) {
        showToast(res.message, "success");
        setShowFinalizeConfirm(false);
        await fetchSession();
        onSessionUpdated();
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr("Failed to finalize session", "មិនអាចបញ្ចប់សម័យប្រជុំបានទេ"),
        "error",
      );
    } finally {
      setIsFinalizing(false);
    }
  };

  const handleToggleAutoSyncBoth = async () => {
    if (!data || isTogglingAutoSync) return;
    const nextVal = !data.session.autoSyncLinkedSessions;
    try {
      setIsTogglingAutoSync(true);
      const res = await api.updateSession(sessionId, {
        autoSyncLinkedSessions: nextVal,
        syncExistingPresent: nextVal,
      });
      if (res.success) {
        await fetchSession();
        onSessionUpdated();
        if (nextVal) {
          const extra =
            res.syncedCount && res.syncedCount > 0
              ? tr(
                  ` (${res.syncedCount} existing check-in(s) synced)`,
                  ` (បានធ្វើសមកាលកម្ម ${res.syncedCount} នាក់)`,
                )
              : "";
          showToast(
            tr(
              "1 QR scan now marks both P1 & P2 Present (Pr).",
              "ស្កេន QR ១ ដងឥឡូវកត់ត្រាទាំង P1 និង P2 ជាវត្តមាន (Pr)។",
            ) + extra,
            "success",
          );
        } else {
          showToast(
            tr(
              "Switched to single-session check-in (students scan P1 and P2 separately).",
              "បានប្តូរទៅការស្កេនដាច់ដោយឡែកសម្រាប់ P1 និង P2។",
            ),
            "info",
          );
        }
      }
    } catch (err: any) {
      showToast(
        err.message ||
          tr(
            "Failed to update auto-sync setting.",
            "មិនអាចកែប្រែការកំណត់បានទេ។",
          ),
        "error",
      );
    } finally {
      setIsTogglingAutoSync(false);
    }
  };

  if (isLoading && !data) {
    return (
      <div className="fixed inset-0 z-50 bg-[#07090D]/90 flex items-center justify-center p-4">
        <div className="bg-[#0D1424] border border-[#263247] p-6 rounded-xl text-sm text-[#94A3B8] flex items-center gap-3">
          <RefreshCw className="w-4 h-4 animate-spin text-[#3B82F6]" />
          <span>
            {tr(
              "Loading live projector session...",
              "កំពុងផ្ទុកសម័យប្រជុំបញ្ចាំងស្លាយផ្ទាល់...",
            )}
          </span>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="fixed inset-0 z-50 bg-[#07090D]/90 flex items-center justify-center p-4">
        <div className="bg-[#0D1424] border border-[#263247] p-6 rounded-xl max-w-md w-full space-y-4 text-center">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-[#F8FAFC]">
              {tr("Unable to open QR session", "មិនអាចបើកវគ្គ QR បានទេ")}
            </h3>
            <p className="text-sm text-[#94A3B8]">
              {loadError || tr("Session not found.", "រកមិនឃើញវគ្គសិក្សាទេ។")}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                stopPollingRef.current = false;
                setLoadError(null);
                setIsLoading(true);
                fetchSession();
              }}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] hover:bg-[#3B82F6] text-white transition-colors"
            >
              {tr("Retry", "ព្យាយាមម្តងទៀត")}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[#1E293B] hover:bg-[#334155] text-[#F8FAFC] border border-[#263247] transition-colors"
            >
              {tr("Close", "បិទ")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { session, qrDataUrl, summary, roster } = data;
  const isClosed = session.status === "CLOSED";
  const isStaticQr = rotationInterval === 0;
  const effectiveInterval =
    typeof session.rotationIntervalSeconds === "number"
      ? session.rotationIntervalSeconds
      : rotationInterval;
  const progressPercent =
    effectiveInterval > 0
      ? Math.min(100, Math.max(0, (remainingSeconds / effectiveInterval) * 100))
      : 100;
  const formattedCountdown =
    remainingSeconds >= 60
      ? `${Math.floor(remainingSeconds / 60)}m ${String(remainingSeconds % 60).padStart(2, "0")}s`
      : `${remainingSeconds}s`;

  const recentCheckIns = roster
    .filter((r) => r.status === "PRESENT" && r.checkInTime)
    .sort((a, b) => (b.checkInTime || "").localeCompare(a.checkInTime || ""))
    .slice(0, 6);

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#07090D]/95 backdrop-blur-md flex items-center justify-center overflow-y-auto ${
        isFullscreen ? "p-0" : "p-3 sm:p-4"
      }`}
    >
      <div
        className={`bg-[#0D1424] rounded-2xl shadow-2xl flex flex-col overflow-hidden w-full transition-all duration-200 border border-[#263247] ${
          isFullscreen
            ? "w-screen h-screen rounded-none"
            : "max-w-5xl max-h-[96vh]"
        }`}
      >
        {/* Header Bar */}
        <div className="px-6 py-4 bg-[#07090D] text-[#F8FAFC] flex items-center justify-between gap-4 border-b border-[#263247]">
          <div>
            <div className="flex items-center gap-2">
              {isClosed && (
                <>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono tracking-wider uppercase font-bold px-2.5 py-0.5 rounded-full bg-[#1E293B] text-[#94A3B8] border border-[#263247]">
                    <span className="w-2 h-2 rounded-full bg-[#94A3B8]" />
                    {tr(
                      "Session Finalized / Closed",
                      "សម័យប្រជុំបានបញ្ចប់ / បិទ",
                    )}
                  </span>
                  <span className="text-xs text-[#94A3B8]">·</span>
                </>
              )}
              <span className="text-xs text-[#94A3B8] font-mono">
                {session.sessionDate}
              </span>
              <span className="text-xs text-[#94A3B8]">·</span>
              <span className="text-xs text-[#94A3B8] font-mono">
                {session.startTime} - {session.endTime}
              </span>
            </div>
            <h2 className="text-lg font-bold text-[#F8FAFC] tracking-tight mt-1 flex items-center gap-2">
              <span>
                {session.subjectCode} · {session.subjectName}
              </span>
              {session.room && (
                <span className="text-xs font-normal text-[#94A3B8] bg-[#1E293B] border border-[#263247] px-2.5 py-0.5 rounded-md">
                  {tr("Room:", "បន្ទប់៖")} {session.room}
                </span>
              )}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-2 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer"
              title={
                isFullscreen
                  ? tr("Exit Fullscreen", "ចាកចេញពីអេក្រង់ពេញ")
                  : tr("Projector Fullscreen", "អេក្រង់បញ្ចាំងពេញ")
              }
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer"
              title={tr("Close View", "បិទទិដ្ឋភាព")}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Rotation Interval & Dual-Period Sync Controls */}
        {!isClosed && (
          <div className="px-6 py-2.5 bg-[#1E293B] border-b border-[#263247] text-[#F8FAFC] text-xs flex flex-wrap items-center justify-between gap-3">
            {data.linkedSessions && data.linkedSessions.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(session.autoSyncLinkedSessions)}
                  disabled={isTogglingAutoSync}
                  onClick={handleToggleAutoSyncBoth}
                  className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg border text-[11px] font-semibold transition-all cursor-pointer ${
                    session.autoSyncLinkedSessions
                      ? "bg-[#00C896]/15 border-[#00C896]/50 text-[#00C896]"
                      : "bg-[#0D1424] border-[#263247] text-[#94A3B8] hover:text-[#F8FAFC]"
                  }`}
                >
                  <span
                    className={`w-7 h-4 rounded-full relative transition-colors ${
                      session.autoSyncLinkedSessions
                        ? "bg-[#00C896]"
                        : "bg-[#263247]"
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${
                        session.autoSyncLinkedSessions ? "left-3.5" : "left-0.5"
                      }`}
                    />
                  </span>
                  <span>
                    {tr(
                      "1 Scan marks both P1 & P2 Present",
                      "ស្កេន ១ ដងកត់ទាំង P1 & P2 ជាវត្តមាន",
                    )}
                  </span>
                </button>
                <span className="text-[11px] text-[#94A3B8]">
                  {session.autoSyncLinkedSessions
                    ? tr(
                        "P2 stays editable in Roster if anyone leaves at break.",
                        "P2 អាចកែប្រែក្នុងបញ្ជីវត្តមានបាន បើមានអ្នកចេញមុន។",
                      )
                    : tr(
                        "Students scan separately per period.",
                        "និស្សិតស្កេនដាច់ដោយឡែកតាមម៉ោង។",
                      )}
                </span>
              </div>
            ) : (
              <div />
            )}

            <div className="flex flex-wrap items-center gap-1.5 shrink-0 ml-auto">
              <span className="text-[11px] font-semibold text-[#94A3B8]">
                {tr("Rotation:", "ការប្តូរ៖")}
              </span>
              {[
                { sec: 30, label: "30s" },
                { sec: 45, label: "45s" },
                { sec: 60, label: "60s" },
                { sec: 300, label: "5m" },
                { sec: 600, label: "10m" },
                { sec: 0, label: tr("Off", "បិទ") },
              ].map(({ sec, label }) => (
                <button
                  key={sec}
                  onClick={() => handleIntervalChange(sec)}
                  className={`px-2.5 py-0.5 rounded text-[11px] font-mono cursor-pointer transition-colors ${
                    rotationInterval === sec
                      ? sec === 0 || sec >= 300
                        ? "bg-[#00C896] text-[#07090D] font-bold"
                        : "bg-[#3B82F6] text-white font-bold"
                      : "bg-[#0D1424] text-[#94A3B8] hover:bg-[#263247] hover:text-[#F8FAFC] border border-[#263247]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Main Content */}
        <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-12 gap-8">
          {/* Left Column: QR Code, Secret Code & Rotation Countdown */}
          <div className="md:col-span-7 flex flex-col items-center justify-center bg-[#07090D] border border-[#263247] rounded-xl p-6 text-center">
            {isClosed ? (
              <div className="py-16 flex flex-col items-center">
                <div className="w-16 h-16 rounded-full bg-[#00C896]/15 flex items-center justify-center mb-4 border border-[#00C896]/30">
                  <CheckCircle className="w-8 h-8 text-[#00C896]" />
                </div>
                <h3 className="text-xl font-bold text-[#F8FAFC]">
                  {tr(
                    "Attendance Session Finalized",
                    "សម័យប្រជុំវត្តមានត្រូវបានបញ្ចប់",
                  )}
                </h3>
                <p className="text-sm text-[#94A3B8] max-w-sm mt-1">
                  {tr(
                    "Attendance records have been sealed. All unrecorded enrolled students were assigned Absent (A).",
                    "កំណត់ត្រាវត្តមានត្រូវបានបិទបញ្ចប់។ និស្សិតដែលបានចុះឈ្មោះទាំងអស់ដែលមិនបានកត់ត្រាត្រូវបានដាក់ជាអវត្តមាន (A)។",
                  )}
                </p>
                <div className="mt-4 text-xs font-mono text-[#94A3B8]">
                  {tr("Finalized at:", "បានបញ្ចប់នៅម៉ោង៖")}{" "}
                  {session.finalizedAt
                    ? new Date(session.finalizedAt).toLocaleTimeString()
                    : tr("N/A", "មិនមាន")}
                </div>
              </div>
            ) : qrDataUrl ? (
              <div className="flex flex-col items-center w-full max-w-sm">
                {/* QR Code Container */}
                <div className="relative group p-4 bg-white rounded-2xl shadow-xl border-4 border-[#263247]">
                  <img
                    src={qrDataUrl}
                    alt={tr(
                      "Session Attendance QR Code",
                      "កូដ QR សម្រាប់វត្តមានសម័យប្រជុំ",
                    )}
                    className="w-64 h-64 sm:w-72 sm:h-72 mx-auto rounded-lg"
                  />
                  {isRotating && (
                    <div className="absolute inset-0 bg-[#07090D]/80 backdrop-blur-xs flex flex-col items-center justify-center rounded-2xl">
                      <RefreshCw className="w-8 h-8 text-[#3B82F6] animate-spin mb-2" />
                      <span className="text-xs font-semibold text-[#F8FAFC] font-mono">
                        {tr("Rotating Token...", "កំពុងប្តូរកូដ QR...")}
                      </span>
                    </div>
                  )}
                </div>

                {/* PROMINENT SECRET CODE DISPLAY */}
                <div className="w-full mt-4 p-3.5 bg-[#1E293B] border border-[#263247] rounded-xl flex flex-col items-center">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#94A3B8] uppercase tracking-wider mb-1">
                    <KeyRound className="w-3.5 h-3.5 text-[#00C896]" />
                    <span>
                      {tr("Temporary Secret Code", "កូដសម្ងាត់បណ្តោះអាសន្ន")}
                    </span>
                  </div>
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono tracking-widest text-[#00C896] tabular-nums select-all">
                    {session.secretCode || "------"}
                  </div>
                  <p className="text-[10px] text-[#94A3B8] mt-1">
                    {tr(
                      "Students can scan with their phone camera or the portal scanner and enter this code to verify.",
                      "និស្សិតអាចស្កេនតាមកាមេរ៉ាទូរស័ព្ទ ឬកម្មវិធីស្កេនក្នុងប្រព័ន្ធ រួចបញ្ចូលកូដនេះដើម្បីផ្ទៀងផ្ទាត់។",
                    )}
                  </p>
                </div>

                {/* Dynamic Countdown Bar or Static Telegram QR Notice */}
                {isStaticQr ? (
                  <div className="w-full mt-4 p-3 bg-[#00C896]/10 border border-[#00C896]/30 rounded-xl text-center space-y-1">
                    <div className="text-xs font-bold text-[#00C896] flex items-center justify-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {tr(
                          "Auto-Rotate Off · Valid until Closed",
                          "បិទការប្តូរស្វ័យប្រវត្តិ · ប្រើបានរហូតបិទវគ្គ",
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#94A3B8]">
                      {tr(
                        "Safe for sharing in Telegram — pair with GPS Flag for Review and 1-Device Lock.",
                        "ងាយស្រួលផ្ញើក្នុង Telegram — សូមប្រើរួមជាមួយ GPS ដាក់សញ្ញាត្រួតពិនិត្យ និងចាក់សោ ១ ឧបករណ៍។",
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="w-full mt-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#94A3B8] font-mono">
                      <span className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#3B82F6]" />
                        {tr("Next Token Rotation:", "ការប្តូរកូដបន្ទាប់៖")}
                      </span>
                      <span className="font-bold text-[#F8FAFC] text-sm">
                        {formattedCountdown}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-[#1E293B] rounded-full overflow-hidden border border-[#263247]">
                      <div
                        className={`h-full transition-all duration-1000 ease-linear ${
                          remainingSeconds <= 5
                            ? "bg-rose-500"
                            : remainingSeconds <= 15
                              ? "bg-[#F59E0B]"
                              : "bg-[#00C896]"
                        }`}
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Manual Rotation & Deep Link Copy Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    onClick={handleManualRotate}
                    disabled={isRotating}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] bg-[#1E293B] border border-[#263247] rounded-lg hover:bg-[#263247] transition-all cursor-pointer shadow-sm"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isRotating ? "animate-spin" : ""}`}
                    />
                    <span>{tr("Rotate Token Now", "ប្តូរកូដឥឡូវនេះ")}</span>
                  </button>

                  {(data.checkinUrl || data.qrPayload) && (
                    <button
                      onClick={handleCopyCheckinLink}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F8FAFC] bg-[#1E293B] border border-[#263247] rounded-lg hover:bg-[#263247] transition-all cursor-pointer shadow-sm"
                    >
                      {linkCopied ? (
                        <Check className="w-3.5 h-3.5 text-[#00C896]" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5 text-[#3B82F6]" />
                      )}
                      <span>
                        {linkCopied
                          ? tr("Link Copied", "បានចម្លងតំណ")
                          : tr("Copy Check-in Link", "ចម្លងតំណចុះវត្តមាន")}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="text-sm text-[#94A3B8]">
                {tr("No QR Code available.", "មិនមានកូដ QR ទេ។")}
              </div>
            )}
          </div>

          {/* Right Column: Live Statistics & Roster Ticker */}
          <div className="md:col-span-5 flex flex-col justify-between space-y-6">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-[#263247]">
                <span className="text-xs font-bold tracking-wider uppercase text-[#94A3B8]">
                  {tr("Live Attendance Roster", "បញ្ជីវត្តមានផ្ទាល់")}
                </span>
                <span className="text-xs font-mono font-semibold text-[#F8FAFC] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#3B82F6]" />
                  {summary.present} / {summary.totalStudents}{" "}
                  {tr("Present", "វត្តមាន")}
                </span>
              </div>

              {/* Status Breakdown Pills */}
              <div className="grid grid-cols-2 gap-2.5 mt-4 text-xs">
                <div className="p-3 rounded-xl border border-[#00C896]/30 bg-[#00C896]/10">
                  <div className="text-[#00C896] font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#00C896]" />
                    <span>{tr("Pr · Present", "Pr · វត្តមាន")}</span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#F8FAFC] mt-1 tabular-nums">
                    {summary.present}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/10">
                  <div className="text-[#3B82F6] font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
                    <span>{tr("P · Permission", "P · សុំច្បាប់")}</span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#F8FAFC] mt-1 tabular-nums">
                    {summary.permission}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-[#F59E0B]/30 bg-[#F59E0B]/10">
                  <div className="text-[#F59E0B] font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                    <span>{tr("E · Excused", "E · លើកលែង")}</span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#F8FAFC] mt-1 tabular-nums">
                    {summary.excused}
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-rose-500/30 bg-rose-500/10">
                  <div className="text-rose-400 font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                    <span>
                      {tr(
                        "A · Absent / Unmarked",
                        "A · អវត្តមាន / មិនទាន់កត់ត្រា",
                      )}
                    </span>
                  </div>
                  <div className="text-2xl font-bold font-mono text-[#F8FAFC] mt-1 tabular-nums">
                    {summary.unmarked + summary.absent}
                  </div>
                </div>
              </div>

              {/* Live Checked-in Feed */}
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-[#F8FAFC] uppercase tracking-wider">
                    {tr("Recent Check-ins", "ការចុះឈ្មោះថ្មីៗ")}
                  </h4>
                </div>

                {recentCheckIns.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#07090D] border border-dashed border-[#263247] text-center text-xs text-[#94A3B8]">
                    {tr(
                      "Awaiting student QR check-ins...",
                      "កំពុងរង់ចាំការស្កេន QR របស់និស្សិត...",
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                    {recentCheckIns.map((stu, idx) => (
                      <div
                        key={`${stu.studentId || stu.studentCode || "stu"}-${idx}`}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-[#07090D] border border-[#263247] text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <StatusBadge status="Pr" size="sm" />
                          <span className="font-semibold text-[#F8FAFC]">
                            {stu.name}
                          </span>
                          <span className="text-[11px] font-mono text-[#94A3B8]">
                            {stu.studentCode}
                          </span>
                        </div>
                        <span className="font-mono text-[11px] text-[#94A3B8]">
                          {stu.checkInTime
                            ? new Date(stu.checkInTime).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit",
                              })
                            : ""}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="pt-4 border-t border-[#263247] flex flex-col gap-2">
              {!isClosed ? (
                <button
                  onClick={handleFinalize}
                  disabled={isFinalizing}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors shadow-sm cursor-pointer"
                >
                  <CheckCircle className="w-4 h-4 text-white" />
                  <span>
                    {isFinalizing
                      ? tr("Finalizing Session...", "កំពុងបញ្ចប់សម័យប្រជុំ...")
                      : tr(
                          `Finalize & Close Session (Mark ${summary.unmarked} Absent)`,
                          `បញ្ចប់ និងបិទសម័យប្រជុំ (ដាក់អវត្តមាន ${summary.unmarked} នាក់)`,
                        )}
                  </span>
                </button>
              ) : (
                (data.linkedSessions || []).some(
                  (ls) => ls.status === "ACTIVE",
                ) && (
                  <div className="px-3 py-2.5 rounded-xl bg-[#3B82F6]/10 border border-[#3B82F6]/30 text-xs text-[#93C5FD]">
                    {tr(
                      `Partner session (${(data.linkedSessions || [])
                        .filter((ls) => ls.status === "ACTIVE")
                        .map(
                          (ls) =>
                            `${ls.lectureNumber || "Linked"} ${ls.startTime}-${ls.endTime}`,
                        )
                        .join(
                          ", ",
                        )}) is still ACTIVE. Finalize it in Attendance Sessions after Period 2 ends.`,
                      `សម័យប្រជុំដៃគូ (${(data.linkedSessions || [])
                        .filter((ls) => ls.status === "ACTIVE")
                        .map(
                          (ls) =>
                            `${ls.lectureNumber || "Linked"} ${ls.startTime}-${ls.endTime}`,
                        )
                        .join(
                          ", ",
                        )}) នៅតែបើកដំណើរការ។ សូមបញ្ចប់វានៅ Attendance Sessions បន្ទាប់ពីបញ្ចប់ម៉ោងទី២។`,
                    )}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmDialog
        isOpen={showFinalizeConfirm}
        title={tr("Finalize & Close Session?", "បញ្ចប់ និងបិទសម័យប្រជុំមែនទេ?")}
        message={tr(
          "Finalize and close this session? All enrolled students who did not check in will be marked Absent (A).",
          "បញ្ចប់ និងបិទសម័យប្រជុំនេះ? និស្សិតដែលបានចុះឈ្មោះទាំងអស់ដែលមិនបានចុះឈ្មោះចូលរៀននឹងត្រូវបានដាក់ជាអវត្តមាន (A)។",
        )}
        confirmLabel={tr("Finalize & Close", "បញ្ចប់ និងបិទ")}
        cancelLabel={tr("Cancel", "បោះបង់")}
        variant="danger"
        isLoading={isFinalizing}
        onConfirm={handleConfirmFinalize}
        onCancel={() => setShowFinalizeConfirm(false)}
      />
    </div>
  );
};
