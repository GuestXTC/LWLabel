import { designFileErrors } from '@lwlabel/core/lib/designFile';
import { importZplText, routeSetupCommands } from '@lwlabel/core/lib/zplImportService';
import { commitUsedImages } from '@lwlabel/core/lib/imageUsage';
import { newId } from '@lwlabel/core/lib/ids';
import { DEFAULT_DPMM } from '@lwlabel/core/types/LabelConfig';
import type { LabelObject } from '@lwlabel/core/types/Group';
import type { TextProps } from '@lwlabel/core/registry/text';
import type { TableProps } from '@lwlabel/core/registry/table';
import { useLabelStore } from '../store/labelStore';
import { ddlToZpl, isDdlDocument, type DdlTableObject, type DdlTextStyle } from './ddlImport';
import { isXtcDoc, xtcDocToZpl } from './xtcDoc';
import { findSystemFontFor } from './systemFontPick';
import { eplToZpl, isEplDocument } from '@lwlabel/core/lib/eplImport';
import { btxmlToDesignJson } from '@lwlabel/core/lib/btxml';
import { migrateExternalXml } from './migration/externalTemplate';
import { migrationStrings } from '../locales/migrationStrings';

export type LabelFileKind =
  | 'design'
  | 'zpl'
  | 'ddl'
  | 'xtc'
  | 'epl'
  | 'btxml'
  | 'bartender-xml'
  | 'nicelabel-xml'
  | 'unknown';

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
  if (isEplDocument(text)) return 'epl';
  if (head.startsWith('<')) {
    const sample = head.slice(0, 4000);
    if (/<LWLabelDocument\b/i.test(sample)) {
      return 'btxml';
    }
    if (/<BarTenderDocument\b/i.test(sample)) {
      return /<Payload\b/i.test(text) ? 'btxml' : 'bartender-xml';
    }
    if (/<(?:NiceLabelDocument|NiceLabel|nlabel)\b/i.test(sample)) return 'nicelabel-xml';
    if (/<labels\b/i.test(sample) && /<variable\b/i.test(sample)) return 'nicelabel-xml';
  }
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
 *  在这里补成原生表格对象，落到第一页最底层（最先绘制，压在文字/图形下面）；
 *  同时把 ^A 表达不了的字体族/粗细补回文字和表格对象。 */
function importAsZpl(
  zpl: string,
  dpmm: number,
  tables: DdlTableObject[] = [],
  textStyles: DdlTextStyle[] = [],
): void {
  const { applyZplImport } = useLabelStore.getState();
  const imported = importZplText(zpl, dpmm);
  // 替身密度要写进 labelConfig：replace 只在导入自带密度时才覆盖当前标签，
  // 不写就会把「打开文件」变成「继承上一个标签页的分辨率」。
  imported.labelConfig.dpmm = dpmm;
  // ZPL 里的 ^MMT/^JUS 之类机器指令交给既有路由逻辑处理，不弹额外询问。
  const routed = routeSetupCommands('keep', imported);
  const basePages = routed.pages;
  let textCursor = 0;
  const tableObjects = tables.map((t) => {
    const resolved = findSystemFontFor(t.fontFamily ? [t.fontFamily] : []);
    const props: TableProps = { ...t.props };
    if (resolved) {
      props.printerFontName = resolved.file_name;
      props.fontId = undefined;
    }
    if (t.bold) props.bold = true;
    return {
      id: newId(),
      type: 'table',
      x: t.x,
      y: t.y,
      rotation: 0,
      props,
    } as unknown as LabelObject;
  });
  const pages = tables.length || textStyles.length
    ? basePages.map((page, i) => {
      if (i !== 0) return page;
      const objects = page.objects.map((obj) => {
        if (obj.type !== 'text') return obj;
        const style = textStyles[textCursor++];
        if (!style) return obj;
        const resolved = findSystemFontFor(style.fontFamily ? [style.fontFamily] : []);
        const props: TextProps = { ...obj.props };
        if (resolved) {
          props.printerFontName = resolved.file_name;
          props.fontId = undefined;
        }
        if (style.bold) props.bold = true;
        return { ...obj, props };
      });
      return {
        ...page,
        // 表格放最底层，避免表格线/白底盖住文字；层列表中也在最下面。
        objects: [...tableObjects, ...objects],
      };
    })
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
    importAsZpl(converted.zpl, converted.dpmm, converted.tables, converted.textStyles);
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
  if (kind === 'epl') {
    // EPL/EPL2 templates are migrated through the shared ZPL importer; the
    // converter reports commands it cannot map faithfully instead of guessing.
    const converted = eplToZpl(text);
    importAsZpl(converted.zpl, DEFAULT_DPMM);
    return kind;
  }
  if (kind === 'xtc') {
    // 旧应用的工程 JSON 不是 XML：先翻成 `.ddl` XML 再复用同一条导入链路，
    // 毫米→点、表格 formDataJson 的语义就只维护一份。
    const doc = JSON.parse(text.replace(/^\uFEFF/, '')) as Parameters<typeof xtcDocToZpl>[0];
    const converted = xtcDocToZpl(doc);
    importAsZpl(converted.zpl, converted.dpmm, converted.tables, converted.textStyles);
    return kind;
  }
  if (kind === 'btxml' || kind === 'bartender-xml') {
    const t = migrationStrings(store.locale);
    if (kind === 'btxml') {
      const native = btxmlToDesignJson(text);
      if (native.ok && store.loadDesignText(native.json)) return kind;
      // No LWLabel payload: fall through to the foreign BTXML subset conversion.
    }
    const outcome = migrateExternalXml(text);
    if (outcome.ok) {
      importAsZpl(outcome.zpl, outcome.dpmm);
      return kind;
    }
    store.setUserError(outcome.code === 'no_objects' ? t.noObjects : t.unrecognizedXml);
    return kind;
  }
  if (kind === 'nicelabel-xml') {
    const t = migrationStrings(store.locale);
    const outcome = migrateExternalXml(text);
    if (!outcome.ok && outcome.code === 'nicelabel_data_only') {
      store.setUserError(t.niceLabelDataHint.replace('{n}', String(outcome.variables?.length ?? 0)));
    } else {
      store.setUserError(t.niceLabelTemplateHint);
    }
    return kind;
  }
  store.setUserError(designFileErrors.parse_error);
  return kind;
}
