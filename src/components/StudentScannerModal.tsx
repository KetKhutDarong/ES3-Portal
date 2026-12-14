import React, { useState, useEffect, useRef } from "react";
import { api, SessionItem } from "../services/api.js";
import { useAuth } from "../context/AuthContext.js";
import {
  Camera,
  KeyRound,
  X,
  AlertTriangle,
  Check,
  CheckCircle2,
} from "lucide-react";
import confetti from "canvas-confetti";
import { Html5Qrcode } from "html5-qrcode";
import { Button } from "./common/Button.js";
import {
  CheckinReceiptCard,
  CheckinReceiptData,
} from "./CheckinReceiptCard.js";
import { parseQrPayload, CheckinSource } from "../utils/qrPayload.js";

interface StudentScannerModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export const StudentScannerModal: React.FC<StudentScannerModalProps> = ({
  onClose,
  onSuccess,
}) => {
  const { user, showToast, tr, language } = useAuth();
  const [activeTab, setActiveTab] = useState<"camera" | "code">("camera");
  const [activeSessions, setActiveSessions] = useState<SessionItem[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [secretCodeInput, setSecretCodeInput] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [pendingScan, setPendingScan] = useState<{
    sessionId: string;
    qrSecret?: string;
    source?: CheckinSource;
  } | null>(null);

  const [scanResult, setScanResult] = useState<CheckinReceiptData | null>(null);
  const [showFullReceipt, setShowFullReceipt] = useState<boolean>(false);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const qrRegionId = "html5qr-code-full-region";
  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);

  // Load active sessions
  useEffect(() => {
    api
      .getSessions()
      .then((res) => {
        if (res.success) {
          const actives = res.sessions.filter(
            (s) => s.status === "ACTIVE" && !s.isExpired,
          );
          setActiveSessions(actives);
          if (actives.length > 0) {
            setSelectedSessionId(actives[0].id);
          }
        }
      })
      .catch((err) => console.error(err));
  }, []);

  // Initialize camera scanner when camera tab is active
  useEffect(() => {
    if (activeTab !== "camera" || scanResult || pendingScan) {
      stopCamera();
      return;
    }

    let isMounted = true;

    const startScanner = async () => {
      try {
        setCameraError(null);
        setErrorMessage(null);
        const scanner = new Html5Qrcode(qrRegionId);
        html5QrCodeRef.current = scanner;

        await scanner.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: { width: 250, height: 250 },
          },
          (decodedText) => {
            if (isMounted) {
              handleQrDecoded(decodedText);
            }
          },
          () => {
            // Ignore scan frame misses
          },
        );
      } catch (err: any) {
        if (isMounted) {
          setCameraError(
            err.message ||
              tr(
                "Unable to access camera. Please allow camera permissions or enter the 6-digit Secret Code manually.",
                "មិនអាចបើកកាមេរ៉ាបានទេ។ សូមអនុញ្ញាតសិទ្ធិកាមេរ៉ា ឬបញ្ចូលកូដសម្ងាត់ ៦ ខ្ទង់ដោយផ្ទាល់។",
              ),
          );
        }
      }
    };

    const timeout = setTimeout(startScanner, 300);

    return () => {
      isMounted = false;
      clearTimeout(timeout);
      stopCamera();
    };
  }, [activeTab, scanResult, pendingScan]);

  const stopCamera = async () => {
    if (html5QrCodeRef.current) {
      try {
        if (html5QrCodeRef.current.isScanning) {
          await html5QrCodeRef.current.stop();
        }
        html5QrCodeRef.current.clear();
      } catch (err) {
        console.warn("Error stopping scanner:", err);
      }
      html5QrCodeRef.current = null;
    }
  };

  const handleQrDecoded = async (text: string) => {
    try {
      await stopCamera();
      const parsed = parseQrPayload(text);

      if (!parsed || !parsed.sessionId) {
        showToast(
          tr("Invalid QR Code format.", "ទម្រង់កូដ QR មិនត្រឹមត្រូវ។"),
          "error",
        );
        return;
      }

      await submitCheckIn(
        parsed.sessionId,
        parsed.qrSecret,
        parsed.embeddedCode,
        parsed.source || "QR_SCAN",
      );
    } catch (err: any) {
      showToast(
        err.message || tr("Verification failed.", "ការផ្ទៀងផ្ទាត់បរាជ័យ។"),
        "error",
      );
    }
  };

  const handleConfirmCheckin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!pendingScan) return;

    await submitCheckIn(
      pendingScan.sessionId,
      pendingScan.qrSecret,
      secretCodeInput.trim() || undefined,
      pendingScan.source || "QR_SCAN",
    );
  };

  const submitCheckIn = async (
    sessionId: string,
    qrSecret?: string,
    secretCode?: string,
    source: CheckinSource = "QR_SCAN",
  ) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await stopCamera();
      const res = await api.studentCheckin(
        sessionId,
        qrSecret,
        secretCode,
        source,
      );
      if (res.success) {
        setScanResult({
          receiptCode:
            res.receiptCode || `RCPT-${sessionId.slice(-8).toUpperCase()}`,
          status: (res.record?.status as any) || "PRESENT",
          alreadyRecorded: res.alreadyRecorded,
          message: res.message,
          studentName: displayName || tr("Student", "និស្សិត"),
          studentId: user?.studentId,
          subjectCode: res.subjectCode,
          subjectName: res.subjectName,
          topic: res.topic,
          room: res.room,
          sessionDate: res.sessionDate,
          startTime: res.startTime,
          endTime: res.endTime,
          lecturer: res.lecturer,
          checkInTime: res.checkInTime,
          method: res.record?.method || source,
        });

        if (!res.alreadyRecorded) {
          confetti({
            particleCount: 90,
            spread: 70,
            origin: { y: 0.6 },
          });
        }
      }
    } catch (err: any) {
      setErrorMessage(
        err.message || tr("Check-in failed.", "ការកត់វត្តមានបរាជ័យ។"),
      );
      showToast(
        err.message || tr("Check-in failed.", "ការកត់វត្តមានបរាជ័យ។"),
        "error",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSessionId) {
      showToast(
        tr(
          "Please select an active session.",
          "សូមជ្រើសរើសវេនសិក្សាដែលកំពុងបើក។",
        ),
        "error",
      );
      return;
    }
    if (!secretCodeInput.trim()) {
      showToast(
        tr(
          "Please enter the 6-digit Secret Code.",
          "សូមបញ្ចូលកូដសម្ងាត់ ៦ ខ្ទង់។",
        ),
        "info",
      );
      return;
    }
    const session = activeSessions.find((s) => s.id === selectedSessionId);
    submitCheckIn(
      selectedSessionId,
      session?.qrSecret,
      secretCodeInput.trim(),
      "SECRET_CODE",
    );
  };

  const resetScanner = () => {
    setPendingScan(null);
    setScanResult(null);
    setErrorMessage(null);
    setSecretCodeInput("");
    setShowFullReceipt(false);
  };

  const displayName =
    language === "km"
      ? user?.nameKhmer || user?.nameEnglish || user?.name
      : user?.nameEnglish || user?.name;

  return (
    <div className="fixed inset-0 z-50 bg-[#07090D]/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-[#0D1424] rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-[#263247]">
        {/* Header */}
        <div className="px-6 py-4 bg-[#07090D] text-[#F8FAFC] flex items-center justify-between border-b border-[#263247]">
          <div>
            <h3 className="text-base font-bold text-[#F8FAFC]">
              {tr("Record Attendance", "កត់ត្រាវត្តមាន")}
            </h3>
            <p className="text-xs text-[#94A3B8]">
              {tr(
                "Scan classroom QR and enter 6-digit Secret Code",
                "ស្កេនកូដ QR ថ្នាក់រៀន និងបញ្ចូលកូដសម្ងាត់ ៦ ខ្ទង់",
              )}
            </p>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-1.5 text-[#94A3B8] hover:text-[#F8FAFC] rounded-lg hover:bg-[#1E293B] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Screen */}
        {scanResult ? (
          <div className="p-6">
            {showFullReceipt ? (
              <div className="space-y-4">
                <CheckinReceiptCard receipt={scanResult} />
                <Button
                  variant="outline"
                  size="xs"
                  fullWidth
                  onClick={() => setShowFullReceipt(false)}
                >
                  {tr("Hide Full Receipt", "លាក់បង្កាន់ដៃលម្អិត")}
                </Button>
              </div>
            ) : (
              <div className="bg-[#07090D] border border-[#263247] rounded-xl p-6 text-center space-y-4">
                <div className="w-14 h-14 rounded-full bg-[#00C896]/15 border border-[#00C896]/30 flex items-center justify-center text-[#00C896] mx-auto">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#F8FAFC]">
                    {tr(
                      "Attendance Recorded Successfully!",
                      "បានកត់ត្រាវត្តមានដោយជោគជ័យ!",
                    )}
                  </h3>
                  <p className="text-xs text-[#00C896] font-semibold mt-1">
                    {scanResult.subjectCode
                      ? `${scanResult.subjectCode} · `
                      : ""}
                    {scanResult.subjectName}
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    {scanResult.message ||
                      tr("Status: Present (Pr)", "ស្ថានភាព៖ មានវត្តមាន (Pr)")}
                  </p>
                </div>
                <div className="pt-2 flex flex-col gap-2">
                  <Button
                    variant="accent"
                    size="sm"
                    fullWidth
                    onClick={() => {
                      onSuccess();
                      onClose();
                    }}
                  >
                    {tr("Done", "រួចរាល់")}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setShowFullReceipt(true)}
                    className="text-xs text-[#3B82F6] hover:underline pt-1 cursor-pointer"
                  >
                    {tr(
                      "View full receipt details",
                      "មើលព័ត៌មានបង្កាន់ដៃលម្អិត",
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : pendingScan ? (
          /* QR Decoded -> Secret Code Confirmation */
          <form
            onSubmit={handleConfirmCheckin}
            className="p-6 text-center flex flex-col items-center"
          >
            <div className="w-12 h-12 rounded-full bg-[#3B82F6]/15 border border-[#3B82F6]/30 flex items-center justify-center text-[#3B82F6] mb-3">
              <KeyRound className="w-6 h-6" />
            </div>

            <h4 className="text-base font-bold text-[#F8FAFC]">
              {tr("Confirm Secret Code", "បញ្ជាក់កូដសម្ងាត់")}
            </h4>
            <p className="text-xs text-[#94A3B8] mt-1">
              {tr(
                "Enter the 6-digit Secret Code displayed on the monitor screen:",
                "បញ្ចូលកូដសម្ងាត់ ៦ ខ្ទង់ដែលបង្ហាញលើអេក្រង់៖",
              )}
            </p>

            <div className="w-full mt-4 space-y-3">
              <input
                type="text"
                maxLength={6}
                placeholder={tr("e.g. 849201", "ឧ. 849201")}
                value={secretCodeInput}
                onChange={(e) =>
                  setSecretCodeInput(e.target.value.replace(/\s+/g, ""))
                }
                className="w-full text-center tracking-widest text-2xl font-mono font-bold bg-[#1E293B] border border-[#263247] rounded-xl px-4 py-3 text-[#00C896] placeholder-slate-600 focus:outline-none focus:border-[#3B82F6]"
                required
                autoFocus
              />

              {errorMessage && (
                <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-300">
                  {errorMessage}
                </div>
              )}

              <Button
                type="submit"
                variant="accent"
                size="md"
                fullWidth
                isLoading={isSubmitting}
                leftIcon={<Check className="w-4 h-4" />}
              >
                {tr("Verify Attendance", "ផ្ទៀងផ្ទាត់វត្តមាន")}
              </Button>

              <button
                type="button"
                onClick={resetScanner}
                className="text-xs text-[#94A3B8] hover:text-[#F8FAFC] underline pt-1 cursor-pointer"
              >
                {tr("Rescan QR code", "ស្កេនកូដ QR ឡើងវិញ")}
              </button>
            </div>
          </form>
        ) : (
          <div>
            {/* Tabs (Camera & Secret Code only) */}
            <div className="flex border-b border-[#263247] bg-[#07090D]">
              <button
                onClick={() => {
                  setActiveTab("camera");
                  resetScanner();
                }}
                className={`flex-1 py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  activeTab === "camera"
                    ? "border-b-2 border-[#3B82F6] text-[#F8FAFC] bg-[#0D1424]"
                    : "text-[#94A3B8] hover:text-[#F8FAFC]"
                }`}
              >
                <Camera className="w-4 h-4 text-[#3B82F6]" />
                <span>{tr("Camera", "កាមេរ៉ា")}</span>
              </button>

              <button
                onClick={() => {
                  setActiveTab("code");
                  resetScanner();
                }}
                className={`flex-1 py-3 px-3 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  activeTab === "code"
                    ? "border-b-2 border-[#3B82F6] text-[#F8FAFC] bg-[#0D1424]"
                    : "text-[#94A3B8] hover:text-[#F8FAFC]"
                }`}
              >
                <KeyRound className="w-4 h-4 text-[#00C896]" />
                <span>{tr("Secret Code", "កូដសម្ងាត់")}</span>
              </button>
            </div>

            <div className="p-6">
              {/* Tab 1: Camera */}
              {activeTab === "camera" && (
                <div>
                  {cameraError ? (
                    <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-center space-y-2">
                      <AlertTriangle className="w-6 h-6 text-rose-400 mx-auto" />
                      <p className="text-xs text-rose-300">{cameraError}</p>
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => setActiveTab("code")}
                      >
                        {tr(
                          "Use Secret Code Instead",
                          "ប្រើកូដសម្ងាត់ជំនួសវិញ",
                        )}
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center">
                      <div className="relative w-full aspect-square max-w-[260px] bg-[#07090D] border-2 border-dashed border-[#263247] rounded-xl overflow-hidden flex items-center justify-center">
                        <div id={qrRegionId} className="w-full h-full" />
                      </div>
                      <p className="text-xs text-[#94A3B8] mt-3">
                        {tr(
                          "Point camera at the rotating screen QR code.",
                          "តម្រង់កាមេរ៉ាទៅកាន់កូដ QR ដែលកំពុងបង្ហាញលើអេក្រង់។",
                        )}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Secret Code */}
              {activeTab === "code" && (
                <form onSubmit={handleManualCodeSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] uppercase tracking-wider mb-1">
                      {tr("Active Session", "វេនសិក្សាកំពុងបើក")}
                    </label>
                    <select
                      value={selectedSessionId}
                      onChange={(e) => setSelectedSessionId(e.target.value)}
                      className="w-full bg-[#1E293B] border border-[#263247] rounded-xl px-3 py-2 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
                    >
                      {activeSessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.subjectCode} · {s.subjectName} (
                          {s.room || tr("Hall", "បន្ទប់")})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#94A3B8] uppercase tracking-wider mb-1">
                      {tr("6-Digit Secret Code", "កូដសម្ងាត់ ៦ ខ្ទង់")}
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      placeholder={tr("e.g. 948271", "ឧ. 948271")}
                      value={secretCodeInput}
                      onChange={(e) =>
                        setSecretCodeInput(e.target.value.replace(/\s+/g, ""))
                      }
                      className="w-full text-center tracking-widest text-xl font-mono font-bold bg-[#1E293B] border border-[#263247] rounded-xl px-4 py-2.5 text-[#00C896] placeholder-slate-600 focus:outline-none focus:border-[#3B82F6]"
                      required
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="accent"
                    size="md"
                    fullWidth
                    isLoading={isSubmitting}
                    disabled={activeSessions.length === 0}
                    leftIcon={<Check className="w-4 h-4" />}
                  >
                    {tr("Confirm Attendance", "បញ្ជាក់វត្តមាន")}
                  </Button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
