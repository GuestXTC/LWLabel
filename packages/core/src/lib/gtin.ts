/** GS1/ITF-14 helpers shared by the barcode panels. */

/** GS1 mod-10 check digit for a digit string without the check digit. */
export function gs1CheckDigit(digits: string): number | null {
  if (!/^\d+$/.test(digits)) return null;
  let sum = 0;
  let weight = 3;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    sum += (digits.charCodeAt(i) - 48) * weight;
    weight = weight === 3 ? 1 : 3;
  }
  return (10 - (sum % 10)) % 10;
}

/** Normalize a GTIN/UPC/EAN/ITF input to a 14-digit ITF-14 GTIN.
 *
 * Strips spaces and punctuation, accepts 8/12/13/14 digits, left-pads a
 * shorter code to 13 digits, and recomputes the trailing check digit. Returns
 * null when the input cannot form a GTIN-14. */
export function normalizeGtin14(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 8 || digits.length > 14) return null;
  // Left-pad to 14 digits; the first 13 are the body (GTIN-13/12/8 already
  // carry their own check digit in the padded last position).
  const body = digits.padStart(14, "0").slice(0, 13);
  const check = gs1CheckDigit(body);
  return check === null ? null : `${body}${check}`;
}

/** Validate a 14-digit ITF-14 payload (including its check digit). */
export function isValidGtin14(raw: string): boolean {
  const digits = raw.trim();
  if (!/^\d{14}$/.test(digits)) return false;
  const check = gs1CheckDigit(digits.slice(0, 13));
  return check !== null && check === Number(digits[13]);
}