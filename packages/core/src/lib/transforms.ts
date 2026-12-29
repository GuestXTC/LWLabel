import { pinyin } from "pinyin-pro";
import type { ConditionalTransformStep, SimpleTransformStep, TransformConditionOp, TransformStep } from "../types/Transform";
import { checkScriptSyntax, runValueScript } from "./scriptEngine";

export interface TransformStepPreview {
  stepIndex: number;
  step: TransformStep;
  before: string;
  after: string;
  changed: boolean;
  /** Populated when a step failed (invalid regex, script error, …). */
  error?: string;
}

export interface TransformStepOutcome {
  value: string;
  error?: string;
}

function applyPad(value: string, step: Extract<SimpleTransformStep, { type: "pad" }>): string {
  const chars = [...value];
  if (chars.length >= step.length) return value;
  const fillChars = [...step.fill];
  if (fillChars.length === 0) return value;
  const need = step.length - chars.length;
  const pad = Array.from({ length: need }, (_, i) => fillChars[i % fillChars.length] ?? "").join("");
  return step.side === "right" ? `${value}${pad}` : `${pad}${value}`;
}

function applyReplace(value: string, step: Extract<SimpleTransformStep, { type: "replace" }>): string {
  if (step.find === "") return value;
  return step.all === false ? value.replace(step.find, step.replace) : value.replaceAll(step.find, step.replace);
}

function applyRegex(value: string, step: Extract<SimpleTransformStep, { type: "regex" }>): TransformStepOutcome {
  if (step.pattern === "") return { value };
  let re: RegExp;
  try {
    const flags = `${(step.flags ?? "").replace(/g/g, "")}${step.all === false ? "" : "g"}`;
    re = new RegExp(step.pattern, flags);
  } catch (err) {
    return { value, error: `正则表达式无效：${err instanceof Error ? err.message : String(err)}` };
  }
  return { value: value.replace(re, step.replace) };
}

function applyMask(value: string, step: Extract<SimpleTransformStep, { type: "mask" }>): string {
  if (step.target === "control") {
    return [...value]
      .map((ch) => {
        const code = ch.codePointAt(0) ?? 0;
        const isControl = code <= 0x1f || (code >= 0x7f && code <= 0x9f);
        return isControl ? step.replacement : ch;
      })
      .join("");
  }
  const patterns: Record<Exclude<typeof step.target, "control">, RegExp> = {
    newline: /\r\n|\r|\n/g,
    tab: /\t/g,
    invisible: /[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g,
  };
  return value.replace(patterns[step.target], step.replacement);
}

/** Parse a human-entered number: tolerates thousands separators and a percent suffix. */
function parseNumeric(value: string): { n: number; hadPercent: boolean } | null {
  let s = value.trim();
  if (s === "") return null;
  const hadPercent = /[%％]$/.test(s);
  if (hadPercent) s = s.slice(0, -1).trim();
  s = s.replace(/[,\uFF0C_\s\u00A0]/g, "");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? { n, hadPercent } : null;
}

type RoundMode = "half-up" | "half-even" | "floor" | "ceil";

function roundNumber(n: number, decimals: number, mode: RoundMode): number {
  const factor = 10 ** decimals;
  const scaled = Number((n * factor).toPrecision(15));
  if (!Number.isFinite(scaled)) return n;
  const abs = Math.abs(scaled);
  const sign = scaled < 0 ? -1 : 1;
  let rounded: number;
  switch (mode) {
    case "floor":
      rounded = Math.floor(scaled);
      break;
    case "ceil":
      rounded = Math.ceil(scaled);
      break;
    case "half-even": {
      const floor = Math.floor(abs);
      const frac = abs - floor;
      const eps = 1e-9;
      if (frac > 0.5 + eps) rounded = sign * (floor + 1);
      else if (frac < 0.5 - eps) rounded = sign * floor;
      else rounded = sign * (floor % 2 === 0 ? floor : floor + 1);
      break;
    }
    case "half-up":
    default:
      rounded = sign * Math.floor(abs + 0.5);
      break;
  }
  const out = rounded / factor;
  return Object.is(out, -0) ? 0 : out;
}

function fixedString(n: number, decimals: number, mode: RoundMode): string {
  const rounded = roundNumber(n, decimals, mode);
  const fixed = rounded.toFixed(decimals);
  return fixed === `-${(0).toFixed(decimals)}` ? (0).toFixed(decimals) : fixed;
}

function groupThousands(fixed: string): string {
  if (/[eE]/.test(fixed)) return fixed;
  const negative = fixed.startsWith("-");
  const body = negative ? fixed.slice(1) : fixed;
  const [intPart, fracPart] = body.split(".");
  const grouped = (intPart ?? "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${negative ? "-" : ""}${grouped}${fracPart === undefined ? "" : `.${fracPart}`}`;
}

function trimTrailingZeros(fixed: string): string {
  if (!fixed.includes(".")) return fixed;
  return fixed.replace(/\.?0+$/, "");
}

function applyDecimal(value: string, step: Extract<SimpleTransformStep, { type: "decimal" }>): string {
  const parsed = parseNumeric(value);
  if (!parsed) return value;
  const decimals = step.decimals ?? 0;
  let out = fixedString(parsed.n, decimals, step.round ?? "half-up");
  if (step.trimZeros) out = trimTrailingZeros(out);
  if (step.thousands) out = groupThousands(out);
  return out;
}

function applyPercent(value: string, step: Extract<SimpleTransformStep, { type: "percent" }>): string {
  const parsed = parseNumeric(value);
  if (!parsed) return value;
  const ratio = step.asRatio !== false && !parsed.hadPercent;
  const n = ratio ? parsed.n * 100 : parsed.n;
  const decimals = step.decimals ?? 2;
  let out = fixedString(n, decimals, "half-up");
  if (step.trimZeros) out = trimTrailingZeros(out);
  return `${out}%`;
}

function parseBigIntRadix(value: string, base: number): bigint | null {
  let s = value.trim();
  if (s === "") return null;
  let negative = false;
  if (s.startsWith("-") || s.startsWith("+")) {
    negative = s.startsWith("-");
    s = s.slice(1).trim();
  }
  s = s.replace(/[_\s\u00A0]/g, "");
  if (base === 16 && /^0x/i.test(s)) s = s.slice(2);
  if (base === 2 && /^0b/i.test(s)) s = s.slice(2);
  if (base === 8 && /^0o/i.test(s)) s = s.slice(2);
  if (s === "") return null;
  const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz".slice(0, base);
  let result = 0n;
  const b = BigInt(base);
  for (const ch of s.toLowerCase()) {
    const digit = alphabet.indexOf(ch);
    if (digit < 0) return null;
    result = result * b + BigInt(digit);
  }
  return negative ? -result : result;
}

function applyRadix(value: string, step: Extract<SimpleTransformStep, { type: "radix" }>): string {
  const from = Number(step.from ?? "10");
  const to = Number(step.to);
  const parsed = parseBigIntRadix(value, from);
  if (parsed === null) return value;
  const negative = parsed < 0n;
  let digits = (negative ? -parsed : parsed).toString(to);
  if (step.uppercase ?? to === 16) digits = digits.toUpperCase();
  if (step.pad && step.pad > 0) digits = digits.padStart(step.pad, "0");
  return `${negative ? "-" : ""}${digits}`;
}

function encodeCustomBase(n: bigint, alphabet: string): string {
  const negative = n < 0n;
  let current = negative ? -n : n;
  if (current === 0n) return `${negative ? "-" : ""}${alphabet[0] ?? "0"}`;
  const base = BigInt(alphabet.length);
  const chars: string[] = [];
  while (current > 0n) {
    chars.push(alphabet[Number(current % base)] ?? "0");
    current /= base;
  }
  chars.reverse();
  return `${negative ? "-" : ""}${chars.join("")}`;
}

function applyCustomBase(value: string, step: Extract<SimpleTransformStep, { type: "customBase" }>): TransformStepOutcome {
  const chars = [...step.alphabet];
  if (chars.length < 2) return { value, error: "自定义进制至少需要 2 个字符" };
  if (new Set(chars).size !== chars.length) return { value, error: "自定义进制的字符不能重复" };
  const parsed = parseBigIntRadix(value, step.fromBase ?? 10);
  if (parsed === null) return { value };
  return { value: encodeCustomBase(parsed, step.alphabet) };
}

function applyLookup(value: string, step: Extract<SimpleTransformStep, { type: "lookup" }>): string {
  const needle = step.caseInsensitive ? value.toLowerCase() : value;
  for (const pair of step.pairs) {
    const from = step.caseInsensitive ? pair.from.toLowerCase() : pair.from;
    if (from === needle) return pair.to;
  }
  switch (step.fallback ?? "original") {
    case "empty": return "";
    case "default": return step.fallbackValue ?? "";
    default: return value;
  }
}

const HAN_RE = /\p{Script=Han}/u;

function applyPinyin(value: string, step: Extract<SimpleTransformStep, { type: "pinyin" }>): string {
  const mode = step.mode ?? "initials";
  const keepOther = step.keepOther !== false;
  if (value === "") return "";
  let syllables: string[];
  try {
    syllables = pinyin(value, {
      toneType: "none",
      type: "array",
      ...(mode === "initials" ? { pattern: "first" as const } : {}),
    }) as string[];
  } catch {
    return value;
  }
  const sourceChars = [...value];
  const out: string[] = [];
  sourceChars.forEach((ch, i) => {
    if (HAN_RE.test(ch)) {
      const py = syllables[i];
      if (py) out.push(py);
    } else if (keepOther) {
      out.push(ch);
    }
  });
  const separator = step.separator ?? "";
  let joined = out.join(separator);
  if (step.uppercase ?? mode === "initials") joined = joined.toUpperCase();
  return joined;
}

function testCondition(value: string, op: TransformConditionOp, compareRaw: string | undefined): { ok: boolean; error?: string } {
  const compare = compareRaw ?? "";
  switch (op) {
    case "empty": return { ok: value.length === 0 };
    case "notEmpty": return { ok: value.length > 0 };
    case "equals": return { ok: value === compare };
    case "notEquals": return { ok: value !== compare };
    case "contains": return { ok: value.includes(compare) };
    case "notContains": return { ok: !value.includes(compare) };
    case "startsWith": return { ok: value.startsWith(compare) };
    case "endsWith": return { ok: value.endsWith(compare) };
    case "matches": {
      try {
        return { ok: new RegExp(compare, "u").test(value) };
      } catch (err) {
        return { ok: false, error: `条件正则无效：${err instanceof Error ? err.message : String(err)}` };
      }
    }
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const a = parseNumeric(value)?.n;
      const b = parseNumeric(compare)?.n;
      if (a === undefined || b === undefined) return { ok: false };
      if (op === "gt") return { ok: a > b };
      if (op === "gte") return { ok: a >= b };
      if (op === "lt") return { ok: a < b };
      return { ok: a <= b };
    }
  }
}

function applyConditional(
  value: string,
  step: ConditionalTransformStep,
  depth: number,
): TransformStepOutcome {
  if (depth > 12) return { value, error: "条件变换嵌套层级过深" };
  const cond = testCondition(value, step.op, step.compare);
  if (cond.error) return { value, error: cond.error };
  if (!cond.ok) return { value };
  return applyStepsDetailed(value, step.then, depth + 1);
}

function applySimpleStep(value: string, step: SimpleTransformStep): TransformStepOutcome {
  switch (step.type) {
    case "trim": return { value: value.trim() };
    case "upper": return { value: applyUpperCase(value, step.mode) };
    case "lower": return { value: value.toLowerCase() };
    case "replace": return { value: applyReplace(value, step) };
    case "regex": return applyRegex(value, step);
    case "mask": return { value: applyMask(value, step) };
    case "pad": return { value: applyPad(value, step) };
    case "substr":
      return {
        value: [...value].slice(step.start, step.length === undefined ? undefined : step.start + step.length).join(""),
      };
    case "prefix": return { value: `${step.text}${value}` };
    case "suffix": return { value: `${value}${step.text}` };
    case "decimal": return { value: applyDecimal(value, step) };
    case "percent": return { value: applyPercent(value, step) };
    case "radix": return { value: applyRadix(value, step) };
    case "customBase": return applyCustomBase(value, step);
    case "lookup": return { value: applyLookup(value, step) };
    case "pinyin": return { value: applyPinyin(value, step) };
    case "script": {
      const result = runValueScript(step.code, value);
      return result.ok ? { value: result.value } : { value, error: result.error.message };
    }
  }
}

function applyStepDetailed(value: string, step: TransformStep, depth = 0): TransformStepOutcome {
  if (!step || typeof step !== "object") return { value };
  if (step.type === "conditional") return applyConditional(value, step, depth);
  return applySimpleStep(value, step);
}

function applyStepsDetailed(value: string, steps: readonly TransformStep[] | undefined, depth = 0): TransformStepOutcome {
  if (!steps || steps.length === 0) return { value };
  let current = value;
  for (const step of steps) {
    const outcome = applyStepDetailed(current, step, depth);
    if (outcome.error) return { value: current, error: outcome.error };
    current = outcome.value;
  }
  return { value: current };
}

/** Applies one transformation step to a string. Unknown runtime values from an
 *  edited design file pass through untouched instead of throwing. Script and
 *  regex failures also leave the input unchanged; use `previewTransformPipeline`
 *  or `validateTransformSteps` to surface the error message. */
export function applyUpperCase(value: string, mode?: "all" | "capitalize" | "title"): string {
  if (!mode || mode === "all") return value.toUpperCase();
  const lower = value.toLowerCase();
  if (mode === "capitalize") {
    // First cased character becomes uppercase, the rest stays lowercase.
    return lower.replace(/\p{L}/u, (ch) => ch.toUpperCase());
  }
  // Title case: every whitespace-delimited word starts uppercase.
  return lower.replace(/(^|[\s\-_/])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** Ordered pipeline applied after binding/formula. */
export function applyTransforms(value: string, steps: readonly TransformStep[] | undefined): string {
  return applyStepsDetailed(value, steps).value;
}

/** Ordered pipeline that reports the first error instead of silently stopping. */
export function applyTransformsResult(value: string, steps: readonly TransformStep[] | undefined): TransformStepOutcome {
  return applyStepsDetailed(value, steps);
}

/** Intermediate result after every step, for a live pipeline preview and test bench. */
export function previewTransformPipeline(value: string, steps: readonly TransformStep[]): TransformStepPreview[] {
  const out: TransformStepPreview[] = [];
  let current = value;
  let failed = false;
  for (const [stepIndex, step] of steps.entries()) {
    if (failed) {
      out.push({ stepIndex, step, before: current, after: current, changed: false });
      continue;
    }
    const outcome = applyStepDetailed(current, step);
    out.push({
      stepIndex,
      step,
      before: current,
      after: outcome.value,
      changed: outcome.value !== current,
      ...(outcome.error ? { error: outcome.error } : {}),
    });
    current = outcome.value;
    if (outcome.error) failed = true;
  }
  return out;
}

/** Static validation used before saving a pipeline (and by preflight). */
export function validateTransformSteps(steps: readonly TransformStep[] | undefined, depth = 0): string | null {
  if (!steps) return null;
  if (depth > 12) return "条件变换嵌套层级过深";
  for (const step of steps) {
    if (!step || typeof step !== "object") continue;
    if (step.type === "regex") {
      if (step.pattern === "") continue;
      try {
        new RegExp(step.pattern, `${(step.flags ?? "").replace(/g/g, "")}${step.all === false ? "" : "g"}`);
      } catch (err) {
        return `正则表达式无效：${err instanceof Error ? err.message : String(err)}`;
      }
    } else if (step.type === "customBase") {
      const chars = [...step.alphabet];
      if (chars.length < 2) return "自定义进制至少需要 2 个字符";
      if (new Set(chars).size !== chars.length) return "自定义进制的字符不能重复";
    } else if (step.type === "conditional") {
      const err = validateTransformSteps(step.then, depth + 1);
      if (err) return err;
    } else if (step.type === "script") {
      const err = checkScriptSyntax(step.code);
      if (err) return `脚本第 ${err.line} 行：${err.message}`;
    }
  }
  return null;
}