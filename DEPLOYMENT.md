# Deployment and Operations Guide

This guide details local development and production deployment instructions for the **University Classroom Attendance Management System (`CampusTrack`)**, with frontend and backend operational procedures documented separately.

---

## Part 1: Local Development Setup

### 1. Prerequisites & Environment
- **Node.js**: `v20.x` or `v22.x` LTS recommended (Minimum: `v18.18+`)
- **Package Manager**: `npm` (v10+), `yarn`, or `bun`
- **Database**: Local MongoDB instance (`mongodb://127.0.0.1:27017/attendance_db`) or MongoDB Atlas Free Tier (M0)
- **Git**: Installed and configured

---

### 2. Repository Architecture

```text
student-attendance-system/
├── backend/                  # Independent Node.js Express REST API
│   ├── package.json          # Backend-specific dependencies & scripts
│   ├── .env.example          # Backend environment template
│   └── src/                  # Controllers, routes, models, middleware
├── frontend/                 # Independent Vite React Client
│   ├── package.json          # Frontend-specific dependencies & scripts
│   ├── .env.example          # Frontend environment template
│   └── src/                  # React UI components, pages, context
├── server.ts                 # Unified development server entry
├── package.json              # Unified root workspace scripts
└── DEPLOYMENT.md             # This operations guide
```

---

### 3. Backend Setup (Local Development)

#### Step 1: Install Dependencies
```bash
cd backend
npm install
```

#### Step 2: Environment Configuration
Copy the template to create `.env`:
```bash
cp .env.example .env
```

Populate the required values:
```env
# Server
PORT=5000
NODE_ENV=development

# Database (Local MongoDB or Atlas URI)
MONGODB_URI=mongodb://127.0.0.1:27017/student_attendance

# Authentication & Security
JWT_SECRET=super_secret_local_dev_jwt_key_minimum_32_characters_long
JWT_EXPIRES_IN=7d
INITIAL_MONITOR_SECRET=MONITOR_BOOTSTRAP_SECRET_2026

# Client URL (for CORS)
FRONTEND_URL=http://localhost:5173

# Optional: Email Service for Password Reset OTP
GMAIL_USER=
GMAIL_APP_PASSWORD=
```
*(Note: If Gmail SMTP is left blank in development, reset OTPs are securely displayed in server logs and returned in demo test responses).*

#### Step 3: Initial Class Monitor Bootstrap
Run the one-time bootstrap script to establish the first administrator account:
```bash
npm run bootstrap "Sokha Chan" "monitor@university.edu" "Monitor123!" "CM-2026-01"
```
Or use the pre-configured seeded monitor (`monitor@university.edu` / `Monitor123!`).

#### Step 4: Start Backend Dev Server
```bash
npm run dev
```
- API server listens on: `http://localhost:5000`
- API root: `http://localhost:5000/api`
- Health check: `http://localhost:5000/api/health`

#### Step 5: Run Backend Tests
```bash
npm test
```
Runs the Node.js test runner across all test suites (`path08_comprehensive.test.js`, `auth.test.js`, `attendance.test.js`, `exports_and_reports.test.js`, `health.test.js`, `models.test.js`).

---

### 4. Frontend Setup (Local Development)

#### Step 1: Install Dependencies
```bash
cd frontend
npm install
```

#### Step 2: Environment Configuration
Copy the template to create `.env`:
```bash
cp .env.example .env
```

Set the backend API base URL:
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

#### Step 3: Start Frontend Dev Server
```bash
npm run dev
```
- Frontend client will be accessible at `http://localhost:5173`.

---

### 5. Running the Unified Full-Stack Workspace

If working in the unified workspace root (e.g. AI Studio development environment):
```bash
# Install root dependencies
npm install

# Start full-stack dev server (Express backend + Vite client on port 3000)
npm run dev

# Run comprehensive end-to-end integration scenario
node scripts/e2e-scenario-runner.js

# Lint TypeScript code
npm run lint

# Build production assets
npm run build
```

---

## Part 2: Production Deployment

In production, deploy the Frontend and Backend as independent, decoupled services (e.g. Backend on Cloud Run / Render / AWS ECS; Frontend on Cloudflare Pages / Vercel / Netlify / Firebase Hosting; Database on MongoDB Atlas).

---

### 1. MongoDB Atlas Configuration

1. **Create Cluster**:
   - Provision a MongoDB Atlas cluster (M0 free tier or M10+ dedicated cluster for production).
   - Recommended region: Select a region closest to your backend hosting (e.g., `asia-southeast1` or `us-central1`).
2. **Database User**:
   - In Atlas **Database Access**, create a dedicated user with `readWriteAnyDatabase` privileges.
   - Use a high-entropy password (do not use unescaped special characters that break URI strings).
3. **Network Access / IP Whitelist**:
   - In Atlas **Network Access**, add the static IP addresses of your backend hosts, or `0.0.0.0/0` with strong password authentication if running on dynamic serverless platforms (Google Cloud Run, AWS Lambda, Render).
4. **Connection String Format**:
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/student_attendance?retryWrites=true&w=majority
   ```

---

### 2. Backend Production Deployment

#### Suitable Platforms:
- Google Cloud Run (Containerized or direct Node)
- Render Web Service
- AWS ECS / App Runner
- DigitalOcean App Platform

#### Build & Start Commands:
```bash
# Install production dependencies only
npm ci --only=production

# Start command
npm run start
```
*(Executes `node src/server.js`)*

#### Production Environment Variables (Backend):
Configure these in your cloud provider's Secret Manager or environment settings:

| Variable | Recommended Value / Description | Sensitive? |
| :--- | :--- | :---: |
| `NODE_ENV` | `production` | No |
| `PORT` | `8080` (or assigned by cloud host) | No |
| `MONGODB_URI` | `mongodb+srv://user:pass@cluster.mongodb.net/attendance_db` | **YES** |
| `JWT_SECRET` | 64+ char random hexadecimal string (`openssl rand -hex 32`) | **YES** |
| `JWT_EXPIRES_IN` | `7d` (or `24h` for higher security) | No |
| `INITIAL_MONITOR_SECRET` | High-entropy secret for initial setup | **YES** |
| `FRONTEND_URL` | Production frontend domain (e.g., `https://attendance.university.edu`) | No |
| `GMAIL_USER` | University notification Gmail address | No |
| `GMAIL_APP_PASSWORD` | 16-character Google App Password (not your Gmail login password) | **YES** |

#### Initial Production Class Monitor Setup:
Before opening access to students, bootstrap the administrator account:
```bash
# Option A: One-time CLI invocation in backend production container
node src/scripts/bootstrap-monitor.js "Sokha Chan" "monitor@university.edu" "SuperStrongPassword123!" "CM-2026-01"

# Option B: Authenticated POST request with INITIAL_MONITOR_SECRET
curl -X POST https://api.attendance.university.edu/api/auth/bootstrap-monitor \
  -H "Content-Type: application/json" \
  -d '{
    "secret": "YOUR_INITIAL_MONITOR_SECRET",
    "name": "Class Monitor Admin",
    "email": "monitor@university.edu",
    "password": "SuperStrongPassword123!",
    "studentId": "CM-2026-01"
  }'
```
Once created, subsequent bootstrap calls are permanently blocked with `403 Forbidden`.

---

### 3. Frontend Production Deployment

#### Suitable Platforms:
- Cloudflare Pages
- Vercel / Netlify
- AWS S3 + CloudFront
- Firebase Hosting

#### Build Commands:
```bash
cd frontend
npm ci
npm run build
```
- Output directory: `dist/`

#### Production Environment Variables (Frontend):
```env
VITE_API_BASE_URL=https://api.attendance.university.edu/api
```

#### SPA Routing Fallback:
Because this is a Single Page Application (React Router/State), configure URL rewrites in your hosting provider to route all paths to `index.html`:
- **Cloudflare Pages / Netlify**: Add `_redirects`:
  ```text
  /*    /index.html   200
  ```
- **Vercel**: Add `vercel.json`:
  ```json
  {
    "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
  }
  ```
- **Nginx**:
  ```nginx
  location / {
    try_files $uri $uri/ /index.html;
  }
  ```

---

### 4. Gmail SMTP Setup for Password Reset OTP

To deliver 6-digit verification codes to university students:
1. Log in to your organization's Google Account: [https://myaccount.google.com/](https://myaccount.google.com/)
2. Navigate to **Security** -> Enable **2-Step Verification**.
3. Search for or visit **App Passwords**: [https://myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
4. Create a new app password named `AttendanceSystem`.
5. Copy the generated 16-character string.
6. Set in backend production environment:
   ```env
   GMAIL_USER=notifications@university.edu
   GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
   ```

---

### 5. CORS & Security Architecture

1. **CORS Allowlist**:
   The backend restricts cross-origin calls in `backend/src/app.js`:
   ```javascript
   cors({
     origin: [process.env.FRONTEND_URL],
     credentials: true,
     methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
     allowedHeaders: ['Content-Type', 'Authorization'],
   })
   ```
2. **HTTPS Strict Enforcement**:
   - All production endpoints MUST run over HTTPS (TLS 1.3).
   - Camera access for QR scanning (`navigator.mediaDevices.getUserMedia`) is strictly blocked by browsers on insecure `http://` contexts (except `localhost`).
3. **Token Handling**:
   - Client stores JWT in browser `localStorage` or memory state.
   - Sent via standard `Authorization: Bearer <token>` headers.
   - Role tampering is prevented via cryptographically signed JWT payloads checked against the server database on every protected request.
4. **Formula Injection Sanitization**:
   - CSV and Excel exports sanitize cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` by prefixing a single quote `'` to neutralize formula injection in Microsoft Excel and LibreOffice.

---

### 6. Database Backups & Maintenance

1. **MongoDB Atlas Automated Backups**:
   - Enable **Continuous Cloud Backups** in Atlas (Point-In-Time recovery).
   - Set retention to 7–30 days depending on university policy.
2. **Manual Snapshot CLI**:
   ```bash
   mongodump --uri="mongodb+srv://user:pass@cluster.mongodb.net/student_attendance" --out=/backups/$(date +%Y-%m-%d)
   ```
3. **Restore**:
   ```bash
   mongorestore --uri="mongodb+srv://user:pass@cluster.mongodb.net/student_attendance" /backups/2026-10-29/student_attendance
   ```

---

### 7. Logging & Error Monitoring

- **Structured Request Logging**: Requests are logged with UTC timestamps, HTTP method, sanitized path, status code, and latency.
- **Sensitive Data Masking**: Passwords, OTPs, tokens, and QR secrets are automatically redacted from logs before emission (`[REDACTED]`).
- **Health & Readiness Probes**:
  - Endpoint: `GET /api/health`
  - Returns database driver state, memory RSS, and uptime.
  - Configure your cloud container orchestrator (Kubernetes / Cloud Run) to ping `/api/health` for liveness and readiness probes.

---

### 8. Security Commitment
- **Never commit `.env` files** or secrets to version control.
- Ensure `.gitignore` includes:
  ```text
  .env
  .env.*
  !.env.example
  node_modules/
  dist/
  backups/
  ```
