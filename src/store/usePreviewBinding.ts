import { useLabelStore, selectRenderVariables, selectRenderPrintVariables, selectRenderDesignLabel, selectRenderColumnMapping, selectRenderDataset, selectRenderPages } from "./labelStore";
import {
  buildActiveRow,
  clockCtxFromLabel,
  resolveContentPreview,
  type ActiveRow,
  type ClockResolveCtx,
} from "@lwlabel/core/lib/variableBinding";
import { textSourcesOf, type TextSources } from "@lwlabel/core/lib/textSource";
import type { Variable } from "@lwlabel/core/types/Variable";

export interface PreviewBinding {
  /** 打印时取值生效后的变量：画布看到的与真正发出去的一致。 */
  variables: readonly Variable[];
  /** 设计里的变量，取值表单按它判断默认值是否还站得住。 */
  designVariables: readonly Variable[];
  /** Active dataset row, or null without a dataset/mapping. */
  active: ActiveRow | null;
  /** Label-level ^SO2/^SO3 clock offsets. */
  clock: ClockResolveCtx;
  /** Named text objects of the current page: `«名称»` and formulas resolve through them. */
  sources: TextSources;
  /** Content string -> its builder-preview substitution: variable DEFAULTS +
   *  label clock, explicitly NO dataset row (the builders' validation semantics).
   *  Named to keep it from being mistaken for an `active`-aware resolver. */
  resolveDefaults: (content: string, opts?: { resolveCtrl?: boolean }) => string;
}

/** The one seam for "what would this print": every preview consumer (builders,
 * canvas, preflight) derives the same binding context from the store here
 * instead of assembling variables/dataset/clock ad hoc per call site. */
export function usePreviewBinding(): PreviewBinding {
  const designVariables = useLabelStore(selectRenderVariables);
  const variables = useLabelStore(selectRenderPrintVariables);
  const dataset = useLabelStore(selectRenderDataset);
  const columnMapping = useLabelStore(selectRenderColumnMapping);
  const label = useLabelStore(selectRenderDesignLabel);
  const pages = useLabelStore(selectRenderPages);
  const pageIndex = useLabelStore((s) => s.currentPageIndex);
  const active = buildActiveRow(dataset, columnMapping, label);
  const clock = clockCtxFromLabel(label);
  const sources = textSourcesOf(pages[pageIndex]?.objects ?? [], designVariables);
  return {
    variables,
    designVariables,
    active,
    clock,
    sources,
    resolveDefaults: (content, opts) => resolveContentPreview(content, designVariables, clock, { ...opts, sources }),
  };
}