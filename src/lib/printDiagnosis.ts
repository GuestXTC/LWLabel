/** Categories a failed print is sorted into for the diagnosis hint. */
export type PrintDiagnosisKind =
  | "auth"
  | "usb"
  | "payload"
  | "template"
  | "paper"
  | "spooler"
  | "refused"
  | "unreachable"
  | "busy"
  | "unknown";

interface Rule {
  kind: PrintDiagnosisKind;
  pattern: RegExp;
}

/** Order matters: more specific causes win over the generic fallback. */
const RULES: readonly Rule[] = [
  { kind: "auth", pattern: /unauthorized|forbidden|invalid.*token|bearer|\b401\b|\b403\b|read-only token|admin token/i },
  { kind: "usb", pattern: /\busb\b|access denied|permission denied|permission|not allowed/i },
  { kind: "payload", pattern: /\b413\b|too large|payload|body exceeds|bytes.*limit/i },
  { kind: "template", pattern: /\b409\b|locked|archived|conflict|cloud copy/i },
  { kind: "paper", pattern: /paper|media|ribbon|label(s)? out|缺纸|缺紙|碳带|碳帶|卡纸|卡紙/i },
  { kind: "spooler", pattern: /spooler|print queue|队列.*(暂停|停止)|列印佇列.*(暫停|停止)/i },
  { kind: "refused", pattern: /refused|econnrefused|actively refused|10061/i },
  { kind: "unreachable", pattern: /unreachable|timed?\s*out|timeout|ehostunreach|enetunreach|enotfound|getaddrinfo|11001|10065|offline|no route/i },
  { kind: "busy", pattern: /busy|in use|occupied|占用|paused|暂停中/i },
];

/**
 * Classify a failed print from the queue error, audit detail or send result.
 * Never throws and always returns a category, so every failure surface can
 * show the same "what happened / what to try next" hint.
 */
export function diagnosePrintFailure(...parts: (string | null | undefined)[]): PrintDiagnosisKind {
  const text = parts.filter(Boolean).join(" ").trim();
  if (!text) return "unknown";
  for (const rule of RULES) {
    if (rule.pattern.test(text)) return rule.kind;
  }
  return "unknown";
}