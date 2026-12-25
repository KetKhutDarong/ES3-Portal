export type CheckinSource = "DEEP_LINK" | "QR_SCAN" | "SECRET_CODE";

export interface PendingCheckinPayload {
  sessionId: string;
  qrSecret?: string;
  embeddedCode?: string;
  isDeepLink?: boolean;
  source?: CheckinSource;
  capturedAt?: number;
}

const STORAGE_KEY = "es3_pending_checkin";
const OPEN_SCANNER_KEY = "es3_open_scanner_after_login";
const PENDING_TTL_MS = 2 * 60 * 60 * 1000;

export function parseQrPayload(raw: string): PendingCheckinPayload | null {
  const trimmed = (raw || "").trim();
  if (!trimmed) return null;

  // 1. Check URL or query-string deep link
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith("?") ||
    trimmed.startsWith("/?") ||
    (trimmed.includes("sid=") && trimmed.includes("&"))
  ) {
    try {
      const normalized = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : trimmed.startsWith("?")
          ? `https://es3.local/${trimmed}`
          : trimmed.startsWith("/?")
            ? `https://es3.local${trimmed}`
            : `https://es3.local/?${trimmed}`;
      const url = new URL(normalized);
      const sessionId = (
        url.searchParams.get("sid") ||
        url.searchParams.get("sessionId") ||
        ""
      ).trim();
      const qrSecret =
        (
          url.searchParams.get("sec") ||
          url.searchParams.get("qrSecret") ||
          ""
        ).trim() || undefined;
      const embeddedCode =
        (
          url.searchParams.get("code") ||
          url.searchParams.get("secretCode") ||
          ""
        ).trim() || undefined;

      if (!sessionId) return null;

      return {
        sessionId,
        qrSecret,
        embeddedCode,
        isDeepLink: true,
        source: "DEEP_LINK",
      };
    } catch {
      return null;
    }
  }

  // 2. Check legacy JSON payload
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      const sessionId = String(parsed.sid || parsed.sessionId || "").trim();
      if (!sessionId) return null;
      return {
        sessionId,
        qrSecret:
          parsed.sec || parsed.qrSecret
            ? String(parsed.sec || parsed.qrSecret)
            : undefined,
        embeddedCode:
          parsed.code || parsed.secretCode
            ? String(parsed.code || parsed.secretCode)
            : undefined,
        isDeepLink: false,
        source: "QR_SCAN",
      };
    } catch {
      return null;
    }
  }

  // 3. Raw session ID fallback
  return {
    sessionId: trimmed,
    isDeepLink: false,
    source: "QR_SCAN",
  };
}

export function extractCheckinParamsFromUrl(
  search?: string,
): PendingCheckinPayload | null {
  const query = typeof search === "string" ? search : window.location.search;
  if (!query) return null;

  const params = new URLSearchParams(query);
  const sessionId = (params.get("sid") || params.get("sessionId") || "").trim();
  const qrSecret =
    (params.get("sec") || params.get("qrSecret") || "").trim() || undefined;
  const embeddedCode =
    (params.get("code") || params.get("secretCode") || "").trim() || undefined;
  const hasFlag =
    params.get("checkin") === "1" || params.get("checkin") === "true";

  if (!sessionId) return null;
  if (!hasFlag && !qrSecret) return null;

  return {
    sessionId,
    qrSecret,
    embeddedCode,
    isDeepLink: true,
    source: "DEEP_LINK",
    capturedAt: Date.now(),
  };
}

export function extractOpenScannerIntentFromUrl(search?: string): boolean {
  const query = typeof search === "string" ? search : window.location.search;
  if (!query) return false;
  const params = new URLSearchParams(query);
  return params.get("open") === "scanner" || params.get("tab") === "scanner";
}

export function savePendingCheckin(payload: PendingCheckinPayload): void {
  const serialized = JSON.stringify({
    ...payload,
    capturedAt: payload.capturedAt || Date.now(),
  });
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    try {
      sessionStorage.setItem(STORAGE_KEY, serialized);
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
}

function readStorageItem(key: string): string | null {
  try {
    const val = localStorage.getItem(key);
    if (val) return val;
  } catch {
    // Fallback to sessionStorage when localStorage is blocked
  }
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function removeStorageItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export function getPendingCheckin(): PendingCheckinPayload | null {
  try {
    const raw = readStorageItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingCheckinPayload;
    if (!parsed || !parsed.sessionId) return null;
    // Expire stale pending deep links after 2 hours
    if (parsed.capturedAt && Date.now() - parsed.capturedAt > PENDING_TTL_MS) {
      clearPendingCheckin();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearPendingCheckin(): void {
  removeStorageItem(STORAGE_KEY);
}

export function saveOpenScannerIntent(): void {
  try {
    localStorage.setItem(OPEN_SCANNER_KEY, String(Date.now()));
  } catch {
    try {
      sessionStorage.setItem(OPEN_SCANNER_KEY, String(Date.now()));
    } catch {
      // Ignore
    }
  }
}

export function hasOpenScannerIntent(): boolean {
  try {
    const raw = readStorageItem(OPEN_SCANNER_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || Date.now() - ts > PENDING_TTL_MS) {
      removeStorageItem(OPEN_SCANNER_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function consumeOpenScannerIntent(): boolean {
  const active = hasOpenScannerIntent();
  removeStorageItem(OPEN_SCANNER_KEY);
  return active;
}
