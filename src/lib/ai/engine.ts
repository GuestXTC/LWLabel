import { getAllLeaves } from "@lwlabel/core/types/Group";
import type { DesignDoc } from "@lwlabel/core/lib/designOps";
import { selectEditorFrozen, useLabelStore } from "../../store/labelStore";
import { AiCallError, streamAiChat } from "./api";
import { chatCandidateSchemes } from "./providers";
import { buildFieldMappingJsonSchema, buildModifyOpsJsonSchema } from "./opsSchema";
import {
  buildTemplateJsonSchema,
  MAPPING_PROMPT,
  MODIFY_OPS_PROMPT,
  TEMPLATE_SCHEMA_PROMPT,
  type TemplateDocument,
} from "./templateSchema";
import type { AiConfig, AiMessage, AiScheme, AiTaskKind, AiUsage } from "./types";
import {
  parseModelJson,
  validateAiOutput,
  type AiValidation,
  type AiValidationContext,
  type ValidatedAiResult,
} from "./validate";

export interface TokenEstimate {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  exact: boolean;
}

export interface AiRunSuccess {
  ok: true;
  task: AiTaskKind;
  result: ValidatedAiResult;
  rawText: string;
  schemeName: string;
  attempts: number;
  retries: number;
  tokenEstimate: TokenEstimate;
  promptChars: number;
  contextLimit: number;
}

export interface AiRunFailure {
  ok: false;
  task: AiTaskKind;
  errors: string[];
  rawText: string;
  schemeName?: string;
  attempts: number;
  retries: number;
  tokenEstimate: TokenEstimate;
  promptChars: number;
  contextLimit: number;
  errorKind: "validation" | "provider" | "config" | "aborted";
}

export type AiRunResult = AiRunSuccess | AiRunFailure;

export interface AiRunCallbacks {
  /** Cumulative text of the attempt currently streaming (cleared on retry/fallback). */
  onDraft?: (text: string) => void;
  /** Called when an attempt starts / a fallback scheme is selected. */
  onAttempt?: (info: { attempt: number; schemeName: string; fallbackFrom?: string; reason?: string }) => void;
  /** Called after a validation failure that will be retried. */
  onRetry?: (errors: string[], attempt: number) => void;
  signal?: AbortSignal;
}

/** Rough token estimate: CJK ~1 token/char, Latin ~4 chars/token. */
export function estimateTokens(text: string): number {
  let cjk = 0;
  let other = 0;
  for (const ch of text) {
    if ((ch.codePointAt(0) ?? 0) >= 0x2e80) cjk += 1;
    else other += 1;
  }
  return Math.ceil(cjk + other / 4);
}

export function currentValidationContext(): AiValidationContext {
  const state = useLabelStore.getState();
  const doc: DesignDoc = {
    label: state.label,
    pages: state.pages,
    variables: state.variables,
    columnMapping: state.columnMapping,
  };
  return {
    baseLabel: state.label,
    doc,
    datasetHeaders: state.dataset?.headers ?? [],
  };
}

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 24))}\n…（已按上下文上限截断）`;
}

const CONTEXT_TRUNCATED_NOTE = "已按上下文上限截断";

/** Shrink a JSON context object while keeping it valid JSON. Prefer dropping
 *  array tails and shortening long strings over slicing the serialized text. */
function fitJsonContext(value: unknown, maxChars: number): string {
  const full = JSON.stringify(value, null, 1);
  if (full.length <= maxChars) return full;
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return truncate(JSON.stringify(value), maxChars);
  }
  const obj = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  obj._note = CONTEXT_TRUNCATED_NOTE;
  let out = JSON.stringify(obj);
  if (out.length <= maxChars) return out;

  const halveLargestArray = (): boolean => {
    const holder: { array: unknown[] | null; parent: Record<string, unknown> | null } = {
      array: null,
      parent: null,
    };
    const walk = (node: unknown, parent: Record<string, unknown> | null): void => {
      if (Array.isArray(node)) {
        if (node.length > 1 && (!holder.array || node.length > holder.array.length)) {
          holder.array = node;
          holder.parent = parent;
        }
        for (const child of node) walk(child, null);
      } else if (node && typeof node === "object") {
        for (const child of Object.values(node)) walk(child, node as Record<string, unknown>);
      }
    };
    walk(obj, null);
    const array = holder.array;
    if (!array) return false;
    const drop = Math.max(1, Math.floor(array.length / 2));
    array.splice(array.length - drop, drop);
    if (holder.parent && typeof holder.parent.omitted === "number") {
      holder.parent.omitted += drop;
    }
    return true;
  };

  const capStrings = (limit: number): boolean => {
    let changed = false;
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) {
        for (let i = 0; i < node.length; i++) {
          if (typeof node[i] === "string" && (node[i] as string).length > limit) {
            node[i] = `${(node[i] as string).slice(0, limit)}…`;
            changed = true;
          } else walk(node[i]);
        }
      } else if (node && typeof node === "object") {
        const record = node as Record<string, unknown>;
        for (const key of Object.keys(record)) {
          if (key === "_note") continue;
          const v = record[key];
          if (typeof v === "string" && v.length > limit) {
            record[key] = `${v.slice(0, limit)}…`;
            changed = true;
          } else walk(v);
        }
      }
    };
    walk(obj);
    return changed;
  };

  for (let guard = 0; guard < 80 && out.length > maxChars; guard++) {
    if (!halveLargestArray()) break;
    out = JSON.stringify(obj);
  }
  for (const limit of [120, 48, 20]) {
    if (out.length <= maxChars) break;
    if (capStrings(limit)) out = JSON.stringify(obj);
  }
  if (out.length <= maxChars) return out;

  // Last resort: keep only top-level fields that fit alongside the marker.
  const minimal: Record<string, unknown> = { _note: CONTEXT_TRUNCATED_NOTE };
  for (const [key, v] of Object.entries(obj)) {
    if (key === "_note") continue;
    const candidate = { ...minimal, [key]: v };
    if (JSON.stringify(candidate).length <= maxChars) minimal[key] = v;
  }
  return JSON.stringify(minimal);
}

function fitContextText(text: string, maxChars: number): string {
  try {
    return fitJsonContext(JSON.parse(text), maxChars);
  } catch {
    return truncate(text, maxChars);
  }
}

function compactProps(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (k === "rawGf" || k === "_gfaCache" || k === "serial" || k === "preSerialContent") continue;
    if (typeof v === "string" && v.length > 300) out[k] = `${v.slice(0, 300)}…`;
    else out[k] = v;
  }
  return out;
}

export function designSummaryForPrompt(ctx: AiValidationContext): string {
  const { doc } = ctx;
  const pages = doc.pages.map((page, pageIndex) => {
    const leaves = getAllLeaves(page.objects);
    return {
      pageIndex,
      elements: leaves.slice(0, 150).map((leaf) => ({
        id: leaf.id,
        type: leaf.type,
        x: leaf.x,
        y: leaf.y,
        ...(leaf.positionType ? { positionType: leaf.positionType } : {}),
        ...(leaf.fieldJustify ? { fieldJustify: leaf.fieldJustify } : {}),
        props: compactProps(leaf.props as unknown as Record<string, unknown>),
      })),
      omitted: Math.max(0, leaves.length - 150),
    };
  });
  const state = useLabelStore.getState();
  const mappingByColumn: Record<string, string> = {};
  if (doc.columnMapping) {
    for (const [varId, column] of Object.entries(doc.columnMapping.bindings)) {
      const variable = doc.variables.find((v) => v.id === varId);
      if (variable) mappingByColumn[column] = variable.name;
    }
  }
  return JSON.stringify(
    {
      paper: {
        widthMm: doc.label.widthMm,
        heightMm: doc.label.heightMm,
        dpmm: doc.label.dpmm,
        widthDots: Math.round(doc.label.widthMm * doc.label.dpmm),
        heightDots: Math.round(doc.label.heightMm * doc.label.dpmm),
        unit: "dots",
      },
      currentPageIndex: state.currentPageIndex,
      pages,
      variables: doc.variables.map((v) => ({
        name: v.name,
        defaultValue: v.defaultValue,
        ...(v.comment ? { comment: v.comment } : {}),
      })),
      columnMapping: mappingByColumn,
    },
    null,
    1,
  );
}

function mappingSummaryForPrompt(ctx: AiValidationContext): string {
  const state = useLabelStore.getState();
  const mappingByColumn: Record<string, string> = {};
  if (ctx.doc.columnMapping) {
    for (const [varId, column] of Object.entries(ctx.doc.columnMapping.bindings)) {
      const variable = ctx.doc.variables.find((v) => v.id === varId);
      if (variable) mappingByColumn[column] = variable.name;
    }
  }
  return JSON.stringify(
    {
      variables: ctx.doc.variables.map((v) => ({
        name: v.name,
        defaultValue: v.defaultValue,
        ...(v.comment ? { comment: v.comment } : {}),
      })),
      columns: ctx.datasetHeaders,
      currentMapping: mappingByColumn,
      sampleRows: (state.dataset?.rows ?? []).slice(0, 3).map((row) =>
        Object.fromEntries(ctx.datasetHeaders.slice(0, 20).map((h, i) => [h, row[i] ?? ""])),
      ),
    },
    null,
    1,
  );
}

export interface BuiltPrompt {
  messages: AiMessage[];
  schema: object;
  promptChars: number;
  /** Task rules + JSON schema only, without the appended context block. */
  taskPrompt: string;
}

/** Build the system+user prompt for a task with the current design/dataset
 *  context trimmed to the configured character budget. */
export function buildTaskPrompt(
  task: AiTaskKind,
  instruction: string,
  ctx: AiValidationContext,
  config: AiConfig,
): BuiltPrompt {
  const limit = Math.max(2000, config.maxContextChars || 12000);
  const common =
    "你是 LWLabel 标签软件内置的 AI 助手。你只能输出符合约定结构的 JSON，不能直接操作画布、不能输出 ZPL 指令或解释文字。" +
    "语言跟随用户指令；标签上的文字内容用用户的语言。";
  let taskPrompt: string;
  let schema: object;
  let context: string;
  if (task === "create") {
    taskPrompt = `${common}\n\n${TEMPLATE_SCHEMA_PROMPT}`;
    schema = buildTemplateJsonSchema();
    // Giving the current paper helps "按当前尺寸做一个..." without sending the whole library.
    context = JSON.stringify(
      {
        currentPaper: {
          widthMm: ctx.doc.label.widthMm,
          heightMm: ctx.doc.label.heightMm,
          dpmm: ctx.doc.label.dpmm,
        },
        ...(ctx.datasetHeaders.length > 0 ? { datasetColumns: ctx.datasetHeaders } : {}),
        existingVariables: ctx.doc.variables.map((v) => v.name),
      },
      null,
      1,
    );
  } else if (task === "modify") {
    taskPrompt = `${common}\n\n${MODIFY_OPS_PROMPT}`;
    schema = buildModifyOpsJsonSchema();
    context = designSummaryForPrompt(ctx);
  } else {
    taskPrompt = `${common}\n\n${MAPPING_PROMPT}`;
    schema = buildFieldMappingJsonSchema();
    context = mappingSummaryForPrompt(ctx);
  }
  const instructionBlock = `\n\n【用户指令】\n${instruction.trim()}`;
  const fixedChars = taskPrompt.length + instructionBlock.length + 80;
  const contextBudget = Math.max(500, limit - fixedChars);
  const contextBlock = context ? `\n\n【当前上下文】\n${fitContextText(context, contextBudget)}` : "";
  const system: AiMessage = { role: "system", content: taskPrompt + contextBlock };
  const user: AiMessage = { role: "user", content: instruction.trim() };
  const promptChars = system.content.length + user.content.length;
  return { messages: [system, user], schema, promptChars, taskPrompt };
}

const CONTEXT_BLOCK_MARKER = "\n\n【当前上下文】\n";

function compactAssistantForRetry(raw: string): string {
  try {
    return JSON.stringify(parseModelJson(raw));
  } catch {
    return raw.trim();
  }
}

/** Keep retry prompts on budget without cutting schema rules or dropping the
 *  model's previous output: shrink only the context block, compact the last
 *  assistant JSON, and keep the original user instruction + correction. */
export function fitRetryMessages(built: BuiltPrompt, messages: AiMessage[], limit: number): AiMessage[] {
  const totalChars = messages.reduce((n, m) => n + m.content.length, 0);
  if (totalChars <= limit) return messages;
  const system = messages[0];
  const originalUser = messages[1];
  const assistant = messages[messages.length - 2];
  const correction = messages[messages.length - 1];
  if (!system || !originalUser || !assistant || !correction || assistant.role !== "assistant") {
    return messages;
  }
  const assistantContent = compactAssistantForRetry(assistant.content);
  const baseSystem = built.taskPrompt;
  const contextMarkerIndex = system.content.indexOf(CONTEXT_BLOCK_MARKER);
  const rawContext =
    contextMarkerIndex >= 0 ? system.content.slice(contextMarkerIndex + CONTEXT_BLOCK_MARKER.length) : "";
  const fixedChars =
    baseSystem.length + originalUser.content.length + assistantContent.length + correction.content.length;
  const remaining = limit - fixedChars - CONTEXT_BLOCK_MARKER.length;
  let systemContent = baseSystem;
  if (rawContext && remaining >= 120) {
    const fitted = fitContextText(rawContext, remaining);
    if (fitted) systemContent = `${baseSystem}${CONTEXT_BLOCK_MARKER}${fitted}`;
  }
  return [
    { ...system, content: systemContent },
    originalUser,
    { role: "assistant", content: assistantContent },
    { ...correction },
  ];
}

function isFallbackable(code: string): boolean {
  return [
    "network",
    "timeout",
    "rate_limited",
    "server_error",
    "not_found",
    "invalid_response",
    "bad_request",
    "config",
    "invoke_failed",
  ].includes(code);
}

interface OneCallResult {
  content: string;
  scheme: AiScheme;
  usage?: AiUsage | null;
}

async function callWithFallback(
  candidates: AiScheme[],
  messages: AiMessage[],
  schema: object,
  attemptNo: number,
  callbacks: AiRunCallbacks,
): Promise<OneCallResult> {
  if (candidates.length === 0) {
    throw new AiCallError("config", "尚未配置可用的对话方案，请打开 AI 设置添加并选择默认方案");
  }
  let lastError: unknown;
  for (let i = 0; i < candidates.length; i++) {
    const scheme = candidates[i];
    if (!scheme) continue;
    if (callbacks.signal?.aborted) throw new AiCallError("aborted", "已取消");
    let draft = "";
    callbacks.onAttempt?.({
      attempt: attemptNo,
      schemeName: scheme.name,
      ...(i > 0
        ? {
            fallbackFrom: candidates[i - 1]?.name ?? "",
            reason: lastError instanceof Error ? lastError.message : "不可用",
          }
        : {}),
    });
    try {
      const res = await streamAiChat(scheme.id, messages, {
        schema,
        signal: callbacks.signal,
        onDelta: (delta) => {
          draft += delta;
          callbacks.onDraft?.(draft);
        },
      });
      if (res.content.trim() === "") {
        throw new AiCallError("invalid_response", "模型返回了空内容");
      }
      return { content: res.content, scheme, usage: res.usage };
    } catch (err) {
      lastError = err;
      const code = err instanceof AiCallError ? err.code : "network";
      if (code === "aborted") throw err;
      const hasFallback = i < candidates.length - 1;
      if (!hasFallback || !isFallbackable(code)) throw err;
      // Otherwise loop: next configured scheme takes over automatically.
    }
  }
  throw lastError instanceof Error ? lastError : new AiCallError("network", "所有方案均不可用");
}

function addUsage(total: TokenEstimate, usage: AiUsage | null | undefined, promptText: string, outputText: string): TokenEstimate {
  if (usage && (usage.promptTokens != null || usage.completionTokens != null || usage.totalTokens != null)) {
    const input = usage.promptTokens ?? estimateTokens(promptText);
    const output = usage.completionTokens ?? estimateTokens(outputText);
    const outTotal = usage.totalTokens ?? input + output;
    return {
      inputTokens: total.inputTokens + input,
      outputTokens: total.outputTokens + output,
      totalTokens: total.totalTokens + outTotal,
      exact: total.exact,
    };
  }
  const input = estimateTokens(promptText);
  const output = estimateTokens(outputText);
  return {
    inputTokens: total.inputTokens + input,
    outputTokens: total.outputTokens + output,
    totalTokens: total.totalTokens + input + output,
    exact: false,
  };
}

export async function runAiTask(
  task: AiTaskKind,
  instruction: string,
  config: AiConfig,
  callbacks: AiRunCallbacks = {},
): Promise<AiRunResult> {
  const ctx = currentValidationContext();
  const retriesAllowed = Math.max(0, Math.min(3, Math.round(config.maxRetries ?? 1)));
  let candidates = chatCandidateSchemes(config);
  const built = buildTaskPrompt(task, instruction, ctx, config);
  let messages: AiMessage[] = [...built.messages];
  let totalUsage: TokenEstimate = { inputTokens: 0, outputTokens: 0, totalTokens: 0, exact: true };
  let lastRaw = "";
  let lastErrors: string[] = [];
  let lastScheme: string | undefined;
  let attempts = 0;

  const baseFailure = (errorKind: AiRunFailure["errorKind"], errors: string[], schemeName?: string): AiRunFailure => ({
    ok: false,
    task,
    errors,
    rawText: lastRaw,
    schemeName: schemeName ?? lastScheme,
    attempts,
    retries: Math.max(0, attempts - 1),
    tokenEstimate: totalUsage,
    promptChars: built.promptChars,
    contextLimit: config.maxContextChars,
    errorKind,
  });

  if (candidates.length === 0) {
    return baseFailure("config", ["尚未配置可用的对话方案，请打开 AI 设置添加方案（在线或本地）并设置默认对话方案"]);
  }

  for (let attempt = 1; attempt <= retriesAllowed + 1; attempt++) {
    attempts = attempt;
    const promptText = messages.map((m) => m.content).join("\n");
    let call: OneCallResult;
    try {
      call = await callWithFallback(candidates, messages, built.schema, attempt, callbacks);
    } catch (e) {
      const aborted = e instanceof AiCallError && e.code === "aborted";
      const message = e instanceof Error ? e.message : String(e);
      return baseFailure(aborted ? "aborted" : "provider", [message]);
    }
    totalUsage = addUsage(totalUsage, call.usage, promptText, call.content);
    lastRaw = call.content;
    lastScheme = call.scheme.name;
    // Later validation-repair attempts stay on the scheme that just answered,
    // instead of hitting a dead primary again on every retry.
    candidates = [call.scheme, ...candidates.filter((x) => x.id !== call.scheme.id)];
    const validation: AiValidation = validateAiOutput(task, call.content, ctx);
    if (validation.ok) {
      return {
        ok: true,
        task,
        result: validation.result,
        rawText: call.content,
        schemeName: call.scheme.name,
        attempts,
        retries: Math.max(0, attempts - 1),
        tokenEstimate: totalUsage,
        promptChars: built.promptChars,
        contextLimit: config.maxContextChars,
      };
    }
    lastErrors = validation.errors;
    if (attempt > retriesAllowed) break;
    callbacks.onRetry?.(validation.errors, attempt);
    messages = fitRetryMessages(
      built,
      [
        ...messages,
        { role: "assistant", content: call.content },
        {
          role: "user",
          content:
            `上一次输出没有通过 LWLabel 校验，请修复以下问题后重新输出完整 JSON（只输出 JSON，不要解释）：\n` +
            validation.errors.slice(0, 15).map((e, i) => `${i + 1}. ${e}`).join("\n"),
        },
      ],
      Math.max(2000, config.maxContextChars || 12000),
    );
  }
  return baseFailure("validation", lastErrors, lastScheme);
}

/** Vision-assisted template creation: send an image (data URL) plus the
 *  restore prompt to the configured chat schemes and validate the returned
 *  TemplateDocument through the same create-task validator as text AI. */
export async function runVisionTemplateTask(
  prompt: string,
  imageDataUrl: string,
  config: AiConfig,
  callbacks: AiRunCallbacks = {},
): Promise<{ ok: true; result: ValidatedAiResult; rawText: string; schemeName: string } | { ok: false; errors: string[] }> {
  const candidates = chatCandidateSchemes(config);
  if (candidates.length === 0) {
    return { ok: false, errors: ["尚未配置可用的对话方案，请打开 AI 设置添加方案（在线或本地）并设置默认对话方案"] };
  }
  const ctx = currentValidationContext();
  const retriesAllowed = Math.max(0, Math.min(2, Math.round(config.maxRetries ?? 1)));
  let messages: AiMessage[] = [
    { role: "system", content: TEMPLATE_SCHEMA_PROMPT },
    { role: "user", content: prompt, images: [imageDataUrl] },
  ];
  let lastErrors: string[] = [];
  for (let attempt = 1; attempt <= retriesAllowed + 1; attempt++) {
    let call: OneCallResult;
    try {
      call = await callWithFallback(candidates, messages, buildTemplateJsonSchema(), attempt, callbacks);
    } catch (e) {
      return { ok: false, errors: [e instanceof Error ? e.message : String(e)] };
    }
    const validation = validateAiOutput("create", call.content, ctx);
    if (validation.ok) {
      return { ok: true, result: validation.result, rawText: call.content, schemeName: call.scheme.name };
    }
    lastErrors = validation.errors;
    if (attempt > retriesAllowed) break;
    callbacks.onRetry?.(validation.errors, attempt);
    messages = [
      ...messages,
      { role: "assistant", content: call.content },
      {
        role: "user",
        content:
          "上一次输出没有通过 LWLabel 校验，请修复以下问题后重新输出完整 JSON（只输出 JSON，不要解释）：\n" +
          validation.errors.slice(0, 15).map((e, i) => `${i + 1}. ${e}`).join("\n"),
      },
    ];
  }
  return { ok: false, errors: lastErrors };
}

/** Re-validate a manually edited JSON payload (fallback when the model still
 *  fails after retries). */
export function validateManualJson(task: AiTaskKind, text: string): AiValidation {
  return validateAiOutput(task, text, currentValidationContext());
}

export type ApplyResult =
  | { ok: true; undo: "history" | "restore" | null; summary: string[] }
  | { ok: false; errors: string[] };

/** Execute a validated result in the editor: one undo step for modify/map,
 *  or a restorable design replacement for create. */
export function applyValidatedResult(result: ValidatedAiResult): ApplyResult {
  const state = useLabelStore.getState();
  if (selectEditorFrozen(state)) {
    return { ok: false, errors: ["编辑器当前被锁定（ZPL 源码或打印预览），请关闭后再应用"] };
  }
  if (result.kind === "create") {
    const applied = state.openPushedDesign(result.designText);
    if (!applied.ok) return { ok: false, errors: ["LWLabel 无法载入生成的标签设计"] };
    return { ok: true, undo: applied.restorable ? "restore" : null, summary: result.summary };
  }
  if (result.kind === "modify") {
    const applied = state.applyAgentOps(result.ops);
    if (!applied.ok) {
      return { ok: false, errors: applied.reason === "frozen" ? ["编辑器当前被锁定（ZPL 源码或打印预览），请关闭后再应用"] : applied.errors };
    }
    return { ok: true, undo: "history", summary: result.summary };
  }
  // map_fields
  if (!state.dataset) return { ok: false, errors: ["当前没有加载数据源，无法应用字段映射"] };
  state.applyMappingDraft({
    variables: result.variables,
    dataset: {
      headers: state.dataset.headers,
      rows: state.dataset.rows,
      source: state.dataset.source,
    },
    mapping: result.mapping,
    activeRowIndex: state.dataset.activeRowIndex,
  });
  return { ok: true, undo: "history", summary: result.summary };
}

/** Undo one applied result. */
export function undoAppliedResult(undo: "history" | "restore"): boolean {
  const state = useLabelStore.getState();
  if (undo === "restore") {
    if (state.replacedDesign === null) return false;
    return state.restoreReplacedDesign();
  }
  useLabelStore.temporal.getState().undo();
  return true;
}

/** Template document builder helper used by tests and preview. */
export function parseTemplateForDisplay(rawText: string): TemplateDocument | null {
  try {
    const obj = JSON.parse(rawText) as TemplateDocument;
    return obj && obj.schemaVersion === 1 && Array.isArray(obj.elements) ? obj : null;
  } catch {
    return null;
  }
}