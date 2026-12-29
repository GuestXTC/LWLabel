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
