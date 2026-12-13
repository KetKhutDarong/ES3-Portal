/**
 * Phone number normalization and validation utility
 */

export function normalizePhone(rawPhone) {
  if (!rawPhone || typeof rawPhone !== 'string') return '';

  // Remove spaces, hyphens, brackets, dots
  let cleaned = rawPhone.replace(/[\s\-\(\)\.]/g, '').trim();

  // If starts with 0 (local Cambodian format, e.g. 012345678), convert to +85512345678
  if (cleaned.startsWith('0') && cleaned.length >= 9) {
    cleaned = '+855' + cleaned.slice(1);
  } else if (!cleaned.startsWith('+') && cleaned.length >= 8) {
    cleaned = '+' + cleaned;
  }

  return cleaned;
}

export function isValidPhone(phone) {
  const normalized = normalizePhone(phone);
  // Matches international format: + followed by 8 to 15 digits
  return /^\+[1-9]\d{7,14}$/.test(normalized);
}
