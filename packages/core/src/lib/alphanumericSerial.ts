/**
 * Software alphanumeric serial planner.
 *
 * Handles seeds made of a letter run followed by a digit run, e.g. `A001`.
 * Letters and digits carry independently: `A999` advances to `B001` (the
 * digit block is one-based when the seed has a non-zero digit), and a custom
 * digit alphabet such as `01234` turns the digit block into a 5-state wheel.
 * Literal prefix/suffix text outside the counter is preserved.
 */

export interface AlphanumericSerialOptions {
  /** Digit characters in counting order; defaults to 0-9. */
  digitCharset?: string;
  /** Letter characters in counting order; defaults to A-Z. */
  letterCharset?: string;
}

export interface AlphanumericSerialSeedParts {
  prefix: string;
  letters: string;
  digits: string;
  suffix: string;
  digitCharset: string;
  letterCharset: string;
}

const DEFAULT_DIGITS = "0123456789";
const DEFAULT_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function cleanCharset(value: string | undefined, fallback: string): string {
  const chars = [...new Set([...(value && value.length >= 2 ? value : fallback)])];
  return chars.join("");
}

/** Splits `LOT-A001-B` into prefix `LOT-`, letters `A`, digits `001`, suffix `-B`. */
export function parseAlphanumericSerialSeed(
  seed: string,
  options: AlphanumericSerialOptions = {},
): AlphanumericSerialSeedParts | null {
  const match = /^(.*?)([A-Za-z]+)(\d+)(\D*)$/.exec(seed);
  if (!match) return null;
  const [, prefix = "", letters = "", digits = "", suffix = ""] = match;
  if (!letters || !digits) return null;
  const digitCharset = cleanCharset(options.digitCharset, DEFAULT_DIGITS);
  const letterCharset = cleanCharset(options.letterCharset, DEFAULT_LETTERS);
  if ([...digits].some((c) => !digitCharset.includes(c))) return null;
  if ([...letters].some((c) => !letterCharset.includes(c))) return null;
  return { prefix, letters, digits, suffix, digitCharset, letterCharset };
}

function charsToIndex(text: string, charset: string): number {
  let value = 0;
  const base = charset.length;
  for (const ch of text) value = value * base + Math.max(0, charset.indexOf(ch));
  return value;
}

function indexToChars(value: number, width: number, charset: string): string {
  const base = charset.length;
  let current = Math.max(0, Math.trunc(value));
  const out: string[] = [];
  for (let i = 0; i < width; i++) {
    out.push(charset[current % base] ?? charset[0] ?? "0");
    current = Math.floor(current / base);
  }
  return out.reverse().join("");
}

/** Formats the serial `step` positions after the seed (0 returns the seed). */
export function formatAlphanumericSerial(
  seed: string,
  step: number,
  options: AlphanumericSerialOptions = {},
): string | null {
  const parts = parseAlphanumericSerialSeed(seed, options);
  if (!parts) return null;
  const n = Math.max(0, Math.trunc(step));
  const digitBase = parts.digitCharset.length;
  const letterBase = parts.letterCharset.length;
  const digitWidth = parts.digits.length;
  const letterWidth = parts.letters.length;
  const digitValue = charsToIndex(parts.digits, parts.digitCharset);
  const letterValue = charsToIndex(parts.letters, parts.letterCharset);
  const digitSpace = digitBase ** digitWidth;
  const initialNonZero = digitValue > 0;
  let nextDigitValue: number;
  let nextLetterValue: number;
  if (initialNonZero && parts.digitCharset.includes("1")) {
    // One-based digit block: states are 1..max, so each letter holds
    // digitSpace - 1 states and wraps to the next letter's 001.
    const span = digitSpace - 1;
    const offset = digitValue - 1 + n;
    const carry = Math.floor(offset / span);
    nextDigitValue = (offset % span) + 1;
    nextLetterValue = (letterValue + carry) % letterBase;
  } else {
    const offset = digitValue + n;
    const carry = Math.floor(offset / digitSpace);
    nextDigitValue = offset % digitSpace;
    nextLetterValue = (letterValue + carry) % letterBase;
  }
  const letters = indexToChars(nextLetterValue, letterWidth, parts.letterCharset);
  const digits = indexToChars(nextDigitValue, digitWidth, parts.digitCharset);
  return `${parts.prefix}${letters}${digits}${parts.suffix}`;
}

export interface AlphanumericSerialPlan {
  serials: string[];
  entries: { serial: string; copyIndex: number; serialIndex: number; labelIndex: number; step: number }[];
  lastStep: number | null;
  nextStep: number;
  labelsSinceReset: number;
}

/** Plans a job's alphanumeric serials. `lastStep` / `nextStep` are offsets from
 *  the seed and can be persisted as the resume counter. */
export function planAlphanumericSerial(
  seed: string,
  options: {
    count: number;
    copies?: number;
    increment?: number;
    copiesMode?: "perSerial" | "perCopy";
    startStep?: number;
    resetAfter?: number;
    labelsSinceReset?: number;
  },
  alphaOptions: AlphanumericSerialOptions = {},
): AlphanumericSerialPlan | null {
  if (!parseAlphanumericSerialSeed(seed, alphaOptions)) return null;
  const count = Math.max(0, Math.floor(options.count));
  const copies = Math.max(1, Math.floor(options.copies ?? 1));
  const increment = Math.max(0, Math.trunc(options.increment ?? 1));
  const mode = options.copiesMode ?? "perSerial";
  const resetAfter =
    options.resetAfter !== undefined && options.resetAfter > 0 ? Math.floor(options.resetAfter) : undefined;
  const entries: AlphanumericSerialPlan["entries"] = [];
  const serials: string[] = [];
  let printed = Math.max(0, Math.floor(options.labelsSinceReset ?? 0));
  let step = Math.max(0, Math.trunc(options.startStep ?? 0));
  if (resetAfter !== undefined && printed >= resetAfter) {
    printed = 0;
    step = 0;
  }
  const pushOne = (labelIndex: number) => {
    if (resetAfter !== undefined && printed >= resetAfter) {
      printed = 0;
      step = 0;
    }
    const serial = formatAlphanumericSerial(seed, step, alphaOptions);
    if (serial === null) return false;
    serials.push(serial);
    entries.push({
      serial,
      copyIndex: mode === "perCopy" ? 0 : (labelIndex % copies),
      serialIndex: serials.length - 1,
      labelIndex,
      step,
    });
    printed++;
    return true;
  };
  if (mode === "perCopy") {
    for (let i = 0; i < count * copies; i++) {
      if (i > 0) step += increment;
      if (!pushOne(i)) break;
    }
  } else {
    for (let i = 0; i < count; i++) {
      if (i > 0) step += increment;
      if (resetAfter !== undefined && printed >= resetAfter) {
        printed = 0;
        step = 0;
      }
      const serial = formatAlphanumericSerial(seed, step, alphaOptions);
      if (serial === null) break;
      serials.push(serial);
      for (let copy = 0; copy < copies; copy++) {
        const labelIndex = i * copies + copy;
        entries.push({ serial, copyIndex: copy, serialIndex: i, labelIndex, step });
        printed++;
      }
    }
  }
  const lastEntry = entries[entries.length - 1];
  const lastStep = lastEntry ? lastEntry.step : null;
  return {
    serials,
    entries,
    lastStep,
    nextStep: lastStep === null ? step : lastStep + increment,
    labelsSinceReset: printed,
  };
}
