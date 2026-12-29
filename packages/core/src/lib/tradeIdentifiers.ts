/** Common trade identifier helpers: ISBN-10 → EAN-13 and SSCC-18. */

function gs1CheckDigit(body: string): string {
  let sum = 0;
  for (let i = 0; i < body.length; i++) {
    const digit = Number(body[body.length - 1 - i]);
    const weight = i % 2 === 0 ? 3 : 1;
    sum += digit * weight;
  }
  return String((10 - (sum % 10)) % 10);
}

/** Validates an ISBN-10's Mod-11 check digit (X allowed for 10). */
export function isValidIsbn10(input: string): boolean {
  const cleaned = input.replace(/[\s-]/g, '').toUpperCase();
  if (!/^\d{9}[\dX]$/.test(cleaned)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = cleaned.charAt(i);
    const value = ch === 'X' ? 10 : Number(ch);
    sum += value * (10 - i);
  }
  return sum % 11 === 0;
}

/** Normalizes ISBN-10 or ISBN-13 to a valid 13-digit EAN/ISBN-13; null if invalid. */
export function normalizeIsbn13(input: string): string | null {
  const cleaned = input.replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{9}[\dX]$/.test(cleaned)) {
    if (!isValidIsbn10(cleaned)) return null;
    const body = `978${cleaned.slice(0, 9)}`;
    return body + gs1CheckDigit(body);
  }
  if (/^\d{13}$/.test(cleaned)) {
    const body = cleaned.slice(0, 12);
    const valid = gs1CheckDigit(body) === cleaned[12];
    return valid ? cleaned : null;
  }
  return null;
}

/** Builds an 18-digit SSCC from extension digit + company prefix/serial (<=16 digits). */
export function buildSscc(bodyInput: string, extensionDigit = '0'): string | null {
  const ext = extensionDigit.replace(/\D/g, '').slice(0, 1);
  const body = bodyInput.replace(/\D/g, '');
  if (ext === '' || body === '' || body.length > 16) return null;
  const reference = `${ext}${body.padStart(16, '0')}`;
  return reference + gs1CheckDigit(reference);
}

/** Formats SSCC-18 for HRI: `(00) 0 1234567 890123456 7`-style grouping without separators. */
export function formatSsccHri(sscc: string): string {
  return /^\d{18}$/.test(sscc) ? `(00)${sscc}` : sscc;
}

/** Validates a 12/13/14-digit GTIN check digit and left-pads it to GTIN-14 (#157). */
export function normalizeGtin14(input: string): string | null {
  const digits = input.replace(/[\s-]/g, '');
  if (!/^\d{12,14}$/.test(digits)) return null;
  const body = digits.slice(0, -1);
  if (gs1CheckDigit(body) !== digits.slice(-1)) return null;
  return digits.padStart(14, '0');
}

/** Replaces the GTIN-14 packaging indicator (first digit) and recalculates its Mod-10 check digit (#158). */
export function setGtinIndicator(input: string, indicator: string): string | null {
  const gtin = normalizeGtin14(input);
  const digit = indicator.replace(/\D/g, '').slice(0, 1);
  if (!gtin || digit === '') return null;
  const body = `${digit}${gtin.slice(1, 13)}`;
  return body + gs1CheckDigit(body);
}

/** Normalizes a Bluetooth/USB MAC address to 12 uppercase hex digits (#171). */
export function normalizeMacAddress(input: string): string | null {
  const hex = input.replace(/[:\-\s.]/g, '').toUpperCase();
  return /^[0-9A-F]{12}$/.test(hex) ? hex : null;
}

export type MacFormatStyle = 'colon' | 'plain' | 'hyphen';

/** Formats a MAC address as AA:BB:CC:DD:EE:FF, AA-BB-..., or AABBCCDDEEFF. */
export function formatMacAddress(input: string, style: MacFormatStyle = 'colon'): string | null {
  const hex = normalizeMacAddress(input);
  if (!hex) return null;
  const pairs = hex.match(/.{2}/g) ?? [];
  return style === 'plain' ? hex : pairs.join(style === 'hyphen' ? '-' : ':');
}
