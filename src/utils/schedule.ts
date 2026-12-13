export interface ParsedScheduleSlot {
  period: string;
  startTime: string;
  endTime: string;
  room: string;
}

export const SCHEDULE_WEEKDAYS = [
  { key: 'monday', short: 'Mon', en: 'Monday', km: 'ចន្ទ', rrule: 'MO', patterns: [/\bmonday\b/i, /\bmon\b/i, /ចន្ទ/, /ច័ន្ទ/] },
  { key: 'tuesday', short: 'Tue', en: 'Tuesday', km: 'អង្គារ', rrule: 'TU', patterns: [/\btuesday\b/i, /\btues?\b/i, /អង្គារ/] },
  { key: 'wednesday', short: 'Wed', en: 'Wednesday', km: 'ពុធ', rrule: 'WE', patterns: [/\bwednesday\b/i, /\bwed\b/i, /ពុធ/] },
  { key: 'thursday', short: 'Thu', en: 'Thursday', km: 'ព្រហស្បតិ៍', rrule: 'TH', patterns: [/\bthursday\b/i, /\bthurs?\b/i, /ព្រហស្បតិ៍/] },
  { key: 'friday', short: 'Fri', en: 'Friday', km: 'សុក្រ', rrule: 'FR', patterns: [/\bfriday\b/i, /\bfri\b/i, /សុក្រ/] },
  { key: 'saturday', short: 'Sat', en: 'Saturday', km: 'សៅរ៍', rrule: 'SA', patterns: [/\bsaturday\b/i, /\bsat\b/i, /សៅរ៍/] },
  { key: 'sunday', short: 'Sun', en: 'Sunday', km: 'អាទិត្យ', rrule: 'SU', patterns: [/\bsunday\b/i, /\bsun\b/i, /អាទិត្យ/] },
] as const;

export function getLocalDateStr(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLocalWeekdayKey(date = new Date()): string {
  return date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
}

export function normalizeTimeTo24h(rawTime?: string): string {
  if (!rawTime || typeof rawTime !== 'string') return '';
  const match = rawTime.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/i);
  if (!match) return '';
  let hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const meridiem = match[3]?.toLowerCase();

  if (isNaN(hours) || isNaN(minutes) || minutes < 0 || minutes > 59) return '';

  if (meridiem === 'pm' && hours < 12) {
    hours += 12;
  } else if (meridiem === 'am' && hours === 12) {
    hours = 0;
  }

  if (hours < 0 || hours > 23) return '';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function extractScheduleWeekdays(scheduleText?: string): string[] {
  if (!scheduleText || typeof scheduleText !== 'string') return [];
  return SCHEDULE_WEEKDAYS.filter((day) =>
    day.patterns.some((pattern) => pattern.test(scheduleText))
  ).map((day) => day.key);
}

export function doesScheduleIncludeDay(scheduleText: string | undefined, dayKey: string): boolean {
  if (!scheduleText || !dayKey) return false;
  return extractScheduleWeekdays(scheduleText).includes(dayKey.toLowerCase());
}

export function parseScheduleSlots(
  scheduleText?: string,
  defaultRoom = 'TBA',
  explicitPeriods?: ParsedScheduleSlot[]
): ParsedScheduleSlot[] {
  if (Array.isArray(explicitPeriods) && explicitPeriods.length > 0) {
    return explicitPeriods.map((p, idx) => ({
      period: p.period || `P${idx + 1}`,
      startTime: normalizeTimeTo24h(p.startTime) || p.startTime || '08:00',
      endTime: normalizeTimeTo24h(p.endTime) || p.endTime || '10:00',
      room: p.room || defaultRoom || 'TBA',
    }));
  }

  if (!scheduleText || typeof scheduleText !== 'string') return [];

  const slotRegex =
    /(\d{1,2}:\d{2}(?:\s*(?:am|pm))?)\s*[-–—to]+\s*(\d{1,2}:\d{2}(?:\s*(?:am|pm))?)(?:\s*\(([^)]+)\))?/gi;
  const slots: ParsedScheduleSlot[] = [];
  let match: RegExpExecArray | null;
  let idx = 1;

  while ((match = slotRegex.exec(scheduleText)) !== null) {
    const startTime = normalizeTimeTo24h(match[1]);
    const endTime = normalizeTimeTo24h(match[2]);
    if (startTime && endTime) {
      slots.push({
        period: `P${idx}`,
        startTime,
        endTime,
        room: match[3]?.trim() || defaultRoom || 'TBA',
      });
      idx++;
    }
  }

  return slots;
}
