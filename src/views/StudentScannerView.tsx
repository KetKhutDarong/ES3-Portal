import React, { useState, useEffect, useRef } from "react";
import { api, SessionItem } from "../services/api.js";
import { useAuth } from "../context/AuthContext.js";
import {
  Camera,
  KeyRound,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  RotateCcw,
  Check,
  CheckCircle2,
  Upload,
  MapPin,
} from "lucide-react";
import confetti from "canvas-confetti";
import { Html5Qrcode } from "html5-qrcode";
import { Button, PageHeader } from "../components/common/index.js";
import {
  CheckinReceiptCard,
  CheckinReceiptData,
} from "../components/CheckinReceiptCard.js";
import {
  parseQrPayload,
  getPendingCheckin,
  clearPendingCheckin,
  CheckinSource,
} from "../utils/qrPayload.js";
import {
  startCompatibleQrScanner,
  scanQrFromImageFile,
} from "../utils/qrScanner.js";
import {
  getOrCreateDeviceId,
  getCurrentLocationSafe,
  queryGeolocationPermissionState,
  getGpsErrorMessage,
  GpsErrorCode,
  GpsLocationPayload,
} from "../utils/deviceId.js";

interface StudentScannerViewProps {
  pendingCheckinSeq?: number;
}

export const StudentScannerView: React.FC<StudentScannerViewProps> = ({
  pendingCheckinSeq = 0,
}) => {
  const { user, showToast, tr, language } = useAuth();
  const [activeTab, setActiveTab] = useState<"camera" | "code">("camera");
  const [activeSessions, setActiveSessions] = useState<SessionItem[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [secretCodeInput, setSecretCodeInput] = useState<string>("");
  const [isLoadingSessions, setIsLoadingSessions] = useState<boolean>(true);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [showFullReceipt, setShowFullReceipt] = useState<boolean>(false);

  // Scanned payload awaiting secret code confirmation
  const [pendingScan, setPendingScan] = useState<{
    sessionId: string;
    qrSecret?: string;
    suggestedCode?: string;
    source?: CheckinSource;
  } | null>(null);

  const [scanStatus, setScanStatus] = useState<
    "IDLE" | "SCANNING" | "PENDING_CODE" | "VERIFYING" | "SUCCESS" | "ERROR"
  >("IDLE");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<CheckinReceiptData | null>(null);
  const [flaggedFlags, setFlaggedFlags] = useState<
    Array<{ code: string; label: string }>
  >([]);
  const [pendingSessionInfo, setPendingSessionInfo] =
    useState<SessionItem | null>(null);
  const [retryKey, setRetryKey] = useState<number>(0);
  const [isScanningFile, setIsScanningFile] = useState<boolean>(false);

  // Location preflight state (ask BEFORE opening camera when any active session uses GPS)
  const [gpsStatus, setGpsStatus] = useState<
    "idle" | "checking" | "granted" | "denied" | "unavailable"
  >("idle");
  const [gpsErrorCode, setGpsErrorCode] = useState<GpsErrorCode | null>(null);
  const [gpsSkippedForFlag, setGpsSkippedForFlag] = useState<boolean>(false);
  const [cachedLocation, setCachedLocation] =
    useState<GpsLocationPayload | null>(null);
  const cachedLocationRef = useRef<{
    location: GpsLocationPayload;
    at: number;
  } | null>(null);
  const gpsAutoCheckedRef = useRef<boolean>(false);

  const qrRegionId = "student-page-qr-region";
  const html5QrCodeRef = useRef<Html5Qrcode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const saveCachedLocation = (loc: GpsLocationPayload) => {
    cachedLocationRef.current = { location: loc, at: Date.now() };
    setCachedLocation(loc);
  };

  const getFreshCachedLocation = (): GpsLocationPayload | null => {
    const entry = cachedLocationRef.current;
    if (!entry) return null;
    if (Date.now() - entry.at > 90_000) return null;
    return entry.location;
  };

  const requestLocationAccess = async (
    silentOnSuccess = false,
  ): Promise<GpsLocationPayload | null> => {
    // Call geolocation synchronously on the user tap so iOS Safari reliably shows the Allow Location prompt
    const gpsPromise = getCurrentLocationSafe(10000);
    setGpsStatus("checking");
    setGpsErrorCode(null);

    const res = await gpsPromise;
    if (res.location) {
      saveCachedLocation(res.location);
      setGpsStatus("granted");
      setGpsSkippedForFlag(false);
      if (!silentOnSuccess) {
        showToast(
          tr(
            "Location enabled! Opening QR scanner...",
            "បានអនុញ្ញាតទីតាំង! កំពុងបើកកាមេរ៉ាស្កេន QR...",
          ),
          "success",
        );
      }
      return res.location;
    }

    const code = res.error || "POSITION_UNAVAILABLE";
    setGpsErrorCode(code);
    if (code === "UNAVAILABLE" || code === "INSECURE_CONTEXT") {
      setGpsStatus("unavailable");
    } else {
      setGpsStatus("denied");
    }
    return null;
  };

  const fetchActiveSessions = async (forceRefresh = false) => {
    try {
      if (forceRefresh) api.invalidateCache("/api/sessions");
      setIsLoadingSessions(true);
      const res = await api.getSessions();
      if (res.success) {
        const actives = res.sessions.filter((s) => s.status === "ACTIVE");
        setActiveSessions(actives);
        if (actives.length > 0 && !selectedSessionId) {
          setSelectedSessionId(actives[0].id);
        }
      }
    } catch (err: any) {
      console.warn("Failed to fetch active sessions:", err.message);
    } finally {
      setIsLoadingSessions(false);
    }
  };

  useEffect(() => {
    fetchActiveSessions();
  }, []);

  useEffect(() => {
    const queued = getPendingCheckin();
    if (queued) {
      clearPendingCheckin();
      setActiveTab("camera");
      setShowFullReceipt(false);
      setErrorMessage(null);
      if (queued.embeddedCode) {
        setSecretCodeInput(queued.embeddedCode);
      }
      setPendingScan({
        sessionId: queued.sessionId,
        qrSecret: queued.qrSecret,
        suggestedCode: queued.embeddedCode,
        source: queued.source || "DEEP_LINK",
      });
      setScanStatus("PENDING_CODE");
    }
  }, [pendingCheckinSeq]);

  // Preload GPS settings for scanned session so iOS Safari can request location directly inside the button tap
  useEffect(() => {
    const targetId = pendingScan?.sessionId;
    if (!targetId) {
      setPendingSessionInfo(null);
      return;
    }
    const existing = activeSessions.find((s) => s.id === targetId);
    if (existing) {
      setPendingSessionInfo(existing);
      return;
    }
    let cancelled = false;
    api
      .getSessionDetail(targetId)
      .then((detailRes) => {
        if (!cancelled && detailRes.success && detailRes.session) {
          setPendingSessionInfo(detailRes.session);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pendingScan?.sessionId, activeSessions]);

  const hasGpsActiveSession = activeSessions.some((s) => s.gpsCheckEnabled);
  const hasStrictGpsSession = activeSessions.some(
    (s) => s.gpsCheckEnabled && s.gpsCheckMode === "STRICT",
  );
  const needsLocationGate =
    activeTab === "camera" &&
    scanStatus !== "SUCCESS" &&
    scanStatus !== "PENDING_CODE" &&
    hasGpsActiveSession &&
    gpsStatus !== "granted" &&
    (!gpsSkippedForFlag || hasStrictGpsSession);

  // If browser already granted Location permission earlier, fetch GPS silently without an extra tap
  useEffect(() => {
    if (!hasGpsActiveSession || gpsAutoCheckedRef.current) return;
    gpsAutoCheckedRef.current = true;
    let cancelled = false;
    queryGeolocationPermissionState().then((perm) => {
      if (cancelled) return;
      if (perm === "granted") {
        void requestLocationAccess(true);
      } else if (perm === "denied") {
        setGpsErrorCode("DENIED");
        setGpsStatus("denied");
      }
    });
    return () => {
      cancelled = true;
    };
  }, [hasGpsActiveSession]);

  // Initialize camera scanner only after sessions load and location gate (if required) is satisfied
  useEffect(() => {
    if (
      activeTab !== "camera" ||
      scanStatus === "SUCCESS" ||
      scanStatus === "PENDING_CODE" ||
      isLoadingSessions ||
      needsLocationGate
    ) {
      stopCamera();
      return;
    }

    let isMounted = true;

    const startScanner = async () => {
      try {
        setCameraError(null);
        setErrorMessage(null);
        setScanStatus("SCANNING");

        const scanner = new Html5Qrcode(qrRegionId);
        html5QrCodeRef.current = scanner;

        await startCompatibleQrScanner(
          scanner,
          (decodedText) => {
            if (isMounted) {
              handleQrDecoded(decodedText);
            }
          },
          () => {
            // ignore scan frame misses
          },
          {
            fps: 10,
            aspectRatio: 1.0,
          },
        );
      } catch (err: any) {
        if (isMounted) {
          setScanStatus("ERROR");
          setCameraError(
            err.message ||
              tr(
                "Unable to access camera. Please allow camera permissions in your browser or enter the 6-digit Secret Code manually.",
                "មិនអាចបើកកាមេរ៉ាបានទេ។ សូមអនុញ្ញាតសិទ្ធិកាមេរ៉ាក្នុងកម្មវិធីរុករក ឬបញ្ចូលកូដសម្ងាត់ ៦ ខ្ទង់ដោយផ្ទាល់។",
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
  }, [
    activeTab,
    scanStatus === "SUCCESS",
    scanStatus === "PENDING_CODE",
    isLoadingSessions,
    needsLocationGate,
    retryKey,
  ]);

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
        setScanStatus("ERROR");
        setErrorMessage(
          tr(
            "Unrecognized QR code payload. Please scan the official classroom QR code.",
            "កូដ QR មិនត្រឹមត្រូវទេ។ សូមស្កេនកូដ QR ផ្លូវការនៅក្នុងថ្នាក់រៀន។",
          ),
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
      setScanStatus("ERROR");
      setErrorMessage(
        err.message ||
          tr("QR verification failed.", "ការផ្ទៀងផ្ទាត់ QR បរាជ័យ។"),
      );
    }
  };

  const handleQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      setIsScanningFile(true);
      setErrorMessage(null);
      await stopCamera();
      const decodedText = await scanQrFromImageFile(`${qrRegionId}-file`, file);
      await handleQrDecoded(decodedText);
    } catch {
      setScanStatus("ERROR");
      setErrorMessage(
        tr(
          "No valid QR code found in that image. Try a clearer photo or enter the 6-digit Secret Code.",
          "រកមិនឃើញកូដ QR ត្រឹមត្រូវក្នុងរូបភាពនោះទេ។ សូមថតឱ្យច្បាស់ ឬបញ្ចូលកូដសម្ងាត់ ៦ ខ្ទង់។",
        ),
      );
    } finally {
      setIsScanningFile(false);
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
    // Reuse fresh pre-captured GPS fix, or request location synchronously inside the click handler
    let targetSession =
      activeSessions.find((s) => s.id === sessionId) ||
      (pendingSessionInfo?.id === sessionId ? pendingSessionInfo : undefined);
    const freshLoc = getFreshCachedLocation();
    const gpsPromise =
      targetSession?.gpsCheckEnabled && !freshLoc
        ? getCurrentLocationSafe(8000)
        : null;

    setIsVerifying(true);
    setScanStatus("VERIFYING");
    setErrorMessage(null);

    try {
      const deviceId = getOrCreateDeviceId();
      if (!targetSession) {
        try {
          const detailRes = await api.getSessionDetail(sessionId);
          if (detailRes.success && detailRes.session) {
            targetSession = detailRes.session;
          }
        } catch {
          // Proceed normally; backend enforces GPS_REQUIRED if needed
        }
      }
      let location: GpsLocationPayload | null = freshLoc;

      if (targetSession?.gpsCheckEnabled) {
        if (!location) {
          const gpsRes = await (gpsPromise || getCurrentLocationSafe(8000));
          location = gpsRes.location;
          if (location) {
            saveCachedLocation(location);
            setGpsStatus("granted");
          }
        }
        if (!location && targetSession.gpsCheckMode === "STRICT") {
          setScanStatus("ERROR");
          setErrorMessage(
            tr(
              "Location verification is required for this session. Please enable location permissions in your browser and try again.",
              "វគ្គសិក្សានេះតម្រូវឱ្យផ្ទៀងផ្ទាត់ទីតាំង។ សូមអនុញ្ញាតទីតាំង (Location) ក្នុងកម្មវិធីរុករក ហើយព្យាយាមម្តងទៀត។",
            ),
          );
          return;
        }
      }

      let res;
      try {
        res = await api.studentCheckin(
          sessionId,
          qrSecret,
          secretCode,
          source,
          { deviceId, location },
        );
      } catch (firstErr: any) {
        if (firstErr?.code === "GPS_REQUIRED" && !location) {
          const retryGps = await getCurrentLocationSafe(9000);
          if (!retryGps.location) {
            throw firstErr;
          }
          saveCachedLocation(retryGps.location);
          setGpsStatus("granted");
          res = await api.studentCheckin(
            sessionId,
            qrSecret,
            secretCode,
            source,
            {
              deviceId,
              location: retryGps.location,
            },
          );
        } else {
          throw firstErr;
        }
      }

      if (res.success) {
        setFlaggedFlags(
          Array.isArray(res.antiProxyFlags) ? res.antiProxyFlags : [],
        );
        setScanResult({
          receiptCode:
            res.receiptCode || `RCPT-${sessionId.slice(-8).toUpperCase()}`,
          status: (res.record?.status as any) || "PRESENT",
          alreadyRecorded: res.alreadyRecorded,
          message: res.message,
          studentName: displayName || tr("Student", "និស្សិត"),
          studentId: user?.studentId,
          subjectCode: res.subjectCode,
          subjectName: res.subjectName || tr("Class Session", "វេនសិក្សា"),
          topic: res.topic,
          room: res.room || tr("Hall", "បន្ទប់រៀន"),
          sessionDate: res.sessionDate,
          startTime: res.startTime,
          endTime: res.endTime,
          lecturer: res.lecturer,
          checkInTime: res.checkInTime || new Date().toISOString(),
          method: res.record?.method || source,
          reviewStatus: res.reviewStatus,
        });
        setScanStatus("SUCCESS");

        if (res.reviewStatus !== "FLAGGED") {
          try {
            confetti({
              particleCount: 80,
              spread: 70,
              origin: { y: 0.6 },
            });
          } catch (_) {}
        }

        showToast(
          res.message ||
            tr(
              "Attendance verified successfully!",
              "បានផ្ទៀងផ្ទាត់វត្តមានដោយជោគជ័យ!",
            ),
          res.reviewStatus === "FLAGGED" ? "info" : "success",
        );
      } else {
        setScanStatus("ERROR");
        setErrorMessage(
          res.message ||
            tr(
              "Attendance verification failed.",
              "ការផ្ទៀងផ្ទាត់វត្តមានបរាជ័យ។",
            ),
        );
      }
    } catch (err: any) {
      setScanStatus("ERROR");
      setErrorMessage(
        err.message ||
          tr(
            "Verification rejected by the server.",
            "ការផ្ទៀងផ្ទាត់ត្រូវបានបដិសេធដោយម៉ាស៊ីនមេ។",
          ),
      );
    } finally {
      setIsVerifying(false);
    }
  };

  const handleManualCodeSubmit = async (e: React.FormEvent) => {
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
          "Please enter the 6-digit Secret Code displayed on the monitor.",
          "សូមបញ្ចូលកូដសម្ងាត់ ៦ ខ្ទង់ដែលបង្ហាញលើអេក្រង់ប្រធានថ្នាក់។",
        ),
        "info",
      );
      return;
    }

    await submitCheckIn(
      selectedSessionId,
      undefined,
      secretCodeInput.trim(),
      "SECRET_CODE",
    );
  };

  const handleReset = () => {
    setScanStatus("IDLE");
    setPendingScan(null);
    setPendingSessionInfo(null);
    setScanResult(null);
    setFlaggedFlags([]);
    setErrorMessage(null);
    setSecretCodeInput("");
    setShowFullReceipt(false);
  };

  const pendingGpsSession =
    activeSessions.find((s) => s.id === pendingScan?.sessionId) ||
    (pendingSessionInfo?.id === pendingScan?.sessionId
      ? pendingSessionInfo
      : undefined);
  const selectedCodeSession = activeSessions.find(
    (s) => s.id === selectedSessionId,
  );

  const displayName =
    language === "km"
      ? user?.nameKhmer || user?.nameEnglish || user?.name
      : user?.nameEnglish || user?.name;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title={tr("Scan Classroom Attendance", "ស្កេនកត់វត្តមានក្នុងថ្នាក់រៀន")}
        actions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchActiveSessions(true)}
            isLoading={isLoadingSessions}
            leftIcon={
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoadingSessions ? "animate-spin" : ""}`}
              />
            }
          >
            {tr("Refresh Sessions", "ផ្ទុកវេនសិក្សាឡើងវិញ")}
          </Button>
        }
      />

      {/* Main Scanner Container */}
      <div className="max-w-2xl mx-auto">
        <div className="bg-[#0D1424] rounded-2xl border border-[#263247] shadow-xl overflow-hidden">
          {/* Method Tabs (Camera Scanner & Secret Code Entry only) */}
          <div className="flex border-b border-[#263247] bg-[#07090D]">
            <button
              onClick={() => {
                setActiveTab("camera");
                handleReset();
              }}
              className={`flex-1 py-3.5 px-4 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeTab === "camera"
                  ? "border-b-2 border-[#3B82F6] text-[#F8FAFC] bg-[#0D1424]"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <Camera className="w-4 h-4 text-[#3B82F6]" />
              <span>{tr("Camera Scanner", "ស្កេនតាមកាមេរ៉ា")}</span>
            </button>

            <button
              onClick={() => {
                setActiveTab("code");
                handleReset();
              }}
              className={`flex-1 py-3.5 px-4 text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeTab === "code"
                  ? "border-b-2 border-[#3B82F6] text-[#F8FAFC] bg-[#0D1424]"
                  : "text-[#94A3B8] hover:text-[#F8FAFC]"
              }`}
            >
              <KeyRound className="w-4 h-4 text-[#00C896]" />
              <span>{tr("Secret Code Entry", "បញ្ចូលកូដសម្ងាត់")}</span>
            </button>
          </div>

          {/* Success Receipt View (Camera, Deep Link, or Secret Code) */}
          {scanStatus === "SUCCESS" && scanResult ? (
            <div className="p-6">
              {showFullReceipt ? (
                <div className="space-y-4 max-w-md mx-auto">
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
                <div className="bg-[#07090D] border border-[#263247] rounded-xl p-6 text-center space-y-4 max-w-md mx-auto">
                  <div
                    className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto border ${
                      scanResult.reviewStatus === "FLAGGED"
                        ? "bg-[#F59E0B]/15 border-[#F59E0B]/30 text-[#F59E0B]"
                        : "bg-[#00C896]/15 border-[#00C896]/30 text-[#00C896]"
                    }`}
                  >
                    {scanResult.reviewStatus === "FLAGGED" ? (
                      <AlertTriangle className="w-7 h-7" />
                    ) : (
                      <CheckCircle2 className="w-7 h-7" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#F8FAFC]">
                      {scanResult.reviewStatus === "FLAGGED"
                        ? tr(
                            "Attendance Recorded — Pending Review",
                            "បានកត់ត្រាវត្តមាន — រង់ចាំត្រួតពិនិត្យ",
                          )
                        : tr(
                            "Attendance Recorded Successfully!",
                            "បានកត់ត្រាវត្តមានដោយជោគជ័យ!",
                          )}
                    </h3>
                    <p
                      className={`text-xs font-semibold mt-1 ${
                        scanResult.reviewStatus === "FLAGGED"
                          ? "text-[#F59E0B]"
                          : "text-[#00C896]"
                      }`}
                    >
                      {scanResult.subjectCode
                        ? `${scanResult.subjectCode} · `
                        : ""}
                      {scanResult.subjectName}
                    </p>
                    <p className="text-xs text-[#94A3B8] mt-1">
                      {scanResult.message ||
                        tr("Status: Present (Pr)", "ស្ថានភាព៖ មានវត្តមាន (Pr)")}
                    </p>
                    {scanResult.reviewStatus === "FLAGGED" &&
                      flaggedFlags.length > 0 && (
                        <div className="mt-3 p-3 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-left space-y-1">
                          {flaggedFlags.map((flag, i) => (
                            <div
                              key={`${flag.code}-${i}`}
                              className="text-[11px] text-[#FCD34D] flex items-start gap-2"
                            >
                              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
                              <span>
                                {flag.code === "GPS_UNAVAILABLE"
                                  ? tr(
                                      'Location was not shared. Next time, open in Safari (iPhone) or Chrome (Android), turn on Location Services & Wi-Fi, and tap "Allow" when asked.',
                                      "ទីតាំងមិនត្រូវបានចែករំលែកទេ។ លើកក្រោយ សូមបើកក្នុង Safari (iPhone) ឬ Chrome (Android) បើក Location Services និង Wi-Fi ហើយចុច «Allow» ពេល Browser សួរ។",
                                    )
                                  : flag.label}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                  <div className="pt-2 flex flex-col gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      fullWidth
                      onClick={handleReset}
                      leftIcon={<RotateCcw className="w-4 h-4" />}
                    >
                      {tr("Scan Another", "ស្កេនម្តងទៀត")}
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
          ) : null}

          {/* Tab 1: Camera Scanner */}
          {scanStatus !== "SUCCESS" && activeTab === "camera" && (
            <div className="p-6">
              {scanStatus === "PENDING_CODE" ? (
                /* QR Decoded -> Secret Code Confirmation step */
                <form
                  onSubmit={handleConfirmCheckin}
                  className="py-6 flex flex-col items-center text-center"
                >
                  <div className="w-14 h-14 rounded-full bg-[#3B82F6]/15 border border-[#3B82F6]/40 flex items-center justify-center text-[#3B82F6] mb-3">
                    <KeyRound className="w-7 h-7" />
                  </div>

                  <h3 className="text-lg font-bold text-[#F8FAFC]">
                    {tr("QR Code Detected!", "បានរកឃើញកូដ QR!")}
                  </h3>
                  <p className="text-xs text-[#94A3B8] max-w-md mt-1">
                    {tr(
                      "Please confirm or enter the 6-digit Secret Code currently projected on the classroom screen.",
                      "សូមបញ្ជាក់ ឬបញ្ចូលកូដសម្ងាត់ ៦ ខ្ទង់ ដែលកំពុងបង្ហាញលើអេក្រង់ថ្នាក់រៀន។",
                    )}
                  </p>

                  <div className="w-full max-w-xs mt-5 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#94A3B8] uppercase tracking-wider mb-1.5 text-left">
                        {tr("Session Secret Code", "កូដសម្ងាត់វេនសិក្សា")}
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder={tr("e.g. 748291", "ឧ. 748291")}
                        value={secretCodeInput}
                        onChange={(e) =>
                          setSecretCodeInput(e.target.value.replace(/\s+/g, ""))
                        }
                        className="w-full text-center tracking-widest text-2xl font-mono font-bold bg-[#1E293B] border border-[#263247] rounded-xl px-4 py-3 text-[#00C896] placeholder-slate-600 focus:outline-none focus:border-[#3B82F6]"
                        required
                        autoFocus
                      />
                    </div>

                    {pendingGpsSession?.gpsCheckEnabled && (
                      <div className="space-y-1.5">
                        <div
                          className={`p-3 rounded-xl border text-[11px] flex items-center justify-between gap-2 text-left ${
                            gpsStatus === "granted"
                              ? "bg-[#00C896]/10 border-[#00C896]/30 text-[#6EE7B7]"
                              : "bg-[#3B82F6]/10 border-[#3B82F6]/30 text-[#93C5FD]"
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            <MapPin
                              className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                                gpsStatus === "granted"
                                  ? "text-[#00C896]"
                                  : "text-[#3B82F6]"
                              }`}
                            />
                            <span>
                              {gpsStatus === "granted"
                                ? tr(
                                    `Location ready${cachedLocation?.accuracyMeters ? ` (±${cachedLocation.accuracyMeters}m)` : ""}.`,
                                    `ទីតាំងរួចរាល់${cachedLocation?.accuracyMeters ? ` (±${cachedLocation.accuracyMeters}m)` : ""}។`,
                                  )
                                : tr(
                                    "GPS classroom check is ON. Allow Location before confirming.",
                                    "វគ្គនេះបើកផ្ទៀងផ្ទាត់ទីតាំង GPS។ សូមអនុញ្ញាតទីតាំងមុនបញ្ជាក់។",
                                  )}
                            </span>
                          </div>
                          {gpsStatus !== "granted" && (
                            <button
                              type="button"
                              onClick={() => void requestLocationAccess(true)}
                              disabled={gpsStatus === "checking"}
                              className="shrink-0 px-2.5 py-1 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-white font-semibold cursor-pointer disabled:opacity-60"
                            >
                              {gpsStatus === "checking"
                                ? tr("Asking...", "កំពុងសួរ...")
                                : tr("Allow", "អនុញ្ញាត")}
                            </button>
                          )}
                        </div>
                        {(gpsStatus === "denied" ||
                          gpsStatus === "unavailable") && (
                          <div className="p-2.5 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[11px] text-[#FCD34D] text-left leading-relaxed">
                            {getGpsErrorMessage(gpsErrorCode, tr)}
                          </div>
                        )}
                      </div>
                    )}

                    <Button
                      type="submit"
                      variant="accent"
                      size="lg"
                      fullWidth
                      isLoading={isVerifying}
                      leftIcon={<Check className="w-4 h-4" />}
                    >
                      {tr(
                        "Confirm & Mark Present (Pr)",
                        "បញ្ជាក់ និងកត់មានវត្តមាន (Pr)",
                      )}
                    </Button>

                    <button
                      type="button"
                      onClick={handleReset}
                      className="text-xs text-[#94A3B8] hover:text-[#F8FAFC] underline pt-2 cursor-pointer"
                    >
                      {tr(
                        "Rescan with Camera Scanner",
                        "ស្កេនកូដ QR ដោយកាមេរ៉ាឡើងវិញ",
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col items-center">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleQrFileUpload}
                    className="hidden"
                  />
                  <div id={`${qrRegionId}-file`} className="hidden" />

                  {isLoadingSessions ? (
                    <div className="w-full py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#94A3B8]">
                      <RefreshCw className="w-6 h-6 text-[#3B82F6] animate-spin" />
                      <span>
                        {tr(
                          "Preparing attendance scanner...",
                          "កំពុងរៀបចំកាមេរ៉ាស្កេន...",
                        )}
                      </span>
                    </div>
                  ) : needsLocationGate ? (
                    <div className="w-full max-w-md mx-auto py-4 px-4 bg-[#07090D] border border-[#263247] rounded-2xl text-center space-y-4">
                      <div className="w-14 h-14 rounded-full bg-[#3B82F6]/15 border border-[#3B82F6]/40 flex items-center justify-center mx-auto text-[#3B82F6]">
                        <MapPin className="w-7 h-7" />
                      </div>
                      <div className="space-y-1.5">
                        <h4 className="text-base font-bold text-[#F8FAFC]">
                          {tr(
                            "Allow Location Before Scanning",
                            "អនុញ្ញាតទីតាំងមុនស្កេន QR",
                          )}
                        </h4>
                        <p className="text-xs text-[#94A3B8] leading-relaxed">
                          {hasStrictGpsSession
                            ? tr(
                                'This class requires GPS verification to confirm you are in the classroom. Tap the button below and choose "Allow" before the camera opens.',
                                "វគ្គសិក្សានេះតម្រូវឱ្យផ្ទៀងផ្ទាត់ទីតាំង GPS ក្នុងថ្នាក់រៀន។ សូមចុចប៊ូតុងខាងក្រោម ហើយជ្រើស «Allow» មុនពេលកាមេរ៉ាបើក។",
                              )
                            : tr(
                                'This class checks GPS location. Tap the button below and choose "Allow" so your check-in is verified smoothly.',
                                "វគ្គសិក្សានេះត្រួតពិនិត្យទីតាំង GPS។ សូមចុចប៊ូតុងខាងក្រោម ហើយជ្រើស «Allow» ដើម្បីកត់វត្តមានបានត្រឹមត្រូវ។",
                              )}
                        </p>
                      </div>

                      {(gpsStatus === "denied" ||
                        gpsStatus === "unavailable") && (
                        <div className="p-3 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[11px] text-[#FCD34D] text-left leading-relaxed">
                          {getGpsErrorMessage(gpsErrorCode, tr)}
                        </div>
                      )}

                      <div className="space-y-2 pt-1">
                        <Button
                          type="button"
                          variant="primary"
                          size="lg"
                          fullWidth
                          isLoading={gpsStatus === "checking"}
                          onClick={() => void requestLocationAccess(false)}
                          leftIcon={<MapPin className="w-4 h-4" />}
                        >
                          {gpsStatus === "denied" || gpsStatus === "unavailable"
                            ? tr(
                                "Try Again & Allow Location",
                                "ព្យាយាមម្តងទៀត និងអនុញ្ញាតទីតាំង",
                              )
                            : tr(
                                "Allow Location & Open Camera",
                                "អនុញ្ញាតទីតាំង និងបើកកាមេរ៉ា",
                              )}
                        </Button>

                        {!hasStrictGpsSession && (
                          <button
                            type="button"
                            onClick={() => setGpsSkippedForFlag(true)}
                            className="text-xs text-[#94A3B8] hover:text-[#F8FAFC] underline pt-1 cursor-pointer"
                          >
                            {tr(
                              "Continue without location (flagged for review)",
                              "បន្តដោយគ្មានទីតាំង (នឹងដាក់សញ្ញាត្រួតពិនិត្យ)",
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  ) : cameraError ? (
                    <div className="w-full p-4 bg-rose-500/10 border border-rose-500/30 rounded-xl text-center space-y-3">
                      <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center mx-auto">
                        <AlertTriangle className="w-6 h-6" />
                      </div>
                      <h4 className="text-sm font-bold text-[#F8FAFC]">
                        {tr(
                          "Camera Access Required",
                          "ទាមទារសិទ្ធិប្រើប្រាស់កាមេរ៉ា",
                        )}
                      </h4>
                      <p className="text-xs text-[#94A3B8] leading-relaxed max-w-md mx-auto">
                        {cameraError}
                      </p>
                      <div className="pt-2 flex flex-wrap justify-center gap-2.5">
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => {
                            setCameraError(null);
                            setScanStatus("IDLE");
                            setRetryKey((k) => k + 1);
                          }}
                        >
                          {tr("Retry Camera", "សាកល្បងកាមេរ៉ាម្តងទៀត")}
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          isLoading={isScanningFile}
                          onClick={() => fileInputRef.current?.click()}
                          leftIcon={<Upload className="w-3.5 h-3.5" />}
                        >
                          {tr("Upload / Take QR Photo", "ផ្ទុកឡើង ឬថតរូប QR")}
                        </Button>
                        <Button
                          variant="primary"
                          size="xs"
                          onClick={() => setActiveTab("code")}
                        >
                          {tr("Use Secret Code", "ប្រើកូដសម្ងាត់")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="w-full flex flex-col items-center">
                      {hasGpsActiveSession && (
                        <div
                          className={`w-full max-w-sm mb-3 px-3 py-2 rounded-xl border text-[11px] flex items-center justify-between gap-2 ${
                            gpsStatus === "granted"
                              ? "bg-[#00C896]/10 border-[#00C896]/30 text-[#6EE7B7]"
                              : "bg-[#F59E0B]/10 border-[#F59E0B]/30 text-[#FCD34D]"
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {gpsStatus === "granted"
                                ? tr(
                                    `Location enabled${cachedLocation?.accuracyMeters ? ` (±${cachedLocation.accuracyMeters}m)` : ""}`,
                                    `បានបើកទីតាំង${cachedLocation?.accuracyMeters ? ` (±${cachedLocation.accuracyMeters}m)` : ""}`,
                                  )
                                : tr(
                                    "Location not shared yet",
                                    "មិនទាន់បានចែករំលែកទីតាំង",
                                  )}
                            </span>
                          </div>
                          {gpsStatus !== "granted" && (
                            <button
                              type="button"
                              onClick={() => void requestLocationAccess(false)}
                              className="font-semibold underline shrink-0 cursor-pointer"
                            >
                              {tr("Enable", "បើកទីតាំង")}
                            </button>
                          )}
                        </div>
                      )}

                      <div className="relative w-full max-w-sm aspect-square bg-black border-2 border-solid border-[#1E293B] rounded-2xl overflow-hidden flex items-center justify-center">
                        <div id={qrRegionId} className="w-full h-full" />
                        {(isVerifying || isScanningFile) && (
                          <div className="absolute inset-0 bg-[#07090D]/80 backdrop-blur-xs flex flex-col items-center justify-center text-[#F8FAFC]">
                            <RefreshCw className="w-8 h-8 text-[#3B82F6] animate-spin mb-2" />
                            <span className="text-xs font-semibold">
                              {tr(
                                "Verifying Attendance...",
                                "កំពុងផ្ទៀងផ្ទាត់វត្តមាន...",
                              )}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-col items-center gap-2.5 text-center">
                        <p className="text-xs text-[#94A3B8]">
                          {tr(
                            "Center the projector QR code in the viewport.",
                            "ដាក់កូដ QR ពីអេក្រង់ឱ្យចំកណ្តាលស៊ុម។",
                          )}
                        </p>
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          isLoading={isScanningFile}
                          onClick={() => fileInputRef.current?.click()}
                          leftIcon={<Upload className="w-3.5 h-3.5" />}
                        >
                          {tr("Upload / Take QR Photo", "ផ្ទុកឡើង ឬថតរូប QR")}
                        </Button>
                      </div>
                    </div>
                  )}

                  {errorMessage && (
                    <div className="w-full mt-4 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>{errorMessage}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setErrorMessage(null);
                          setScanStatus("IDLE");
                          setRetryKey((k) => k + 1);
                        }}
                        className="px-2.5 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 font-semibold rounded-lg shrink-0 cursor-pointer transition-colors"
                      >
                        {tr("Scan Again", "ស្កេនម្តងទៀត")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Secret Code Entry */}
          {scanStatus !== "SUCCESS" && activeTab === "code" && (
            <form
              onSubmit={handleManualCodeSubmit}
              className="p-6 space-y-4 max-w-md mx-auto"
            >
              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] uppercase tracking-wider mb-1.5">
                  {tr(
                    "Select Active Classroom Session",
                    "ជ្រើសរើសវេនសិក្សាដែលកំពុងបើក",
                  )}
                </label>
                {activeSessions.length === 0 ? (
                  <div className="p-3 bg-[#1E293B] border border-[#263247] rounded-xl text-xs text-[#94A3B8]">
                    {tr(
                      "No active attendance sessions currently open.",
                      "មិនមានវេនកត់វត្តមានណាមួយកំពុងបើកនៅពេលនេះទេ។",
                    )}
                  </div>
                ) : (
                  <select
                    value={selectedSessionId}
                    onChange={(e) => setSelectedSessionId(e.target.value)}
                    className="w-full bg-[#1E293B] border border-[#263247] rounded-xl px-3 py-2.5 text-xs text-[#F8FAFC] focus:outline-none focus:border-[#3B82F6]"
                  >
                    {activeSessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.subjectCode}
                        {s.lectureNumber ? ` · ${s.lectureNumber}` : ""} ·{" "}
                        {s.subjectName} ({s.startTime}-{s.endTime} ·{" "}
                        {s.room || tr("Hall", "បន្ទប់")})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#94A3B8] uppercase tracking-wider mb-1.5">
                  {tr(
                    "6-Digit Session Secret Code",
                    "កូដសម្ងាត់វេនសិក្សា ៦ ខ្ទង់",
                  )}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder={tr("e.g. 849201", "ឧ. 849201")}
                  value={secretCodeInput}
                  onChange={(e) =>
                    setSecretCodeInput(e.target.value.replace(/\s+/g, ""))
                  }
                  className="w-full text-center tracking-widest text-2xl font-mono font-bold bg-[#1E293B] border border-[#263247] rounded-xl px-4 py-3 text-[#00C896] placeholder-slate-600 focus:outline-none focus:border-[#3B82F6]"
                  required
                />
                <p className="text-[11px] text-[#94A3B8] mt-1 text-center">
                  {tr(
                    "Displayed on the monitor alongside the rotating QR code.",
                    "បង្ហាញនៅលើអេក្រង់ជាមួយនឹងកូដ QR ដែលផ្លាស់ប្តូរ។",
                  )}
                </p>
              </div>

              {selectedCodeSession?.gpsCheckEnabled && (
                <div className="space-y-1.5">
                  <div
                    className={`p-3 rounded-xl border text-[11px] flex items-center justify-between gap-2 text-left ${
                      gpsStatus === "granted"
                        ? "bg-[#00C896]/10 border-[#00C896]/30 text-[#6EE7B7]"
                        : "bg-[#3B82F6]/10 border-[#3B82F6]/30 text-[#93C5FD]"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <MapPin
                        className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                          gpsStatus === "granted"
                            ? "text-[#00C896]"
                            : "text-[#3B82F6]"
                        }`}
                      />
                      <span>
                        {gpsStatus === "granted"
                          ? tr(
                              `Location ready${cachedLocation?.accuracyMeters ? ` (±${cachedLocation.accuracyMeters}m)` : ""}.`,
                              `ទីតាំងរួចរាល់${cachedLocation?.accuracyMeters ? ` (±${cachedLocation.accuracyMeters}m)` : ""}។`,
                            )
                          : tr(
                              "GPS classroom check is ON. Allow Location before submitting.",
                              "វគ្គនេះបើកផ្ទៀងផ្ទាត់ទីតាំង GPS។ សូមអនុញ្ញាតទីតាំងមុនបញ្ជូន។",
                            )}
                      </span>
                    </div>
                    {gpsStatus !== "granted" && (
                      <button
                        type="button"
                        onClick={() => void requestLocationAccess(true)}
                        disabled={gpsStatus === "checking"}
                        className="shrink-0 px-2.5 py-1 rounded-lg bg-[#2563EB] hover:bg-[#3B82F6] text-white font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {gpsStatus === "checking"
                          ? tr("Asking...", "កំពុងសួរ...")
                          : tr("Allow", "អនុញ្ញាត")}
                      </button>
                    )}
                  </div>
                  {(gpsStatus === "denied" || gpsStatus === "unavailable") && (
                    <div className="p-2.5 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[11px] text-[#FCD34D] text-left leading-relaxed">
                      {getGpsErrorMessage(gpsErrorCode, tr)}
                    </div>
                  )}
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <Button
                type="submit"
                variant="accent"
                size="md"
                fullWidth
                isLoading={isVerifying}
                disabled={activeSessions.length === 0}
                leftIcon={<Check className="w-4 h-4" />}
              >
                {tr(
                  "Verify & Submit Attendance",
                  "ផ្ទៀងផ្ទាត់ និងបញ្ជូនវត្តមាន",
                )}
              </Button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
