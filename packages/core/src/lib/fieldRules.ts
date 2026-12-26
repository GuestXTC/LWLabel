import type { FieldRule } from "../types/FieldRule";

export interface FieldRuleViolation {
  /** Zero-based index of the rule in the variable's rule list. */
  ruleIndex: number;
  rule: FieldRule;
  /** Human-readable explanation, used in preflight detail and form errors. */
  message: string;
  severity: "error" | "warning";
}

const displayLength = (value: string): number => [...value].length;

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Compiles a mask (`#` digit, `A` A-Z, `a` a-z, `*` any char) into an anchored
 *  regex source, or null when the mask is empty. */
export function maskToRegExpSource(mask: string): string | null {
  if (mask === "") return null;
  let source = "";
  for (const ch of mask) {
    if (ch === "#") source += "\\d";
    else if (ch === "A") source += "[A-Z]";
    else if (ch === "a") source += "[a-z]";
    else if (ch === "*") source += "[\\s\\S]";
    else source += escapeRegExp(ch);
  }
  return `^${source}$`;
}

function ruleMessage(rule: FieldRule, value: string): string {
  if (rule.message !== undefined && rule.message !== "") return rule.message;
  switch (rule.type) {
    case "length": {
      const n = displayLength(value);
      if (rule.min !== undefined && n < rule.min) return `长度需不少于 ${rule.min} 位（当前 ${n} 位）`;
      if (rule.max !== undefined && n > rule.max) return `长度需不超过 ${rule.max} 位（当前 ${n} 位）`;
      return `长度需在 ${rule.min ?? 0}–${rule.max ?? "∞"} 位之间（当前 ${n} 位）`;
    }
    case "range": {
      if (value.trim() === "") return "必须是数字";
      if (!Number.isFinite(Number(value))) return `“${value}” 不是有效数字`;
      return `数值需在 ${rule.min ?? "-∞"}–${rule.max ?? "∞"} 之间（当前 ${value}）`;
    }
    case "regex":
      return `格式不匹配 /${rule.pattern}/${rule.flags ?? ""}`;
    case "mask":
      return `格式不匹配掩码 ${rule.mask}`;
  }
}

/** Checks one printed value against a list of rules. Configuration mistakes
 *  (an invalid regex or an empty mask) never block a print: they surface as a
 *  warning so the operator sees the rule is broken without losing the job. */
export function validateFieldValue(value: string, rules: readonly FieldRule[] | undefined): FieldRuleViolation[] {
  if (!rules || rules.length === 0) return [];
  const out: FieldRuleViolation[] = [];
  for (const [ruleIndex, rule] of rules.entries()) {
    const severity = rule.severity ?? "error";
    if (rule.type === "length") {
      const n = displayLength(value);
      const low = rule.min !== undefined && n < rule.min;
      const high = rule.max !== undefined && n > rule.max;
      if (low || high) out.push({ ruleIndex, rule, message: ruleMessage(rule, value), severity });
      continue;
    }
    if (rule.type === "range") {
      const n = Number(value);
      const badNumber = value.trim() === "" || !Number.isFinite(n);
      const low = rule.min !== undefined && n < rule.min;
      const high = rule.max !== undefined && n > rule.max;
      if (badNumber || low || high) out.push({ ruleIndex, rule, message: ruleMessage(rule, value), severity });
      continue;
    }
    if (rule.type === "regex") {
      let re: RegExp;
      try {
        re = new RegExp(rule.pattern, rule.flags);
      } catch {
        out.push({
          ruleIndex,
          rule,
          message: `校验正则无效：/${rule.pattern}/${rule.flags ?? ""}`,
          severity: "warning",
        });
        continue;
      }
      if (!re.test(value)) out.push({ ruleIndex, rule, message: ruleMessage(rule, value), severity });
      continue;
    }
    const source = maskToRegExpSource(rule.mask);
    if (source === null) {
      out.push({ ruleIndex, rule, message: "校验掩码为空", severity: "warning" });
      continue;
    }
    let re: RegExp;
    try {
      re = new RegExp(source);
    } catch {
      out.push({ ruleIndex, rule, message: `校验掩码无效：${rule.mask}`, severity: "warning" });
      continue;
    }
    if (!re.test(value)) out.push({ ruleIndex, rule, message: ruleMessage(rule, value), severity });
  }
  return out;
}

/** Most severe level among violations, null when the value passes. */
export function worstRuleSeverity(
  violations: readonly FieldRuleViolation[],
): "error" | "warning" | null {
  if (violations.length === 0) return null;
  return violations.some((v) => v.severity === "error") ? "error" : "warning";
}