import { useSyncExternalStore, useEffect, useRef, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, MagnifyingGlassMinusIcon, MagnifyingGlassPlusIcon, ArrowsPointingOutIcon } from "@heroicons/react/24/outline";
import { useLabelStore, selectRenderPageIndex, selectRenderPages } from "../../store/labelStore";
import type { LabelObject } from "@zplab/core/types/Group";
import { useT } from "../../hooks/useT";
import { getDocuments, subscribeDocuments } from "../../lib/documentTabs";
import { docTabsStrings } from "../../locales/docTabsStrings";

/** 打印预览右栏（仿驰腾）：标签信息 + 标签预览。
 *  预览图默认「适应预览区」——按可用宽高自动算缩放，始终整张显示、不改比例；
 *  ＋/－ 在自适应倍数上加减，⤢ 回到自适应。 */
interface Props {
  capturePreview?: () => Promise<Blob | null>;
}

const BASE_PX_PER_MM = 4;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 8;
// One shared empty array: a fresh one per store read would look like an edit.
const NO_OBJECTS: LabelObject[] = [];

export function LabelPreview({ capturePreview }: Props) {
  const label = useLabelStore((s) => s.label);
  // The captured pixels come from the page on screen and the values bound into
  // it. Keying on that page's object array (not on `pages`, which a config edit
  // may repackage) keeps a print quantity — a stored field that draws nothing —
  // from re-shooting the canvas and re-fitting the image under the pointer.
  const objects = useLabelStore((s) => selectRenderPages(s)[selectRenderPageIndex(s)]?.objects ?? NO_OBJECTS);
  const variables = useLabelStore((s) => s.variables);
  const columnMapping = useLabelStore((s) => s.columnMapping);
  const dataset = useLabelStore((s) => s.dataset);
  const pageCount = useLabelStore((s) => selectRenderPages(s).length);
  const pv = useT().printView;
  const docs = useSyncExternalStore(subscribeDocuments, getDocuments, getDocuments);
  const activeName =
    docs.tabs.find((t) => t.id === docs.activeId)?.name ??
    docTabsStrings(useLabelStore.getState().locale).untitled;

  const [url, setUrl] = useState<string | null>(null);
  /** null = 适应预览区（自适应）；数值 = 用户手动指定的倍数。 */
  const [zoom, setZoom] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const paneRef = useRef<HTMLDivElement>(null);
  const [pane, setPane] = useState({ w: 0, h: 0 });
  // The parent hands a fresh arrow each render; only the last one matters, so
  // the capture never rides on that identity.
  const captureRef = useRef(capturePreview);
  useEffect(() => {
    captureRef.current = capturePreview;
  }, [capturePreview]);

  useEffect(() => {
    const el = paneRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPane({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setPane({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const { widthMm, heightMm, dpmm } = label;

  useEffect(() => {
    let revoked: string | null = null;
    let cancelled = false;
    void (async () => {
      const capture = captureRef.current;
      if (!capture) return;
      try {
        const blob = await capture();
        if (!blob || cancelled) return;
        revoked = URL.createObjectURL(blob);
        setUrl(revoked);
        setError(false);
      } catch {
        if (!cancelled) setError(true);
      }
    })();
    return () => {
      cancelled = true;
      setUrl(null);
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [widthMm, heightMm, dpmm, objects, variables, columnMapping, dataset]);

  // 自适应倍数：整张标签塞进预览区（留 8px 余量），保持宽高比。
  const fitZoom = (() => {
    if (pane.w <= 0 || pane.h <= 0) return MIN_ZOOM;
    const byW = (pane.w - 8) / (widthMm * BASE_PX_PER_MM);
    const byH = (pane.h - 8) / (heightMm * BASE_PX_PER_MM);
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.min(byW, byH)));
  })();

  const effective = zoom ?? fitZoom;
  const width = Math.max(1, Math.round(widthMm * BASE_PX_PER_MM * effective));
  const step = (dir: 1 | -1) =>
    setZoom((z) => {
      const base = z ?? fitZoom;
      const next = Math.round((base + dir * 0.5) * 10) / 10;
      return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    });

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg">
      <div className="shrink-0 border-b border-border px-5 py-4">
        <div className="mb-2.5 text-[13px] font-semibold text-text">{pv.labelInfo}</div>
        <dl className="grid grid-cols-[56px_1fr] gap-y-1.5 rounded-lg bg-surface-2/70 px-3 py-2.5 text-[12px]">
          <dt className="text-muted">{pv.name}</dt>
          <dd className="truncate text-text" title={activeName}>{activeName}</dd>
          <dt className="text-muted">{pv.size}</dt>
          <dd className="text-text">{widthMm}×{heightMm} mm</dd>
          <dt className="text-muted">{pv.columns}</dt>
          <dd className="text-text">1</dd>
        </dl>
      </div>

      <div className="flex shrink-0 items-center justify-between bg-surface px-5 py-2.5">
        <span className="flex items-baseline gap-2 text-[13px] font-medium text-text">
          {pv.labelPreview}
          <span className="font-mono text-[11px] font-normal text-muted">{Math.round(effective * 100)}%</span>
        </span>
        <div className="flex items-center gap-1 text-muted">
          <button
            type="button"
            aria-label={pv.zoomOut}
            onClick={() => step(-1)}
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-surface-2 hover:text-text"
          >
            <MagnifyingGlassMinusIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={pv.zoomIn}
            onClick={() => step(1)}
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-surface-2 hover:text-text"
          >
            <MagnifyingGlassPlusIcon className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label={pv.fitWindow}
            onClick={() => setZoom(null)}
            className="flex h-7 w-7 items-center justify-center rounded-md hover:bg-surface-2 hover:text-text"
          >
            <ArrowsPointingOutIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div
        ref={paneRef}
        className="flex min-h-0 flex-1 items-center justify-center overflow-hidden px-4 pb-3"
      >
        {url ? (
          <img
            src={url}
            alt={pv.labelPreview}
            // 只给宽度、高度按图片比例走，避免固定宽高把标签拉变形。
            style={{ width: `${width}px`, maxWidth: "100%", maxHeight: "100%" }}
            className="h-auto max-h-full rounded-md border border-border bg-white object-contain shadow-[0_2px_14px_rgba(16,17,20,0.12)]"
          />
        ) : (
          <div className="flex h-40 w-full items-center justify-center rounded-sm border border-dashed border-border text-[12px] text-muted">
            {error ? pv.previewFailed : pv.previewGenerating}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-center gap-3 border-t border-border bg-surface px-4 py-2.5 text-muted">
        <ChevronLeftIcon className="h-4 w-4 opacity-40" />
        <span className="min-w-[26px] rounded-md bg-surface-2 px-2 py-0.5 text-center text-[12px] font-medium text-text">1</span>
        <span className="text-[12px]">{pv.pageOfFmt.replace("{i}", "1").replace("{n}", String(pageCount))}</span>
        <ChevronRightIcon className="h-4 w-4 opacity-40" />
      </div>
    </div>
  );
}
