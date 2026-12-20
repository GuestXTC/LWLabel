import { copyFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, relative, resolve } from "node:path";
import { z } from "zod";
import { exportZpl, schemaToolError, type ToolError } from "@lwlabel/headless";
import { parseBatchData, type BatchData } from "./batchData.js";

const ruleSchema = z.strictObject({
  // The id is shown in logs and status.
  id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/, "must be 1 to 64 letters, digits, - or _"),
  dir: z.string().min(1),
  /** Printer id from LWLABEL_PRINTERS; mutually optional with outDir, but at least one is required. */
  printer: z.string().min(1).optional(),
  /** Where generated ZPL files are written instead of (or before) sending. */
  outDir: z.string().min(1).optional(),
  archiveDir: z.string().min(1).optional(),
  errorDir: z.string().min(1).optional(),
  /** Design file used as the batch template when CSV/JSON data files are dropped. */
  template: z.string().min(1).optional(),
  pollMs: z.number().int().min(20).max(60_000).optional(),
  stableMs: z.number().int().min(0).max(60_000).optional(),
});

export interface HotFolderRule {
  id: string;
  dir: string;
  printer?: string;
  outDir?: string;
  archiveDir: string;
  errorDir: string;
  template?: string;
  pollMs: number;
  stableMs: number;
}

export interface HotFolderEvent {
  at: string;
  ruleId: string;
  file: string;
  outcome: "sent" | "exported" | "failed";
  detail?: string;
}

export interface HotFolderRuleStatus {
  id: string;
  dir: string;
  printer: string | null;
  outDir: string | null;
  processed: number;
  failed: number;
  pending: number;
  last?: HotFolderEvent;
}

export interface HotFolderSendMeta {
  ruleId: string;
  file: string;
}

export type HotFolderSendResult = { ok: true; detail?: string } | { ok: false; error: string };

export interface HotFolderHooks {
  /** Required when any rule names a printer. Server wires this to TCP send + print job log. */
  send?: (rule: HotFolderRule, zpl: string, meta: HotFolderSendMeta) => Promise<HotFolderSendResult>;
  log?: (line: string) => void;
}

export type ParseHotFoldersResult = { ok: true; rules: HotFolderRule[] } | ToolError;

/** Parse LWLABEL_HOT_FOLDERS JSON. Paths are resolved against cwd at startup. */
export function parseHotFolders(raw: string | undefined, cwd = process.cwd()): ParseHotFoldersResult {
  if (!raw?.trim()) return { ok: true, rules: [] };
  let listed: unknown;
  try {
    listed = JSON.parse(raw);
  } catch {
    return { ok: false, errors: ["LWLABEL_HOT_FOLDERS is not JSON"] };
  }
  const parsed = z.array(ruleSchema).safeParse(listed);
  if (!parsed.success) return schemaToolError(parsed.error, "hot folders");
  const rules: HotFolderRule[] = [];
  const ids = new Set<string>();
  for (const item of parsed.data) {
    if (ids.has(item.id)) return { ok: false, errors: [`hot folder id "${item.id}" is listed twice`] };
    if (!item.printer && !item.outDir) return { ok: false, errors: [`hot folder "${item.id}" needs a printer or an outDir`] };
    ids.add(item.id);
    const dir = resolve(cwd, item.dir);
    rules.push({
      id: item.id,
      dir,
      ...(item.printer ? { printer: item.printer } : {}),
      ...(item.outDir ? { outDir: resolve(cwd, item.outDir) } : {}),
      archiveDir: resolve(cwd, item.archiveDir ?? resolve(dir, "processed")),
      errorDir: resolve(cwd, item.errorDir ?? resolve(dir, "failed")),
      ...(item.template ? { template: resolve(cwd, item.template) } : {}),
      pollMs: item.pollMs ?? 500,
      stableMs: item.stableMs ?? 400,
    });
  }
  return { ok: true, rules };
}

const SUPPORTED = new Set([".zpl", ".prn", ".txt", ".lw", ".json", ".csv"]);

interface PendingFile {
  size: number;
  mtimeMs: number;
  firstSeen: number;
}

interface RuleState {
  processed: number;
  failed: number;
  last?: HotFolderEvent;
}


/** Whether a path lives inside a watched directory. A plain prefix check would
 *  treat `<root>/in2/job.zpl` as part of `<root>/in`. */
function isInsideDir(dir: string, file: string): boolean {
  const rel = relative(dir, file);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}

async function uniquePath(dir: string, name: string): Promise<string> {
  const first = resolve(dir, name);
  if (!existsSync(first)) return first;
  const ext = extname(name);
  const stem = name.slice(0, name.length - ext.length);
  for (let n = 1; n < 1000; n++) {
    const candidate = resolve(dir, `${stem}.${n}${ext}`);
    if (!existsSync(candidate)) return candidate;
  }
  return resolve(dir, `${stem}.${Date.now()}${ext}`);
}

async function moveFile(from: string, to: string): Promise<void> {
  await mkdir(dirname(to), { recursive: true });
  try {
    await rename(from, to);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== "EXDEV") throw err;
    await copyFile(from, to);
    await unlink(from);
  }
}

function isRawZpl(text: string): boolean {
  const head = text.replace(/^\uFEFF/, "").trimStart();
  return head.startsWith("^XA") || (head.startsWith("~") && head.includes("^XA"));
}

function parseDesignOrThrow(text: string, filename: string): unknown {
  try {
    return JSON.parse(text.replace(/^\uFEFF/, "")) as unknown;
  } catch {
    throw new Error(`${filename} is not valid JSON`);
  }
}

function looksLikeBatchJson(parsed: unknown): boolean {
  if (Array.isArray(parsed)) return parsed.every((entry) => entry !== null && typeof entry === "object" && !Array.isArray(entry));
  if (!parsed || typeof parsed !== "object") return false;
  const obj = parsed as Record<string, unknown>;
  return Array.isArray(obj.headers) && Array.isArray(obj.rows) && !("pages" in obj);
}

interface PreparedPayload {
  zpl: string;
  /** Extra files that belong to this job (a sibling CSV consumed as batch data). */
  consumed: string[];
}

function exportDesign(design: unknown, _filename: string, batch?: BatchData): string {
  const result = exportZpl(design, batch ? { batch: { headers: batch.headers, rows: batch.rows } } : {});
  if (!result.ok) throw new Error(`export failed: ${result.errors.join("; ")}`);
  return result.zpl;
}

async function preparePayload(rule: HotFolderRule, file: string): Promise<PreparedPayload> {
  const name = basename(file);
  const lower = name.toLowerCase();
  const text = await readFile(file, "utf8");
  const ext = extname(lower);

  if (ext === ".csv") {
    if (!rule.template) throw new Error("CSV data needs a template design (template/templatePath)");
    const batch = parseBatchData(name, text);
    if (!batch.ok) throw new Error(batch.error);
    const templateText = await readFile(rule.template, "utf8");
    return { zpl: exportDesign(parseDesignOrThrow(templateText, basename(rule.template)), basename(rule.template), batch.value), consumed: [] };
  }

  if (ext === ".zpl" || ext === ".prn" || ext === ".txt") {
    if (!isRawZpl(text)) throw new Error(`${name} does not look like ZPL (missing ^XA)`);
    return { zpl: text, consumed: [] };
  }

  if (ext === ".lw" || ext === ".json") {
    const parsed = parseDesignOrThrow(text, name);
    if (rule.template && looksLikeBatchJson(parsed)) {
      const batch = parseBatchData(name, text);
      if (!batch.ok) throw new Error(batch.error);
      const templateText = await readFile(rule.template, "utf8");
      return { zpl: exportDesign(parseDesignOrThrow(templateText, basename(rule.template)), basename(rule.template), batch.value), consumed: [] };
    }
    const sibling = file.slice(0, file.length - extname(file).length) + ".csv";
    if (existsSync(sibling)) {
      const siblingText = await readFile(sibling, "utf8");
      const batch = parseBatchData(basename(sibling), siblingText);
      if (!batch.ok) throw new Error(batch.error);
      return { zpl: exportDesign(parsed, name, batch.value), consumed: [sibling] };
    }
    return { zpl: exportDesign(parsed, name), consumed: [] };
  }

  throw new Error(`unsupported hot-folder file type: ${name}`);
}

/** Polling hot-folder processor. Files are picked up only after their size
 *  and mtime have been stable across two scans, so partial writes are skipped. */
export class HotFolderService {
  private readonly rules: HotFolderRule[];
  private readonly hooks: HotFolderHooks;
  private readonly pending = new Map<string, PendingFile>();
  private readonly states = new Map<string, RuleState>();
  private timer: NodeJS.Timeout | null = null;
  private active: Promise<void> | null = null;

  constructor(rules: HotFolderRule[], hooks: HotFolderHooks = {}) {
    this.rules = rules;
    this.hooks = hooks;
    for (const rule of rules) this.states.set(rule.id, { processed: 0, failed: 0 });
  }

  start(): void {
    if (this.timer || this.rules.length === 0) return;
    const pollMs = Math.min(...this.rules.map((rule) => rule.pollMs));
    this.timer = setInterval(() => {
      void this.scanOnce();
    }, pollMs);
    this.timer.unref?.();
    void this.scanOnce();
  }

  stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    return this.active ?? Promise.resolve();
  }

  scanOnce(now = Date.now()): Promise<void> {
    if (this.active) return this.active;
    this.active = this.doScan(now).finally(() => {
      this.active = null;
    });
    return this.active;
  }

  status(): HotFolderRuleStatus[] {
    const pendingByRule = new Map<string, number>();
    for (const [file, state] of this.pending) {
      void state;
      const rule = this.rules.find((r) => isInsideDir(r.dir, file));
      if (rule) pendingByRule.set(rule.id, (pendingByRule.get(rule.id) ?? 0) + 1);
    }
    return this.rules.map((rule) => {
      const state = this.states.get(rule.id) ?? { processed: 0, failed: 0 };
      return {
        id: rule.id,
        dir: rule.dir,
        printer: rule.printer ?? null,
        outDir: rule.outDir ?? null,
        processed: state.processed,
        failed: state.failed,
        pending: pendingByRule.get(rule.id) ?? 0,
        ...(state.last ? { last: state.last } : {}),
      };
    });
  }

  private log(line: string): void {
    if (this.hooks.log) this.hooks.log(line);
    else process.stderr.write(`${line}\n`);
  }

  private async doScan(now: number): Promise<void> {
    for (const rule of this.rules) {
      let entries;
      try {
        entries = await readdir(rule.dir, { withFileTypes: true });
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") this.log(`[hot-folder:${rule.id}] cannot read ${rule.dir}: ${(err as Error).message}`);
        continue;
      }
      const seen = new Set<string>();
      const names = new Set(entries.filter((entry) => entry.isFile()).map((entry) => entry.name.toLowerCase()));
      for (const entry of entries) {
        if (!entry.isFile()) continue;
        if (entry.name.startsWith(".")) continue;
        const ext = extname(entry.name).toLowerCase();
        if (!SUPPORTED.has(ext)) continue;
        // A CSV next to a design file is that design's batch data, not a standalone job.
        if (ext === ".csv") {
          const stem = entry.name.slice(0, entry.name.length - ext.length).toLowerCase();
          if (names.has(`${stem}.lw`) || names.has(`${stem}.json`)) continue;
        }
        const file = resolve(rule.dir, entry.name);
        seen.add(file);
        let info;
        try {
          info = await stat(file);
        } catch {
          continue;
        }
        if (info.size === 0) continue;
        const pending = this.pending.get(file);
        if (!pending || pending.size !== info.size || pending.mtimeMs !== info.mtimeMs) {
          this.pending.set(file, { size: info.size, mtimeMs: info.mtimeMs, firstSeen: now });
          continue;
        }
        if (now - pending.firstSeen < rule.stableMs) continue;
        this.pending.delete(file);
        await this.processOne(rule, file);
      }
      for (const file of [...this.pending.keys()]) {
        if (isInsideDir(rule.dir, file) && !seen.has(file)) this.pending.delete(file);
      }
    }
  }

  private async processOne(rule: HotFolderRule, file: string): Promise<void> {
    const name = basename(file);
    const state = this.states.get(rule.id) ?? { processed: 0, failed: 0 };
    this.states.set(rule.id, state);
    let consumed: string[] = [];
    try {
      const prepared = await preparePayload(rule, file);
      consumed = prepared.consumed;
      const details: string[] = [];

      if (rule.outDir) {
        await mkdir(rule.outDir, { recursive: true });
        const base = basename(name, extname(name));
        const outPath = resolve(rule.outDir, `${base}.zpl`);
        await writeFile(outPath, prepared.zpl, "utf8");
        details.push(`out=${outPath}`);
      }
      if (rule.printer) {
        if (!this.hooks.send) throw new Error(`no printer transport configured for "${rule.printer}"`);
        const sent = await this.hooks.send(rule, prepared.zpl, { ruleId: rule.id, file: name });
        if (!sent.ok) throw new Error(sent.error);
        details.push(sent.detail ?? `sent=${rule.printer}`);
      }

      for (const source of [file, ...consumed]) {
        const dest = await uniquePath(rule.archiveDir, basename(source));
        await moveFile(source, dest);
      }
      state.processed++;
      const event: HotFolderEvent = {
        at: new Date().toISOString(),
        ruleId: rule.id,
        file: name,
        outcome: rule.printer ? "sent" : "exported",
        ...(details.length > 0 ? { detail: details.join(", ") } : {}),
      };
      state.last = event;
      this.log(`[hot-folder:${rule.id}] ${name} -> ${event.outcome}${details.length ? ` (${details.join(", ")})` : ""}`);
    } catch (err) {
      const message = (err as Error).message;
      const failedDir = rule.errorDir;
      const sources = [file, ...consumed].filter((source) => existsSync(source));
      for (const source of sources) {
        try {
          const dest = await uniquePath(failedDir, basename(source));
          await moveFile(source, dest);
          if (source === file) await writeFile(`${dest}.error.txt`, `${message}\n`, "utf8");
        } catch (moveErr) {
          this.log(`[hot-folder:${rule.id}] cannot move ${source} to failed: ${(moveErr as Error).message}`);
        }
      }
      state.failed++;
      state.last = { at: new Date().toISOString(), ruleId: rule.id, file: name, outcome: "failed", detail: message };
      this.log(`[hot-folder:${rule.id}] ${name} -> failed: ${message}`);
    }
  }
}