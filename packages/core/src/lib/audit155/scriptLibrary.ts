import { runScript, type ScriptHookName, type ScriptRunEnv, type ScriptRunOptions } from "../scriptEngine";
import { evaluateBooleanCondition } from "./namedFormula";
import { isGroup, type LabelObject } from "../../types/Group";
import type { NamedFormula } from "./namedFormula";

/** #262 共享脚本库条目（外部 .bas/.js 文件或内置公共函数库）。 */
export interface SharedScriptModule {
  id: string;
  name: string;
  source: string;
  enabled: boolean;
}

export interface CompiledLibrary {
  source: string;
  includedNames: string[];
  warnings: string[];
}

/** 支持在脚本中写 #include "模块名" 或 import "模块名" 引入共享库，带循环引用与重复包含去重保护。 */
export function compileSharedScriptLibrary(
  entrySource: string,
  modules: readonly SharedScriptModule[],
): CompiledLibrary {
  const byName = new Map<string, SharedScriptModule>();
  for (const m of modules) {
    if (m.enabled) byName.set(m.name.trim().toLowerCase(), m);
  }
  const included = new Set<string>();
  const includedNames: string[] = [];
  const warnings: string[] = [];

  const expand = (src: string, stack: readonly string[]): string => {
    const lines = src.split(/\r?\n/);
    const out: string[] = [];
    for (const line of lines) {
      const m = line.match(/^\s*(?:#include|include|import)\s*\(?["']([^"']+)["']\)?/i);
      if (m && m[1]) {
        const key = m[1].trim().toLowerCase();
        const mod = byName.get(key);
        if (!mod) {
          warnings.push(`共享脚本库未找到：${m[1]}`);
          continue;
        }
        if (stack.includes(key)) {
          warnings.push(`共享脚本库循环引用已跳过：${[...stack, key].join(" -> ")}`);
          continue;
        }
        if (included.has(key)) continue;
        included.add(key);
        includedNames.push(mod.name);
        out.push(`// --- shared: ${mod.name} ---`);
        out.push(expand(mod.source, [...stack, key]));
        out.push(`// --- end shared: ${mod.name} ---`);
        continue;
      }
      out.push(line);
    }
    return out.join("\n");
  };

  return { source: expand(entrySource, ["__main__"]), includedNames, warnings };
}

/** #257 多事件触发点：BarTender 风格的事件列表映射到引擎原生 hook 并透传 event 参数。 */
export interface ScriptEventDef {
  id: string;
  label: string;
  nativeHook: ScriptHookName;
  description: string;
}

export const EXTENDED_SCRIPT_EVENTS: readonly ScriptEventDef[] = [
  { id: "onDocumentOpen", label: "文档打开 (OnDocumentOpen)", nativeHook: "onRecord", description: "模板加载或打开时执行初始化" },
  { id: "onIdenticalDataSourceInit", label: "同源初始化 (OnIdenticalDataSourceInit)", nativeHook: "onRecord", description: "同一数据源多对象共享数据初始化" },
  { id: "onNewRecord", label: "新记录开始 (OnNewRecord)", nativeHook: "onRecord", description: "每条新数据记录载入前" },
  { id: "onRecord", label: "记录处理 (OnRecord)", nativeHook: "onRecord", description: "对当前记录字段进行计算与清洗" },
  { id: "onProcess", label: "处理数据时 (OnProcessData)", nativeHook: "onProcess", description: "变换管线处理值（value 变量）" },
  { id: "onPostProcessData", label: "后处理数据 (OnPostProcessData)", nativeHook: "onProcess", description: "数据格式校验与修正" },
  { id: "onBeforePrint", label: "打印前 (OnBeforePrint)", nativeHook: "onRecord", description: "打印任务下发前检查份数与打印机" },
  { id: "onPostPrint", label: "打印后 (OnPostPrint)", nativeHook: "onPostPrint", description: "打印完成后回写计数器或日志" },
];

export function mapExtendedEventToHook(eventId: string): ScriptHookName {
  return EXTENDED_SCRIPT_EVENTS.find((e) => e.id === eventId)?.nativeHook ?? "onRecord";
}

export type ScriptErrorBranch = "hashError" | "empty" | "custom" | "abort" | "skipRecord";

export interface RunScriptPolicyOptions extends ScriptRunOptions {
  libraries?: readonly SharedScriptModule[];
  errorBranch?: ScriptErrorBranch;
  customErrorText?: string;
  printerName?: string;
  printQuantity?: number;
  extendedEvent?: string;
  namedFormulas?: readonly NamedFormula[];
}

export interface ScriptPolicyResult {
  ok: boolean;
  handled: boolean;
  aborted: boolean;
  skippedRecord: boolean;
  value: string;
  record?: Record<string, string>;
  variables?: Record<string, string>;
  errorText?: string;
  logs: string[];
  includedLibraries: string[];
}

/** #259 脚本内读/写打印机属性与变量（printer / copies 注入环境）；#261 错误分支策略；#262 共享库合并。 */
export function runScriptWithPolicy(
  source: string,
  env: ScriptRunEnv,
  opts: RunScriptPolicyOptions = {},
): ScriptPolicyResult {
  const combined = compileSharedScriptLibrary(source, opts.libraries ?? []);
  const fullEnv: ScriptRunEnv = {
    ...env,
    printer: opts.printerName ?? env.printer,
    copies: opts.printQuantity ?? env.copies,
  };
  const res = runScript(combined.source, fullEnv, {
    ...opts,
    event: opts.extendedEvent ?? opts.event,
  });
  const base = {
    record: res.record,
    variables: res.variables,
    logs: [...res.logs, ...combined.warnings],
    includedLibraries: combined.includedNames,
  };
  if (res.ok) {
    const v = res.value !== undefined ? String(res.value) : res.output !== undefined ? String(res.output) : "";
    return { ...base, ok: true, handled: false, aborted: false, skippedRecord: false, value: v };
  }
  const errorText = res.error ? `${res.error.message} (第 ${res.error.line} 行)` : "脚本运行失败";
  const branch = opts.errorBranch ?? "hashError";
  switch (branch) {
    case "abort":
      return { ...base, ok: false, handled: false, aborted: true, skippedRecord: false, value: "", errorText };
    case "skipRecord":
      return { ...base, ok: false, handled: true, aborted: false, skippedRecord: true, value: "", errorText };
    case "empty":
      return { ...base, ok: false, handled: true, aborted: false, skippedRecord: false, value: "", errorText };
    case "custom":
      return { ...base, ok: false, handled: true, aborted: false, skippedRecord: false, value: opts.customErrorText ?? "#错误#", errorText };
    case "hashError":
    default:
      return { ...base, ok: false, handled: true, aborted: false, skippedRecord: false, value: "#ERROR#", errorText };
  }
}

/** #270 条件控制对象属性（是否打印、位置 X/Y 偏移、字号缩放、颜色、旋转、隐藏）。 */
export interface ObjectPropertyRule {
  id: string;
  enabled: boolean;
  targetIds?: string[];
  condition: string;
  xOffsetMm?: number;
  yOffsetMm?: number;
  fontScalePct?: number;
  rotationDeg?: number;
  color?: string;
  hidden?: boolean;
}

export interface ApplyRulesResult {
  objects: LabelObject[];
  matchedObjectIds: string[];
  appliedRules: string[];
  warnings: string[];
}

function contentOf(o: LabelObject): string {
  const p = (((o as unknown as { props?: Record<string, unknown> }).props) ?? {}) as { content?: unknown; text?: unknown };
  if (typeof p.content === "string") return p.content;
  if (typeof p.text === "string") return p.text;
  return "";
}

export function applyObjectPropertyRules(
  objects: readonly LabelObject[],
  rules: readonly ObjectPropertyRule[],
  variables: Record<string, string>,
  dpmm: number,
): ApplyRulesResult {
  const activeRules = rules.filter((r) => r.enabled && r.condition.trim());
  const matched = new Set<string>();
  const appliedRuleIds: string[] = [];
  const warnings: string[] = [];

  const next = objects.map((o) => {
    if (isGroup(o)) return o;
      let item: LabelObject = { ...o };
    for (const r of activeRules) {
      if (r.targetIds && r.targetIds.length > 0 && !r.targetIds.includes(item.id)) continue;
      const lookup = (name: string): string | undefined => {
        if (name === "content" || name === "value" || name === "text") return contentOf(item);
        if (name === "x") return String(item.x / dpmm);
        if (name === "y") return String(item.y / dpmm);
        if (name === "rotation") return String(item.rotation ?? 0);
        return variables[name];
      };
      const ok = evaluateBooleanCondition(r.condition, lookup);
      if (!ok) continue;
      matched.add(item.id);
      if (!appliedRuleIds.includes(r.id)) appliedRuleIds.push(r.id);

      const baseX = item.x;
      const baseY = item.y;
      const patchProps: Record<string, unknown> = { ...((item as unknown as { props?: Record<string, unknown> }).props ?? {}) };
      if (r.fontScalePct !== undefined && r.fontScalePct !== 100) {
        for (const k of ["fontHeight", "fontWidth", "fontSize", "size"]) {
          const cur = patchProps[k];
          if (typeof cur === "number" && cur > 0) {
            patchProps[k] = Math.max(1, Math.round(cur * r.fontScalePct / 100));
          }
        }
      }
      if (r.color && typeof patchProps.color === "string") patchProps.color = r.color;
      if (r.color && !("color" in patchProps)) patchProps.color = r.color;
      const changes: Partial<LabelObject> & { props?: object } = { props: patchProps };
      if (r.xOffsetMm !== undefined) changes.x = baseX + Math.round(r.xOffsetMm * dpmm);
      if (r.yOffsetMm !== undefined) changes.y = baseY + Math.round(r.yOffsetMm * dpmm);
      if (r.rotationDeg !== undefined) changes.rotation = r.rotationDeg;
      if (r.hidden !== undefined) {
        changes.includeInExport = !r.hidden;
        changes.visible = !r.hidden;
      }
      item = { ...item, ...changes } as LabelObject;
    }
    return item;
  });

  return { objects: next, matchedObjectIds: Array.from(matched), appliedRules: appliedRuleIds, warnings };
}
