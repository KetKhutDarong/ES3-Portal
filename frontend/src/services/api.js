const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

class ApiService {
  getHeaders() {
    const token = localStorage.getItem('sams_auth_token');
    const headers = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  async request(endpoint, options = {}) {
    const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;
    const res = await fetch(url, {
      ...options,
      headers: {
        ...this.getHeaders(),
        ...(options.headers || {}),
      },
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Request failed with HTTP status ${res.status}`);
    }
    return data;
  }

  // Auth Endpoints
  async login(identifier, password) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
  }

  async registerStudent(studentData) {
    return this.request('/auth/register', {
      method: 'POST',
      body: JSON.stringify(studentData),
    });
  }

  async getCurrentUser() {
    return this.request('/auth/me');
  }

  async requestPasswordReset(email) {
    return this.request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async verifyResetPassword(data) {
    return this.request('/auth/verify-reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // Academic Endpoints
  async getSemesters() {
    return this.request('/semesters');
  }

  async getSubjects() {
    return this.request('/subjects');
  }

  async createSubject(subjectData) {
    return this.request('/subjects', {
      method: 'POST',
      body: JSON.stringify(subjectData),
    });
  }

  async getStudentsDirectory() {
    return this.request('/students');
  }

  // Sessions Endpoints
  async getSessions() {
    return this.request('/sessions');
  }

  async getSessionDetail(id) {
    return this.request(`/sessions/${id}`);
  }

  async createSession(sessionData) {
    return this.request('/sessions', {
      method: 'POST',
      body: JSON.stringify(sessionData),
    });
  }

  async refreshSessionQr(sessionId, extendMinutes = 15) {
    return this.request(`/sessions/${sessionId}/refresh-qr`, {
      method: 'POST',
      body: JSON.stringify({ extendMinutes }),
    });
  }

  async studentCheckin(sessionId, qrSecret) {
    return this.request(`/sessions/${sessionId}/checkin`, {
      method: 'POST',
      body: JSON.stringify({ qrSecret }),
    });
  }

  async manualOverrideStatus(sessionId, overrideData) {
    return this.request(`/sessions/${sessionId}/manual-override`, {
      method: 'POST',
      body: JSON.stringify(overrideData),
    });
  }

  async finalizeSession(sessionId) {
    return this.request(`/sessions/${sessionId}/finalize`, {
      method: 'POST',
    });
  }

  // Attendance Endpoints
  async getMyAttendance() {
    return this.request('/attendance/my');
  }

  async getOverview() {
    return this.request('/attendance/overview');
  }

  async getAuditLogs() {
    return this.request('/attendance/audit-logs');
  }

  // Export Data Endpoint
  async getMatrixData(semesterId) {
    const q = semesterId ? `?semesterId=${semesterId}` : '';
    return this.request(`/export/matrix-data${q}`);
  }

  getExcelExportUrl(semesterId) {
    const q = semesterId ? `?semesterId=${semesterId}` : '';
    return `${API_BASE_URL}/export/excel${q}`;
  }

  getCsvExportUrl(semesterId) {
    const q = semesterId ? `?semesterId=${semesterId}` : '';
    return `${API_BASE_URL}/export/csv${q}`;
  }
}

export const api = new ApiService();
