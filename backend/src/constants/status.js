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

export const STATUS_DESCRIPTIONS = {
  Pr: 'Present (QR scan verified or monitor confirmed)',
  P: 'Permission (Approved prior leave notice)',
  E: 'Excused (Documented medical or administrative dispensation)',
  A: 'Absent (Unexcused non-attendance)',
};
