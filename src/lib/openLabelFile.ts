import { designFileErrors } from '@lwlabel/core/lib/designFile';
import { importZplText, routeSetupCommands } from '@lwlabel/core/lib/zplImportService';
import { commitUsedImages } from '@lwlabel/core/lib/imageUsage';
import { newId } from '@lwlabel/core/lib/ids';
import { DEFAULT_DPMM } from '@lwlabel/core/types/LabelConfig';
import type { LabelObject } from '@lwlabel/core/types/Group';
import { useLabelStore } from '../store/labelStore';
import { ddlToZpl, isDdlDocument, type DdlTableObject } from './ddlImport';
import { isXtcDoc, xtcDocToZpl } from './xtcDoc';

export type LabelFileKind = 'design' | 'zpl' | 'ddl' | 'xtc' | 'unknown';

/**
 * 本应用存出来的是 JSON 设计文件（默认扩展名 .lw，.prn 同内容）；别人给的原始 ZPL 指令文本；
 * `.ddl` 标签文件（XML）；以及旧 LabelGuestXTC 的 .xtc（JSON 工程）。
 * 按内容判断，不靠扩展名，所有入口（打开 / 双击 / 已运行转发）都走这里。
 */
export function classifyLabelFile(text: string): LabelFileKind {
  const head = text.replace(/^\uFEFF/, '').trimStart();
  if (!head) return 'unknown';
  if (head.startsWith('{')) {
    // 两种 JSON 前缀相同：旧工程有 width/height + elements，本应用设计有 pages。
    try {
      if (isXtcDoc(JSON.parse(head))) return 'xtc';
    } catch {
      // 解析失败就照旧交给设计文件加载器报错。
    }
    return 'design';
  }
  if (isDdlDocument(text)) return 'ddl';
  if (/^\^XA/.test(head) || (/^~/.test(head) && text.includes('^XA'))) return 'zpl';
  return 'unknown';
}

/**
 * 双击/对话框打开后，哪些路径可以作为「原文件」记住，供 Ctrl+S 原位覆盖：
 * 内容是本应用设计 JSON 的 .lw/.prn/.zpl，以及内容确实是旧工程的 .xtc。
 * .ddl/.json 与裸 ZPL 不记路径，保存时走另存为，避免写坏别人的源文件或写错格式。
 */
export function editableOpenedPath(path: string | undefined, text: string): string | undefined {
  if (!path) return undefined;
  const ext = /\.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();
  const kind = classifyLabelFile(text);
  if (kind === 'xtc' && ext === 'xtc') return path;
  if (kind === 'design' && (ext === 'lw' || ext === 'prn' || ext === 'zpl')) return path;
  return undefined;
}

/** 原始 ZPL 走导入管线，替换当前设计。`.ddl`/旧工程里的表格不写进 ZPL，
 *  在这里补成原生表格对象，落到第一页。 */
function importAsZpl(zpl: string, dpmm: number, tables: DdlTableObject[] = []): void {
  const { applyZplImport } = useLabelStore.getState();
  const imported = importZplText(zpl, dpmm);
  // 替身密度要写进 labelConfig：replace 只在导入自带密度时才覆盖当前标签，
  // 不写就会把「打开文件」变成「继承上一个标签页的分辨率」。
  imported.labelConfig.dpmm = dpmm;
  // ZPL 里的 ^MMT/^JUS 之类机器指令交给既有路由逻辑处理，不弹额外询问。
  const routed = routeSetupCommands('keep', imported);
  const basePages = routed.pages;
  const pages = tables.length && basePages.length > 0
    ? basePages.map((page, i) => (i === 0
      ? {
        ...page,
        objects: [
          ...page.objects,
          ...tables.map((t) => ({
            id: newId(),
            type: 'table',
            x: t.x,
            y: t.y,
            rotation: 0,
            props: t.props,
          } as unknown as LabelObject)),
        ],
      }
      : page))
    : basePages;
  applyZplImport({
    mode: 'replace',
    imported: {
      labelConfig: imported.labelConfig,
      pages,
      variables: imported.variables,
      batch: imported.batch,
    },
    profile: routed.printerProfile,
  });
  commitUsedImages(pages, imported.decodedImages);
}

/**
 * 读进来的文件按内容走对应管线：JSON → 设计文件；`.ddl` XML → 先转 ZPL 再导入；
 * 纯 ZPL 文本 → 直接导入。都不认识就落到「不是有效的设计文件」错误，保留原提示。
 */
export function openLabelFileText(text: string): LabelFileKind {
  const kind = classifyLabelFile(text);
  const store = useLabelStore.getState();
  if (kind === 'design') {
    store.loadDesignText(text);
    return kind;
  }
  if (kind === 'ddl') {
    // `.ddl` 的坐标是毫米、按文件里的 printerdpi 换算。用同一个 dpmm 生成和读回，
    // 300dpi 的旧文件才不会被当成 203dpi 而整体缩水。
    const converted = ddlToZpl(text);
    importAsZpl(converted.zpl, converted.dpmm, converted.tables);
    return kind;
  }
  if (kind === 'zpl') {
    // Plain ZPL carries no density unless our own geometry sidecar says so.
    // Opening it must not inherit the tab that happens to be open (a 300 dpi
    // design would make every later file open at 12 dpmm and rescale it):
    // without a declared density the shop default, 203 dpi, applies.
    importAsZpl(text, DEFAULT_DPMM);
    return kind;
  }
  if (kind === 'xtc') {
    // 旧应用的工程 JSON 不是 XML：先翻成 `.ddl` XML 再复用同一条导入链路，
    // 毫米→点、表格 formDataJson 的语义就只维护一份。
    const doc = JSON.parse(text.replace(/^\uFEFF/, '')) as Parameters<typeof xtcDocToZpl>[0];
    const converted = xtcDocToZpl(doc);
    importAsZpl(converted.zpl, converted.dpmm, converted.tables);
    return kind;
  }
  store.setUserError(designFileErrors.parse_error);
  return kind;
}
