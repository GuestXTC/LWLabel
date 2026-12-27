import type { RefObject } from 'react';
import { isDesktopShell } from './platform';
import { triggerDownload } from './triggerDownload';

/** Desktop uses native dialogs because menu callbacks may lack the user
 *  activation input.click() needs. The dynamic imports keep both plugins out of
 *  the web bundle. */

export interface FileFilter {
  name: string;
  extensions: string[];
  mimeType: string;
}

// .lw 是本应用的默认设计文件扩展名（装包时注册关联，双击即打开）：内容是设计 JSON。
// .prn 保留为可选的另存格式，写出的字节与 .lw 完全一致，方便继续喂给旧流程。
// .json 留作可选格式；打开时也接受旧的 .prn / .zpl 设计文件（按内容判断，不靠扩展名）。
export const DESIGN_FILTER: FileFilter = { name: 'LWLabel 设计文件 (.lw)', extensions: ['lw'], mimeType: 'application/x-lwlabel' };
export const DESIGN_JSON_FILTER: FileFilter = { name: 'JSON', extensions: ['json'], mimeType: 'application/json' };
// 旧版 LabelGuestXTC 的工程 JSON。只存 .xtc：.ddl 仍可打开，但不再从本应用写回
// （XML 里的属性一改就可能被旧打印机驱动读不懂，写坏别人的源文件不如不写）。
export const XTC_FILTER: FileFilter = { name: '旧版 XTC 标签 (.xtc)', extensions: ['xtc'], mimeType: 'application/x-ddl' };
// Zebra tools and print spoolers expect the same bytes under a .prn name.
export const PRN_FILTER: FileFilter = { name: 'PRN', extensions: ['prn'], mimeType: 'text/plain' };
export const DESIGN_SAVE_FILTERS: [FileFilter, ...FileFilter[]] = [DESIGN_FILTER, PRN_FILTER, XTC_FILTER];
/** 打开设计文件：本应用的 .lw、旧 .prn/.zpl/.json，.ddl / .xtc / .epl，以及 BarTender BTXML/XML（含 .btw/.nlbl 指引）。 */
export const DESIGN_OPEN_FILTER: FileFilter = {
  name: 'LWLabel 设计文件 / 外部模板',
  extensions: ['lw', 'prn', 'zpl', 'json', 'ddl', 'xtc', 'epl', 'btxml', 'xml', 'btw', 'nlbl'],
  mimeType: 'application/x-lwlabel',
};
export const CSV_FILTER: FileFilter = { name: 'CSV / Text', extensions: ['csv', 'tsv', 'txt'], mimeType: 'text/csv' };
export const ZPL_FILTER: FileFilter = { name: 'ZPL', extensions: ['zpl'], mimeType: 'text/plain' };
export const PNG_FILTER: FileFilter = { name: 'PNG', extensions: ['png'], mimeType: 'image/png' };
export const SVG_FILTER: FileFilter = { name: 'SVG', extensions: ['svg'], mimeType: 'image/svg+xml' };
export const PDF_FILTER: FileFilter = { name: 'PDF', extensions: ['pdf'], mimeType: 'application/pdf' };
export const ZPL_SAVE_FILTERS: [FileFilter, ...FileFilter[]] = [ZPL_FILTER, PRN_FILTER];

/** The `accept` attribute of a web file input for the same filters. */
export function acceptAttr(...filters: FileFilter[]): string {
  const extensions = filters.flatMap((f) => f.extensions.map((e) => `.${e}`));
  return [...new Set([...extensions, ...filters.map((f) => f.mimeType)])].join(',');
}

// The native dialogs match on extensions, so the mime type stays with the browser picker.
function nativeFilters(filters: readonly FileFilter[]) {
  return filters.map(({ name, extensions }) => ({ name, extensions }));
}

/** Shown when a save/export write fails; domain-neutral so both the design save
 *  and the ZPL export surface the same message. */
export const saveErrorMessage = 'Could not save the file.';

export const basename = (path: string) => path.split(/[\\/]/).pop() ?? path;

/** 文件所在目录；没有目录部分（只有文件名）时返回 undefined。 */
export function dirname(path: string): string | undefined {
  const i = Math.max(path.lastIndexOf('\\'), path.lastIndexOf('/'));
  if (i < 0) return undefined;
  if (i === 0) return path[0];
  // Windows 盘符根目录（C:\file.lw）要保留结尾的反斜杠。
  if (i === 2 && path[1] === ':') return path.slice(0, 3);
  return path.slice(0, i);
}

function joinPath(dir: string, name: string): string {
  const sep = dir.includes('\\') ? '\\' : '/';
  return /[\\/]$/.test(dir) ? `${dir}${name}` : `${dir}${sep}${name}`;
}

/** File-menu entry point shared by open/import: native dialog on desktop,
 *  hidden input on web. `pick` returns null on cancel; a read failure rejects
 *  and routes to onError. */
export function pickViaMenu<T>(
  inputRef: RefObject<HTMLInputElement | null>,
  pick: () => Promise<T | null>,
  onPicked: (value: T) => void,
  onError: () => void,
): void {
  if (!isDesktopShell) {
    inputRef.current?.click();
    return;
  }
  void (async () => {
    try {
      const value = await pick();
      if (value) onPicked(value);
    } catch {
      onError();
    }
  })();
}

/** Open a dialog and read the picked file via `read`. Null on cancel; a read
 *  failure rejects so callers can surface their own error state. */
async function pickFile<T>(
  filter: FileFilter,
  read: (path: string) => Promise<T>,
): Promise<{ name: string; path: string; value: T } | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const path = await open({ multiple: false, directory: false, filters: nativeFilters([filter]) });
  if (!path) return null;
  return { name: basename(path), path, value: await read(path) };
}

export async function pickFileText(
  filter: FileFilter,
): Promise<{ name: string; path: string; text: string } | null> {
  const picked = await pickFile(filter, async (path) => {
    const { readTextFile } = await import('@tauri-apps/plugin-fs');
    return readTextFile(path);
  });
  return picked && { name: picked.name, path: picked.path, text: picked.value };
}

export interface PickedTextFile {
  name: string;
  path: string;
  text: string;
}

/** 打开设计文件：允许在系统对话框里多选，按选择顺序逐个读取文本。
 *  取消返回 null；选中的文件全部读取失败时抛错，部分失败则保留成功的项。 */
export async function pickFilesText(filter: FileFilter): Promise<PickedTextFile[] | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const picked = await open({ multiple: true, directory: false, filters: nativeFilters([filter]) });
  if (!picked) return null;
  const paths = Array.isArray(picked) ? picked : [picked];
  if (paths.length === 0) return null;
  const { readTextFile } = await import('@tauri-apps/plugin-fs');
  const results = await Promise.allSettled(
    paths.map(async (path) => ({ name: basename(path), path, text: await readTextFile(path) })),
  );
  const files: PickedTextFile[] = [];
  let firstError: unknown = null;
  for (const result of results) {
    if (result.status === 'fulfilled') files.push(result.value);
    else if (firstError === null) firstError = result.reason;
  }
  if (files.length === 0 && firstError !== null) throw firstError;
  return files;
}

/** Pick a file and read raw bytes (callers that decode themselves, e.g. the
 *  CSV import with its persisted encoding). */
export async function pickFileBytes(filter: FileFilter): Promise<{ name: string; bytes: Uint8Array } | null> {
  const picked = await pickFile(filter, async (path) => {
    const { readFile } = await import('@tauri-apps/plugin-fs');
    return readFile(path);
  });
  return picked && { name: picked.name, bytes: picked.value };
}

export interface PickedBytesFile {
  name: string;
  bytes: Uint8Array;
}

/** 多选文本/数据文件并读取原始字节，供 CSV 多文件合并导入使用。
 *  取消返回 null；全部读取失败时抛错，部分失败保留成功的项（按选择顺序）。 */
export async function pickFilesBytes(filter: FileFilter): Promise<PickedBytesFile[] | null> {
  const { open } = await import('@tauri-apps/plugin-dialog');
  const picked = await open({ multiple: true, directory: false, filters: nativeFilters([filter]) });
  if (!picked) return null;
  const paths = Array.isArray(picked) ? picked : [picked];
  if (paths.length === 0) return null;
  const { readFile } = await import('@tauri-apps/plugin-fs');
  const results = await Promise.allSettled(
    paths.map(async (path) => ({ name: basename(path), bytes: await readFile(path) })),
  );
  const files: PickedBytesFile[] = [];
  let firstError: unknown = null;
  for (const result of results) {
    if (result.status === 'fulfilled') files.push(result.value);
    else if (firstError === null) firstError = result.reason;
  }
  if (files.length === 0 && firstError !== null) throw firstError;
  return files;
}

interface SaveOptions {
  filename: string;
  filters: [FileFilter, ...FileFilter[]];
  /** 桌面端保存对话框的起始目录；网页版忽略。 */
  directory?: string;
}

function desktopDefaultPath(opts: SaveOptions): string {
  return opts.directory ? joinPath(opts.directory, opts.filename) : opts.filename;
}

/** The first filter is the default type. Returns true when a file was written and
 *  false on cancel, so callers clear a stale error only on an actual write. */
export async function saveFile(blob: Blob, opts: SaveOptions): Promise<boolean> {
  if (!isDesktopShell) return saveInBrowser(blob, opts);
  const { save } = await import('@tauri-apps/plugin-dialog');
  const path = await save({ defaultPath: desktopDefaultPath(opts), filters: nativeFilters(opts.filters) });
  if (!path) return false;
  const { writeFile } = await import('@tauri-apps/plugin-fs');
  await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
  return true;
}

export function saveTextFile(text: string, opts: SaveOptions): Promise<boolean> {
  return saveFile(new Blob([text], { type: opts.filters[0].mimeType }), opts);
}

/** 「另存为」：走原生对话框，返回用户实际选定的路径（取消为 null）。
 *  保存设计时要靠它把文件名记回标签页，所以不能只回一个布尔。
 *  `text` 也可以给一个按最终路径生成内容的函数——.lw/.prn/.json 写设计 JSON，
 *  .xtc/.ddl 写同一套旧版 XML，只有用户选完格式才知道该写哪一种。 */
export async function saveTextFileAs(text: string | ((path: string) => string), opts: SaveOptions): Promise<string | null> {
  if (!isDesktopShell) {
    const body = resolveText(text, pickExtension(opts.filename, opts.filters));
    const blob = new Blob([body], { type: opts.filters[0].mimeType });
    return (await saveInBrowser(blob, opts)) ? opts.filename : null;
  }
  const { save } = await import('@tauri-apps/plugin-dialog');
  const path = await save({ defaultPath: desktopDefaultPath(opts), filters: nativeFilters(opts.filters) });
  if (!path) return null;
  const body = resolveText(text, path);
  await writeBlobToPath(new Blob([body], { type: opts.filters[0].mimeType }), path);
  return path;
}

/** 浏览器没有对话框回传路径，只能按对话框建议的名字推一个扩展名。 */
function pickExtension(filename: string, filters: readonly FileFilter[]): string {
  const own = /\.([a-z0-9]+)$/i.exec(filename)?.[1]?.toLowerCase();
  if (own && filters.some((f) => f.extensions.includes(own))) return own;
  return filters[0]?.extensions[0] ?? 'lw';
}

function resolveText(text: string | ((path: string) => string), path: string): string {
  return typeof text === 'function' ? text(path) : text;
}

/** 已知路径直接覆写，不再弹框：第二次按保存应当是瞬间完成。
 *  桌面端走 Rust 直接写盘：双击 / 文件关联打开的文件不在 fs 插件作用域内，
 *  plugin-fs 的 writeFile 会拒绝，保存就退化成另存为（Windows 还会询问是否覆盖）。 */
export async function writeTextFileAt(path: string, text: string): Promise<void> {
  if (!isDesktopShell) throw new Error('in-place save requires the desktop shell');
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('write_design_file', { path, content: text });
}

async function writeBlobToPath(blob: Blob, path: string): Promise<void> {
  const { writeFile } = await import('@tauri-apps/plugin-fs');
  await writeFile(path, new Uint8Array(await blob.arrayBuffer()));
}

// lib.dom types the handle but not showSaveFilePicker.
type ShowSaveFilePicker = (opts: {
  suggestedName: string;
  types: { description: string; accept: Record<string, string[]> }[];
}) => Promise<FileSystemFileHandle>;

/** Chromium's picker offers filters. Without it, or when it refuses, the file downloads. */
async function saveInBrowser(blob: Blob, { filename, filters }: SaveOptions): Promise<boolean> {
  const picker = (window as { showSaveFilePicker?: ShowSaveFilePicker }).showSaveFilePicker;
  const download = () => {
    triggerDownload(blob, filename);
    return true;
  };
  if (!picker) return download();
  let handle: FileSystemFileHandle;
  try {
    handle = await picker({
      suggestedName: filename,
      types: filters.map((f) => ({ description: f.name, accept: { [f.mimeType]: f.extensions.map((e) => `.${e}`) } })),
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') return false;
    return download();
  }
  const writable = await handle.createWritable();
  await writable.write(blob);
  await writable.close();
  return true;
}
