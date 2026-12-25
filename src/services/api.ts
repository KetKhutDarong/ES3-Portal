export interface ApiUser {
  id: string;
  name: string;
  nameEnglish?: string;
  nameKhmer?: string;
  studentId?: string;
  dateOfBirth?: string;
  email: string;
  phone: string;
  role: "CLASS_MONITOR" | "STUDENT";
  isSubMonitor?: boolean;
  gender?: string;
  department?: string;
  major?: string;
  year?: number;
  classGroup?: string;
  profilePicture?: string;
  emailVerified?: boolean;
  accountStatus?: string;
  mustChangePassword?: boolean;
  activatedAt?: string;
}

export interface SessionItem {
  id: string;
  subjectId: string;
  semesterId: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
  topic: string;
  status: "ACTIVE" | "CLOSED" | "CANCELLED";
  cancellationReason?: string;
  cancelledAt?: string;
  qrSecret: string;
  qrExpiresAt: string;
  secretCode?: string;
  createdAt: string;
  finalizedAt?: string;
  subjectCode: string;
  subjectName: string;
  room: string;
  semesterName: string;
  presentCount: number;
  permissionCount: number;
  excusedCount: number;
  absentCount: number;
  totalEnrolled: number;
  isExpired: boolean;
  lecturer?: string;
  lectureNumber?: string;
  checkinOpenTime?: string;
  checkinCloseTime?: string;
  rotationIntervalSeconds?: number;
  autoSyncLinkedSessions?: boolean;
  linkedSessionIds?: string[];
  linkedSessions?: Array<{
    id: string;
    lectureNumber?: string;
    startTime: string;
    endTime: string;
    status: string;
  }>;
  gpsCheckMode?: "OFF" | "FLAG" | "STRICT";
  gpsCheckEnabled?: boolean;
  gpsLat?: number | null;
  gpsLng?: number | null;
  gpsRadiusMeters?: number;
  isMakeUp?: boolean;
  makeUpForSessionId?: string | null;
  makeUpForDate?: string | null;
  makeUpForTopic?: string | null;
  makeUpForSession?: {
    id: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    room: string;
    status: string;
    lectureNumber?: string;
    cancellationReason?: string;
  } | null;
  makeUpSessionId?: string | null;
  makeUpSessionIds?: string[];
  makeUpSession?: {
    id: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    room: string;
    status: string;
    lectureNumber?: string;
    cancellationReason?: string;
  } | null;
}

export interface AntiProxyFlag {
  code: string;
  label: string;
  distanceMeters?: number;
  radiusMeters?: number;
}

export interface BlockedProxyAttempt {
  id: string;
  studentId: string;
  studentName: string;
  code: string;
  reason: string;
  timestamp: string;
}

export interface RosterMember {
  studentId: string;
  studentCode?: string;
  name: string;
  email: string;
  phone: string;
  joinedDate?: string | null;
  isBeforeJoinDate?: boolean;
  status: "PRESENT" | "PERMISSION" | "EXCUSED" | "ABSENT" | "UNMARKED";
  displayCode: "Pr" | "P" | "E" | "A" | "-";
  checkInTime?: string;
  method?: string;
  notes?: string;
  reviewStatus?: "CLEAR" | "FLAGGED" | "VERIFIED" | "REJECTED";
  antiProxyFlags?: AntiProxyFlag[];
  distanceMeters?: number;
  gpsAccuracyMeters?: number;
  deviceTag?: string;
  sameIpPeers?: number;
}

export interface SessionDetailResponse {
  success: boolean;
  session: SessionItem & { lecturer: string };
  linkedSessions?: Array<{
    id: string;
    lectureNumber?: string;
    startTime: string;
    endTime: string;
    room: string;
    status: string;
    autoSyncLinkedSessions?: boolean;
  }>;
  qrDataUrl?: string;
  qrPayload?: string | null;
  checkinUrl?: string | null;
  roster: RosterMember[];
  blockedAttempts?: BlockedProxyAttempt[];
  summary: {
    totalStudents: number;
    present: number;
    permission: number;
    excused: number;
    absent: number;
    unmarked: number;
    notJoined?: number;
    flagged?: number;
    blockedAttempts?: number;
  };
}

export interface LeaveRequestItem {
  id: string;
  studentId: string;
  studentName: string;
  studentNameKhmer?: string;
  studentCode: string;
  studentProfilePicture?: string | null;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectRoom?: string;
  sessionId?: string | null;
  sessionTopic?: string | null;
  sessionStartTime?: string | null;
  sessionEndTime?: string | null;
  requestType: "PERMISSION" | "EXCUSED";
  targetDate: string;
  reason: string;
  attachmentUrl?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewNote?: string;
  reviewedById?: string | null;
  reviewerName?: string | null;
  reviewedAt?: string | null;
  appliedSessionIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface LeaveRequestSummary {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

export type AnnouncementCategory =
  | "GENERAL"
  | "ROOM_CHANGE"
  | "CANCELLATION"
  | "URGENT"
  | "EXAM";

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  category: AnnouncementCategory;
  subjectId?: string | null;
  subjectCode?: string | null;
  subjectName?: string | null;
  currentSubjectRoom?: string | null;
  effectiveDate?: string | null;
  previousRoom?: string | null;
  newRoom?: string | null;
  isPinned: boolean;
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AnnouncementSummary {
  total: number;
  pinned: number;
  roomChanges: number;
  urgent: number;
}

export type HolidayType = "HOLIDAY" | "EXAM_WEEK" | "BREAK";

export interface HolidayItem {
  id: string;
  title: string;
  type: HolidayType;
  startDate: string;
  endDate: string;
  description?: string;
  semesterId?: string | null;
  createdById?: string;
  createdByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

class ApiService {
  private authToken: string | null = null;
  private onUnauthorized: ((message: string) => void) | null = null;
  private getCache = new Map<string, { expiresAt: number; data: any }>();
  private inFlightGets = new Map<string, Promise<any>>();
  private readonly CACHE_TTL_MS = 25000;

  setUnauthorizedHandler(handler: ((message: string) => void) | null) {
    this.onUnauthorized = handler;
  }

  setAuthToken(token: string | null) {
    if (this.authToken !== token) {
      this.invalidateCache();
    }
    this.authToken = token;
  }

  getAuthToken(): string | null {
    return this.authToken;
  }

  invalidateCache(prefix?: string) {
    if (!prefix) {
      this.getCache.clear();
      return;
    }
    for (const key of this.getCache.keys()) {
      if (key.includes(prefix)) {
        this.getCache.delete(key);
      }
    }
  }

  private isCacheableGet(endpoint: string, method: string): boolean {
    if (method !== "GET") return false;
    if (endpoint.startsWith("/api/auth/")) return false;
    if (endpoint.startsWith("/api/health")) return false;
    if (endpoint.startsWith("/api/students")) return false;
    if (endpoint.startsWith("/api/attendance/overview")) return false;
    if (endpoint.startsWith("/api/sessions")) return false;
    if (endpoint.startsWith("/api/holidays")) return false;
    return true;
  }

  private getHeaders(): HeadersInit {
    const headers: HeadersInit = {
      "Content-Type": "application/json",
    };
    if (this.authToken) {
      headers["Authorization"] = `Bearer ${this.authToken}`;
    }
    return headers;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<T> {
    const method = (options.method || "GET").toUpperCase();
    const isGet = method === "GET";
    const cacheable = this.isCacheableGet(endpoint, method);
    const cacheKey = `${this.authToken || "anon"}:${endpoint}`;

    if (cacheable) {
      const cached = this.getCache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return cached.data as T;
      }
    } else if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
      this.invalidateCache();
    }

    if (isGet) {
      const existing = this.inFlightGets.get(cacheKey);
      if (existing) {
        return existing as Promise<T>;
      }
    }

    const fetchPromise = (async () => {
      const res = await fetch(endpoint, {
        ...options,
        headers: {
          ...this.getHeaders(),
          ...(options.headers || {}),
        },
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data.message || `Request failed with status ${res.status}`;
        if (
          res.status === 401 &&
          this.authToken &&
          this.onUnauthorized &&
          !endpoint.startsWith("/api/auth/login") &&
          !endpoint.startsWith("/api/auth/me") &&
          !endpoint.startsWith("/api/auth/change-password") &&
          !endpoint.startsWith("/api/auth/complete-password-change")
        ) {
          this.onUnauthorized(msg);
        }
        const err: any = new Error(msg);
        err.status = res.status;
        if (data.code) err.code = data.code;
        throw err;
      }

      let normalized: any = data;
      if (data && typeof data === "object") {
        const nested =
          data.data &&
          typeof data.data === "object" &&
          !Array.isArray(data.data)
            ? data.data
            : {};
        normalized = {
          ...nested,
          ...data,
        };
      }

      if (cacheable) {
        this.getCache.set(cacheKey, {
          expiresAt: Date.now() + this.CACHE_TTL_MS,
          data: normalized,
        });
      }
      return normalized as T;
    })();

    if (isGet) {
      this.inFlightGets.set(cacheKey, fetchPromise);
      try {
        return await fetchPromise;
      } finally {
        this.inFlightGets.delete(cacheKey);
      }
    }

    return fetchPromise;
  }

  // Auth
  async login(identifier: string, password: string) {
    return this.request<{
      success: boolean;
      token: string;
      user: ApiUser;
      message?: string;
      data?: { token?: string; user?: ApiUser };
    }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password }),
    });
  }

  async registerStudent(data: {
    name?: string;
    nameEnglish: string;
    nameKhmer: string;
    studentId: string;
    email: string;
    phone: string;
    gender: string;
    password: string;
    confirmPassword: string;
    major?: string;
    year?: number;
  }) {
    return this.request<{
      success: boolean;
      token: string;
      user: ApiUser;
      message?: string;
      data?: { token?: string; user?: ApiUser };
    }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async getCurrentUser() {
    return this.request<{ success: boolean; user: ApiUser }>("/api/auth/me");
  }

  async logout() {
    return this.request<{ success: boolean; message: string }>(
      "/api/auth/logout",
      {
        method: "POST",
      },
    );
  }

  async updateSelfProfile(data: {
    email?: string;
    nameEnglish?: string;
    nameKhmer?: string;
    phone?: string;
    gender?: string;
    major?: string;
    profilePicture?: string | null;
  }) {
    return this.request<{ success: boolean; message: string; user: ApiUser }>(
      "/api/auth/profile",
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
    );
  }

  async changePassword(data: {
    currentPassword: string;
    newPassword: string;
    confirmPassword?: string;
  }) {
    return this.request<{ success: boolean; message: string; token?: string }>(
      "/api/auth/change-password",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
  }

  async requestPasswordReset(
    param: string | { studentId?: string; email?: string },
  ) {
    const payload = typeof param === "string" ? { email: param } : param;
    return this.request<{
      success: boolean;
      message: string;
    }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async verifyResetPasswordToken(token: string) {
    return this.request<{
      success: boolean;
      message: string;
      student: {
        studentId: string;
        email: string;
        nameEnglish: string;
      };
      email: string;
      studentId: string;
    }>(`/api/auth/reset-password/verify?token=${encodeURIComponent(token)}`);
  }

  async completeResetPassword(data: {
    token: string;
    password: string;
    confirmPassword: string;
  }) {
    return this.request<{ success: boolean; message: string }>(
      "/api/auth/reset-password",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
  }

  async verifyResetPassword(data: {
    email: string;
    otp: string;
    newPassword: string;
    confirmPassword?: string;
  }) {
    return this.request<{ success: boolean; message: string }>(
      "/api/auth/verify-reset-password",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
  }

  // Account Activation via Personal Email
  async requestAccountActivation(data: {
    studentId: string;
    email: string;
    dateOfBirth: string;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      studentId: string;
      email: string;
      expiresInMinutes: number;
    }>("/api/auth/activate/request", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async verifyActivationToken(token: string) {
    return this.request<{
      success: boolean;
      message: string;
      student: {
        id: string;
        studentId: string;
        nameEnglish: string;
        nameKhmer: string;
        email: string;
        major?: string;
        year?: number;
        department?: string;
        classGroup?: string;
      };
    }>(`/api/auth/activate/verify?token=${encodeURIComponent(token)}`);
  }

  async completeAccountActivation(data: {
    token: string;
    email?: string;
    password: string;
    confirmPassword: string;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      token: string;
      user: ApiUser;
    }>("/api/auth/activate/complete", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // Sessions
  async getSessions() {
    const res = await this.request<{
      success: boolean;
      sessions: SessionItem[];
    }>("/api/sessions");
    if (res.sessions && Array.isArray(res.sessions)) {
      res.sessions = Array.from(
        new Map(res.sessions.map((s) => [s.id, s])).values(),
      );
    }
    return res;
  }

  async getSessionDetail(id: string) {
    return this.request<SessionDetailResponse>(`/api/sessions/${id}`);
  }

  async createSession(data: {
    subjectId: string;
    semesterId?: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    topic: string;
    room?: string;
    lectureNumber?: string;
    checkinOpenTime?: string;
    checkinCloseTime?: string;
    rotationIntervalSeconds?: number;
    qrDurationMinutes?: number;
    createBothPeriods?: boolean;
    autoSyncLinkedSessions?: boolean;
    status?: "ACTIVE" | "CANCELLED";
    cancellationReason?: string;
    postAnnouncement?: boolean;
    gpsCheckMode?: "OFF" | "FLAG" | "STRICT";
    gpsLat?: number | null;
    gpsLng?: number | null;
    gpsRadiusMeters?: number;
  }) {
    return this.request<{
      success: boolean;
      message?: string;
      session: SessionItem;
      sessions?: SessionItem[];
      linkedSessions?: SessionItem[];
      qrDataUrl: string | null;
      qrPayload: string | null;
      checkinUrl?: string | null;
      secretCode?: string;
    }>("/api/sessions", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async refreshSessionQr(
    sessionId: string,
    rotationSeconds?: number,
    extendMinutes?: number,
  ) {
    return this.request<{
      success: boolean;
      session: SessionItem;
      qrDataUrl: string;
      qrPayload?: string;
      checkinUrl?: string;
      expiresAt?: string;
      durationSeconds?: number;
      secretCode?: string;
    }>(`/api/sessions/${sessionId}/refresh-qr`, {
      method: "POST",
      body: JSON.stringify({ rotationSeconds, extendMinutes }),
    });
  }

  async studentCheckin(
    sessionId: string,
    qrSecret?: string,
    secretCode?: string,
    source?: "DEEP_LINK" | "QR_SCAN" | "SECRET_CODE",
    antiProxy?: {
      deviceId?: string;
      location?: { lat: number; lng: number; accuracyMeters?: number } | null;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      receiptCode: string;
      subjectCode?: string;
      subjectName: string;
      topic?: string;
      room: string;
      sessionDate?: string;
      startTime?: string;
      endTime?: string;
      lecturer?: string;
      checkInTime: string;
      alreadyRecorded?: boolean;
      syncedPeriods?: string[];
      reviewStatus?: "CLEAR" | "FLAGGED" | "VERIFIED" | "REJECTED";
      antiProxyFlags?: AntiProxyFlag[];
      distanceMeters?: number;
      record?: {
        id: string;
        sessionId: string;
        studentId: string;
        status: string;
        method: string;
        receiptCode?: string;
        checkInTime?: string;
        reviewStatus?: string;
        antiProxyFlags?: AntiProxyFlag[];
      };
    }>(`/api/sessions/${sessionId}/checkin`, {
      method: "POST",
      body: JSON.stringify({
        qrSecret,
        secretCode,
        source,
        deviceId: antiProxy?.deviceId,
        location: antiProxy?.location || undefined,
      }),
    });
  }

  async reviewFlaggedAttendance(
    sessionId: string,
    studentId: string,
    action: "APPROVE" | "MARK_ABSENT",
    note?: string,
  ) {
    return this.request<{ success: boolean; message: string; record: any }>(
      `/api/sessions/${sessionId}/records/${studentId}/review`,
      {
        method: "POST",
        body: JSON.stringify({ action, note }),
      },
    );
  }

  async manualOverrideStatus(
    sessionId: string,
    data: {
      studentId: string;
      status: "PRESENT" | "PERMISSION" | "EXCUSED" | "ABSENT";
      notes?: string;
      reason: string;
      applyToLinked?: boolean;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      linkedUpdatedCount?: number;
    }>(`/api/sessions/${sessionId}/manual-override`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async copyAttendanceToLinked(
    sessionId: string,
    data?: { targetSessionId?: string; reason?: string },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      copiedCount: number;
      unchangedCount: number;
      sourceSessionId: string;
      targetSessionId: string;
      sourceLabel: string;
      targetLabel: string;
    }>(`/api/sessions/${sessionId}/copy-to-linked`, {
      method: "POST",
      body: JSON.stringify(data || {}),
    });
  }

  async finalizeSession(sessionId: string) {
    return this.request<{
      success: boolean;
      message: string;
      session: SessionItem;
      absentCount?: number;
    }>(`/api/sessions/${sessionId}/finalize`, {
      method: "POST",
    });
  }

  async cancelSession(
    sessionId: string,
    data?: {
      reason?: string;
      cancelLinked?: boolean;
      postAnnouncement?: boolean;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      session: SessionItem;
      cancelledSessions?: SessionItem[];
    }>(`/api/sessions/${sessionId}/cancel`, {
      method: "POST",
      body: JSON.stringify(data || {}),
    });
  }

  async restoreSession(
    sessionId: string,
    data?: {
      restoreLinked?: boolean;
      removeCancellationAnnouncement?: boolean;
      autoSyncLinkedSessions?: boolean;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      session: SessionItem;
      restoredSessions?: SessionItem[];
      removedAnnouncementsCount?: number;
      secretCode?: string;
      qrDataUrl?: string;
      qrPayload?: string;
      checkinUrl?: string;
    }>(`/api/sessions/${sessionId}/restore`, {
      method: "POST",
      body: JSON.stringify(data || {}),
    });
  }

  async scheduleMakeUpSession(
    sessionId: string,
    data: {
      sessionDate: string;
      startTime: string;
      endTime: string;
      room?: string;
      topic?: string;
      createBothPeriods?: boolean;
      autoSyncLinkedSessions?: boolean;
      postAnnouncement?: boolean;
      note?: string;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      session: SessionItem;
      makeUpSessions?: SessionItem[];
      originalSession?: SessionItem | null;
      announcement?: any;
      secretCode?: string;
      qrDataUrl?: string;
      qrPayload?: string;
      checkinUrl?: string;
    }>(`/api/sessions/${sessionId}/schedule-makeup`, {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // Academic - Semesters
  async getSemesters() {
    const res = await this.request<{
      success: boolean;
      semesters: Array<{
        id: string;
        name: string;
        academicYear?: string;
        startDate: string;
        endDate: string;
        status?: string;
        isActive: boolean;
        subjectCount?: number;
        sessionCount?: number;
      }>;
    }>("/api/semesters");
    if (res.semesters && Array.isArray(res.semesters)) {
      res.semesters = Array.from(
        new Map(res.semesters.map((s) => [s.id, s])).values(),
      );
    }
    return res;
  }

  async createSemester(data: {
    name: string;
    academicYear?: string;
    startDate: string;
    endDate: string;
    isActive?: boolean;
  }) {
    return this.request<{ success: boolean; message: string; semester: any }>(
      "/api/semesters",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
  }

  async updateSemester(id: string, data: any) {
    return this.request<{ success: boolean; message: string; semester: any }>(
      `/api/semesters/${id}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
    );
  }

  async deleteSemester(id: string) {
    return this.request<{ success: boolean; message: string }>(
      `/api/semesters/${id}`,
      {
        method: "DELETE",
      },
    );
  }

  async updateSession(
    id: string,
    data: {
      topic?: string;
      lectureNumber?: string;
      room?: string;
      checkinOpenTime?: string;
      checkinCloseTime?: string;
      autoSyncLinkedSessions?: boolean;
      syncExistingPresent?: boolean;
      gpsCheckMode?: "OFF" | "FLAG" | "STRICT";
      gpsLat?: number | null;
      gpsLng?: number | null;
      gpsRadiusMeters?: number;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      session: SessionItem;
      syncedCount?: number;
    }>(`/api/sessions/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteSession(id: string) {
    return this.request<{ success: boolean; message: string }>(
      `/api/sessions/${id}`,
      {
        method: "DELETE",
      },
    );
  }

  async activateSemester(id: string) {
    return this.request<{ success: boolean; message: string; semester: any }>(
      `/api/semesters/${id}/activate`,
      { method: "PATCH" },
    );
  }

  async completeSemester(id: string) {
    return this.request<{ success: boolean; message: string; semester: any }>(
      `/api/semesters/${id}/complete`,
      { method: "PATCH" },
    );
  }

  async getSemesterStats(id: string) {
    return this.request<{
      success: boolean;
      stats: {
        semester: any;
        totalSubjects: number;
        totalSessions: number;
        totalRecords: number;
        presentRecords: number;
        overallAttendanceRate: number;
      };
    }>(`/api/semesters/${id}/stats`);
  }

  // Academic - Subjects
  async getSubjects(params?: {
    search?: string;
    semesterId?: string;
    status?: string;
  }) {
    const query = new URLSearchParams();
    if (params?.search) query.set("search", params.search);
    if (params?.semesterId) query.set("semesterId", params.semesterId);
    if (params?.status) query.set("status", params.status);
    const qs = query.toString() ? `?${query.toString()}` : "";

    const res = await this.request<{
      success: boolean;
      subjects: Array<{
        id: string;
        code: string;
        name: string;
        description?: string;
        lecturer: string;
        credits: number;
        room: string;
        schedule: string;
        periods?: Array<{
          period: string;
          startTime: string;
          endTime: string;
          room: string;
        }>;
        semesterId: string;
        semesterName: string;
        isActive: boolean;
        enrolledCount: number;
        sessionCount: number;
        attendanceRate: number;
      }>;
    }>(`/api/subjects${qs}`);
    if (res.subjects && Array.isArray(res.subjects)) {
      res.subjects = Array.from(
        new Map(res.subjects.map((s) => [s.id, s])).values(),
      );
    }
    return res;
  }

  async getSubjectDetail(id: string) {
    return this.request<{
      success: boolean;
      subject: any;
      enrolledStudents: Array<{
        id: string;
        studentId: string;
        name: string;
        email: string;
        phone: string;
        major: string;
        enrolledAt: string;
        status: string;
        attendanceRate: number;
        totalRecorded: number;
      }>;
      sessionHistory: Array<{
        id: string;
        sessionDate: string;
        startTime: string;
        endTime: string;
        topic: string;
        status: string;
        presentCount: number;
        permissionCount: number;
        excusedCount: number;
        absentCount: number;
      }>;
    }>(`/api/subjects/${id}`);
  }

  async createSubject(data: {
    code: string;
    name: string;
    description?: string;
    lecturer: string;
    credits: number;
    room: string;
    schedule: string;
    periods?: Array<{
      period: string;
      startTime: string;
      endTime: string;
      room: string;
    }>;
    semesterId: string;
  }) {
    return this.request<{ success: boolean; message: string; subject: any }>(
      "/api/subjects",
      {
        method: "POST",
        body: JSON.stringify(data),
      },
    );
  }

  async updateSubject(id: string, data: any) {
    return this.request<{ success: boolean; message: string; subject: any }>(
      `/api/subjects/${id}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
      },
    );
  }

  async toggleSubjectActive(id: string) {
    return this.request<{ success: boolean; message: string; subject: any }>(
      `/api/subjects/${id}/toggle`,
      { method: "PATCH" },
    );
  }

  async deleteSubject(id: string) {
    return this.request<{ success: boolean; message: string }>(
      `/api/subjects/${id}`,
      {
        method: "DELETE",
      },
    );
  }

  // Academic - Enrollments
  async getSubjectEnrollments(subjectId: string) {
    return this.request<{
      success: boolean;
      subjectCode: string;
      subjectName: string;
      enrolled: Array<{
        enrollmentId: string;
        studentId: string;
        studentCode: string;
        name: string;
        email: string;
        phone: string;
        major: string;
        enrolledAt: string;
        status: string;
      }>;
      availableStudents: Array<{
        id: string;
        studentCode: string;
        name: string;
        email: string;
        phone: string;
        major: string;
      }>;
    }>(`/api/subjects/${subjectId}/enrollments`);
  }

  async batchEnrollStudents(subjectId: string, studentIds: string[]) {
    return this.request<{
      success: boolean;
      message: string;
      enrolledCount: number;
    }>(`/api/subjects/${subjectId}/enrollments/batch`, {
      method: "POST",
      body: JSON.stringify({ studentIds }),
    });
  }

  async dropStudentEnrollment(subjectId: string, studentId: string) {
    return this.request<{ success: boolean; message: string }>(
      `/api/subjects/${subjectId}/enrollments/drop`,
      {
        method: "POST",
        body: JSON.stringify({ studentId }),
      },
    );
  }

  // Students Directory & Management
  async getStudentsDirectory(
    params: {
      page?: number;
      limit?: number;
      search?: string;
      sortBy?: string;
      sortOrder?: "asc" | "desc";
      status?: string;
      major?: string;
      year?: number;
      subjectId?: string;
    } = {},
  ) {
    const query = new URLSearchParams();
    if (params.page) query.append("page", String(params.page));
    if (params.limit) query.append("limit", String(params.limit));
    if (params.search) query.append("search", params.search);
    if (params.sortBy) query.append("sortBy", params.sortBy);
    if (params.sortOrder) query.append("sortOrder", params.sortOrder);
    if (params.status) query.append("status", params.status);
    if (params.major) query.append("major", params.major);
    if (params.year) query.append("year", String(params.year));
    if (params.subjectId) query.append("subjectId", params.subjectId);
    const qs = query.toString() ? `?${query.toString()}` : "";

    return this.request<{
      success: boolean;
      totalStudents: number;
      totalSessions: number;
      page: number;
      limit: number;
      totalPages: number;
      students: Array<{
        id: string;
        name: string;
        nameEnglish?: string;
        nameKhmer?: string;
        studentId: string;
        joinedDate?: string | null;
        email: string;
        phone: string;
        gender?: string;
        major: string;
        year: number;
        accountStatus?: string;
        department?: string;
        classGroup?: string;
        isActive?: boolean;
        totalSessions: number;
        presentCount: number;
        permissionCount: number;
        excusedCount: number;
        absentCount: number;
        attendanceRate: number;
        isLowAttendance: boolean;
        createdAt?: string;
      }>;
    }>(`/api/students${qs}`);
  }

  async getStudentById(id: string) {
    return this.request<{
      success: boolean;
      student: {
        id: string;
        name: string;
        nameEnglish?: string;
        nameKhmer?: string;
        studentId: string;
        joinedDate?: string | null;
        email: string;
        phone: string;
        gender?: string;
        major: string;
        year: number;
        isActive?: boolean;
        createdAt?: string;
      };
      stats: {
        totalRecords: number;
        presentCount: number;
        permissionCount: number;
        excusedCount: number;
        absentCount: number;
        attendanceRate: number;
      };
      enrolledSubjects: Array<{
        subjectId: string;
        subjectCode: string;
        subjectName: string;
        room: string;
        lecturer: string;
        totalHeldSessions: number;
        presentCount: number;
        attendanceRate: number;
      }>;
    }>(`/api/students/${id}`);
  }

  async updateStudent(
    id: string,
    data: {
      nameEnglish?: string;
      nameKhmer?: string;
      email?: string;
      phone?: string;
      studentId?: string;
      gender?: string;
      dateOfBirth?: string;
      joinedDate?: string | null;
      major?: string;
      department?: string;
      classGroup?: string;
      year?: number;
      accountStatus?: string;
      isActive?: boolean;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      student: any;
    }>(`/api/students/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async toggleStudentStatus(id: string) {
    return this.request<{
      success: boolean;
      message: string;
      isActive: boolean;
      accountStatus?: string;
    }>(`/api/students/${id}/status`, {
      method: "PATCH",
    });
  }

  async toggleStudentSubMonitor(id: string, isSubMonitor?: boolean) {
    return this.request<{
      success: boolean;
      message: string;
      isSubMonitor: boolean;
    }>(`/api/students/${id}/sub-monitor`, {
      method: "PATCH",
      body: JSON.stringify(
        typeof isSubMonitor === "boolean" ? { isSubMonitor } : {},
      ),
    });
  }

  async createStudent(data: {
    studentId: string;
    nameEnglish: string;
    nameKhmer?: string;
    gender?: string;
    dateOfBirth?: string;
    joinedDate?: string | null;
    email?: string;
    phone?: string;
    department?: string;
    major?: string;
    year?: number;
    classGroup?: string;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      student: any;
      activationLink?: string;
    }>("/api/students", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async deleteStudent(id: string) {
    return this.request<{
      success: boolean;
      message: string;
    }>(`/api/students/${id}`, {
      method: "DELETE",
    });
  }

  async resetStudentTemporaryPassword(studentId: string) {
    return this.request<{
      success: boolean;
      message: string;
      temporaryPassword: string;
      student: {
        id: string;
        studentId: string;
        nameEnglish: string;
        nameKhmer: string;
      };
    }>(`/api/students/${studentId}/reset-temporary-password`, {
      method: "POST",
    });
  }

  async resendStudentInvitation(id: string) {
    return this.request<{
      success: boolean;
      message: string;
      deliveryStatus: string;
      activationLink?: string;
    }>(`/api/students/${id}/resend-invitation`, {
      method: "POST",
    });
  }

  async importStudents(students: Array<Record<string, any>>) {
    return this.request<{
      success: boolean;
      message: string;
      totalProcessed: number;
      successCount: number;
      failedCount: number;
      imported: any[];
      failed: Array<{
        rowNum: number;
        studentId: string;
        nameEnglish: string;
        email: string;
        error: string;
      }>;
    }>("/api/students/import", {
      method: "POST",
      body: JSON.stringify({ students }),
    });
  }

  // Student Self-Service Account Activation
  async verifyActivationCredentials(data: {
    studentId: string;
    dateOfBirth: string;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      activationToken: string;
      expiresInSeconds: number;
      student: {
        id: string;
        studentId: string;
        nameEnglish: string;
        nameKhmer: string;
        major: string;
        year: number;
        department?: string;
        classGroup?: string;
      };
    }>("/api/auth/activation/verify", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async createActivationPassword(data: {
    activationToken: string;
    password: string;
    confirmPassword: string;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      token: string;
      user: any;
    }>("/api/auth/activation/create-password", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async completeMandatoryPasswordChange(data: {
    currentPassword: string;
    newPassword: string;
    confirmPassword: string;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      token: string;
      user: any;
    }>("/api/auth/complete-password-change", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async verifyInvitation(token: string) {
    return this.request<{
      success: boolean;
      student: {
        id: string;
        studentId: string;
        email: string;
        nameEnglish: string;
        nameKhmer: string;
        major: string;
        year: number;
        department?: string;
        classGroup?: string;
      };
    }>(`/api/auth/invitation/verify?token=${encodeURIComponent(token)}`);
  }

  async activateAccount(data: {
    token: string;
    password: string;
    confirmPassword?: string;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      token: string;
      user: any;
    }>("/api/auth/invitation/activate", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // Attendance Overview
  async getOverview() {
    return this.request<{
      success: boolean;
      kpis: {
        totalStudents: number;
        totalSessions: number;
        avgAttendance: number;
        lowAttendanceCount: number;
        statusCounts: {
          present: number;
          permission: number;
          excused: number;
          absent: number;
        };
      };
      lowAttendanceStudents: Array<{
        id: string;
        name: string;
        studentId: string;
        email: string;
        phone: string;
        total: number;
        present: number;
        absent: number;
        rate: number;
      }>;
      subjectBreakdown: Array<{
        code: string;
        name: string;
        sessionCount: number;
        attendanceRate: number;
      }>;
      recentSessions: Array<{
        id: string;
        topic: string;
        subjectCode: string;
        subjectName: string;
        date: string;
        status: string;
        presentCount: number;
        totalCount: number;
      }>;
      pendingLeaveRequestsCount?: number;
      activeAnnouncementsCount?: number;
    }>("/api/attendance/overview");
  }

  // Student Attendance
  async getMyAttendance() {
    return this.request<{
      success: boolean;
      stats: {
        total: number;
        present: number;
        permission: number;
        excused: number;
        absent: number;
        attendanceRate: number;
        isLowAttendance: boolean;
      };
      subjectStats: Array<{
        subjectId: string;
        code: string;
        name: string;
        totalSessions: number;
        present: number;
        rate: number;
      }>;
      history: Array<{
        id: string;
        sessionId: string;
        status: "PRESENT" | "PERMISSION" | "EXCUSED" | "ABSENT";
        displayCode: "Pr" | "P" | "E" | "A";
        checkInTime?: string;
        method: string;
        receiptCode?: string;
        notes?: string;
        sessionDate: string;
        startTime: string;
        endTime: string;
        topic: string;
        subjectCode: string;
        subjectName: string;
        lecturer?: string;
        room: string;
      }>;
    }>("/api/attendance/my");
  }

  // Permission & Excuse Requests
  async getLeaveRequests(params?: {
    status?: string;
    requestType?: string;
    subjectId?: string;
    search?: string;
  }) {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          qs.append(key, String(val));
        }
      });
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<{
      success: boolean;
      requests: LeaveRequestItem[];
      summary: LeaveRequestSummary;
    }>(`/api/attendance/requests${query}`);
  }

  async createLeaveRequest(data: {
    subjectId: string;
    sessionId?: string | null;
    requestType: "PERMISSION" | "EXCUSED";
    targetDate: string;
    reason: string;
    attachmentUrl?: string | null;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      request: LeaveRequestItem;
    }>("/api/attendance/requests", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async reviewLeaveRequest(
    id: string,
    data: { decision: "APPROVED" | "REJECTED"; reviewNote?: string },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      request: LeaveRequestItem;
    }>(`/api/attendance/requests/${id}/review`, {
      method: "PATCH",
      body: JSON.stringify(data),
    });
  }

  async deleteLeaveRequest(id: string) {
    return this.request<{
      success: boolean;
      message: string;
    }>(`/api/attendance/requests/${id}`, {
      method: "DELETE",
    });
  }

  // Class Announcements & Room-Change Notices
  async getAnnouncements(params?: {
    category?: string;
    subjectId?: string;
    search?: string;
    activeOnly?: boolean;
  }) {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          qs.append(key, String(val));
        }
      });
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<{
      success: boolean;
      announcements: AnnouncementItem[];
      summary: AnnouncementSummary;
      todayDate?: string;
    }>(`/api/announcements${query}`);
  }

  async createAnnouncement(data: {
    title: string;
    message: string;
    category: AnnouncementCategory;
    subjectId?: string | null;
    effectiveDate?: string | null;
    previousRoom?: string | null;
    newRoom?: string | null;
    isPinned?: boolean;
    applyRoomUpdate?: boolean;
    sendToTelegram?: boolean;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      announcement: AnnouncementItem;
      telegramSent?: boolean;
    }>("/api/announcements", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateAnnouncement(
    id: string,
    data: {
      title?: string;
      message?: string;
      category?: AnnouncementCategory;
      subjectId?: string | null;
      effectiveDate?: string | null;
      previousRoom?: string | null;
      newRoom?: string | null;
      isPinned?: boolean;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      announcement: AnnouncementItem;
    }>(`/api/announcements/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async togglePinAnnouncement(id: string) {
    return this.request<{
      success: boolean;
      message: string;
      announcement: AnnouncementItem;
    }>(`/api/announcements/${id}/pin`, {
      method: "PATCH",
    });
  }

  async deleteAnnouncement(id: string) {
    return this.request<{
      success: boolean;
      message: string;
    }>(`/api/announcements/${id}`, {
      method: "DELETE",
    });
  }

  // University Holidays & Exam Weeks Calendar
  async getHolidays(params?: {
    semesterId?: string;
    upcomingOnly?: boolean;
    type?: HolidayType;
  }) {
    const qs = new URLSearchParams();
    if (params?.semesterId) qs.append("semesterId", params.semesterId);
    if (params?.upcomingOnly) qs.append("upcomingOnly", "true");
    if (params?.type) qs.append("type", params.type);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<{
      success: boolean;
      todayDate: string;
      todayHoliday: HolidayItem | null;
      holidays: HolidayItem[];
    }>(`/api/holidays${query}`);
  }

  async createHoliday(data: {
    title: string;
    type: HolidayType;
    startDate: string;
    endDate?: string;
    description?: string;
    semesterId?: string | null;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      holiday: HolidayItem;
    }>("/api/holidays", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  async updateHoliday(
    id: string,
    data: {
      title?: string;
      type?: HolidayType;
      startDate?: string;
      endDate?: string;
      description?: string;
      semesterId?: string | null;
    },
  ) {
    return this.request<{
      success: boolean;
      message: string;
      holiday: HolidayItem;
    }>(`/api/holidays/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
    });
  }

  async deleteHoliday(id: string) {
    return this.request<{
      success: boolean;
      message: string;
    }>(`/api/holidays/${id}`, {
      method: "DELETE",
    });
  }

  // Attendance History (Multi-parameter filtering & Pagination)
  async getAttendanceHistory(params?: {
    page?: number;
    limit?: number;
    startDate?: string;
    endDate?: string;
    semesterId?: string;
    subjectId?: string;
    studentId?: string;
    status?: string;
    sessionStatus?: string;
    search?: string;
  }) {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          qs.append(key, String(val));
        }
      });
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";

    return this.request<{
      success: boolean;
      records: Array<{
        id: string;
        sessionId: string;
        studentId: string;
        studentCode: string;
        nameKhmer: string;
        nameEnglish: string;
        gender: string;
        studentEmail: string;
        status: string;
        displayCode: string;
        statusLabel: string;
        checkInTime?: string;
        method: string;
        notes?: string;
        sessionDate: string;
        startTime: string;
        endTime: string;
        sessionTopic: string;
        sessionStatus: string;
        subjectId: string;
        subjectCode: string;
        subjectName: string;
        room: string;
        semesterId: string;
        semesterName: string;
      }>;
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
      };
      summary: {
        total: number;
        present: number;
        permission: number;
        excused: number;
        absent: number;
        attendanceRate: number;
      };
    }>(`/api/attendance/history${query}`);
  }

  // Attendance Statistics (Backend Aggregations & Trends)
  async getAttendanceStatistics(params?: {
    semesterId?: string;
    subjectId?: string;
    studentId?: string;
  }) {
    const qs = new URLSearchParams();
    if (params?.semesterId) qs.set("semesterId", params.semesterId);
    if (params?.subjectId) qs.set("subjectId", params.subjectId);
    if (params?.studentId) qs.set("studentId", params.studentId);
    const query = qs.toString() ? `?${qs.toString()}` : "";

    return this.request<{
      success: boolean;
      metrics: {
        totalScheduledSessions: number;
        finalizedEligibleSessions: number;
        openUnfinalizedSessions: number;
        totalStudents: number;
        statusCounts: {
          present: number;
          permission: number;
          excused: number;
          absent: number;
          totalRecorded: number;
        };
        standardAttendanceRate: number;
        effectiveAttendanceRate: number;
        formulaNotes: {
          standard: string;
          effective: string;
          exclusionRule: string;
        };
      };
      subjectBreakdown: Array<{
        subjectId: string;
        code: string;
        name: string;
        room: string;
        lecturer: string;
        finalizedSessionsCount: number;
        openSessionsCount: number;
        present: number;
        permission: number;
        excused: number;
        absent: number;
        attendanceRate: number;
      }>;
      monthlySummaries: Array<{
        month: string;
        monthName: string;
        sessionCount: number;
        present: number;
        permission: number;
        excused: number;
        absent: number;
        attendanceRate: number;
      }>;
      trends: Array<{
        sessionId: string;
        date: string;
        label: string;
        present: number;
        permission: number;
        excused: number;
        absent: number;
        rate: number;
      }>;
    }>(`/api/attendance/statistics${query}`);
  }

  // Low Attendance Alerts (Configurable Threshold)
  async getLowAttendanceAlerts(params?: {
    threshold?: number;
    semesterId?: string;
  }) {
    const qs = new URLSearchParams();
    if (params?.threshold) qs.set("threshold", String(params.threshold));
    if (params?.semesterId) qs.set("semesterId", params.semesterId);
    const query = qs.toString() ? `?${qs.toString()}` : "";

    return this.request<{
      success: boolean;
      threshold: number;
      totalFlagged: number;
      alerts: Array<{
        studentId: string;
        studentCode: string;
        nameEnglish: string;
        nameKhmer: string;
        email: string;
        phone: string;
        major: string;
        totalFinalizedSessions: number;
        presentCount: number;
        permissionCount: number;
        excusedCount: number;
        absentCount: number;
        attendanceRate: number;
        threshold: number;
        alertLevel: "DISCIPLINARY" | "WARNING";
        alertTitle: string;
        guidance: string;
        subjectIssues: Array<{
          subjectId: string;
          subjectCode: string;
          subjectName: string;
          presentCount: number;
          absentCount: number;
          eligibleSessions: number;
          attendanceRate: number;
        }>;
      }>;
    }>(`/api/attendance/low-alerts${query}`);
  }

  // Audit Logs (with filter & pagination)
  async getAuditLogs(params?: {
    page?: number;
    limit?: number;
    action?: string;
    actorId?: string;
    startDate?: string;
    endDate?: string;
    search?: string;
  }) {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          qs.append(key, String(val));
        }
      });
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";

    return this.request<{
      success: boolean;
      logs: Array<{
        id: string;
        sessionId?: string;
        studentId?: string;
        studentName?: string;
        previousStatus?: string;
        newStatus?: string;
        prevDisplayCode?: string;
        newDisplayCode?: string;
        changedById?: string;
        changedByName?: string;
        reason?: string;
        timestamp: string;
        sessionDate?: string;
        subjectCode?: string;
        subjectName?: string;
        action?: string;
      }>;
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
      };
    }>(`/api/attendance/audit-logs${query}`);
  }

  // Export Matrix Data
  async getMatrixData(semesterId?: string) {
    const q = semesterId ? `?semesterId=${semesterId}` : "";
    return this.request<{
      success: boolean;
      sessionHeaders?: Array<{ id: string; label: string }>;
      matrix?: any[];
      matrixSummary?: any[];
      title?: string;
      summary?: any;
      rows?: any[];
      totalSessions?: number;
      totalStudents?: number;
    }>(`/api/export/matrix-data${q}`);
  }

  // Student Attendance Report (JSON Preview)
  async getStudentAttendanceReport(params?: {
    academicYear?: string;
    semesterId?: string;
    subjectId?: string;
    startDate?: string;
    endDate?: string;
  }): Promise<{
    success: boolean;
    title: string;
    academicYear: string;
    semester: string;
    semesterId: string;
    subjectId: string;
    subjectName: string;
    subjectCode: string;
    subject: string;
    totalEnrolledStudents: number;
    totalStudents: number;
    totalFinalizedSessions: number;
    totalSessions: number;
    overallAttendanceRate: string;
    overallAttendanceRateNum: number | null;
    generatedAt: string;
    filename: string;
    rows: Array<{
      no: number;
      nameKhmer: string;
      nameEnglish: string;
      studentId: string;
      gender: string;
      pr: number;
      p: number;
      e: number;
      a: number;
      totalEligibleSessions: number;
      attendanceRate: number | null;
      attendanceRateFormatted: string;
    }>;
    summary: {
      totalEnrolledStudents: number;
      totalStudents: number;
      totalPresent: number;
      totalPermission: number;
      totalExcused: number;
      totalAbsent: number;
      grandTotalPr: number;
      grandTotalP: number;
      grandTotalE: number;
      grandTotalA: number;
      totalEligibleAttendanceRecords: number;
      overallAttendanceRate: string;
      overallAttendanceRateNum: number | null;
    };
  }> {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          qs.append(key, String(val));
        }
      });
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<any>(`/api/reports/attendance${query}`);
  }

  // Generic authenticated file download (works across Chrome, Safari/iOS, Firefox, Edge)
  async downloadAuthenticatedFile(
    endpoint: string,
    fallbackFilename: string,
  ): Promise<void> {
    const res = await fetch(endpoint, {
      method: "GET",
      headers: this.getHeaders(),
    });

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(
        errJson.message || `Export failed with status ${res.status}`,
      );
    }

    const disposition = res.headers.get("content-disposition");
    let filename = fallbackFilename;
    if (disposition) {
      const match = disposition.match(/filename="?([^";]+)"?/i);
      if (match && match[1]) {
        filename = match[1];
      }
    }

    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => {
      window.URL.revokeObjectURL(url);
    }, 10000);
  }

  // Student Attendance Report File Download (Excel, PDF, CSV)
  async downloadStudentAttendanceReport(
    format: "excel" | "pdf" | "csv",
    params?: {
      academicYear?: string;
      semesterId?: string;
      subjectId?: string;
      startDate?: string;
      endDate?: string;
    },
  ): Promise<void> {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          qs.append(key, String(val));
        }
      });
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const endpoint = `/api/reports/attendance/export/${format}${query}`;
    const fallback = `Attendance_Report.${format === "excel" ? "xlsx" : format}`;
    return this.downloadAuthenticatedFile(endpoint, fallback);
  }

  // Full Semester Combined Attendance Report (All Subjects — JSON Preview)
  async getCombinedSemesterReport(params?: {
    academicYear?: string;
    semesterId?: string;
    startDate?: string;
    endDate?: string;
    subjectIds?: string;
  }): Promise<any> {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          qs.append(key, String(val));
        }
      });
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";
    return this.request<any>(`/api/reports/combined${query}`);
  }

  // Full Semester Combined Attendance Report Download (Landscape Excel / PDF)
  async downloadCombinedSemesterReport(
    format: "excel" | "pdf",
    params?: {
      academicYear?: string;
      semesterId?: string;
      startDate?: string;
      endDate?: string;
      subjectIds?: string;
    },
  ): Promise<void> {
    const qs = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, val]) => {
        if (val !== undefined && val !== null && val !== "") {
          qs.append(key, String(val));
        }
      });
    }
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const endpoint = `/api/reports/combined/export/${format}${query}`;
    const fallback = `Combined_Attendance_Report.${format === "excel" ? "xlsx" : "pdf"}`;
    return this.downloadAuthenticatedFile(endpoint, fallback);
  }

  // Telegram Group Alerts (Class Monitor only — Bot token remains strictly on the server)
  async getTelegramStatus() {
    return this.request<{
      success: boolean;
      configured: boolean;
      botTokenConfigured: boolean;
      chatIdConfigured: boolean;
      envEnabled: boolean;
      configurationIssue?: string | null;
      configurationHint?: string | null;
      maskedChatId: string | null;
      settings: {
        enabled: boolean;
        notifyClassStarted: boolean;
        notifyRoomChange: boolean;
        notifyLecturerLeave: boolean;
        notifyMakeUp: boolean;
        notifyAnnouncements: boolean;
        includeQrImage: boolean;
        updatedAt: string | null;
        updatedByName: string | null;
      };
    }>("/api/telegram/status");
  }

  async discoverTelegramChats() {
    return this.request<{
      success: boolean;
      message?: string;
      botUsername?: string | null;
      chats: Array<{
        id: string;
        type: string;
        title: string;
        username: string | null;
      }>;
    }>("/api/telegram/discover-chats");
  }

  async updateTelegramSettings(settings: {
    enabled?: boolean;
    notifyClassStarted?: boolean;
    notifyRoomChange?: boolean;
    notifyLecturerLeave?: boolean;
    notifyMakeUp?: boolean;
    notifyAnnouncements?: boolean;
    includeQrImage?: boolean;
  }) {
    return this.request<{
      success: boolean;
      message: string;
      configured: boolean;
      configurationIssue?: string | null;
      configurationHint?: string | null;
      maskedChatId: string | null;
      settings: {
        enabled: boolean;
        notifyClassStarted: boolean;
        notifyRoomChange: boolean;
        notifyLecturerLeave: boolean;
        notifyMakeUp: boolean;
        notifyAnnouncements: boolean;
        includeQrImage: boolean;
        updatedAt: string | null;
        updatedByName: string | null;
      };
    }>("/api/telegram/settings", {
      method: "PUT",
      body: JSON.stringify(settings),
    });
  }

  async sendTelegramTest() {
    return this.request<{
      success: boolean;
      message: string;
      messageId?: number | null;
    }>("/api/telegram/test", { method: "POST" });
  }

  async sendTelegramBroadcast(payload: { title: string; message: string }) {
    return this.request<{
      success: boolean;
      message: string;
      messageId?: number | null;
    }>("/api/telegram/broadcast", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }
}

export const api = new ApiService();
