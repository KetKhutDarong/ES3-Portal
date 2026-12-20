# Student Attendance Management System — Backend API Foundation

Express.js backend connected to MongoDB via Mongoose, providing data models, role-based authorization, rate limiting, request validation, and cryptographic QR token security.

---

## 1. Folder Structure

```text
backend/
├── src/
│   ├── config/
│   │   ├── database.js          # Mongoose connection with lifecycle events & reconnects
│   │   ├── env.js               # Environment variable validation & defaults
│   │   └── db.js                # In-memory and file-backed persistence fallback store
│   ├── constants/
│   │   ├── roles.js             # CLASS_MONITOR and STUDENT
│   │   └── status.js            # PRESENT (Pr), PERMISSION (P), EXCUSED (E), ABSENT (A)
│   ├── controllers/
│   │   ├── authController.js    # Register, login, OTP recovery, monitor bootstrap
│   │   ├── sessionController.js # QR generation, student check-in, manual correction
│   │   ├── academicController.js# Semesters, subjects, student directory
│   │   ├── attendanceController.js # Student stats, audit logs, overview
│   │   └── exportController.js  # Excel, CSV, and matrix exports
│   ├── middleware/
│   │   ├── auth.js              # requireAuth and requireMonitor guards
│   │   ├── errorHandler.js      # Centralized error handler without stack leaks
│   │   ├── notFound.js          # Standard 404 handler
│   │   └── rateLimiter.js       # General & auth-specific rate limiters
│   ├── models/
│   │   ├── User.js              # User schema (email, phone, studentId, passwordHash, role)
│   │   ├── Subject.js           # Subject schema with unique class code
│   │   ├── Semester.js          # Semester schema with date range validation
│   │   ├── Enrollment.js        # Student-semester enrollment with compound unique index
│   │   ├── SubjectEnrollment.js # Student-subject-semester compound unique index
│   │   ├── AttendanceSession.js # Session schema (SCHEDULED, OPEN, CLOSED, FINALIZED)
│   │   ├── AttendanceRecord.js  # Unique compound index on (sessionId, studentId)
│   │   ├── AuditLog.js          # Immutable audit log with secret redaction hook
│   │   ├── PasswordResetOTP.js  # 6-digit OTP schema with MongoDB TTL expiration index
│   │   └── index.js             # Model barrel export
│   ├── routes/
│   │   ├── healthRoutes.js      # /api/health diagnostic probe
│   │   ├── authRoutes.js        # /api/auth/*
│   │   ├── academicRoutes.js    # /api/semesters, /api/subjects, /api/students
│   │   ├── sessionRoutes.js     # /api/sessions/*
│   │   ├── attendanceRoutes.js  # /api/attendance/*
│   │   └── exportRoutes.js      # /api/export/*
│   ├── utils/
│   │   ├── apiResponse.js       # Standardized response envelopes ({ success, message, data })
│   │   ├── hash.js              # Bcryptjs, SHA-256 QR token & OTP hashing
│   │   └── logger.js            # Request logging with password and secret sanitization
│   ├── validators/
│   │   ├── authValidators.js    # Registration, login, and OTP input validation
│   │   └── sessionValidators.js # Session creation and status override validation
│   ├── jobs/
│   │   └── qrExpiryJob.js       # Background QR expiration cleanup job
│   ├── app.js                  # Express app setup with Helmet, CORS, and Middlewares
│   └── server.js               # Standalone server with graceful shutdown (SIGINT/SIGTERM)
├── scripts/
│   └── bootstrap-monitor.js    # One-time CLI script to initialize first Class Monitor
├── tests/
│   ├── health.test.js          # Health endpoint & 404 route tests
│   ├── models.test.js          # Schema validation, compound index & JSON protection tests
│   └── auth.test.js            # Security rules (public register role enforcement, login)
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## 2. Environment Variables (.env)

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | HTTP Server port | `5000` |
| `NODE_ENV` | Environment mode (`development` / `production`) | `development` |
| `MONGODB_URI` | MongoDB Atlas or local connection string | `mongodb://127.0.0.1:27017/student_attendance_db` |
| `JWT_SECRET` | Secret key for JWT signing | Strong random string |
| `JWT_EXPIRES_IN` | JWT validity duration | `7d` |
| `FRONTEND_URL` | Allowed CORS frontend origin | `http://localhost:5173` |
| `GMAIL_USER` | Gmail address for OTP delivery | Empty (optional) |
| `GMAIL_APP_PASSWORD` | App password for Gmail SMTP | Empty (optional) |
| `OTP_EXPIRY_MINUTES` | Password reset OTP window | `15` |
| `QR_TOKEN_SECRET` | Salt for QR token generation | Strong secret |
| `INITIAL_MONITOR_SECRET`| Master key for first Class Monitor bootstrap | `MONITOR_BOOTSTRAP_INIT_KEY_2026` |

---

## 3. Running the Server & Tests

### Start the Server (Standalone)
```bash
cd backend
npm install
npm run dev
```

### Run Automated Tests
```bash
cd backend
npm test
```
Executes Node.js native test runner verifying:
* **PATH 01 Database & Health**: Schema validations, compound unique indexes, status code mapping (`Pr`, `P`, `E`, `A`), date range validations, operational diagnostic probes.
* **PATH 02 Authentication & Gmail OTP**:
  - Strict server-side role enforcement (public registration ignores client tampering and enforces `STUDENT`).
  - Required 8 fields validation with live password strength checklist and confirm-password mismatch checks.
  - Duplicate email, phone, and student ID rejection with HTTP 409.
  - Multi-identifier authentication: login by either normalized university email or E.164 phone number.
  - Safe anti-enumeration on login: identical error response for missing account and invalid password.
  - 4-step password recovery via 6-digit OTP stored as SHA-256 hash with 5-minute TTL.
  - Anti-enumeration on forgot-password: same success message regardless of email existence.
  - Rate-limit cooldown enforcement for OTP generation requests.
  - Session revocation: `tokenVersion` incremented on password reset immediately revoking previous active JWT sessions.

### One-Time Class Monitor Bootstrap (CLI)
```bash
node src/scripts/bootstrap-monitor.js "Sokha Chan" "monitor@university.edu" "StrongPass123!" "CM-2026-01"
```

---

## 4. Database Models & Schema Guarantees

1. **`User`**: Normalized lowercase email, optional phone, English & Khmer names, `studentId`, `role` (`CLASS_MONITOR` vs `STUDENT`). `passwordHash` is configured with `select: false` and explicitly stripped on JSON serialization.
2. **`AttendanceRecord`**: Unique compound index on `{ sessionId: 1, studentId: 1 }` preventing duplicate attendance records at the database level even under concurrent requests.
3. **`Enrollment`**: Unique compound index on `{ studentId: 1, semesterId: 1 }`.
4. **`SubjectEnrollment`**: Unique compound index on `{ studentId: 1, subjectId: 1, semesterId: 1 }`.
5. **`AttendanceSession`**: Stores `qrTokenHash` (SHA-256 hash) instead of plaintext QR secrets.
6. **`AuditLog`**: Tracks all manual corrections and status overrides. Strips passwords, tokens, and secrets automatically before storing.
7. **`PasswordResetOTP`**: TTL index for automated MongoDB document expiration.
