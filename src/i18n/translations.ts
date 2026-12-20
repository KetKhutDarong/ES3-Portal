export type Language = 'en' | 'km';

export interface TranslationDictionary {
  appName: string;
  subtitle: string;
  classMonitor: string;
  student: string;
  login: string;
  register: string;
  logout: string;
  dashboard: string;
  sessions: string;
  students: string;
  academic: string;
  reports: string;
  auditLogs: string;
  history: string;
  profile: string;
  scanQr: string;
  activeSession: string;
  createSession: string;
  finalizeSession: string;
  present: string;
  permission: string;
  excused: string;
  absent: string;
  presentDesc: string;
  permissionDesc: string;
  excusedDesc: string;
  absentDesc: string;
  attendanceRate: string;
  totalStudents: string;
  totalSessions: string;
  lowAttendanceAlert: string;
  lowAttendanceWarningMsg: string;
  exportExcel: string;
  exportPdf: string;
  exportCsv: string;
  refreshQr: string;
  qrExpiresIn: string;
  projectorMode: string;
  manualCorrection: string;
  reason: string;
  saveChanges: string;
  cancel: string;
  emailOrPhone: string;
  password: string;
  forgotPassword: string;
  studentId: string;
  fullName: string;
  phoneNumber: string;
  major: string;
  year: string;
  selectStatus: string;
}

export const translations: Record<Language, TranslationDictionary> = {
  en: {
    appName: 'ES3 Portal',
    subtitle: 'University Student Attendance Management System',
    classMonitor: 'Class Monitor',
    student: 'Student',
    login: 'Sign In',
    register: 'Create Account',
    logout: 'Sign Out',
    dashboard: 'Dashboard',
    sessions: 'Sessions',
    students: 'Students Directory',
    academic: 'Subjects & Terms',
    reports: 'Reports & Analytics',
    auditLogs: 'Audit Logs',
    history: 'Attendance History',
    profile: 'My Profile',
    scanQr: 'Scan QR Attendance',
    activeSession: 'Active Lecture Session',
    createSession: 'New Attendance Session',
    finalizeSession: 'Finalize & Close Session',
    present: 'Present (Pr)',
    permission: 'Permission (P)',
    excused: 'Excused (E)',
    absent: 'Absent (A)',
    presentDesc: 'Verified attendance via QR scan or monitor',
    permissionDesc: 'Official prior permission notice',
    excusedDesc: 'Documented medical or academic excuse',
    absentDesc: 'Unexcused absence without notice',
    attendanceRate: 'Attendance Rate',
    totalStudents: 'Total Enrolled Students',
    totalSessions: 'Conducted Sessions',
    lowAttendanceAlert: 'Low Attendance Alert (< 80%)',
    lowAttendanceWarningMsg: 'Attendance is below the university 80% threshold required for examination eligibility.',
    exportExcel: 'Download Excel (.xlsx)',
    exportPdf: 'Generate PDF Report',
    exportCsv: 'Export CSV',
    refreshQr: 'Refresh QR Token',
    qrExpiresIn: 'QR Token Expires In',
    projectorMode: 'Projector Fullscreen QR',
    manualCorrection: 'Manual Status Correction',
    reason: 'Correction Reason / Note',
    saveChanges: 'Save Correction',
    cancel: 'Cancel',
    emailOrPhone: 'Email or Phone Number',
    password: 'Password',
    forgotPassword: 'Forgot Password?',
    studentId: 'Student ID',
    fullName: 'Full Name',
    phoneNumber: 'Phone Number',
    major: 'Academic Major',
    year: 'Academic Year',
    selectStatus: 'Select Status',
  },
  km: {
    appName: 'ES3 Portal',
    subtitle: 'ប្រព័ន្ធគ្រប់គ្រងវត្តមាននិស្សិតសាកលវិទ្យាល័យ',
    classMonitor: 'ប្រធានថ្នាក់',
    student: 'និស្សិត',
    login: 'ចូលប្រព័ន្ធ',
    register: 'ចុះឈ្មោះគណនីថ្មី',
    logout: 'ចាកចេញ',
    dashboard: 'ផ្ទាំងគ្រប់គ្រង',
    sessions: 'វេនសិក្សា',
    students: 'បញ្ជីឈ្មោះនិស្សិត',
    academic: 'មុខវិជ្ជា និងឆមាស',
    reports: 'របាយការណ៍ និងស្ថិតិ',
    auditLogs: 'កំណត់ត្រាកែប្រែ',
    history: 'ប្រវត្តិវត្តមាន',
    profile: 'គណនីរបស់ខ្ញុំ',
    scanQr: 'ស្កេន QR កត់វត្តមាន',
    activeSession: 'វេនសិក្សាកំពុងដំណើរការ',
    createSession: 'បង្កើតវេនវត្តមានថ្មី',
    finalizeSession: 'បញ្ចប់ និងបិទវេនវត្តមាន',
    present: 'មានវត្តមាន (Pr)',
    permission: 'សុំច្បាប់ (P)',
    excused: 'លើកលែង (E)',
    absent: 'អវត្តមាន (A)',
    presentDesc: 'បានស្កេន QR ឬបញ្ជាក់ដោយប្រធានថ្នាក់',
    permissionDesc: 'បានជូនដំណឹងសុំច្បាប់ជាមុន',
    excusedDesc: 'មានលិខិតពេទ្យ ឬមូលហេតុផ្លូវការ',
    absentDesc: 'អវត្តមានឥតច្បាប់អនុញ្ញាត',
    attendanceRate: 'អត្រាវត្តមានសរុប',
    totalStudents: 'ចំនួននិស្សិតចុះឈ្មោះ',
    totalSessions: 'ចំនួនវេនសិក្សាសរុប',
    lowAttendanceAlert: 'ការព្រមានវត្តមានទាប (< ៨០%)',
    lowAttendanceWarningMsg: 'អត្រាវត្តមានទាបជាង ៨០% ដែលអាចប្រឈមនឹងការបាត់បង់សិទ្ធិប្រឡងបញ្ចប់ឆមាស។',
    exportExcel: 'ទាញយក Excel (.xlsx)',
    exportPdf: 'ទាញយករបាយការណ៍ PDF',
    exportCsv: 'ទាញយក CSV',
    refreshQr: 'ប្តូរកូដ QR ថ្មី',
    qrExpiresIn: 'កូដ QR ផុតកំណត់ក្នុងរយៈពេល',
    projectorMode: 'បង្ហាញ QR លើ Projector',
    manualCorrection: 'កែសម្រួលវត្តមានដោយដៃ',
    reason: 'មូលហេតុនៃការកែសម្រួល',
    saveChanges: 'រក្សាទុកការកែប្រែ',
    cancel: 'បោះបង់',
    emailOrPhone: 'អ៊ីមែល ឬលេខទូរស័ព្ទ',
    password: 'ពាក្យសម្ងាត់',
    forgotPassword: 'ភ្លេចពាក្យសម្ងាត់?',
    studentId: 'អត្តលេខនិស្សិត',
    fullName: 'ឈ្មោះពេញ',
    phoneNumber: 'លេខទូរស័ព្ទ',
    major: 'ជំនាញឯកទេស',
    year: 'ឆ្នាំសិក្សា',
    selectStatus: 'ជ្រើសរើសស្ថានភាព',
  },
};
