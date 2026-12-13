export const ATTENDANCE_STATUS = {
  PRESENT: 'PRESENT',
  PERMISSION: 'PERMISSION',
  EXCUSED: 'EXCUSED',
  ABSENT: 'ABSENT',
};

export const STATUS_CODE_MAP = {
  PRESENT: 'Pr',
  PERMISSION: 'P',
  EXCUSED: 'E',
  ABSENT: 'A',
};

export const CODE_TO_STATUS_MAP = {
  Pr: 'PRESENT',
  P: 'PERMISSION',
  E: 'EXCUSED',
  A: 'ABSENT',
};

export const STATUS_DETAILS = {
  Pr: {
    code: 'Pr',
    label: 'Present',
    khmer: 'មានវត្តមាន',
    description: 'Verified via lecture QR check-in or monitor verification',
    colorClass: 'bg-emerald-50 text-[#16845B] border-emerald-200',
  },
  P: {
    code: 'P',
    label: 'Permission',
    khmer: 'សុំច្បាប់',
    description: 'Authorized prior leave notice approved by class monitor',
    colorClass: 'bg-sky-50 text-[#356A9A] border-sky-200',
  },
  E: {
    code: 'E',
    label: 'Excused',
    khmer: 'លើកលែង',
    description: 'Official medical or academic dispensation submitted',
    colorClass: 'bg-amber-50 text-[#B7791F] border-amber-200',
  },
  A: {
    code: 'A',
    label: 'Absent',
    khmer: 'អវត្តមាន',
    description: 'Unexcused non-attendance',
    colorClass: 'bg-rose-50 text-[#C24141] border-rose-200',
  },
};
