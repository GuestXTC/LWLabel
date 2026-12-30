/** `#288` / `#289` Arbitrary-base serial wheel with custom character sets and
 *  adaptive width expansion. Counting happens in integer `step` offsets from
 *  the seed so resume counters stay small exact integers. */

export const CUSTOM_CHARSET_PRESETS: readonly { id: string; label: string; charset: string }[] = [
  { id: 'hex16', label: 'HEX 16', charset: '0123456789ABCDEF' },
  { id: 'base36', label: 'Base36', charset: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
  { id: 'base34', label: 'Base34 (no I/O)', charset: '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ' },
  { id: 'base32', label: 'Crockford32', charset: '0123456789ABCDEFGHJKMNPQRSTVWXYZ' },
  { id: 'lower36', label: 'Base36 lower', charset: '0123456789abcdefghijklmnopqrstuvwxyz' },
];

/** Deduplicates characters; alphanumeric characters only so serialSeed keeps them. */
export function cleanCustomCharset(value: string | undefined): string {
  if (!value) return '';
  return [...new Set([...value].filter((c) => /[0-9A-Za-z]/.test(c)))].join('');
}

export interface CustomCharsetSeedParts {
  prefix: string;
  run: string;
  suffix: string;
  charset: string;
}

/** Finds the longest contiguous run of charset characters in the seed. */
export function customCharsetSeedParts(
  seed: string,
  charsetInput: string | undefined,
): CustomCharsetSeedParts | null {
  const charset = cleanCustomCharset(charsetInput);
  if (charset.length < 2) return null;
  const set = new Set([...charset]);
  let bestStart = -1, bestLen = 0;
  let curStart = -1, curLen = 0;
  const chars = [...seed];
  for (let i = 0; i < chars.length; i++) {
    if (set.has(chars[i] ?? '')) {
      if (curStart < 0) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestLen = curLen;
        bestStart = curStart;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestStart < 0 || bestLen === 0) return null;
  let prefix = chars.slice(0, bestStart).join('');
  let run = chars.slice(bestStart, bestStart + bestLen).join('');
  // Single leading letter directly on a digit run acts as serial prefix (Z9999 -> Z + 9999).
  if (/^[A-Za-z]\d+$/.test(run)) {
    prefix += run[0];
    run = run.slice(1);
  }
  return {
    prefix,
    run,
    suffix: chars.slice(bestStart + bestLen).join(''),
    charset,
  };
}

export interface CustomCharsetFormatOptions {
  charset: string;
  /** `#289` Allow the counting run to grow past its initial width instead of wrapping. */
  adaptiveWidth?: boolean;
  /** Carry policy: wrap modulo width (default), expand width, or letterCarry (Z9999 -> ZA01). */
  carryMode?: 'wrap' | 'expand' | 'letterCarry';
}

/** Mixed decimal + letter carry with fill: Z0001..Z9999, then ZA01..ZA99, ZB01..ZB99 ... */
export function formatLetterCarrySerial(seed: string, step: number): string | null {
  const m = /^(.*?)(\d+)$/.exec(seed);
  if (!m) return null;
  const prefix = m[1] ?? '';
  const digits = m[2] ?? '';
  const w = digits.length;
  const startVal = Number.parseInt(digits, 10);
  const limit = Math.pow(10, w);
  const val = startVal + Math.trunc(step);
  if (!Number.isSafeInteger(val) || val < 0) return null;
  if (val < limit) return prefix + String(val).padStart(w, '0');
  const tailW = Math.max(2, w - 2);
  const groupSize = Math.pow(10, tailW) - 1;
  const n = val - limit;
  let letterPos = Math.floor(n / groupSize);
  const num = (n % groupSize) + 1;
  let label = '';
  while (letterPos >= 0) {
    label = String.fromCharCode(65 + (letterPos % 26)) + label;
    letterPos = Math.floor(letterPos / 26) - 1;
  }
  return prefix + label + String(num).padStart(tailW, '0');
}

export function charsInCharsetToIndex(text: string, charset: string): number {
  const base = charset.length;
  let value = 0;
  for (const ch of text) value = value * base + Math.max(0, charset.indexOf(ch));
  return value;
}

export function indexToCharsetChars(value: number, minWidth: number, charset: string): string {
  const base = charset.length;
  let cur = Math.max(0, Math.trunc(value));
  const out: string[] = [];
  do {
    out.push(charset.charAt(cur % base));
    cur = Math.floor(cur / base);
  } while (cur > 0);
  while (out.length < minWidth) out.push(charset.charAt(0));
  return out.reverse().join('');
}

/** Formats `seed` advanced by integer `step` positions using the custom charset wheel.
 *  Negative positions wrap inside the capacity; positive overflow expands width when
 *  `adaptiveWidth` is enabled, otherwise rolls over modulo capacity. */
export function formatCustomCharsetSerial(
  seed: string,
  step: number,
  options: CustomCharsetFormatOptions,
): string | null {
  const parts = customCharsetSeedParts(seed, options.charset);
  const mode = options.carryMode ?? (options.adaptiveWidth ? 'expand' : 'wrap');
  if (mode === 'letterCarry') return formatLetterCarrySerial(seed, step);
  if (!parts) return null;
  const base = parts.charset.length;
  const width = [...parts.run].length;
  const capacity = Math.pow(base, width);
  if (!Number.isFinite(capacity) || capacity <= 0) return null;
  const startValue = charsInCharsetToIndex(parts.run, parts.charset);
  let value = startValue + Math.trunc(step);
  if (!Number.isFinite(value)) return null;
  if (value < 0) {
    value = ((value % capacity) + capacity) % capacity;
  } else if (mode === 'wrap' && options.adaptiveWidth !== true) {
    value %= capacity;
  }
  const outRun = indexToCharsetChars(value, width, parts.charset);
  return `${parts.prefix}${outRun}${parts.suffix}`;
}

/** Plans a batch of custom-base serials; entries carry integer step offsets from seed. */
export function planCustomCharsetSerial(
  seed: string,
  options: {
    count: number;
    copies: number;
    increment?: number;
    carryMode?: 'wrap' | 'expand' | 'letterCarry';
    startStep?: number;
    copiesMode?: 'perSerial' | 'perCopy';
    resetAfter?: number;
    labelsSinceReset?: number;
  },
  charsetOptions: CustomCharsetFormatOptions,
): {
  entries: { serial: string; step: number; copyIndex: number; serialIndex: number; labelIndex: number }[];
  lastStep: number | null;
  nextStep: number;
  labelsSinceReset: number;
} | null {
  const parts = customCharsetSeedParts(seed, charsetOptions.charset);
  if (!parts) return null;
  const count = Math.max(0, Math.floor(options.count));
  const copies = Math.max(1, Math.floor(options.copies));
  const inc = options.increment === 0 ? 1 : Math.trunc(options.increment ?? 1);
  const perCopy = options.copiesMode === 'perCopy';
  const startStep = Math.trunc(options.startStep ?? 0);
  const resetAfter = options.resetAfter !== undefined && options.resetAfter > 0 ? Math.floor(options.resetAfter) : undefined;
  let printed = Math.max(0, Math.floor(options.labelsSinceReset ?? 0));
  if (resetAfter !== undefined && printed >= resetAfter) printed = 0;
  const entries: { serial: string; step: number; copyIndex: number; serialIndex: number; labelIndex: number }[] = [];
  const totalLabels = count * copies;
  let cursorStep = startStep;
  for (let i = 0; i < totalLabels; i++) {
    if (i > 0) {
      const crossesReset = resetAfter !== undefined && printed >= resetAfter;
      if (crossesReset) printed = 0;
      const isNewSerial = perCopy || i % copies === 0;
      if (isNewSerial) cursorStep = crossesReset ? startStep : cursorStep + inc;
    }
    const step = cursorStep;
    const formatted = formatCustomCharsetSerial(seed, step, options.carryMode ? { ...charsetOptions, carryMode: options.carryMode } : charsetOptions);
    if (formatted === null) return null;
    entries.push({
      serial: formatted,
      step,
      copyIndex: perCopy ? 0 : i % copies,
      serialIndex: perCopy ? i : Math.floor(i / copies),
      labelIndex: i,
    });
    printed++;
  }
  const lastEntry = entries[entries.length - 1];
  const lastStep = lastEntry ? lastEntry.step : null;
  const nextStep = lastStep === null ? startStep : lastStep + inc;
  return { entries, lastStep, nextStep, labelsSinceReset: printed };
}
