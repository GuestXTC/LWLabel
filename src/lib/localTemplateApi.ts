import { invoke } from "@tauri-apps/api/core";
import { isDesktopShell } from "./platform";

/**
 * Local template library: reads `.lw` / `.json` designs from one folder and
 * saves amended designs back to the same folder. On desktop the folder is
 * picked and guarded by Rust commands; in Chromium browsers the same folder
 * goes through the File System Access API (the handle lives in IndexedDB so it
 * survives reloads, subject to the browser's permission prompt).
 */

export const LOCAL_TEMPLATE_DIR_KEY = "zpl-local-template-dir";

const MAX_DEPTH = 4;
const MAX_FILES = 1000;
export const MAX_LOCAL_TEMPLATE_FILE_BYTES = 20 * 1024 * 1024;
const TEMPLATE_EXTENSIONS = new Set(["lw", "json"]);
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

export interface LocalTemplateEntry {
  /** Relative path inside the template folder, using `/` separators. */
  path: string;
  name: string;
  fileName: string;
  /** `/` for the root, otherwise `/sub` (cloud-style). */
  folder: string;
  widthMm: number | null;
  heightMm: number | null;
  dpi: number | null;
  modifiedMs: number | null;
}

export interface LocalTemplateFile {
  path: string;
  text: string;
  modifiedMs?: number | null;
}

export type LocalTemplateSupport = "desktop" | "browser" | "none";

interface BrowserWritable {
  write(data: string): Promise<void>;
  close(): Promise<void>;
}

interface BrowserFileHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<BrowserWritable>;
}

interface BrowserDirectoryHandle {
  kind: "directory";
  name: string;
  values(): AsyncIterableIterator<BrowserDirectoryHandle | BrowserFileHandle>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<BrowserDirectoryHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<BrowserFileHandle>;
  queryPermission?(descriptor?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
  requestPermission?(descriptor?: { mode?: "read" | "readwrite" }): Promise<PermissionState>;
}

interface DirectoryPickerWindow {
  showDirectoryPicker?: (options?: { id?: string; mode?: "read" | "readwrite" }) => Promise<BrowserDirectoryHandle>;
}

const HANDLE_DB = "lwlabel-local-templates";
const HANDLE_STORE = "handles";
const HANDLE_KEY = "template-dir";

function openHandleDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(HANDLE_DB, 1);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(HANDLE_STORE)) db.createObjectStore(HANDLE_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

async function readStoredHandle(): Promise<BrowserDirectoryHandle | null> {
  const db = await openHandleDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HANDLE_STORE, "readonly");
      const req = tx.objectStore(HANDLE_STORE).get(HANDLE_KEY);
      req.onsuccess = () => {
        const value = req.result as BrowserDirectoryHandle | undefined;
        db.close();
        resolve(value && value.kind === "directory" ? value : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
      tx.onabort = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function storeHandle(handle: BrowserDirectoryHandle): Promise<void> {
  const db = await openHandleDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(HANDLE_STORE, "readwrite");
      tx.objectStore(HANDLE_STORE).put(handle, HANDLE_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function localTemplateSupport(): LocalTemplateSupport {
  if (isDesktopShell) return "desktop";
  if (typeof window === "undefined") return "none";
  const picker = (window as unknown as DirectoryPickerWindow).showDirectoryPicker;
  return typeof picker === "function" ? "browser" : "none";
}

export function readStoredLocalTemplateDir(): string | null {
  try {
    const value = localStorage.getItem(LOCAL_TEMPLATE_DIR_KEY);
    return value && value.trim() ? value : null;
  } catch {
    return null;
  }
}

function rememberLocalTemplateDir(dir: string): void {
  try {
    localStorage.setItem(LOCAL_TEMPLATE_DIR_KEY, dir);
  } catch {
    // Storage blocked: the directory still works for this session.
  }
}

/** Pick a folder through the platform picker; `null` on cancel. */
export async function pickLocalTemplateDir(suggest?: string | null): Promise<string | null> {
  if (isDesktopShell) {
    const picked = await invoke<string | null>("pick_template_dir", { suggest: suggest ?? null });
    if (picked) rememberLocalTemplateDir(picked);
    return picked;
  }
  const picker = typeof window === "undefined"
    ? undefined
    : (window as unknown as DirectoryPickerWindow).showDirectoryPicker;
  if (!picker) throw new Error("Local folders are not supported in this browser.");
  try {
    const handle = await picker({ id: "lwlabel-templates", mode: "readwrite" });
    await storeHandle(handle);
    rememberLocalTemplateDir(handle.name);
    return handle.name;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return null;
    throw err;
  }
}

async function requireBrowserDir(): Promise<BrowserDirectoryHandle> {
  const handle = await readStoredHandle();
  if (!handle) throw new Error("Pick the template folder again.");
  let permission: PermissionState = "granted";
  if (handle.queryPermission) permission = await handle.queryPermission({ mode: "readwrite" });
  if (permission !== "granted" && handle.requestPermission) {
    permission = await handle.requestPermission({ mode: "readwrite" });
  }
  if (permission !== "granted") throw new Error("The browser did not grant access to the template folder.");
  return handle;
}

export function isLocalTemplateFileName(name: string): boolean {
  const dot = name.lastIndexOf(".");
  return dot > 0 && TEMPLATE_EXTENSIONS.has(name.slice(dot + 1).toLowerCase());
}

function isUnsafeFileChar(ch: string): boolean {
  const code = ch.codePointAt(0) ?? 0;
  return code < 32 || code === 127 || '<>:"/\\|?*'.includes(ch);
}

/** Same rules as the Rust side: relative, no traversal, `.lw` / `.json` only. */
export function validateLocalTemplatePath(path: string): string[] {
  if (!path || path.startsWith("/") || path.includes("\\") || path.includes("\0")) {
    throw new Error("Invalid template path.");
  }
  const parts = path.split("/");
  if (
    parts.length === 0
    || parts.some((part) => !part || part === "." || part === "..")
    || parts.some((part) => [...part].some(isUnsafeFileChar))
    || !isLocalTemplateFileName(parts[parts.length - 1] ?? "")
  ) {
    throw new Error("Invalid template path.");
  }
  return parts;
}

/** One filename / folder component, safe on Windows and everywhere else. */
export function sanitizeTemplateSegment(raw: string): string {
  let value = [...raw.trim()]
    .map((ch) => (isUnsafeFileChar(ch) ? "_" : ch))
    .join("")
    .replace(/[. ]+$/g, "");
  if (!value || value === "." || value === "..") return "";
  if (WINDOWS_RESERVED.test(value)) value = `_${value}`;
  return value.slice(0, 120);
}

export function normalizeTemplateFolder(folder: string): string {
  return folder
    .trim()
    .replace(/\\/g, "/")
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part && part !== "." && part !== "..")
    .map(sanitizeTemplateSegment)
    .filter(Boolean)
    .join("/");
}

/** Build the relative path a new local template is written to. */
export function localTemplateRelativePath(name: string, folder: string): string | null {
  const stem = sanitizeTemplateSegment(name.trim().replace(/\.(?:lw|json)$/i, ""));
  if (!stem) return null;
  const dir = normalizeTemplateFolder(folder);
  return dir ? `${dir}/${stem}.lw` : `${stem}.lw`;
}

export function parseLocalTemplateMeta(
  path: string,
  text: string,
  modifiedMs: number | null = null,
): LocalTemplateEntry {
  const parts = path.split("/");
  const fileName = parts[parts.length - 1] ?? path;
  const dot = fileName.lastIndexOf(".");
  const name = dot > 0 ? fileName.slice(0, dot) : fileName;
  const folder = parts.length > 1 ? `/${parts.slice(0, -1).join("/")}` : "/";
  let widthMm: number | null = null;
  let heightMm: number | null = null;
  let dpi: number | null = null;
  try {
    const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
    if (parsed && typeof parsed === "object") {
      const label = (parsed as { label?: unknown }).label;
      if (label && typeof label === "object") {
        const rec = label as Record<string, unknown>;
        if (typeof rec.widthMm === "number" && Number.isFinite(rec.widthMm)) widthMm = rec.widthMm;
        if (typeof rec.heightMm === "number" && Number.isFinite(rec.heightMm)) heightMm = rec.heightMm;
        if (typeof rec.dpmm === "number" && Number.isFinite(rec.dpmm)) dpi = Math.round(rec.dpmm * 25.4);
      }
    }
  } catch {
    // Still list a broken file so the folder can be inspected/edited; opening reports the parse error.
  }
  return { path, name, fileName, folder, widthMm, heightMm, dpi, modifiedMs };
}

export function parseLocalTemplateFiles(files: readonly LocalTemplateFile[]): LocalTemplateEntry[] {
  const entries: LocalTemplateEntry[] = [];
  for (const file of files) {
    try {
      validateLocalTemplatePath(file.path);
    } catch {
      continue;
    }
    entries.push(parseLocalTemplateMeta(file.path, file.text, file.modifiedMs ?? null));
  }
  return entries.sort(
    (a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name) || a.path.localeCompare(b.path),
  );
}

async function listBrowserTemplates(root: BrowserDirectoryHandle): Promise<LocalTemplateFile[]> {
  const files: LocalTemplateFile[] = [];
  async function walk(dir: BrowserDirectoryHandle, prefix: string[], depth: number): Promise<void> {
    const children: (BrowserDirectoryHandle | BrowserFileHandle)[] = [];
    for await (const entry of dir.values()) children.push(entry);
    children.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of children) {
      if (files.length >= MAX_FILES) return;
      if (entry.kind === "directory") {
        if (depth >= MAX_DEPTH || entry.name.startsWith(".")) continue;
        await walk(entry, [...prefix, entry.name], depth + 1);
      } else if (isLocalTemplateFileName(entry.name)) {
        try {
          const file = await entry.getFile();
          if (file.size > MAX_LOCAL_TEMPLATE_FILE_BYTES) continue;
          files.push({ path: [...prefix, entry.name].join("/"), text: await file.text(), modifiedMs: file.lastModified });
        } catch {
          // Skip files the browser refuses to read; keep the rest of the folder usable.
        }
      }
    }
  }
  await walk(root, [], 0);
  return files;
}

export async function listLocalTemplates(dir: string): Promise<LocalTemplateEntry[]> {
  if (isDesktopShell) {
    const files = await invoke<LocalTemplateFile[]>("list_local_templates", { dir });
    return parseLocalTemplateFiles(files);
  }
  return parseLocalTemplateFiles(await listBrowserTemplates(await requireBrowserDir()));
}

async function browserFileHandle(root: BrowserDirectoryHandle, relative: string): Promise<BrowserFileHandle> {
  const parts = validateLocalTemplatePath(relative);
  let dir = root;
  for (const part of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(part);
  return dir.getFileHandle(parts[parts.length - 1] ?? "");
}

export async function readLocalTemplate(dir: string, path: string): Promise<string> {
  if (isDesktopShell) return invoke<string>("read_local_template", { dir, path });
  const handle = await browserFileHandle(await requireBrowserDir(), path);
  const file = await handle.getFile();
  if (file.size > MAX_LOCAL_TEMPLATE_FILE_BYTES) throw new Error("Template file is too large.");
  return file.text();
}

export async function writeLocalTemplate(dir: string, path: string, text: string): Promise<void> {
  if (isDesktopShell) {
    await invoke("write_local_template", { dir, path, text });
    return;
  }
  const parts = validateLocalTemplatePath(path);
  const root = await requireBrowserDir();
  let current = root;
  for (const part of parts.slice(0, -1)) {
    current = await current.getDirectoryHandle(part, { create: true });
  }
  const handle = await current.getFileHandle(parts[parts.length - 1] ?? "", { create: true });
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}