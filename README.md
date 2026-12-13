# Student Attendance Management System (`CampusTrack`)

A production-grade, full-stack Student Attendance Management System structured with a **strictly separated frontend and backend**.

---

## 1. Project Architecture & Folder Structure

```text
student-attendance-management-system/
│
├── frontend/                               # Independent React client
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   └── common/
│   │   │       ├── Navbar.jsx              # Responsive Top Bar (Top Bar Contract)
│   │   │       └── StatusBadge.jsx         # Pr, P, E, A Attendance Badges
│   │   ├── constants/
│   │   │   ├── colors.js                   # Color palette (Deep Navy, Pro Blue, Teal, etc.)
│   │   │   └── status.js                   # Status codes, descriptions, and translations
│   │   ├── context/
│   │   │   └── AuthContext.jsx             # JWT auth state, demo login, toasts, language
│   │   ├── features/
│   │   │   ├── auth/                       # Login, Register, Forgot Password
│   │   │   ├── sessions/                   # Projector QR & Manual Correction Modals
│   │   │   └── attendance/                 # Student Scanner Modal (Camera, Upload, Code)
│   │   ├── pages/                          # Role-governed page views
│   │   ├── services/
│   │   │   └── api.js                      # Configurable REST API client (VITE_API_BASE_URL)
│   │   ├── styles/
│   │   │   └── index.css                   # Tailwind CSS theme
│   │   ├── utils/
│   │   │   └── exportPdf.js                # Formatted academic PDF register generation
│   │   ├── App.jsx                         # Main coordinator
│   │   └── main.jsx                        # React root entry
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── README.md
│
├── backend/                                # Independent Node.js + Express API
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js                       # Persistent database store & seed data
│   │   ├── constants/
│   │   │   ├── roles.js                    # CLASS_MONITOR and STUDENT roles only
│   │   │   └── status.js                   # PRESENT, PERMISSION, EXCUSED, ABSENT rules
│   │   ├── controllers/
│   │   │   ├── authController.js           # Public student registration, login, bootstrap
│   │   │   ├── academicController.js       # Semesters, subjects, and student directory
│   │   │   ├── sessionController.js        # Dynamic QR codes, check-ins, finalization
│   │   │   ├── attendanceController.js     # Student stats, monitor overview, audit logs
│   │   │   └── exportController.js         # Excel (.xlsx) and CSV generation
│   │   ├── middleware/
│   │   │   └── auth.js                     # requireAuth and requireMonitor guards
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── academicRoutes.js
│   │   │   ├── sessionRoutes.js
│   │   │   ├── attendanceRoutes.js
│   │   │   └── exportRoutes.js
│   │   ├── scripts/
│   │   │   └── bootstrap-monitor.js        # One-time CLI script to create Class Monitor
│   │   ├── app.js                          # Express application configuration
│   │   └── server.js                       # Express standalone listener (port 5000)
│   ├── .env.example
│   ├── .gitignore
│   ├── package.json
│   └── README.md
│
├── .gitignore
└── README.md
```

---

## 2. Separate Installation & Execution

### Running the Backend Independently

```bash
cd backend
npm install
npm run dev
```
* The backend server runs on `http://localhost:5000`.
* API endpoints are reachable at `http://localhost:5000/api`.

### Running the Frontend Independently

```bash
cd frontend
npm install
npm run dev
```
* The frontend development server runs on `http://localhost:5173`.
* Communicates with the backend using the environment variable:
  ```env
  VITE_API_BASE_URL=http://localhost:5000/api
  ```

### Running Unified in Current Workspace
```bash
npm run dev
```
Starts the full-stack server serving the backend API alongside the client on `http://localhost:3000`.

---

## 3. Environment Variables

### Backend (`backend/.env`)
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_strong_jwt_secret
BOOTSTRAP_SECRET=MONITOR_BOOTSTRAP_INIT_KEY_2026
FRONTEND_URL=http://localhost:5173
```

### Frontend (`frontend/.env`)
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## 4. Roles & Security Enforcement

There are **exactly two roles**:
1. **`CLASS_MONITOR`**: Full administrative oversight (subjects, semesters, attendance sessions, live QR projector, audit logs, and reports).
2. **`STUDENT`**: Personal portal (camera QR scanning, check-in receipts, individual history, exam eligibility tracking).

### Mandatory Security Rules
- **Public Student Registration**: `POST /api/auth/register` strictly sets `role: 'STUDENT'` on the backend. Client-supplied roles are completely ignored.
- **One-Time Monitor Bootstrap**: The Class Monitor account is created via the one-time script (`node src/scripts/bootstrap-monitor.js`) or endpoint with `BOOTSTRAP_SECRET`. Once initialized, repeated initialization is permanently locked.
- **No Self-Marking**: Students can only mark `Present` (`Pr`) via valid QR check-in. Only the Class Monitor can record `Permission` (`P`), `Excused` (`E`), or `Absent` (`A`).
- **Audit Logs**: All manual status changes require a reason and are logged with the monitor's identity.

---

## 5. Attendance Statuses

| Display Code | Internal Key | Meaning |
| :---: | :---: | :--- |
| **`Pr`** | `PRESENT` | Verified attendance via QR scan or monitor verification. |
| **`P`** | `PERMISSION` | Authorized prior leave. Protected on session finalization. |
| **`E`** | `EXCUSED` | Documented medical or academic waiver. Protected on finalization. |
| **`A`** | `ABSENT` | Unexcused non-attendance. Automatically assigned to unmarked students upon finalization. |

---

## 6. Pre-configured Demo Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| **Class Monitor** | `monitor@university.edu` | `Monitor123!` |
| **Student** | `dara.student@university.edu` | `Student123!` |

*(One-click demo buttons are available on the login screen for instant testing).*
