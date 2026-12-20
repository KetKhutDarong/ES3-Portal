# Student Attendance Management System — Frontend Client

Independent React + Vite Single Page Application for students and class monitors.

---

## 1. Installation & Running

```bash
cd frontend
npm install
npm run dev
```

The frontend runs by default on `http://localhost:5173`.

---

## 2. Configuration (.env)

Configure the backend REST API endpoint:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## 3. Architecture & Features

- **Component Layer**: Modular UI components organized by features (`auth`, `dashboard`, `sessions`, `attendance`, `reports`).
- **Context & State**: `AuthContext` managing authentication tokens, role checks, bilingual language switches, and toast alerts.
- **Dynamic QR Code Scanner**:
  - Live device camera scanner (`html5-qrcode`)
  - QR image file drag-and-drop decoder
  - Direct active session code selector
- **Multi-Format Exports**:
  - Excel (.xlsx) downloading
  - Styled academic PDF register with signatures (`jspdf` & `jspdf-autotable`)
  - RFC 4180 CSV export
- **Exam Eligibility Monitoring**: Automatic detection and visual alerts for students with attendance rates below 80%.
