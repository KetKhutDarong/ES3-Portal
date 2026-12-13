const WEEKDAY_TOKENS = [
  { key: 'sunday', patterns: [/\bsunday\b/i, /\bsun\b/i, /អាទិត្យ/] },
  { key: 'monday', patterns: [/\bmonday\b/i, /\bmon\b/i, /ចន្ទ/, /ច័ន្ទ/] },
  { key: 'tuesday', patterns: [/\btuesday\b/i, /\btues?\b/i, /អង្គារ/] },
  { key: 'wednesday', patterns: [/\bwednesday\b/i, /\bwed\b/i, /ពុធ/] },
  { key: 'thursday', patterns: [/\bthursday\b/i, /\bthurs?\b/i, /ព្រហស្បតិ៍/] },
  { key: 'friday', patterns: [/\bfriday\b/i, /\bfri\b/i, /សុក្រ/] },
  { key: 'saturday', patterns: [/\bsaturday\b/i, /\bsat\b/i, /សៅរ៍/] },
];

export function getCambodiaNowParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || '';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  let hour = get('hour');
  if (hour === '24') hour = '00';
  const minute = get('minute');
  const weekday = get('weekday').toLowerCase();

  return {
    dateStr: `${year}-${month}-${day}`,
    timeStr: `${hour}:${minute}`,
    weekday,
    minutesFromMidnight: Number(hour) * 60 + Number(minute),
  };
}

export function normalizeTimeTo24h(rawTime) {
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

export function parseCambodiaDateTime(dateStr, timeStr) {
  const normalized = normalizeTimeTo24h(timeStr);
  if (!dateStr || !normalized) return new Date(NaN);
  return new Date(`${dateStr}T${normalized}:00+07:00`);
}

export function extractScheduleWeekdays(scheduleText) {
  if (!scheduleText || typeof scheduleText !== 'string') return [];
  return WEEKDAY_TOKENS.filter((w) => w.patterns.some((re) => re.test(scheduleText))).map((w) => w.key);
}

export function doesSubjectRunOnWeekday(subject, weekday) {
  if (!subject || !weekday) return false;
  const days = extractScheduleWeekdays(subject.schedule || '');
  return days.includes(weekday.toLowerCase());
}

export function parseSubjectScheduleSlots(subject) {
  if (!subject) return [];
  if (Array.isArray(subject.periods) && subject.periods.length > 0) {
    return subject.periods.map((p, idx) => ({
      period: p.period || `P${idx + 1}`,
      startTime: normalizeTimeTo24h(p.startTime) || p.startTime || '08:00',
      endTime: normalizeTimeTo24h(p.endTime) || p.endTime || '10:00',
      room: p.room || subject.room || 'TBA',
    }));
  }

  const scheduleText = subject.schedule || '';
  const slotRegex = /(\d{1,2}:\d{2}(?:\s*(?:am|pm))?)\s*[-–—to]+\s*(\d{1,2}:\d{2}(?:\s*(?:am|pm))?)(?:\s*\(([^)]+)\))?/gi;
  const slots = [];
  let match;
  let index = 1;

  while ((match = slotRegex.exec(scheduleText)) !== null) {
    const startTime = normalizeTimeTo24h(match[1]);
    const endTime = normalizeTimeTo24h(match[2]);
    if (startTime && endTime) {
      slots.push({
        period: `P${index}`,
        startTime,
        endTime,
        room: match[3]?.trim() || subject.room || 'TBA',
      });
      index++;
    }
  }

  return slots;
}
