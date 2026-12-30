import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  useCallback,
} from "react";
import { useDroppable, useDndMonitor } from "@dnd-kit/core";
import { CANVAS_DROPPABLE_ID } from "../../dnd/types";
import { paletteGhostHandlers } from "./paletteGhostMonitor";
import { isCanvasGestureActive } from "./canvasGesture";
import { Stage, Layer, Group, Image as KImage, Rect, Transformer } from "react-konva";
import type Konva from "konva";
import { useLabelStore, currentObjects, currentPageLabel, getCurrentObjects, breakHistoryRun, selectEditorFrozen, selectPreviewLocksEditor, selectRenderPageLabel, selectRenderObjects, selectRenderColumnMapping, selectRenderDataset } from "../../store/labelStore";
import { openZoomForMode } from "../../store/slices/uiSlice";
import { fitZoomForCanvas } from "../../lib/canvasFit";
import { objectEditorStrings } from "../../locales/objectEditorStrings";
import { isGroup, getAllLeaves, exportableLeaves, expandSelection, selectionTargetId, findObjectById, canDeleteSelection, canGroupSelection, canUngroupSelection, hasLockedAncestor, isSelectionLocked, visibleLeaves, type LabelObject } from "@lwlabel/core/types/Group";
import { pxToDots, dotsToPx, mmToDots, SCREEN_PX_PER_MM } from "@lwlabel/core/lib/coordinates";
import { effectiveDpmm } from "@lwlabel/core/types/LabelConfig";
import { loadImage } from "@lwlabel/core/lib/loadImage";
import { SNAP_OPTIONS, dotsToUnit, unitLabel, unitToMm } from "@lwlabel/core/lib/units";
import type { Unit } from "@lwlabel/core/lib/units";
import { Select } from "../ui/Select";
import type { SnapGuide } from "../../lib/snapGuides";
import { computeAlignDeltas, computeDistribute, computeTidy } from "../../lib/align";
import type { AlignOp, DistributeAxis, AlignRef } from "../../lib/align";
import { buildAlignSelection } from "../../lib/alignSelection";
import { barBoxDots, objectBoundsDots, selectionUnionDots, isBarcode, type BoxOf } from "@lwlabel/core/lib/objectBounds";
import { computePreflight, markerValueFindings, suppressPristineEmpty } from "@lwlabel/core/lib/preflight";
import { barcodeEncodeFindings } from "./barcodePreflight";
import { usePreviewBinding } from "../../store/usePreviewBinding";
import { useWorkbenchHighlightStore } from "../../store/workbenchHighlightStore";
import { useContextMenu } from "../../hooks/useContextMenu";
import { rotateSelectionChanges } from "../../lib/groupRotation";
import { registerBarcodeWidthProber, unregisterBarcodeWidthProber, type ProbeCtx } from "../../store/anchorRepin";
import { resolveForMeasure } from "@lwlabel/core/lib/barcodeDims";
import { measureBarcodeFootprintDots } from "./bwipHelpers";
import { copyText } from "../../lib/clipboard";
import { tryFinally } from "../../lib/tryFinally";
import { safeAreaRectsDots } from "../../lib/safeArea";
import { measuredBoundsMap, subscribeMeasuredBounds, getMeasuredSnapshot } from "../../lib/measuredBoundsCache";
import { isEditableTarget, isModalOpen } from "../../lib/dom";
import { KonvaObject } from "./KonvaObject";
import { InlineTextEditor } from "./InlineTextEditor";
import { cellAt, mergeAt, mergeCells, splitCell, tableSize } from "../../lib/tableLayout";
import type { TableProps } from "@lwlabel/core/registry/table";
import { PreflightOverlay } from "./PreflightOverlay";
import { RfidPositionGuide } from "./RfidPositionGuide";
import { Grid } from "./Grid";
import { GuideLines } from "./GuideLines";
import { Minimap } from "./Minimap";
import { contentFits } from "./minimapMath";
import { minimapStrings } from "../../locales/minimapStrings";
import { Ruler, RULER_SIZE, type RulerProps } from "./Ruler";
import { BADGE_ROW_PX, SelectionGuideLines, SelectionGuides, type SelectionGuidesHandle } from "./SelectionGuides";
import { SHAPE_PRIMITIVE_TYPES } from "@lwlabel/core/registry";
import type { LeafObject } from "@lwlabel/core/registry";
import type { TextProps } from "@lwlabel/core/registry/text";
import { isImageRotatable, type ImageProps } from "@lwlabel/core/registry/image";
import { convertPositionType } from "../../lib/positionConvert";
import { addableGroupsFor, symbologyGroupsFor } from "../Palette/paletteGroups";
import { symbologyTargets, convertSymbologyMapper } from "../../lib/symbologySwitch";
import type { LeafType } from "@lwlabel/core/registry";
import { resolveAddable, type AddableEntry } from "../../registry/palettePresets";
import { useColorScheme } from "../../hooks/useColorScheme";
import { useT } from "../../hooks/useT";
import { useCanvasPanZoom } from "./hooks/useCanvasPanZoom";
import { useCanvasLasso } from "./hooks/useCanvasLasso";
import { useKonvaTransformer, MULTI_RESIZE_PROXY_ID } from "./hooks/useKonvaTransformer";
import { useKonvaDragController } from "./hooks/useKonvaDragController";
import { useSnapBypassRef } from "./hooks/useSnapBypassRef";
import { Tooltip } from "../ui/Tooltip";
import {
  axisReversal,
  inverseRotateDelta,
  isAxisSwapped,
  nextRotation,
  type ViewRotation,
} from "./rotationGeometry";
import { acrossLayoutPx, withAcrossGuides } from "./acrossLayout";
import { AcrossPaper } from "./AcrossPaper";
import { PAPER_SHADOW } from "./paperShadow";
import { useAltClickCycle } from "./hooks/useAltClickCycle";
import { useSelectionActionBar, actionBarPosition } from "./hooks/useSelectionActionBar";
import type { Bounds } from "./nodeRect";
import { useSelectionGuides } from "./hooks/useSelectionGuides";
import { useRulerGuideGestures } from "./hooks/useRulerGuideGestures";
import { RulerGuideInput } from "./RulerGuideInput";
import { RulerGuideLines, RulerGuideMarks, RulerStrips } from "./RulerGuides";
import { guideAtStage, guideSnapLinesStage, guideToStage, stageRulerGuides, type RulerGuideView, type StageRulerGuide } from "../../lib/rulerGuides";
import { guideLineAtReading, guideReadingDots } from "./rulerGuideLayout";
import { FloatingCanvasButton, RADIUS as BUTTON_RADIUS, type ButtonTone } from "./FloatingCanvasButton";
import { ROTATE_ICON, TRASH_ICON, LOCK_ICON, UNLOCK_ICON, GROUP_ICON, UNGROUP_ICON, LINE_ICON, BOX_ICON, REPEAT_ICON, DECOUPLE_ICON } from "./canvasIcons";
import { isShapeToggleable, canToggleShapeMode, oppositeShapeMode, toggleShapeMode } from "../../lib/lineBoxConvert";
import {
  getStepRotation,
  nextZplRotation,
  objectRotation,
} from "@lwlabel/core/registry/rotation";
import { CanvasContextMenu } from "./CanvasContextMenu";
import { buildContextMenu, type MenuSection } from "./canvasActions";
import { canvasMenuStrings } from "../../locales/canvasMenuStrings";
import { RenameObjectDialog } from "./RenameObjectDialog";
import { zplForSelection } from "../../lib/zplForSelection";
import { finishZplExport } from "../../lib/exportZpl";
import { generateMultiPageZPL } from "@lwlabel/core/lib/zplGenerator";
import { copyPngToClipboard, CAPTURE_CHROME } from "../../lib/canvasImage";
import { captureLabelBlob, captureRegionBlob } from "./canvasCapture";
import { RepeatCopy } from "./RepeatCopy";
import { inPrintOrder, canDecoupleRepeats, repeatToggle } from "@lwlabel/core/lib/repeatCopies";
import { autoLabelLengthDots, resolveBottomAnchors } from "@lwlabel/core/lib/autoLength";
import { usePathTextRasterSync } from "./usePathTextRasterSync";import { labelsReached } from "@lwlabel/core/lib/labelsAcross";
import { designIdOf, repeatCopySource } from "@lwlabel/core/lib/repeatCopyId";
import { saveLabelImage } from "../../lib/saveLabelImage";
import { printerPreviewLayout } from "../../lib/printerPreview";
import { cullLeavesToViewport } from "../../lib/canvasViewport";
import { orderBackgroundFirst } from "@lwlabel/core/lib/audit155/labelGeometry";

/** Object types offered by the context menu's "Add object here". */
// Curated quick-add subset for the context menu, not every registry type; the
// full catalogue lives in the palette.

// Horizontal stride between action-bar buttons (render-side row layout).
const BUTTON_STEP_PX = 32;

// Amber stripe tile for the mismatch hatch. Never throws and isn't cached on
// failure, so a broken tile drops the hatch rather than blocking the preview.
let hatchTilePromise: Promise<HTMLImageElement> | null = null;
function loadHatchTile(): Promise<HTMLImageElement> {
  if (hatchTilePromise) return hatchTilePromise;
  try {
    const tile = document.createElement("canvas");
    tile.width = 8;
    tile.height = 8;
    const ctx = tile.getContext("2d");
    if (!ctx) return Promise.reject(new Error("no 2d context"));
    ctx.strokeStyle = "rgba(251, 191, 36, 0.9)";
    ctx.lineWidth = 1.5;
    // Offset copies either side so the diagonal tiles seamlessly.
    for (const off of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.moveTo(off, 8);
      ctx.lineTo(off + 8, 0);
      ctx.stroke();
    }
    hatchTilePromise = loadImage(tile.toDataURL()).catch((e: unknown) => {
      hatchTilePromise = null;
      throw e;
    });
    return hatchTilePromise;
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error("hatch tile failed"));
  }
}

const viewToggleClass = (on: boolean) =>
  `truncate px-2 h-6 rounded text-xs font-mono transition-colors ${on ? "text-accent bg-accent-dim" : "text-muted hover:text-text hover:bg-surface-2"}`;

interface RectPx { x: number; y: number; width: number; height: number }
function boundsOf(r: RectPx): Bounds {
  return { minX: r.x, minY: r.y, maxX: r.x + r.width, maxY: r.y + r.height };
}
/** Union of two optional rects (px); null only when both are null. */
function unionPx(a: RectPx | null, b: RectPx | null): RectPx | null {
  if (!a) return b;
  if (!b) return a;
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

interface Props {
  unit: Unit;
  showGrid: boolean;
  onGridToggle: () => void;
  snapEnabled: boolean;
  onSnapToggle: () => void;
  smartSnapEnabled: boolean;
  selectionGuidesEnabled: boolean;
  onSelectionGuidesToggle: () => void;
  snapSizeMm: number;
  onSnapSizeChange: (mm: number) => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  viewRotation: ViewRotation;
  onViewRotationChange: (rotation: ViewRotation) => void;
  onOpenProperties: () => void;
  /** 手机端的紧凑画布外壳：隐藏桌面浮层，改成一枚缩放胶囊 + 底部工具条 */
  mobile?: boolean;
}

/** Nothing drawn yet is nothing to capture, so the context menu and the output dialog get a click that
 *  does nothing. */
const labelCapture = (group: Konva.Group | null, paper: Konva.Rect | null) =>
  group ? captureLabelBlob(group, paper) : Promise.resolve(null);

export interface LabelCanvasHandle {
  alignSelection: (op: AlignOp, ref: AlignRef) => void;
  distributeSelection: (axis: DistributeAxis) => void;
  tidySelection: () => void;
  convertObjectPositionType: (id: string, target: "FO" | "FT") => void;
  /** The label paper as drawn, at exactly the given dots, so a raster of it lines up with a printer render.
   *  `oversample` rasters the same paper at a finer grid (dots already carry the factor) so a later
   *  block average can decide each head dot from the ink laid on it. */
  captureLabelDots: (dots: { width: number; height: number }) => Promise<Blob | null>;
  /** The label as the canvas draws it, the capture behind the image export. */
  captureLabel: () => Promise<Blob | null>;
}

export const LabelCanvas = forwardRef<LabelCanvasHandle, Props>(function LabelCanvas({
  unit,
  showGrid,
  onGridToggle,
  snapEnabled,
  onSnapToggle,
  smartSnapEnabled,
  selectionGuidesEnabled,
  onSelectionGuidesToggle,
  snapSizeMm,
  onSnapSizeChange,
  zoom,
  onZoomChange,
  viewRotation,
  onViewRotationChange,
  onOpenProperties,
  mobile = false,
}, ref) {
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<Konva.Stage>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  // Action-bar chrome refs live here so the drag onDelta can translate the bar
  // live (its own beforeDraw lags for controller-moved siblings).
  const actionBarRef = useRef<Konva.Group>(null);
  const selectionGuidesRef = useRef<SelectionGuidesHandle>(null);
  const selectionGuideLinesRef = useRef<Konva.Group>(null);
  // The view-rotation / label group. The action bar lives outside it (stage
  // coords), so its rest bounds map through this group's transform when rotated;
  // image export also captures it to exclude the transformer / action-bar chrome.
  const rotationGroupRef = useRef<Konva.Group>(null);
  // The white label paper, which the image capture crops to.
  const labelPaperRef = useRef<Konva.Rect>(null);
  const ctxMenu = useContextMenu<MenuSection[]>();
  const lockedFrameRef = useRef<Konva.Group>(null);
  const dragActiveRef = useRef(false);
  const transformActiveRef = useRef(false);
  const barHalfRef = useRef({ w: 0, h: 0 });
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  // Reactive view of the measured-footprint cache. The render layer publishes
  // footprints in a post-render effect (barcodes only after their async draw),
  // so reading the snapshot here is what makes the selection frame recompute once
  // they settle, e.g. after a group rotation swaps a barcode's footprint.
  const measuredSnapshot = useSyncExternalStore(subscribeMeasuredBounds, getMeasuredSnapshot);
  const rotateView = () => onViewRotationChange(nextRotation(viewRotation));
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  // Drag-snap guides live in group-local space (rendered inside the rotation
  // group) so they rotate with the view; line-endpoint guides stay in `guides`
  // (stage space, outside the group).
  const [dragGuides, setDragGuides] = useState<SnapGuide[]>([]);
  const [ghost, setGhost] = useState<LeafObject | null>(null);
  // While dragging, object positions live on the Konva nodes (the store only
  // commits on drag-end), so the store-derived off-label outline would freeze at
  // the start position. Hide it during the drag; it recomputes correctly on drop.
  const [isDragging, setIsDragging] = useState(false);
  // 正在画布上就地编辑的文字对象 id（双击文字进入，直接改内容）。
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  // 手机端标尺默认收起，把高度让给画布；需要时从底部工具条打开。
  const [mobileRulersVisible, setMobileRulersVisible] = useState(false);
  // 手机触屏手势：长按对象出菜单、空白单指平移、双击空白适应画布。
  const longPressRef = useRef<{ timer: number; x: number; y: number } | null>(null);
  const suppressClickRef = useRef(false);
  const blankPanRef = useRef<{ x: number; y: number; panX: number; panY: number; moved: boolean } | null>(null);
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null);
  useEffect(() => () => {
    if (longPressRef.current) window.clearTimeout(longPressRef.current.timer);
  }, []);

  // Bypasses @dnd-kit scroll-adjusted delta; palette scroll momentum
  // would otherwise offset touch-device drops.
  const lastPointerRef = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    document.addEventListener("pointermove", onMove);
    return () => document.removeEventListener("pointermove", onMove);
  }, []);

  const colors = useColorScheme();
  // The programming position is media motion, not artwork: unlike the safe
  // area it constrains nothing on the label, so the guide stays contextual
  // (pick in progress or its settings tab open) instead of permanent chrome.
  const pickingRfidPosition = useLabelStore((st) => st.pickingRfidPosition);
  const endRfidPositionPick = useLabelStore((st) => st.endRfidPositionPick);
  const rfidGuideVisible = useLabelStore(
    (st) => st.printerSettingsTab === "rfid" || st.pickingRfidPosition,
  );
  const t = useT();
  const showMinimap = useLabelStore((st) => st.canvasSettings.showMinimap);
  const setCanvasSettings = useLabelStore((st) => st.setCanvasSettings);
  const openZoomRequest = useLabelStore((st) => st.openZoomRequest);
  const consumeOpenZoomRequest = useLabelStore((st) => st.consumeOpenZoomRequest);
  const minimap = minimapStrings(useLabelStore((st) => st.locale));

  const {
    selectedIds,
    pristineEmptyIds,
    addObject,
    updateObject,
    updateObjects,
    convertObjectType,
    selectObject,
    toggleSelectObject,
    selectObjects,
    removeSelectedObjects,
    setSelectionLocked,
    groupSelection,
    ungroup,
    toggleRepeat,
    decoupleRepeats,
    copySelectedObjects,
    pasteObjectsAt,
    pasteObjectsInPlace,
    copyFormat,
    pasteFormat,
    clearPickedStyle,
    pickedStyle,
    duplicateSelectedObjects,
    reorderSelection,
    clipboard,
    variables,
    pages,
  } = useLabelStore();
  // Everything on canvas is drawn in the current page's dot scale;
  // designLabel stays the MODEL's design scope for the whole-document emit.
  const rawLabel = useLabelStore(selectRenderPageLabel);
  const rulerGuides = useLabelStore((s) => s.rulerGuides);
  const designLabel = useLabelStore((s) => s.label);
  const rawObjects = useLabelStore(selectRenderObjects);
  const effDpmm = effectiveDpmm(rawLabel);
  const previewBinding = usePreviewBinding();
  const renderVariables = previewBinding.variables;
  // Auto length: derive the paper height from the content extent and reposition
  // bottom-anchored objects so the canvas matches the emitted ^LL.
  const { label, objects } = useMemo(() => {
    if (!rawLabel.autoLength) return { label: rawLabel, objects: rawObjects };
    const ctx = { label: rawLabel, measured: measuredSnapshot, variables: renderVariables, sources: previewBinding.sources, now: previewBinding.clock.now };
    const boundsOf = (o: LabelObject) => objectBoundsDots(o, ctx);
    const marginDots = mmToDots(rawLabel.autoLengthMarginMm ?? 0, rawLabel.dpmm);
    const lengthDots = autoLabelLengthDots(rawObjects, marginDots, boundsOf);
    const heightMm = lengthDots / rawLabel.dpmm;
    const resolved = resolveBottomAnchors(rawObjects, lengthDots, boundsOf);
    return { label: { ...rawLabel, heightMm }, objects: resolved === rawObjects ? rawObjects : [...resolved] };
  }, [rawLabel, rawObjects, measuredSnapshot, renderVariables, previewBinding.sources, previewBinding.clock]);
  usePathTextRasterSync();
  // Raw dataset/mapping (not just the active row): markerValueFindings
  // validates marker values across ALL rows, since any row prints.
  const dataset = useLabelStore(selectRenderDataset);
  const columnMapping = useLabelStore(selectRenderColumnMapping);
  const paletteRows = useLabelStore((s) => s.paletteRows);
  const previewMode = useLabelStore((s) => s.previewMode);
  const editorFrozen = useLabelStore(selectEditorFrozen);
  // Overlay question, not freeze question: source-edit freezes the model but
  // the objects stay on canvas; only a preview replaces them with its render.
  const previewCoversCanvas = useLabelStore(selectPreviewLocksEditor);

  useEffect(() => {
    if (!pickingRfidPosition) return;
    // Frozen editor: a preview covers the canvas, or a source buffer owns the
    // input; either way the pick cannot land.
    if (editorFrozen) {
      endRfidPositionPick();
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) endRfidPositionPick();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickingRfidPosition, editorFrozen, endRfidPositionPick]);
  const exitPreviewMode = useLabelStore((s) => s.exitPreviewMode);
  // Entering preview unmounts the dragged node, so a mid-drag dragend may never
  // fire; clear the flags so off-label marks and the selection chrome aren't stranded.
  useEffect(() => {
    if (!editorFrozen) return;
    setIsDragging(false);
    dragActiveRef.current = false;
  }, [editorFrozen]);

  // Pre-decode so toggling preview on doesn't flash a frame of empty space.
  const [previewImg, setPreviewImg] = useState<HTMLImageElement | null>(null);
  const previewUrl = previewMode.status === 'active' ? previewMode.url : null;
  useEffect(() => {
    if (!previewUrl) {
      setPreviewImg(null);
      return;
    }
    let active = true;
    void loadImage(previewUrl)
      .then((img) => {
        if (active) setPreviewImg(img);
      })
      .catch(() => {
        // A preview that fails to decode just stays hidden.
      });
    return () => {
      active = false;
    };
  }, [previewUrl]);

  // Loaded independently so a tile failure can't block the preview render.
  const [hatchImg, setHatchImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    let active = true;
    void loadHatchTile()
      .then((img) => {
        if (active) setHatchImg(img);
      })
      .catch(() => {
        // No tile -> no hatch.
      });
    return () => {
      active = false;
    };
  }, []);

  // 表格是一个对象：几何直接改 props，一条 updateObjects 就是一条撤销记录
  const commitTableProps = useCallback(
    (id: string, patch: Partial<TableProps>) => {
      updateObjects([{ id, changes: { props: patch } }]);
    },
    [updateObjects],
  );

  // Expand selection so group-click feels like Figma multi-drag.
  const attachableIds = useMemo(
    () => expandSelection(objects, selectedIds),
    [objects, selectedIds],
  );
  // Gate the trash glyph on the same predicate removeSelectedObjects uses, so
  // a locked-only selection gets no dead affordance.
  const hasDeletable = canDeleteSelection(objects, selectedIds);

  const openEditor = (id: string) => {
    const st = useLabelStore.getState();
    if (selectEditorFrozen(st)) return false;
    const objs = currentObjects(st);
    const obj = findObjectById(objs, id);
    // 文字对象：双击（或选中后回车、刚拖入文字）直接在标签上就地编辑。
    if (obj && !isGroup(obj) && obj.type === "text" && !obj.locked && !hasLockedAncestor(objs, id)) {
      st.selectObjects([id]);
      setInlineEditId(id);
      return true;
    }
    if (!st.openContentEditor(id)) return false;
    onOpenProperties();
    return true;
  };
  // The key listener mounts once and still needs the latest closure.
  const openEditorRef = useRef(openEditor);
  useLayoutEffect(() => {
    openEditorRef.current = openEditor;
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setContainerSize({ width, height });
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);


  // Global binding so user can exit preview from anywhere. Preview-specific
  // on purpose: Escape must not silently discard a source-edit buffer.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || e.defaultPrevented) return;
      if (!selectPreviewLocksEditor(useLabelStore.getState())) return;
      e.preventDefault();
      useLabelStore.getState().exitPreviewMode();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const enter = e.key === "Enter";
      if (!enter && e.code !== "Delete" && e.code !== "Backspace") return;
      if (isModalOpen() || isEditableTarget(e.target as HTMLElement)) return;
      // The frozen model must not change under the preview snapshot or an
      // open source buffer.
      if (selectEditorFrozen(useLabelStore.getState())) return;
      // Deleting mid-gesture would destroy the nodes the gesture holds.
      if (isCanvasGestureActive()) return;
      const { selectedIds: ids } = useLabelStore.getState();
      if (enter) {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.target !== document.body && e.target !== containerRef.current) return;
        if (document.querySelector('[role="menu"]')) return;
        if (ids.length === 1 && ids[0] && openEditorRef.current(ids[0])) e.preventDefault();
        return;
      }
      if (ids.length === 0) return;
      e.preventDefault();
      useLabelStore.getState().removeSelectedObjects();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // arrow keys move the selected object; ignored when focus is inside an input
  useEffect(() => {
    const ARROW = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]);
    const onKeyDown = (e: KeyboardEvent) => {
      if (!ARROW.has(e.code)) return;
      if (isModalOpen() || isEditableTarget(e.target as HTMLElement)) return;

      const state = useLabelStore.getState();
      if (selectEditorFrozen(state)) return;
      const ids = state.selectedIds;
      const objs = currentObjects(state);
      if (ids.length === 0) return;
      e.preventDefault();
      if (isCanvasGestureActive()) return;

      // shift = 10 mm, normal = snapSize when snap on, 1 dot when snap off
      const step = e.shiftKey
        ? effDpmm * 10
        : snapEnabled
          ? Math.round(snapSizeMm * effDpmm)
          : 1;
      const screenDx = e.code === "ArrowRight" ? step : e.code === "ArrowLeft" ? -step : 0;
      const screenDy = e.code === "ArrowDown" ? step : e.code === "ArrowUp" ? -step : 0;
      // Inverse-rotate so arrow direction matches visual.
      const [dx, dy] = inverseRotateDelta(screenDx, screenDy, viewRotation);

      // Expand so a selected group moves its leaves (group x/y is conventionally 0).
      const expanded = expandSelection(objs, ids);
      updateObjects(
        expanded.flatMap((sid) => {
          const obj = findObjectById(objs, sid);
          if (!obj || obj.locked || obj.positionLocked) return [];
          return [{ id: sid, changes: { x: obj.x + dx, y: obj.y + dy } }];
        }),
      );
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [snapEnabled, snapSizeMm, effDpmm, updateObjects, viewRotation]);

  // usable area after reserving space for the ruler (mobile keeps the ruler hidden by default)
  const rulerVisible = !mobile || mobileRulersVisible;
  const rulerReserve = rulerVisible ? RULER_SIZE : 0;
  const usableWidth = containerSize.width - rulerReserve;
  const usableHeight = containerSize.height - rulerReserve;

  // ^LS shifts content LEFT by labelShift (spec/Labelary): model x=0 sits at the
  // viewport left, the physical label rect sits labelShift dots to its right. The
  // viewport is widened by labelShift so off-label-left content stays visible.
  const labelShiftMm = (label.labelShift ?? 0) / effDpmm;
  const effectiveWidthMm = label.widthMm + labelShiftMm;

  // zoom=1 = 100% (96 dpi CSS); fitZoom swaps axes at 90/270.
  const axisSwapped = isAxisSwapped(viewRotation);
  const fitWidthMm = axisSwapped ? label.heightMm : effectiveWidthMm;
  const fitHeightMm = axisSwapped ? effectiveWidthMm : label.heightMm;
  // The navigator is only useful once the view has to scroll; while the label
  // fits it would sit on top of the corner where objects are dragged.
  const minimapContent = { w: fitWidthMm * SCREEN_PX_PER_MM * zoom, h: fitHeightMm * SCREEN_PX_PER_MM * zoom };
  const minimapNeeded = !contentFits(minimapContent, { w: containerSize.width, h: containerSize.height });
  const fitZoom = fitZoomForCanvas(usableWidth, usableHeight, fitWidthMm, fitHeightMm);

  const panLimit = {
    x: Math.max(0, usableWidth / 2 + (effectiveWidthMm * SCREEN_PX_PER_MM * zoom) / 2 - 48),
    y: Math.max(0, usableHeight / 2 + (label.heightMm * SCREEN_PX_PER_MM * zoom) / 2 - 48),
  };
  const {
    panOffset,
    setPanOffset,
    spaceDown,
    isPanningRef,
    consumeDidPan,
    zoomIn,
    zoomOut,
    zoomFit,
    onMouseDown: onPanMouseDown,
    onMouseMove: onPanMouseMove,
    onMouseUp: onPanMouseUp,
    cursor,
  } = useCanvasPanZoom({ zoom, onZoomChange, fitZoom, containerRef, panLimit });

  // Apply the open-file zoom strategy once the container has both dimensions
  // measured (or immediately when a file is opened on an already mounted
  // canvas). A pending request wins over the blank-document fit below; blank
  // / new documents still start fit-to-window so the whole label is visible.
  // Both axes: a full-height output panel leaves the canvas measured at zero
  // height at startup, which must not latch the decision.
  const didInitRef = useRef(false);
  const appliedOpenZoomRef = useRef<number | null>(null);
  useEffect(() => {
    if (usableWidth <= 0 || usableHeight <= 0) return;
    if (openZoomRequest && appliedOpenZoomRef.current !== openZoomRequest.nonce) {
      appliedOpenZoomRef.current = openZoomRequest.nonce;
      didInitRef.current = true;
      if (openZoomRequest.mode === "fit") zoomFit();
      else onZoomChange(openZoomForMode(openZoomRequest.mode));
      consumeOpenZoomRequest(openZoomRequest.nonce);
      return;
    }
    if (didInitRef.current) return;
    didInitRef.current = true;
    onZoomChange(fitZoom);
  }, [usableWidth, usableHeight, openZoomRequest, fitZoom, onZoomChange, zoomFit, consumeOpenZoomRequest]);

  const scale = SCREEN_PX_PER_MM * zoom;
  // Probes variable DEFAULTS, not the previewed row, so a preview toggle cannot move the persisted anchor x.
  useEffect(() => {
    const { variables: vars, clock } = previewBinding;
    const probe = (o: LabelObject, ctx?: ProbeCtx) => {
      if (isGroup(o)) return null;
      const resolved = resolveForMeasure(o, ctx?.variables ?? vars, clock, ctx?.sources ?? previewBinding.sources);
      // A ctx measures print-true at one pixel per dot, like the sidecar. The zoom view quantizes modules to whole pixels.
      const dpmm = ctx ? effectiveDpmm(ctx.label) : effDpmm;
      return measureBarcodeFootprintDots(resolved as LeafObject, ctx ? dpmm : scale, dpmm);
    };
    registerBarcodeWidthProber(probe);
    return () => unregisterBarcodeWidthProber(probe);
  }, [scale, effDpmm, previewBinding]);
  const labelWidthPx = effectiveWidthMm * scale;
  const physicalWidthPx = label.widthMm * scale;
  const labelHeightPx = label.heightMm * scale;
  // ^PW/^LL are physical head dots, see deriveUnitScale, so this projection
  // uses physical dpmm, not effective.
  const toPreviewPx = (dots: number) => dotsToPx(dots, scale, label.dpmm);
  const printerLayout =
    previewMode.status === 'active' && previewMode.printerDims
      ? printerPreviewLayout(previewMode.printerDims, {
          width: mmToDots(label.widthMm, label.dpmm),
          height: mmToDots(label.heightMm, label.dpmm),
        })
      : null;
  const previewSize = printerLayout
    ? {
        width: toPreviewPx(printerLayout.crop.width),
        height: toPreviewPx(printerLayout.crop.height),
      }
    : { width: physicalWidthPx, height: labelHeightPx };
  const labelOffsetX = RULER_SIZE + (usableWidth - labelWidthPx) / 2 + panOffset.x;
  const labelShiftPx = labelShiftMm * scale;
  // model x=0 at the viewport left; the physical label rect sits labelShift right.
  const objectsOffsetX = labelOffsetX;
  const physicalLabelX = labelOffsetX + labelShiftPx;
  const labelOffsetY = RULER_SIZE + (usableHeight - labelHeightPx) / 2 + panOffset.y;

  // Visual label geometry after view rotation (axes swap at 90°/270°).
  // The Konva Group rotates around the label center, so the visual size
  // swaps width/height while the center stays put. Uses the effective (model)
  // width so the ruler stays aligned to model x=0 under ^LS; the white paper
  // rect inside it is the physical label (physicalLabelX/physicalWidthPx).
  const labelCenterX = labelOffsetX + labelWidthPx / 2;
  const labelCenterY = labelOffsetY + labelHeightPx / 2;
  const visualLabelWidthPx = axisSwapped ? labelHeightPx : labelWidthPx;
  const visualLabelHeightPx = axisSwapped ? labelWidthPx : labelHeightPx;
  const visualLabelX = labelCenterX - visualLabelWidthPx / 2;
  const visualLabelY = labelCenterY - visualLabelHeightPx / 2;
  // Resize / line-endpoint snap targets the PHYSICAL paper (model x=labelShift),
  // matching move-snap and the out-of-bounds rect, so every "snap to label edge"
  // agrees under ^LS. Rotation-aware like visualLabel*; identical when labelShift=0.
  const physicalCenterX = physicalLabelX + physicalWidthPx / 2;
  const physicalVisualWidthPx = axisSwapped ? labelHeightPx : physicalWidthPx;
  const physicalVisualHeightPx = axisSwapped ? physicalWidthPx : labelHeightPx;
  const physicalVisualX = physicalCenterX - physicalVisualWidthPx / 2;
  const physicalVisualY = labelCenterY - physicalVisualHeightPx / 2;
  const rulerWidthMm = axisSwapped ? label.heightMm : effectiveWidthMm;
  const rulerHeightMm = axisSwapped ? effectiveWidthMm : label.heightMm;
  const rulerReversal = axisReversal(viewRotation);
  const rulerProps: Required<RulerProps> = {
    labelOffsetX: visualLabelX,
    labelOffsetY: visualLabelY,
    labelWidthMm: rulerWidthMm,
    labelHeightMm: rulerHeightMm,
    scale,
    canvasWidth: containerSize.width,
    canvasHeight: containerSize.height,
    unit,
    colors,
    horizontalReversed: rulerReversal.horizontal,
    verticalReversed: rulerReversal.vertical,
  };

  const guideView: RulerGuideView = { originX: objectsOffsetX, originY: labelOffsetY, centerX: labelCenterX, centerY: labelCenterY, scale, rotation: viewRotation };
  const guideSnapLines = guideSnapLinesStage(withAcrossGuides(rulerGuides, label), guideView);
  // The frozen editor shows the paper whole.
  const acrossPx = editorFrozen ? null : acrossLayoutPx(label, scale);

  // Safe-area guide rect in screen px (dots scaled, object-offset aligned).
  const safeAreasPx = safeAreaRectsDots(label).map((r) => ({
    x: objectsOffsetX + (r.x / effDpmm) * scale,
    y: labelOffsetY + (r.y / effDpmm) * scale,
    width: (r.width / effDpmm) * scale,
    height: (r.height / effDpmm) * scale,
  }));

  const snapUnit = Math.round(snapSizeMm * effDpmm);
  const snap = (dots: number) =>
    snapEnabled ? Math.round(dots / snapUnit) * snapUnit : dots;

  // Smart-guide distance badge: model dots → current physical unit, same rounding
  // as the ruler/guide badges so the number matches the panels.
  const formatGap = useCallback(
    (gapDots: number): string => `${dotsToUnit(gapDots, effDpmm, unit)} ${unitLabel(unit)}`,
    [effDpmm, unit],
  );

  // Shared gate: resize transformer and line-endpoint snap read this too.
  const smartSnapActive = !snapEnabled && smartSnapEnabled;
  // Held Ctrl/Cmd suspends smart snap per-gesture, one source for all paths.
  const snapBypassRef = useSnapBypassRef();

  // One stable closure to avoid 60Hz churning N per-object closures.
  const getOthersSnapshot = useCallback((excludeId: string) => {
    const stage = stageRef.current;
    if (!stage) return [];
    const rects = [];
    for (const o of visibleLeaves(getCurrentObjects())) {
      if (o.id === excludeId) continue;
      const n = stage.findOne<Konva.Node>(`#${o.id}`);
      if (!n) continue;
      const r = n.getClientRect({ relativeTo: stage });
      rects.push({ id: o.id, x: r.x, y: r.y, width: r.width, height: r.height });
    }
    return rects;
  }, []);

  const {
    lasso: lassoRect,
    consumeDidLasso,
    cancelLasso,
    onMouseMove: onLassoMouseMove,
    onMouseUp: onLassoMouseUp,
    onStageMouseDown,
  } = useCanvasLasso({ containerRef, stageRef, spaceDown, selectObjects });
  // The stage and the label paper, where no object takes a press.
  const isBare = (target: Konva.Node) => target === target.getStage() || target === labelPaperRef.current;
  const guideGestures = useRulerGuideGestures({
    containerRef,
    guides: rulerGuides,
    view: guideView,
    dpmm: effDpmm,
    canvasWidth: containerSize.width,
    canvasHeight: containerSize.height,
    isBare,
    spaceDown,
    editorFrozen,
  });
  const stageGuides = stageRulerGuides(rulerGuides, guideView, guideGestures.draft?.moving);
  // The draft shows on the dot it would land on.
  const draftOnDot = guideGestures.draft && guideAtStage(guideGestures.draft, guideView, effDpmm);
  const draftGuide = draftOnDot && guideToStage(draftOnDot, guideView);
  const guideReading = (line: StageRulerGuide) => dotsToUnit(guideReadingDots(line, rulerProps, effDpmm), effDpmm, unit);
  const badgeLine = draftGuide ?? (guideGestures.hovered && guideToStage(guideGestures.hovered, guideView));
  const guideBadge = badgeLine && { at: badgeLine, text: `${guideReading(badgeLine)} ${unitLabel(unit)}` };
  const editedLine = guideGestures.editing && guideToStage(guideGestures.editing, guideView);

  // Snap math operates in stage-screen space, so the label rect must
  // reflect the rotation-aware visual bounds, not layout coords.
  const errorHighlightIds = useWorkbenchHighlightStore((s) => s.errorObjectIds);
  const transformerSnapLabelRect = useMemo(
    () => ({
      id: "_lbl",
      x: physicalVisualX,
      y: physicalVisualY,
      width: physicalVisualWidthPx,
      height: physicalVisualHeightPx,
    }),
    [physicalVisualX, physicalVisualY, physicalVisualWidthPx, physicalVisualHeightPx],
  );

  // Group frame from the bar boxes, like the single frame and the snap guides.
  // The resize proxy and the action bar keep the full boxes.
  // Positioned imperatively (no x/y props) so a mid-drag re-render can't reset
  // the live position the controller's onDelta applies. Split into a movable
  // part (follows the drag) and a static part (locked, stays put) so the chrome
  // reflects the real union, not a rigid translate.
  const selectionFrameRef = useRef<Konva.Rect>(null);
  const multiResizeProxyRef = useRef<Konva.Rect>(null);
  // Movable group sub-outlines share one drag offset.
  const subOutlineGroupRef = useRef<Konva.Group>(null);
  // The copies of the objects being dragged share the same offset, so they follow the drag.
  const movingCopiesRef = useRef(new Set<Konva.Group>());
  const trackMovingCopy = (node: Konva.Group) => {
    movingCopiesRef.current.add(node);
    return () => void movingCopiesRef.current.delete(node);
  };
  const isMultiFrame = attachableIds.length > 1;
  // One selected group = solid frame (persistent); several picks = dashed (ad-hoc).
  const isMultiSelection = selectedIds.length > 1;
  // Snapshot (not the live map) so the frame derivations recompute when a
  // settled footprint changes; the changing snapshot reference is the signal.
  // Render variables: anchor/preflight geometry must follow the shadow's
  // document like the objects do (live `variables` stays for the copy actions).
  const frameCtx = {
    label,
    measured: measuredSnapshot,
    variables: renderVariables,
    sources: previewBinding.sources,
    now: previewBinding.clock.now,
  };
  // 按打印顺序画：一排多栏时每个标签各画一份，副本的 id 带 LabelMark。
  const drawn = inPrintOrder(objects, frameCtx, labelsReached(label, previewBinding.active));
  const renderedLeaves = orderBackgroundFirst(visibleLeaves(drawn.objects));
  // Hidden leaves never render, so the old client-rect path ignored them; keep
  // them out of the model-based bounds too.
  // renderedLeaves carries the cascaded (effective) lock; read it, not the raw
  // leaf in `objects`, so a locked group's children count as static here just
  // like the controller skips them.
  const visibleLeafById = new Map(renderedLeaves.map((l) => [l.id, l]));
  const visibleSelIds = attachableIds.filter((id) => visibleLeafById.has(id));
  const movableSelIds = visibleSelIds.filter((id) => !visibleLeafById.get(id)?.locked);
  const staticSelIds = visibleSelIds.filter((id) => !movableSelIds.includes(id));
  const toFramePx = (b: { x: number; y: number; width: number; height: number } | null) =>
    b && {
      x: objectsOffsetX + dotsToPx(b.x, scale, effDpmm),
      y: labelOffsetY + dotsToPx(b.y, scale, effDpmm),
      width: dotsToPx(b.width, scale, effDpmm),
      height: dotsToPx(b.height, scale, effDpmm),
    };
  // A menu action runs after the render that built it, so it reads the frame through a ref.
  const dotRatio = label.dpmm / scale;
  const frameRef = useRef({ toFramePx, frameCtx, visibleLeafById, dotRatio });
  useLayoutEffect(() => {
    frameRef.current = { toFramePx, frameCtx, visibleLeafById, dotRatio };
  });
  // 画布就地编辑：找到当前正在编辑的文字对象及其屏幕框（随缩放/平移/视图旋转更新）。
  const inlineEditLeaf = (() => {
    if (!inlineEditId || editorFrozen) return null;
    const node = findObjectById(objects, inlineEditId);
    if (!node || isGroup(node) || node.type !== "text" || node.locked || hasLockedAncestor(objects, inlineEditId)) {
      return null;
    }
    return node;
  })();
  const inlineEditRect = inlineEditLeaf ? toFramePx(objectBoundsDots(inlineEditLeaf, frameCtx)) : null;
  // Large labels: only mount leaves whose model box can reach the visible
  // stage. Geometry, hit-testing through the model, selection frames and
  // capture/print all keep reading `renderedLeaves`; this only trims the
  // Konva scene graph. View rotation is inverted inside viewportDotsRect, so
  // the culling stays conservative at 90°/180°/270° too. Disabled while the
  // frozen editor or multi-up repeats are showing because those paths have
  // their own coordinate mapping (copies, preview bitmap) outside the model.
  const viewportLeaves = cullLeavesToViewport(
    renderedLeaves,
    (obj) => objectBoundsDots(obj, frameCtx),
    {
      centerX: labelCenterX,
      centerY: labelCenterY,
      rotation: viewRotation,
      offsetX: objectsOffsetX,
      offsetY: labelOffsetY,
      scale,
      dpmm: effDpmm,
      viewLeft: 0,
      viewTop: 0,
      viewRight: containerSize.width,
      viewBottom: containerSize.height,
    },
    {
      active: !editorFrozen && !acrossPx && !previewCoversCanvas,
      keep: (id) => attachableIds.includes(id) || id === inlineEditId,
    },
  ).leaves;
  const commitInlineEdit = (id: string, content: string) => {
    const objs = currentObjects(useLabelStore.getState());
    const node = findObjectById(objs, id);
    if (node && !isGroup(node) && node.type === "text" && (node.props.content ?? "") !== content) {
      updateObjects([{ id, changes: { props: { ...node.props, content } } }]);
    }
    setInlineEditId(null);
  };
  // Frame Rect is multi-only, but the box bases also drive the action bar on a
  // single drag, so compute them for any selection.
  const hasSelection = visibleSelIds.length > 0;
  const selectionFrameBase = isMultiFrame ? toFramePx(selectionUnionDots(objects, visibleSelIds, frameCtx, barBoxDots)) : null;
  const movableUnionDots = hasSelection ? selectionUnionDots(objects, movableSelIds, frameCtx) : null;
  // Needs >1 visible movable leaf (attachableIds counts hidden ones) and no
  // locked member; either would break the projected union.
  const multiResizeBboxDots =
    movableSelIds.length > 1 && staticSelIds.length === 0 && !editorFrozen
      ? movableUnionDots
      : null;
  // The resize proxy frames the full boxes, while the other selection frames sit on the bars.
  const frameOnBars = !multiResizeBboxDots;
  // Reserves the badge row under the top ruler, see BADGE_ROW_PX.
  const barTopInset = selectionGuidesEnabled ? BADGE_ROW_PX : 0;
  const movableBoxBase = toFramePx(movableUnionDots);
  const staticBoxBase = hasSelection ? toFramePx(selectionUnionDots(objects, staticSelIds, frameCtx)) : null;
  // The bar-box pair keeps the frame on the bars mid-drag as well.
  const movableFrameBase = hasSelection ? toFramePx(selectionUnionDots(objects, movableSelIds, frameCtx, barBoxDots)) : null;
  const staticFrameBase = hasSelection ? toFramePx(selectionUnionDots(objects, staticSelIds, frameCtx, barBoxDots)) : null;
  // Preflight runs over the EXPORTABLE leaves (includeInExport), not the visible
  // ones, so a hidden-but-exported object is still warned and a visible-but-not-
  // exported one isn't falsely flagged: the warnings track what prints. Suppressed
  // during drag/preview-lock; the source-edit shadow keeps them, so the draft
  // validates in real time.
  const preflightSuppressed = previewCoversCanvas || isDragging;
  const preflightLeaves = preflightSuppressed ? [] : exportableLeaves(objects);
  // Objects parked outside the label are legitimate scratch space: the
  // printer clips them and the preview crops to the paper, so they must not
  // raise a preflight finding or outline.
  const preflightFindings = preflightSuppressed
    ? []
    : suppressPristineEmpty(
        [
          ...computePreflight(preflightLeaves, frameCtx, unit),
          ...barcodeEncodeFindings(preflightLeaves, scale, effDpmm, previewBinding),
          ...markerValueFindings(preflightLeaves, {
            variables: previewBinding.variables,
            dataset,
            columnMapping,
            sources: previewBinding.sources,
          }),
        ],
        pristineEmptyIds,
      ).filter((f) => f.kind !== "offLabelOutside" && f.kind !== "offLabelClipped");
  // Sub-outlines mark group members; per group, split visible leaves
  // movable/static (mirrors the main frame).
  const movableGroupRects: { x: number; y: number; width: number; height: number }[] = [];
  const staticGroupRects: typeof movableGroupRects = [];
  if (isMultiSelection) {
    for (const id of selectedIds) {
      const o = findObjectById(objects, id);
      if (!o || !isGroup(o) || o.visible === false) continue;
      const leaves = getAllLeaves(o.children).filter((l) => visibleLeafById.has(l.id));
      const movable = toFramePx(selectionUnionDots(objects, leaves.filter((l) => !visibleLeafById.get(l.id)?.locked).map((l) => l.id), frameCtx, barBoxDots));
      const fixed = toFramePx(selectionUnionDots(objects, leaves.filter((l) => visibleLeafById.get(l.id)?.locked).map((l) => l.id), frameCtx, barBoxDots));
      if (movable) movableGroupRects.push(movable);
      if (fixed) staticGroupRects.push(fixed);
    }
  }
  // Maps group-local bounds into stage coords. Without rotation the map is the identity.
  const boundsToStage = (b: Bounds): Bounds => {
    const rg = rotationGroupRef.current;
    if (!rg || viewRotation === 0) return b;
    const tf = rg.getAbsoluteTransform();
    const pts = [
      tf.point({ x: b.minX, y: b.minY }),
      tf.point({ x: b.maxX, y: b.minY }),
      tf.point({ x: b.minX, y: b.maxY }),
      tf.point({ x: b.maxX, y: b.maxY }),
    ];
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    return {
      minX: Math.min(...xs),
      minY: Math.min(...ys),
      maxX: Math.max(...xs),
      maxY: Math.max(...ys),
    };
  };

  // Live client-rects during a transformer resize, since not every resize writes the model per tick.
  // Otherwise the model bounds apply, which match the drag center.
  const selectionBoundsStage = (boxOf?: BoxOf): Bounds | null => {
    const stage = stageRef.current;
    if (transformActiveRef.current && stage) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      // The transformer frames its own nodes, so a line member's rect sits off that frame.
      for (const node of transformerRef.current?.nodes() ?? []) {
        const r = node.getClientRect({ relativeTo: stage, skipStroke: true });
        minX = Math.min(minX, r.x);
        minY = Math.min(minY, r.y);
        maxX = Math.max(maxX, r.x + r.width);
        maxY = Math.max(maxY, r.y + r.height);
      }
      return minX === Infinity ? null : { minX, minY, maxX, maxY };
    }
    const u = toFramePx(selectionUnionDots(getCurrentObjects(), visibleSelIds, frameCtx, boxOf));
    return u ? boundsToStage(boundsOf(u)) : null;
  };
  useLayoutEffect(() => {
    const r = selectionFrameRef.current;
    if (!r || !selectionFrameBase) return;
    r.position({ x: selectionFrameBase.x, y: selectionFrameBase.y });
    r.size({ width: selectionFrameBase.width, height: selectionFrameBase.height });
    // Depend on the geometry primitives, not the freshly-built object, so a
    // mid-drag re-render can't reset the frame the onDelta handler moved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectionFrameBase?.x,
    selectionFrameBase?.y,
    selectionFrameBase?.width,
    selectionFrameBase?.height,
  ]);

  // Whole-object drag controller; nodes spread its handlers, Stage captures start.
  const dragController = useKonvaDragController({
    stageRef,
    transformerRef,
    scale,
    dpmm: effDpmm,
    objectsOffsetX,
    labelOffsetY,
    snapEnabled,
    snapUnitDots: snapUnit,
    smartSnapEnabled,
    snapBypassRef,
    setGuides: setDragGuides,
    onDelta: (dx, dy, ended) => {
      // Live union: movable part shifted by the drag, locked part where it sits.
      const moved = movableBoxBase && {
        x: movableBoxBase.x + dx,
        y: movableBoxBase.y + dy,
        width: movableBoxBase.width,
        height: movableBoxBase.height,
      };
      const live = unionPx(moved, staticBoxBase);
      if (!live) return;
      const movedFrame = movableFrameBase && {
        x: movableFrameBase.x + dx,
        y: movableFrameBase.y + dy,
        width: movableFrameBase.width,
        height: movableFrameBase.height,
      };
      const liveFrame = unionPx(movedFrame, staticFrameBase);
      if (liveFrame) {
        selectionFrameRef.current?.position({ x: liveFrame.x, y: liveFrame.y });
        selectionFrameRef.current?.size({ width: liveFrame.width, height: liveFrame.height });
      }
      // The end tick resets to the pre-drag frame. The rest path then places guides and bar from the model.
      const tracking = dragActiveRef.current && !ended;
      const shown = frameOnBars ? liveFrame : live;
      if (shown && tracking) selectionGuidesRef.current?.show(boundsToStage(boundsOf(shown)));
      // Proxy follows the drag so the transformer chrome tracks live (the
      // controller already forceUpdates the transformer each tick).
      if (multiResizeBboxDots && moved) {
        multiResizeProxyRef.current?.position({ x: moved.x, y: moved.y });
      }
      // Movable sub-outlines follow the drag (reset to 0 on end).
      subOutlineGroupRef.current?.position({ x: dx, y: dy });
      // The copies of a repeating object follow its drag, before the model catches up.
      for (const copy of movingCopiesRef.current) copy.position({ x: dx, y: dy });
      // Shared clamp/flip policy; measure the bar lazily since a drag that selects
      // a new object renders it only after selectObject (absent at drag start).
      const bar = actionBarRef.current;
      const stage = stageRef.current;
      if (bar && stage && tracking) {
        if (barHalfRef.current.h === 0) {
          const r = bar.getClientRect({ relativeTo: stage, skipShadow: true });
          barHalfRef.current = { w: r.width / 2, h: r.height / 2 };
        }
        bar.position(
          actionBarPosition(
            // `live` is group-local (the drag delta is in model space); map it to
            // stage coords so the bar tracks the rotated selection on-drag too.
            boundsToStage(boundsOf(live)),
            barHalfRef.current.w,
            barHalfRef.current.h,
            stage.width(),
            stage.height(),
            barTopInset,
          ),
        );
      }
    },
  });


  useImperativeHandle(
    ref,
    () => {
      const buildSelection = (alignRef: AlignRef, boxOf: BoxOf) => {
        const state = useLabelStore.getState();
        return buildAlignSelection(currentObjects(state), state.selectedIds, currentPageLabel(state), measuredBoundsMap(), alignRef, boxOf);
      };

      return {
        alignSelection: (op: AlignOp, ref: AlignRef) => {
          const sel = buildSelection(ref, barBoxDots);
          if (!sel) return;
          const deltas = sel.targets.flatMap((target) => computeAlignDeltas(target.boxes, target.frame, op));
          const updates = deltas.flatMap(sel.apply);
          if (updates.length > 0) updateObjects(updates);
        },
        // Distribute and tidy space what prints, so they keep the full box.
        // Distribute is selection-relative, so its ref is fixed.
        distributeSelection: (axis: DistributeAxis) => {
          const sel = buildSelection("selection", objectBoundsDots);
          if (!sel || sel.boxes.length < 3) return;
          const deltas = computeDistribute(sel.boxes, axis, { kind: "equalGap" });
          const updates = deltas.flatMap(sel.apply);
          if (updates.length > 0) updateObjects(updates);
        },
        // Tidy spreads the content across the safe area (else label) and centers
        // it. buildSelection already excludes structural frame/divider primitives.
        tidySelection: () => {
          const sel = buildSelection("selection", objectBoundsDots);
          if (!sel || sel.boxes.length < 2) return;
          const deltas = sel.labels.flatMap((target) => computeTidy(target.boxes, target.frame));
          const updates = deltas.flatMap(sel.apply);
          if (updates.length > 0) updateObjects(updates);
        },
        // ^FO<->^FT re-anchor: owned here so the measured-footprint read stays in
        // the layer that publishes it, like align/distribute. Pure conversion,
        // one undo step; no-op on groups and unsupported types. Barcodes need
        // their published footprint for the anchor delta, so an unmeasured one
        // (hidden/unmounted, or a failed render) refuses instead of converting
        // on fallback dims that would shift the real position.
        convertObjectPositionType: (id: string, target: "FO" | "FT") => {
          const state = useLabelStore.getState();
          const obj = findObjectById(currentObjects(state), id);
          if (!obj || isGroup(obj)) return;
          const measured = measuredBoundsMap();
          if (isBarcode(obj) && !measured.has(id)) return;
          const patch = convertPositionType(obj, target, {
            label: currentPageLabel(state),
            measured,
          });
          if (patch) updateObject(id, patch);
        },
        captureLabelDots: (dots) => {
          const group = rotationGroupRef.current;
          const paper = labelPaperRef.current;
          if (!group || !paper) return Promise.resolve(null);
          // The region is the paper itself, measured inside the capture look
          // (shadow off, rotation reset) — never from dpmm/scale, which would
          // crop a different area whenever the caller asks for another density
          // (TSPL prints at 8 dpmm while the canvas may draw the label at 6),
          // and never from an outer getClientRect, whose decoration shadow
          // would inflate the paper and shrink every printed dot.
          return captureLabelBlob(group, paper, dots);
        },
        captureLabel: () => labelCapture(rotationGroupRef.current, labelPaperRef.current),
      };
    },
    [updateObjects, updateObject],
  );

  const {
    rotateEnabled,
    resizeEnabled,
    enabledAnchors,
    centeredScaling,
    centeredResizeArmed,
    onTransformStart,
    onTransform,
    boundBoxFunc,
    onTransformEnd,
  } = useKonvaTransformer({
    transformerRef,
    stageRef,
    selectedIds: attachableIds,
    // Cascade-aware leaves so a child of a locked group reads as locked and the
    // transformer detaches (raw leaves would show dead resize handles).
    objects: renderedLeaves,
    scale,
    dpmm: effDpmm,
    objectsOffsetX,
    labelOffsetY,
    snap,
    updateObject,
    updateObjects,
    multiResizeBboxDots,
    labelRect: transformerSnapLabelRect,
    snapLines: guideSnapLines,
    objectSnapEnabled: smartSnapActive,
    snapBypassRef,
    setGuides,
    viewRotation,
    editorFrozen,
  });

  // After useKonvaTransformer: reuses its centeredResizeArmed so the Alt-handle
  // bypass matches the reflow arming's resolved leaf selection exactly.
  useAltClickCycle({ containerRef, stageRef, selectObject, resizeArmed: centeredResizeArmed });

  // Step-rotation only (text/barcodes); box/ellipse/line/image use Transformer.
  const singleSelected = selectedIds.length === 1
    ? objects.find((o) => o.id === selectedIds[0]) ?? null
    : null;
  // Gate the image rotate button on isImageRotatable, not on a rotation prop:
  // pre-feature saves omit it, and objectRotation defaults a rotatable image to
  // 'N' so the button still shows. Shapes are gated on the type for the same
  // reason: a design saved before shape rotation existed has no `rotation`.
  const stepRotation = !singleSelected
    ? null
    : singleSelected.type === "image"
      ? (isImageRotatable(singleSelected.props as ImageProps) ? objectRotation(singleSelected.props) : null)
      : singleSelected.type === "shape"
        ? objectRotation(singleSelected.props)
        : getStepRotation(singleSelected);
  // Shape primitives get the single-rotate button too, not only via a group.
  const singleShapeRotatable =
    !!singleSelected && !isGroup(singleSelected) && SHAPE_PRIMITIVE_TYPES.has(singleSelected.type);
  const allSelectedLocked = isSelectionLocked(objects, selectedIds);

  // Selected leaves whose effective (cascaded) lock is on; each gets an amber
  // outline since the transformer skips locked nodes.
  const lockedLeafIds = useMemo(() => {
    const locked = new Set(
      renderedLeaves.flatMap((l) => (l.locked || l.positionLocked ? [l.id] : [])),
    );
    return attachableIds.filter((id) => locked.has(id));
  }, [renderedLeaves, attachableIds]);

  useSelectionActionBar({
    stageRef,
    attachableIds,
    lockedLeafIds,
    editorFrozen,
    dragActiveRef,
    actionBarRef,
    lockedFrameRef,
    getBarBounds: () => selectionBoundsStage(),
    topInset: barTopInset,
  });
  useSelectionGuides({
    linesRef: selectionGuideLinesRef,
    guidesRef: selectionGuidesRef,
    dragActiveRef,
    getBounds: () => selectionBoundsStage(frameOnBars ? barBoxDots : undefined),
  });

  const handleRotateStep = () => {
    if (!singleSelected || singleSelected.locked) return;
    if (stepRotation) {
      // Types with a rotation prop (text/barcode/symbol): step it in place.
      updateObject(singleSelected.id, {
        props: { rotation: nextZplRotation(stepRotation) },
      });
      return;
    }
    // Shapes without a rotation prop (box/ellipse/line): quarter-turn about the
    // object's own centre via the shared geometry (w/h swap or angle step).
    const changes = rotateSelectionChanges(objects, [singleSelected.id], frameCtx, 1);
    if (changes.size > 0) updateObjects([...changes].map(([id, c]) => ({ id, changes: c })));
  };

  // Group / multi-select rotate: one clockwise quarter turn about the union
  // centre, applied as a single batch so undo treats it as one step.
  const canRotateGroup =
    !allSelectedLocked &&
    (selectedIds.length > 1 || (!!singleSelected && isGroup(singleSelected)));
  const handleRotateGroup = () => {
    if (!canRotateGroup) return;
    const changes = rotateSelectionChanges(objects, selectedIds, frameCtx, 1);
    if (changes.size === 0) return;
    updateObjects([...changes].map(([id, c]) => ({ id, changes: c })));
    // Frame recomputes via subscribeMeasuredBounds once children republish.
  };

  // Group when 2+ top-level objects are selectable; ungroup when the selection
  // holds at least one top-level group. Both can be true at once (a group plus
  // a loose object), so both buttons can show.
  const canGroup = selectedIds.length > 1 && canGroupSelection(objects, selectedIds);
  const canUngroup = canUngroupSelection(objects, selectedIds);

  // Contextual action bar. Rotate is a 90-degree step (ZPL only stores N/R/I/B,
  // so a button beats the free-rotation drag handle other tools use). Icons rest
  // neutral and accent on hover; delete is set apart (divider) and destructive
  // (red). The bar itself is gated on !editorFrozen at the render site.
  const actionButtons: {
    key: string;
    iconPath: string;
    tone: ButtonTone;
    onClick: () => void;
    disabled?: boolean;
  }[] = [];
  // Line | Box mode toggle: same ^GB primitive, different handles. The icon
  // shows the target mode; a diagonal line can't become a box losslessly, so
  // that direction is disabled (still shown, greyed, to hint the affordance).
  if (singleSelected && isShapeToggleable(singleSelected) && !singleSelected.locked) {
    const toBox = oppositeShapeMode(singleSelected) === "box";
    actionButtons.push({
      key: "shape-mode",
      iconPath: toBox ? BOX_ICON : LINE_ICON,
      tone: "neutral",
      disabled: !canToggleShapeMode(singleSelected),
      onClick: () => convertObjectType(singleSelected.id, toggleShapeMode),
    });
  }
  if (singleSelected && (stepRotation || singleShapeRotatable) && !singleSelected.locked) {
    actionButtons.push({
      key: "rotate",
      iconPath: ROTATE_ICON,
      tone: "neutral",
      onClick: handleRotateStep,
    });
  }
  if (canRotateGroup) {
    actionButtons.push({
      key: "rotate-group",
      iconPath: ROTATE_ICON,
      tone: "neutral",
      onClick: handleRotateGroup,
    });
  }
  if (canGroup) {
    actionButtons.push({
      key: "group",
      iconPath: GROUP_ICON,
      tone: "neutral",
      onClick: groupSelection,
    });
  }
  if (canUngroup) {
    actionButtons.push({
      key: "ungroup",
      iconPath: UNGROUP_ICON,
      tone: "neutral",
      onClick: ungroup,
    });
  }
  // 重复标记：并排多栏时把选中的对象在每个标签上各印一份；已在重复时再点取消。
  const repeatAction = repeatToggle(objects, selectedIds, label);
  if (repeatAction) {
    actionButtons.push({
      key: "repeat",
      iconPath: REPEAT_ICON,
      tone: repeatAction.turnOn ? "neutral" : "active",
      onClick: () => toggleRepeat(selectedIds),
    });
  }
  if (canDecoupleRepeats(objects, selectedIds, label)) {
    actionButtons.push({
      key: "decouple",
      iconPath: DECOUPLE_ICON,
      tone: "neutral",
      onClick: decoupleRepeats,
    });
  }
  if (selectedIds.length > 0) {
    actionButtons.push({
      key: "lock",
      iconPath: allSelectedLocked ? UNLOCK_ICON : LOCK_ICON,
      // Amber while locked to match the locked-state frame.
      tone: allSelectedLocked ? "active" : "neutral",
      onClick: () => setSelectionLocked(!allSelectedLocked),
    });
  }
  if (hasDeletable) {
    actionButtons.push({
      key: "delete",
      iconPath: TRASH_ICON,
      tone: "destructive",
      onClick: removeSelectedObjects,
    });
  }

  const handleObjectChange = (id: string, changes: Parameters<typeof updateObject>[1]) => {
    const targetObj = findObjectById(currentObjects(useLabelStore.getState()), id);
    if (targetObj?.positionLocked && ("x" in changes || "y" in changes || "rotation" in changes)) return;
    return updateObject(id, {
      ...changes,
      ...(changes.x !== undefined && { x: snap(changes.x) }),
      ...(changes.y !== undefined && { y: snap(changes.y) }),
    });
  };

  const handleStageClick = (e: Konva.KonvaEventObject<MouseEvent>) => {
    if (editorFrozen) return;
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (mobile && blankPanRef.current?.moved) return;
    if (consumeDidPan()) return;
    if (consumeDidLasso()) return;
    if (guideGestures.consumeDidDrag()) return;
    if (isBare(e.target)) selectObjects([]);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (editorFrozen) return;
    onPanMouseMove(e);
    onLassoMouseMove(e);
  };
  const handleMouseUp = () => {
    if (editorFrozen) return;
    onPanMouseUp();
    onLassoMouseUp();
  };
  const handleMouseDown = (e: React.MouseEvent) => {
    if (editorFrozen) return;
    onPanMouseDown(e);
  };

  const pointerToLabelDots = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return null;
    // Inverse-rotate around label center to map screen -> un-rotated frame.
    const [rx, ry] = inverseRotateDelta(
      clientX - rect.left - labelCenterX,
      clientY - rect.top - labelCenterY,
      viewRotation,
    );
    const px = labelCenterX + rx;
    const py = labelCenterY + ry;
    return {
      x: snap(pxToDots(px - objectsOffsetX, scale, effDpmm)),
      y: snap(pxToDots(py - labelOffsetY, scale, effDpmm)),
    };
  };


  const [renameTargetId, setRenameTargetId] = useState<string | null>(null);

  const openContextMenuAt = (target: Konva.Node, clientX: number, clientY: number) => {
    // No menu while the editor is frozen; every action would be disabled anyway and
    // we must not mutate the selection behind it.
    if (editorFrozen) return;
    const stage = stageRef.current;
    if (!stage) return;
    // Find the object under the click by walking up to the first node whose id
    // is a known object; the white label Rect / stage count as empty.
    let targetId: string | null = null;
    let hitLeafId: string | null = null;
    let node: Konva.Node | null = target;
    while (node && node !== stage) {
      const id = node.id?.();
      // 跨排副本的 id 带 ~labelN 尾巴，先折回它复制的那张对象，右键才有对象菜单。
      const designId = id ? designIdOf(id) : null;
      if (designId && findObjectById(objects, designId)) {
        hitLeafId = designId;
        // Resolve a grouped child to its outermost group, like the drag handler.
        targetId = selectionTargetId(objects, designId);
        break;
      }
      node = node.getParent();
    }
    const click = pointerToLabelDots(clientX, clientY) ?? { x: 0, y: 0 };
    // 右键落在表格的空格里会命中白纸而不是表格线，这里按表格外框兜一层：
    // 点在表格范围内就当成右键那张表格，表格菜单（合并/拆分）才出得来。
    if (!targetId) {
      for (const leaf of getAllLeaves(objects)) {
        if (leaf.type !== "table") continue;
        const size = tableSize(leaf.props);
        if (
          click.x >= leaf.x &&
          click.x <= leaf.x + size.width &&
          click.y >= leaf.y &&
          click.y <= leaf.y + size.height
        ) {
          targetId = leaf.id;
          break;
        }
      }
    }
    const onObject = targetId !== null;
    // Right-clicking an unselected object selects just it; an already-selected
    // one keeps the (possibly multi) selection.
    if (onObject && targetId && !selectedIds.includes(targetId)) selectObject(targetId);
    const sel =
      targetId && !selectedIds.includes(targetId) ? [targetId] : selectedIds;
    // Symbology switch acts on the barcode under the cursor: the leaf that was
    // actually hit (selection may have promoted to its group), else a single
    // selected object (e.g. drilled in via the layers panel).
    const singleForSwitch =
      (hitLeafId ? findObjectById(objects, hitLeafId) : null) ??
      (sel.length === 1 ? findObjectById(objects, sel[0] ?? "") : null);
    const switchTypeLocked =
      !!singleForSwitch &&
      (!!singleForSwitch.locked || hasLockedAncestor(objects, singleForSwitch.id));
    // 右键点进表格：按落点在表内的相对坐标定位单元格，只对单个表格给合并/拆分。
    const hitLeaf = onObject && targetId ? findObjectById(objects, targetId) : null;
    const tableUnder = hitLeaf && hitLeaf.type === "table" ? hitLeaf : null;
    const tableCell = tableUnder ? cellAt(tableUnder.props, click.x - tableUnder.x, click.y - tableUnder.y) : null;
    const tableMenu =
      tableUnder && tableCell
        ? (() => {
            const props = tableUnder.props;
            const id = tableUnder.id;
            const cell = tableCell;
            const merged = mergeAt(props, cell.r, cell.c) !== null;
            const rightFree = cell.c + 1 < props.cols && !mergeAt(props, cell.r, cell.c + 1);
            const downFree = cell.r + 1 < props.rows && !mergeAt(props, cell.r + 1, cell.c);
            return {
              row: cell.r + 1,
              col: cell.c + 1,
              canMergeRight: !merged && rightFree,
              canMergeDown: !merged && downFree,
              canSplit: merged,
              labels: {
                mergeRight: objectEditorStrings(useLabelStore.getState().locale).mergeRightCell,
                mergeDown: objectEditorStrings(useLabelStore.getState().locale).mergeDownCell,
                split: objectEditorStrings(useLabelStore.getState().locale).splitMergedCell,
              },
              mergeRight: () => {
                const next = mergeCells(props, cell, { r: cell.r, c: cell.c + 1 });
                if (next) commitTableProps(id, { cells: next.cells, merges: next.merges });
              },
              mergeDown: () => {
                const next = mergeCells(props, cell, { r: cell.r + 1, c: cell.c });
                if (next) commitTableProps(id, { cells: next.cells, merges: next.merges });
              },
              split: () => {
                const next = splitCell(props, cell.r, cell.c);
                if (next) commitTableProps(id, { cells: next.cells, merges: next.merges });
              },
            };
          })()
        : undefined;
    const captureLabel = () => labelCapture(rotationGroupRef.current, labelPaperRef.current);
    // The region comes from the model, not the nodes: groups have no node, a sample barcode's
    // node is chrome, and a line's node is its hit stroke. Frame px are stage px once the view rotation is 0.
    const captureSelection = () => {
      const group = rotationGroupRef.current;
      const frame = frameRef.current;
      const now = getCurrentObjects();
      const ids = expandSelection(now, sel).filter((id) => frame.visibleLeafById.has(id));
      return group
        ? captureRegionBlob(group, labelPaperRef.current, (measured) => frame.toFramePx(selectionUnionDots(now, ids, { ...frame.frameCtx, measured })), frame.dotRatio)
        : Promise.resolve(null);
    };
    const copyImage = (pending: Promise<Blob | null>) => {
      // Unsupported or failed clipboard writes stay a silent no-op.
      const blob = pending.then((b) => {
        if (!b) throw new Error("capture-failed");
        return b;
      });
      void copyPngToClipboard(blob).catch(() => undefined);
    };
    const dispatch = {
      copy: copySelectedObjects,
      cut: () => {
        copySelectedObjects();
        removeSelectedObjects();
      },
      duplicate: duplicateSelectedObjects,
      remove: removeSelectedObjects,
      pasteHere: () => pasteObjectsAt(click.x, click.y),
      reorder: reorderSelection,
      group: groupSelection,
      ungroup,
      toggleRepeat: () => toggleRepeat(sel),
      decouple: decoupleRepeats,
      toggleLock: () => setSelectionLocked(!isSelectionLocked(objects, sel)),
      addHere: (type: string, propsOverride?: object) => addObject(type, click, propsOverride),
      copyZplSelected: () => {
        void copyText(finishZplExport(zplForSelection(label, objects, sel, variables)));
      },
      copyZplLabel: () => {
        void copyText(finishZplExport(generateMultiPageZPL(designLabel, pages, variables)));
      },
      copyImageSelected: () => copyImage(captureSelection()),
      exportImageSelected: () => void saveLabelImage(captureSelection(), `${(sel.length === 1 ? findObjectById(objects, sel[0] ?? "")?.type : undefined) ?? "selection"}.png`),
      copyImageLabel: () => copyImage(captureLabel()),
      exportImageLabel: () => void saveLabelImage(captureLabel(), "label.png"),
      selectAll: () => selectObjects(objects.map((o) => o.id)),
      switchType: (type: string) => {
        if (singleForSwitch) {
          convertObjectType(singleForSwitch.id, convertSymbologyMapper(type as LeafType));
        }
      },
      align: (op: AlignOp, alignRef: AlignRef) => {
        const aSel = buildAlignSelection(objects, sel, label, measuredBoundsMap(), alignRef, barBoxDots);
        if (!aSel) return;
        const deltas = aSel.targets.flatMap((target) => computeAlignDeltas(target.boxes, target.frame, op));
        const updates = deltas.flatMap(aSel.apply);
        if (updates.length > 0) updateObjects(updates);
      },
      distribute: (axis: DistributeAxis) => {
        const aSel = buildAlignSelection(objects, sel, label, measuredBoundsMap(), "selection", objectBoundsDots);
        if (!aSel || aSel.boxes.length < 3) return;
        const deltas = computeDistribute(aSel.boxes, axis, { kind: "equalGap" });
        const updates = deltas.flatMap(aSel.apply);
        if (updates.length > 0) updateObjects(updates);
      },
      tidy: () => {
        const aSel = buildAlignSelection(objects, sel, label, measuredBoundsMap(), "selection", objectBoundsDots);
        if (!aSel || aSel.boxes.length < 2) return;
        const deltas = aSel.labels.flatMap((target) => computeTidy(target.boxes, target.frame));
        const updates = deltas.flatMap(aSel.apply);
        if (updates.length > 0) updateObjects(updates);
      },
      rotate: (steps: number) => {
        const changes = rotateSelectionChanges(objects, sel, frameCtx, steps);
        if (changes.size > 0) updateObjects([...changes].map(([id, c]) => ({ id, changes: c })));
      },
      rename: () => {
        const id = sel[0];
        if (id) setRenameTargetId(id);
      },
      copyFormat,
      pasteFormat,
      clearFormat: clearPickedStyle,
      pasteInPlace: pasteObjectsInPlace,
    };
    const switchTargets = singleForSwitch ? symbologyTargets(singleForSwitch) : [];
    // The menu offers only real moves; the current type stays in the panel select.
    const switchTypeGroups = symbologyGroupsFor(
      switchTargets.filter((s) => s.type !== singleForSwitch?.type),
      t,
    ).map((g) => ({ id: g.key as string, label: g.label, types: g.types }));
    // Add-here mirrors the palette: the curated quick list first, then the
    // registry groups in palette order, presets included. Empty groups drop out.
    const menuLocale = useLabelStore.getState().loadedLocale;
    const toAddable = (e: AddableEntry) => ({ id: e.id, type: e.type, label: e.label, propsOverride: e.propsOverride });
    const quickTypes = paletteRows
      .map((r) => resolveAddable(r.entryId, t, menuLocale))
      .filter((e): e is AddableEntry => e !== null)
      .map(toAddable);
    const addableGroups = [
      ...(quickTypes.length ? [{ id: "favorites", label: t.palette.favorites, types: quickTypes }] : []),
      ...addableGroupsFor(t, menuLocale).map((g) => ({ id: g.key, label: g.label, types: g.entries.map(toAddable) })),
    ].filter((g) => g.types.length > 0);
    const cm = canvasMenuStrings(menuLocale);
    const menuLabels = {
      align: cm.align,
      alignToLabel: t.properties.alignSectionLabel,
      distribute: t.properties.distributeSection,
      rotate: cm.rotate,
      rename: cm.rename,
      copyFormat: cm.copyFormat,
      pasteFormat: cm.pasteFormat,
      clearFormat: cm.clearFormat,
      pasteInPlace: cm.pasteInPlace,
      tidy: t.properties.tidyUp,
      alignOps: {
        left: t.properties.alignLeft,
        hcenter: t.properties.alignHCenter,
        right: t.properties.alignRight,
        top: t.properties.alignTop,
        vmiddle: t.properties.alignVMiddle,
        bottom: t.properties.alignBottom,
      },
      distributeH: t.properties.distributeH,
      distributeV: t.properties.distributeV,
      rotateCw: cm.rotateCw,
      rotateCcw: cm.rotateCcw,
      rotate180: cm.rotate180,
    };
    const sections = buildContextMenu({
      onObject,
      hasSelection: sel.length > 0,
      canGroup: sel.length > 1 && canGroupSelection(objects, sel),
      canUngroup: canUngroupSelection(objects, sel),
      canDelete: canDeleteSelection(objects, sel),
      locked: isSelectionLocked(objects, sel),
      hasClipboard: clipboard.length > 0,
      hasObjects: objects.length > 0,
      editorFrozen,
      selectionCount: sel.length,
      canRotate: !isSelectionLocked(objects, sel) && rotateSelectionChanges(objects, sel, frameCtx, 1).size > 0,
      canRename: sel.length === 1,
      // One non-group leaf can be picked; a picked format can be applied when
      // the selection holds at least one unlocked leaf of the same family.
      canCopyFormat: !!singleForSwitch && !isGroup(singleForSwitch),
      canPasteFormat:
        pickedStyle !== null &&
        sel.some((id) => {
          const o = findObjectById(objects, id);
          return !!o && !isGroup(o) && !o.locked;
        }),
      hasPickedFormat: pickedStyle !== null,
      menuLabels,
      addableGroups,
      switchTypeGroups,
      switchTypeLocked,
      repeatTurnsOn: repeatToggle(objects, sel, label)?.turnOn ?? null,
      canDecouple: canDecoupleRepeats(objects, sel, label),
      table: tableMenu,
      dispatch,
    });
    ctxMenu.openAtPointer({ clientX, clientY }, sections);
  };

  const openContextMenu = (e: Konva.KonvaEventObject<PointerEvent>) => {
    e.evt.preventDefault();
    openContextMenuAt(e.target, e.evt.clientX, e.evt.clientY);
  };

  // ── 手机触屏手势 ────────────────────────────────────────────────────────────
  const cancelLongPress = () => {
    if (longPressRef.current) {
      window.clearTimeout(longPressRef.current.timer);
      longPressRef.current = null;
    }
  };

  const hasObjectUnder = (target: Konva.Node) => {
    const stage = stageRef.current;
    let node: Konva.Node | null = target;
    while (node && node !== stage) {
      const id = node.id?.();
      const designId = id ? designIdOf(id) : null;
      if (designId && findObjectById(objects, designId)) return true;
      node = node.getParent();
    }
    return false;
  };

  const handleStageTouchStart = (e: Konva.KonvaEventObject<TouchEvent>) => {
    if (!mobile || editorFrozen) return;
    cancelLongPress();
    blankPanRef.current = null;
    if (e.evt.touches.length !== 1) return;
    const touch = e.evt.touches[0];
    if (!touch) return;
    if (isBare(e.target)) {
      blankPanRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        panX: panOffset.x,
        panY: panOffset.y,
        moved: false,
      };
      return;
    }
    if (!hasObjectUnder(e.target)) return;
    const target = e.target;
    longPressRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      timer: window.setTimeout(() => {
        longPressRef.current = null;
        suppressClickRef.current = true;
        openContextMenuAt(target, touch.clientX, touch.clientY);
        if (typeof window.navigator.vibrate === 'function') window.navigator.vibrate(10);
      }, 520),
    };
  };

  const handleStageTouchMove = (e: Konva.KonvaEventObject<TouchEvent>) => {
    if (!mobile || editorFrozen) return;
    const touch = e.evt.touches[0];
    if (!touch || e.evt.touches.length !== 1) {
      cancelLongPress();
      if (e.evt.touches.length !== 1) blankPanRef.current = null;
      return;
    }
    const lp = longPressRef.current;
    if (lp && Math.hypot(touch.clientX - lp.x, touch.clientY - lp.y) > 10) cancelLongPress();
    const bp = blankPanRef.current;
    if (!bp) return;
    const dx = touch.clientX - bp.x;
    const dy = touch.clientY - bp.y;
    if (!bp.moved && Math.hypot(dx, dy) > 3) bp.moved = true;
    if (bp.moved) {
      e.evt.preventDefault();
      setPanOffset({ x: bp.panX + dx, y: bp.panY + dy });
    }
  };

  const handleStageTouchEnd = (e: Konva.KonvaEventObject<TouchEvent>) => {
    if (!mobile) return;
    cancelLongPress();
    if (e.evt.touches.length > 0) return;
    const bp = blankPanRef.current;
    blankPanRef.current = null;
    if (!bp) return;
    if (bp.moved) {
      suppressClickRef.current = true;
      lastTapRef.current = null;
      return;
    }
    const touch = e.evt.changedTouches[0];
    if (!touch) return;
    const now = Date.now();
    const last = lastTapRef.current;
    if (last && now - last.t < 320 && Math.hypot(touch.clientX - last.x, touch.clientY - last.y) < 28) {
      lastTapRef.current = null;
      suppressClickRef.current = true;
      zoomFit();
    } else {
      lastTapRef.current = { t: now, x: touch.clientX, y: touch.clientY };
    }
  };

  const ghostLiveRef = useRef(false);
  useDndMonitor(
    paletteGhostHandlers({
      live: ghostLiveRef,
      locked: editorFrozen,
      pointerPos: () => pointerToLabelDots(lastPointerRef.current.x, lastPointerRef.current.y),
      setGhost,
      addObject: (type, position, propsOverride) => {
        const id = addObject(type, position, propsOverride);
        // Only a text is typed on the spot, so a barcode drop leaves the open tab alone.
        if (!id || type !== "text" || !openEditor(id)) return;
        // dnd-kit clears the document selection for 50 ms after a drop, which would take the field's selection.
        const keepFieldSelection = (event: Event) => {
          if (isEditableTarget(document.activeElement as HTMLElement | null)) event.stopPropagation();
        };
        window.addEventListener("selectionchange", keepFieldSelection, true);
        window.setTimeout(() => window.removeEventListener("selectionchange", keepFieldSelection, true), 50);
      },
      viewRotation: () => viewRotation,
      label: () => label,
      measured: () => getMeasuredSnapshot(),
    }),
  );

  const { setNodeRef: setDropRef } = useDroppable({ id: CANVAS_DROPPABLE_ID });

  const mergedRef = useCallback(
    (el: HTMLDivElement | null) => {
      (containerRef as React.MutableRefObject<HTMLDivElement | null>).current = el;
      setDropRef(el);
    },
    [setDropRef],
  );

  return (
    <div
      ref={mergedRef}
      role="region"
      aria-label={t.label.heading}
      tabIndex={0}
      // The stage paints over the container, so the focus ring sits on an overlay.
      className="w-full h-full relative outline-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:z-10 focus-visible:after:pointer-events-none focus-visible:after:ring-1 focus-visible:after:ring-inset focus-visible:after:ring-accent"
      style={{
        background: colors.canvasBg,
        backgroundImage: `radial-gradient(circle, ${colors.canvasDot} 1px, transparent 1px)`,
        backgroundSize: "24px 24px",
        // Locus-of-attention feedback for the frozen editor.
        cursor: editorFrozen ? 'not-allowed' : pickingRfidPosition ? 'crosshair' : (cursor ?? guideGestures.cursor),
      }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {/* Loading is DOM (Konva can't render before decode); error is in-canvas. */}
      {previewMode.status === 'loading' && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/40 pointer-events-none">
          <span className="font-mono text-[10px] text-muted animate-pulse">
            {t.output.loading}
          </span>
        </div>
      )}
      {previewMode.status === 'error' && (
        <div className="absolute inset-x-0 top-3 z-20 flex justify-center px-3 pointer-events-none">
          <div className="bg-surface border border-amber-500/60 rounded px-3 py-1.5 max-w-md flex items-center gap-3 pointer-events-auto">
            <span className="font-mono text-[10px] text-amber-400 leading-relaxed flex-1">
              {previewMode.error}
            </span>
            <button
              onClick={exitPreviewMode}
              className="font-mono text-[10px] text-muted hover:text-text transition-colors shrink-0"
            >
              {t.app.close}
            </button>
          </div>
        </div>
      )}

      {pickingRfidPosition && (
        <div className="absolute inset-x-0 top-3 z-20 flex justify-center px-3 pointer-events-none">
          <div className="bg-surface border border-border rounded px-3 py-1.5 flex items-center gap-3 pointer-events-auto">
            <span className="font-mono text-[10px] text-muted leading-relaxed">
              {t.printerSettings.rfid.pickHint}
            </span>
            <button
              onClick={endRfidPositionPick}
              className="font-mono text-[10px] text-text hover:text-accent transition-colors shrink-0"
            >
              {t.printerSettings.rfid.pickDone}
            </button>
          </div>
        </div>
      )}

      <div className="absolute top-3 right-3 z-10 flex flex-col items-end gap-1">
        {label.printOrientation === "I" && (
          <div className="bg-surface border border-border rounded px-2 py-0.5 text-[10px] font-mono text-muted">
            {t.label.printOrientationIndicator}
          </div>
        )}
        {/* Remount on the empty<->active transition so the popover's open state
            resets and can't auto-reopen after findings briefly drain (e.g. a
            keyboard nudge fixes then re-breaks an object). */}
        <PreflightOverlay
          key={preflightFindings.length > 0 ? "active" : "empty"}
          findings={preflightFindings}
          objects={preflightLeaves}
          onSelect={(id) => selectObject(selectionTargetId(objects, id))}
        />
      </div>

      {/* Bottom-left: the navigator. It mirrors the stage's own pan/zoom, so
          the outlined box is always where the view actually is. It only shows
          once the content overflows: while everything fits there is nothing to
          navigate, and the panel would just cover the canvas corner where
          objects get dragged and guides get picked. */}
      {!mobile && (
      <div className="absolute bottom-3 left-3 z-10 flex flex-col items-start gap-1">
        {showMinimap && minimapNeeded ? (
          <Minimap
            content={{
              w: fitWidthMm * SCREEN_PX_PER_MM * zoom,
              h: (axisSwapped ? effectiveWidthMm : label.heightMm) * SCREEN_PX_PER_MM * zoom,
            }}
            container={{ w: containerSize.width, h: containerSize.height }}
            pan={panOffset}
            onPanChange={setPanOffset}
          />
        ) : null}
        <button
          type="button"
          onClick={() => setCanvasSettings({ showMinimap: !showMinimap })}
          aria-pressed={showMinimap}
          title={showMinimap ? minimap.hide : minimap.show}
          className="pointer-events-auto rounded border border-border bg-surface/95 px-1.5 py-0.5 text-[9px] text-muted shadow-sm backdrop-blur-sm transition-colors hover:text-text"
        >
          {showMinimap ? "▣" : minimap.show}
        </button>
      </div>
      )}

      {/* Bottom-right controls: view options + zoom */}
      {!mobile && (
      <div className="apple-float absolute bottom-3 right-3 z-10 max-w-[calc(100%-1.5rem)] flex flex-wrap items-center justify-end gap-1 px-1.5 py-1">
        <div className="max-w-full flex flex-wrap items-center justify-end gap-1">
          <Tooltip content={`${t.app.toggleGrid} (G)`} className="max-w-full">
            <button
              onClick={onGridToggle}
              aria-pressed={showGrid}
              className={viewToggleClass(showGrid)}
            >
              {t.app.toggleGrid}
            </button>
          </Tooltip>
          <Tooltip content={`${t.app.toggleSnap} (S)`} className="max-w-full">
            <button
              onClick={onSnapToggle}
              aria-pressed={snapEnabled}
              className={viewToggleClass(snapEnabled)}
            >
              {t.app.toggleSnap}
            </button>
          </Tooltip>
          <div className="w-22">
            <Select<number>
              value={snapSizeMm}
              onChange={(value) => onSnapSizeChange(value)}
              disabled={!snapEnabled}
              groups={[
                {
                  options: SNAP_OPTIONS[unit].map((o) => ({ value: o.mm, label: o.label })),
                },
              ]}
            />
          </div>
          <Tooltip content={t.printerSettings.app.selectionGuidesHint} className="max-w-full">
            <button
              onClick={onSelectionGuidesToggle}
              aria-pressed={selectionGuidesEnabled}
              className={viewToggleClass(selectionGuidesEnabled)}
            >
              {t.app.toggleGuides}
            </button>
          </Tooltip>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-1">
          <button
            onClick={zoomOut}
            className="w-6 h-6 flex items-center justify-center text-muted hover:text-text font-mono text-sm transition-colors"
          >
            −
          </button>
          <button
            onClick={zoomFit}
            className="font-mono text-[10px] text-muted hover:text-accent w-10 text-center transition-colors"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            onClick={zoomIn}
            className="w-6 h-6 flex items-center justify-center text-muted hover:text-text font-mono text-sm transition-colors"
          >
            +
          </button>
          <div className="w-px h-3.5 bg-border mx-0.5" />
          <Tooltip content={`${t.app.rotateView} (R)`}>
            {/* Degree readout lives inside the button so the whole chip is one
                click target, not just the arrow with a separate label beside it. */}
            <button
              onClick={rotateView}
              aria-label={t.app.rotateView}
              className={`h-6 px-1.5 flex items-center justify-center gap-1 text-sm transition-colors ${viewRotation !== 0 ? "text-accent" : "text-muted hover:text-text"}`}
            >
              <span>↻</span>
              {viewRotation !== 0 && (
                <span className="font-mono text-[10px]">{viewRotation}°</span>
              )}
            </button>
          </Tooltip>
        </div>
      </div>
      )}

      {mobile && (
        <>
          <div className="m-canvas-zoom" role="group" aria-label={t.printView.fitWindow}>
            <button type="button" onClick={zoomOut} aria-label={t.printView.zoomOut}>−</button>
            <button type="button" onClick={zoomFit} className="m-canvas-zoom-pct" aria-label={t.printView.fitWindow}>
              {Math.round(zoom * 100)}%
            </button>
            <button type="button" onClick={zoomIn} aria-label={t.printView.zoomIn}>+</button>
            <button type="button" onClick={zoomFit} className="m-canvas-zoom-fit" aria-label={t.printView.fitWindow}>
              {useLabelStore.getState().locale.startsWith('zh') ? '适应' : t.printView.fitWindow.split(' ')[0]}
            </button>
            <button
              type="button"
              onClick={rotateView}
              aria-label={t.app.rotateView}
              data-active={viewRotation !== 0}
              className="m-canvas-zoom-rotate"
            >
              ↻{viewRotation !== 0 ? `${viewRotation}°` : ''}
            </button>
          </div>
          <div className="m-canvas-tools" role="toolbar" aria-label={t.palette.heading}>
            <button type="button" aria-pressed={showGrid} data-active={showGrid} onClick={onGridToggle}>
              {t.app.toggleGrid}
            </button>
            <button type="button" aria-pressed={snapEnabled} data-active={snapEnabled} onClick={onSnapToggle}>
              {t.app.toggleSnap}
            </button>
            <button type="button" aria-pressed={selectionGuidesEnabled} data-active={selectionGuidesEnabled} onClick={onSelectionGuidesToggle}>
              {t.app.toggleGuides}
            </button>
            <button type="button" aria-pressed={mobileRulersVisible} data-active={mobileRulersVisible} onClick={() => setMobileRulersVisible((v) => !v)}>
              {useLabelStore.getState().locale.startsWith('zh') ? '标尺' : 'Ruler'}
            </button>
          </div>
        </>
      )}

      {containerSize.width > 0 && (
        <Stage
          ref={stageRef}
          width={containerSize.width}
          height={containerSize.height}
          onClick={handleStageClick}
          onContextMenu={openContextMenu}
          onTouchStart={mobile ? handleStageTouchStart : undefined}
          onTouchMove={mobile ? handleStageTouchMove : undefined}
          onTouchEnd={mobile ? handleStageTouchEnd : undefined}
          onTouchCancel={mobile ? handleStageTouchEnd : undefined}
          onMouseDown={(e) => {
            if (guideGestures.onStageMouseDown(e)) return;
            onStageMouseDown(e);
          }}
          onMouseMove={guideGestures.onStageMouseMove}
          onMouseLeave={guideGestures.onStageMouseLeave}
          onDblClick={guideGestures.onStageDblClick}
          onDragStart={(e) => {
            cancelLasso();
            if (isPanningRef.current) {
              e.target.stopDrag();
              return;
            }
            // Dragging a non-selected object selects it first, so the chrome
            // (group frame, action bar) tracks what actually moves instead of
            // sticking to the prior selection.
            const id = e.target.id();
            const objs = getCurrentObjects();
            if (id && findObjectById(objs, id)) {
              const target = selectionTargetId(objs, id);
              if (!useLabelStore.getState().selectedIds.includes(target)) selectObject(target);
            }
            dragController.onDragStart(e);
            // A drag is one step of its own: close any typing run still open so
            // a nudge just before it does not ride along in the same undo.
            breakHistoryRun();
            // onDelta drives/measures the bar (its beforeDraw lags); reset its
            // size so onDelta re-measures fresh for this selection.
            dragActiveRef.current = !!id && !!findObjectById(getCurrentObjects(), id);
            barHalfRef.current = { w: 0, h: 0 };
            setIsDragging(true);
          }}
          onDragEnd={() => {
            dragActiveRef.current = false;
            setIsDragging(false);
          }}
        >
          {/* Object layer */}
          <Layer>
            {/* Pivot at labelCenter; node.x()/y() stays group-local during drags. */}
            <Group
              ref={rotationGroupRef}
              x={labelCenterX}
              y={labelCenterY}
              rotation={viewRotation}
              offsetX={labelCenterX}
              offsetY={labelCenterY}
            >
              <Rect
                ref={labelPaperRef}
                x={physicalLabelX}
                y={labelOffsetY}
                width={physicalWidthPx}
                height={labelHeightPx}
                fill="white"
                // Two freeze reasons, two glows: preview amber, source edit the panel's cyan.
                shadowColor={
                  editorFrozen
                    ? previewCoversCanvas
                      ? 'rgba(251, 191, 36, 0.55)'
                      : 'rgba(34, 184, 212, 0.55)'
                    : PAPER_SHADOW.shadowColor
                }
                shadowBlur={editorFrozen ? 28 : PAPER_SHADOW.shadowBlur}
                shadowOffsetY={editorFrozen ? 0 : PAPER_SHADOW.shadowOffsetY}
                // The labels of a row carry their own shadow.
                shadowOpacity={acrossPx ? 0 : 1}
              />
              {/* Full-label backdrop, drawn on the paper but never interactive. */}
              {label.backgroundColor && (
                <Rect
                  x={physicalLabelX}
                  y={labelOffsetY}
                  width={physicalWidthPx}
                  height={labelHeightPx}
                  fill={label.backgroundColor}
                  listening={false}
                />
              )}
              {/* Above the paper, so grid and objects draw over the gaps. */}
              {acrossPx && (
                <AcrossPaper
                  across={acrossPx}
                  linerX={physicalLabelX}
                  linerY={labelOffsetY}
                  width={physicalWidthPx}
                  height={labelHeightPx}
                  background={colors.canvasBg}
                />
              )}

              {/* Safe-area guide: non-interactive dashed inset, accent like the ^FB wrap-guide. */}
              {!editorFrozen &&
                safeAreasPx.map((area) => (
                  <Rect
                    key={area.x}
                    name={CAPTURE_CHROME}
                    {...area}
                    stroke={colors.accent}
                    strokeWidth={1}
                    dash={[4, 3]}
                    listening={false}
                  />
                ))}

              {/* ^RS programming position: label-config guide, drawn with
                  the safe area rather than as an object. */}
              {!editorFrozen && rfidGuideVisible && (
                <RfidPositionGuide
                  labelX={physicalLabelX}
                  labelY={labelOffsetY}
                  labelWidthPx={physicalWidthPx}
                  labelHeightPx={labelHeightPx}
                  scale={scale}
                  picking={pickingRfidPosition}
                  onPicked={endRfidPositionPick}
                  color={colors.accent}
                  mutedColor={colors.muted}
                />
              )}

              {showGrid && (
                <Group
                  name={CAPTURE_CHROME}
                  listening={false}
                  // The grid stops at the gaps, as it belongs to the labels.
                  clipFunc={
                    acrossPx
                      ? (ctx) =>
                          acrossPx.labels.forEach((l) =>
                            ctx.rect(physicalLabelX + l.x, labelOffsetY + l.y, l.width, l.height),
                          )
                      : undefined
                  }
                >
                  <Grid
                    labelOffsetX={labelOffsetX}
                    labelOffsetY={labelOffsetY}
                    labelWidthPx={labelWidthPx}
                    labelHeightPx={labelHeightPx}
                    scale={scale}
                    snapSizeMm={snapSizeMm}
                    colors={colors}
                  />
                </Group>
              )}

              {previewCoversCanvas ? (
                previewImg && (
                  <>
                    <Group
                      listening={false}
                      clipX={physicalLabelX}
                      clipY={labelOffsetY}
                      clipWidth={physicalWidthPx}
                      clipHeight={labelHeightPx}
                    >
                      <KImage
                        image={previewImg}
                        x={physicalLabelX}
                        y={labelOffsetY}
                        width={previewSize.width}
                        height={previewSize.height}
                        crop={printerLayout?.crop}
                        listening={false}
                      />
                    </Group>
                    {hatchImg &&
                      printerLayout?.hatches.map((h) => (
                        <Rect
                          key={`${h.x}:${h.y}`}
                          x={physicalLabelX + toPreviewPx(h.x)}
                          y={labelOffsetY + toPreviewPx(h.y)}
                          width={toPreviewPx(h.width)}
                          height={toPreviewPx(h.height)}
                          fillPatternImage={hatchImg}
                          fillPatternRepeat="repeat"
                          listening={false}
                        />
                      ))}
                  </>
                )
              ) : (
                viewportLeaves.map((obj) => {
                  // 跨排副本：点它选中的是它复制的那张对象。
                  const copyOf = repeatCopySource(obj.id);
                  if (copyOf !== null) {
                    return (
                      <RepeatCopy
                        key={obj.id}
                        leaf={obj}
                        scale={scale}
                        dpmm={effDpmm}
                        offsetX={objectsOffsetX}
                        offsetY={labelOffsetY}
                        movingRef={movableSelIds.includes(copyOf) ? trackMovingCopy : undefined}
                        onSelect={(add) => {
                          const source = selectionTargetId(objects, designIdOf(obj.id));
                          if (add) toggleSelectObject(source);
                          else selectObject(source);
                        }}
                      />
                    );
                  }
                  return (
                  <KonvaObject
                    key={obj.id}
                    obj={obj}
                    scale={scale}
                    dpmm={effDpmm}
                    offsetX={objectsOffsetX}
                    offsetY={labelOffsetY}
                    isSelected={attachableIds.includes(obj.id)}
                    onOpenEditor={openEditor}
                    onSelect={(add) => {
                      // Click child -> select outermost group. Locked objects
                      // are selectable so the action bar's unlock is reachable;
                      // the lock guard still blocks any move/transform.
                      const target = selectionTargetId(objects, designIdOf(obj.id));
                      if (add) toggleSelectObject(target);
                      else selectObject(target);
                    }}
                    onChange={(changes) => handleObjectChange(designIdOf(obj.id), changes)}
                    snap={snap}
                    dragHandlers={dragController.nodeDragHandlers}
                    registerMover={dragController.registerMover}
                    getOthersSnapshot={smartSnapActive ? getOthersSnapshot : undefined}
                    labelRect={transformerSnapLabelRect}
                    snapLines={guideSnapLines}
                    setGuides={setGuides}
                    snapBypassRef={snapBypassRef}
                  />
                  );
                })
              )}

              {errorHighlightIds.length > 0 ? (
                <Group listening={false}>
                  {viewportLeaves.filter((o) => errorHighlightIds.includes(o.id) || errorHighlightIds.includes(designIdOf(o.id))).map((o) => {
                    const pr = o.props as unknown as Record<string, unknown>;
                    const wDots = typeof pr["width"] === "number" ? Number(pr["width"]) : Number(pr["fontHeight"] ?? 30) * 4;
                    const hDots = typeof pr["height"] === "number" ? Number(pr["height"]) : Number(pr["fontHeight"] ?? 30);
                    return (
                      <Rect
                        key={"wb_err_" + o.id}
                        x={objectsOffsetX + dotsToPx(o.x, scale, effDpmm)}
                        y={labelOffsetY + dotsToPx(o.y, scale, effDpmm)}
                        width={Math.max(8, dotsToPx(wDots, scale, effDpmm))}
                        height={Math.max(8, dotsToPx(hDots, scale, effDpmm))}
                        stroke="#ef4444"
                        strokeWidth={2}
                        dash={[6, 4]}
                        cornerRadius={2}
                        listening={false}
                      />
                    );
                  })}
                </Group>
              ) : null}

              {/* 表格的内部分隔线抓手画在 TableObject 里（它们是同一个对象），此处不再挂浮层 */}

              {!editorFrozen && ghost && (
                <Group opacity={0.5} listening={false}>
                  <KonvaObject
                    obj={ghost}
                    scale={scale}
                    offsetX={objectsOffsetX}
                    offsetY={labelOffsetY}
                    isSelected={false}
                    onSelect={() => { /* ghost */ }}
                    onChange={() => { /* ghost */ }}
                    snap={snap}
                    dpmm={effDpmm}
                  />
                </Group>
              )}

              {/* Multi-select/group frame from model bounds (matches snap borders);
                  positioned imperatively in useLayoutEffect + the drag onDelta. */}
              {!editorFrozen && selectionFrameBase && !multiResizeBboxDots && (
                <Rect
                  ref={selectionFrameRef}
                  name={CAPTURE_CHROME}
                  stroke={allSelectedLocked ? colors.accent : colors.selection}
                  strokeWidth={1.5}
                  dash={isMultiSelection || allSelectedLocked ? [6, 4] : undefined}
                  listening={false}
                />
              )}

              {/* Multi-resize proxy; geometry synced by the transformer hook. */}
              {!editorFrozen && multiResizeBboxDots && (
                <Rect
                  ref={multiResizeProxyRef}
                  id={MULTI_RESIZE_PROXY_ID}
                  name={CAPTURE_CHROME}
                  listening={false}
                  fillEnabled={false}
                  strokeEnabled={false}
                />
              )}

              {/* Box per group member: movable parts (blue) drag; locked parts
                  (amber, the locked convention) stay put. */}
              {!editorFrozen && movableGroupRects.length > 0 && (
                <Group ref={subOutlineGroupRef} name={CAPTURE_CHROME} listening={false}>
                  {movableGroupRects.map((r, i) => (
                    <Rect
                      key={i}
                      x={r.x}
                      y={r.y}
                      width={r.width}
                      height={r.height}
                      stroke={colors.selection}
                      strokeWidth={1}
                      listening={false}
                    />
                  ))}
                </Group>
              )}
              {!editorFrozen && staticGroupRects.length > 0 && (
                <Group name={CAPTURE_CHROME} listening={false}>
                  {staticGroupRects.map((r, i) => (
                    <Rect
                      key={i}
                      x={r.x}
                      y={r.y}
                      width={r.width}
                      height={r.height}
                      stroke={colors.accent}
                      strokeWidth={1}
                      dash={[6, 4]}
                      listening={false}
                    />
                  ))}
                </Group>
              )}

              {/* Drag-snap guides: group-local, so they rotate with the view. */}
              {!editorFrozen && <GuideLines guides={dragGuides} formatGap={formatGap} />}
            </Group>

            {/* Outside the rotation Group; clientRect/Transformer respect parent transforms. */}
            {!editorFrozen && lassoRect && (
              <Rect
                x={lassoRect.x}
                y={lassoRect.y}
                width={lassoRect.w}
                height={lassoRect.h}
                fill="rgba(99,102,241,0.08)"
                stroke="#6366f1"
                strokeWidth={1}
                dash={[4, 3]}
                listening={false}
              />
            )}

            {!editorFrozen && <GuideLines guides={guides} />}

            {!editorFrozen && (
              <RulerGuideLines
                guides={stageGuides}
                draft={draftGuide}
                canvasWidth={containerSize.width}
                canvasHeight={containerSize.height}
                colors={colors}
              />
            )}

            {!editorFrozen && (
              <Transformer
                ref={transformerRef}
                borderDash={isMultiSelection && multiResizeBboxDots ? [6, 4] : undefined}
                rotateEnabled={rotateEnabled}
                resizeEnabled={resizeEnabled}
                enabledAnchors={enabledAnchors}
                centeredScaling={centeredScaling}
                onTransformStart={() => {
                  transformActiveRef.current = true;
                  onTransformStart();
                }}
                onTransform={onTransform}
                boundBoxFunc={boundBoxFunc}
                onTransformEnd={() =>
                  tryFinally(onTransformEnd, () => {
                    transformActiveRef.current = false;
                  })
                }
                borderStroke={colors.selection}
                anchorStroke={colors.selection}
                anchorFill="#ffffff"
                anchorSize={mobile ? 16 : 7}
                anchorStrokeWidth={1}
                rotateAnchorOffset={mobile ? 34 : undefined}
                // Stroke-padding drift would surface as 1-dot ZPL jumps.
                ignoreStroke
              />
            )}

            {!editorFrozen && lockedLeafIds.length > 0 && (
              <Group ref={lockedFrameRef}>
                {lockedLeafIds.map((id) => (
                  <Rect
                    key={id}
                    stroke={colors.accent}
                    strokeWidth={1.5}
                    dash={[4, 3]}
                    listening={false}
                  />
                ))}
              </Group>
            )}

            {/* Under the action bar, which covers the vertical guides on a narrow selection. */}
            {selectionGuidesEnabled && !editorFrozen && (
              <SelectionGuideLines
                ref={selectionGuideLinesRef}
                canvasWidth={containerSize.width}
                canvasHeight={containerSize.height}
                colors={colors}
              />
            )}

            {!mobile && !editorFrozen && attachableIds.length > 0 && actionButtons.length > 0 && (
              <Group ref={actionBarRef} name="action-bar">
                {(() => {
                  const n = actionButtons.length;
                  const w = (n - 1) * BUTTON_STEP_PX + 2 * BUTTON_RADIUS + 16;
                  const h = 2 * BUTTON_RADIUS + 8;
                  // Divider sits just left of the delete button to set it apart.
                  const deleteIndex = actionButtons.findIndex((b) => b.key === "delete");
                  const dividerX =
                    deleteIndex > 0
                      ? (deleteIndex - (n - 1) / 2) * BUTTON_STEP_PX - BUTTON_STEP_PX / 2
                      : null;
                  return (
                    <>
                      {/* Opaque pill (not alpha) so icons stay legible over busy
                          content; flat hairline matches the rest of the canvas
                          chrome (no shadow). Amber while the selection is locked. */}
                      <Rect
                        x={-w / 2}
                        y={-h / 2}
                        width={w}
                        height={h}
                        cornerRadius={h / 2}
                        fill={colors.surface}
                        stroke={allSelectedLocked ? colors.accent : colors.selection}
                        strokeWidth={1}
                      />
                      {dividerX !== null && (
                        <Rect
                          x={dividerX}
                          y={-h / 2 + 5}
                          width={1}
                          height={h - 10}
                          fill={colors.border}
                        />
                      )}
                    </>
                  );
                })()}
                {actionButtons.map((b, i) => (
                  <Group
                    key={b.key}
                    x={(i - (actionButtons.length - 1) / 2) * BUTTON_STEP_PX}
                  >
                    <FloatingCanvasButton
                      tone={b.tone}
                      onClick={b.onClick}
                      iconPath={b.iconPath}
                      disabled={b.disabled}
                    />
                  </Group>
                ))}
              </Group>
            )}
          </Layer>

          {/* Ruler tracks visual edges; labels reverse when axis flips. */}
          {rulerVisible && (
            <Layer>
              <Ruler {...rulerProps} />
              <RulerStrips canvasWidth={containerSize.width} canvasHeight={containerSize.height} />
              {!editorFrozen && (
                <RulerGuideMarks
                  guides={stageGuides}
                  badge={guideBadge}
                  colors={colors}
                />
              )}
              {selectionGuidesEnabled && !editorFrozen && (
                <SelectionGuides ref={selectionGuidesRef} linesRef={selectionGuideLinesRef} {...rulerProps} dpmm={effDpmm} />
              )}
            </Layer>
          )}
        </Stage>
      )}
      {inlineEditLeaf && inlineEditRect && (
        <InlineTextEditor
          key={inlineEditLeaf.id}
          obj={inlineEditLeaf as LeafObject & { type: "text"; props: TextProps }}
          rect={inlineEditRect}
          scale={scale}
          dpmm={effDpmm}
          viewRotation={viewRotation}
          viewCenter={{ x: labelCenterX, y: labelCenterY }}
          onCommit={(content) => commitInlineEdit(inlineEditLeaf.id, content)}
          onCancel={() => setInlineEditId(null)}
        />
      )}
      {editedLine && (
        <RulerGuideInput
          at={editedLine}
          value={guideReading(editedLine)}
          unit={unitLabel(unit)}
          label={t.app.guidePosition}
          onEnd={(value) => guideGestures.endEdit(value === null ? null : guideLineAtReading(editedLine, unitToMm(value, unit), rulerProps))}
        />
      )}
      {ctxMenu.menu && (
        <CanvasContextMenu
          sections={ctxMenu.menu.data}
          x={ctxMenu.menu.x}
          y={ctxMenu.menu.y}
          labels={t.contextMenu as unknown as Record<string, string>}
          onClose={ctxMenu.close}
        />
      )}
      {renameTargetId && (() => {
        const target = findObjectById(objects, renameTargetId);
        if (!target) return null;
        return (
          <RenameObjectDialog
            name={target.name ?? ""}
            typeLabel={(t.types as unknown as Record<string, string>)[target.type] ?? target.type}
            onClose={() => setRenameTargetId(null)}
            onApply={(next) => {
              updateObject(target.id, { name: next });
              setRenameTargetId(null);
            }}
          />
        );
      })()}
    </div>
  );
});