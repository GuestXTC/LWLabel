import { useId, useState, useEffect, useMemo, type RefObject } from "react";
import { Cog6ToothIcon, InformationCircleIcon, FolderPlusIcon } from "@heroicons/react/16/solid";
import { useLabelStore, useCurrentObjects, currentPageLabel, selectEditorFrozen } from "../../store/labelStore";
import type { LabelCanvasHandle } from "../Canvas/LabelCanvas";
import type { AlignOp, DistributeAxis, AlignRef } from "../../lib/align";
import type { AlignSelectionRef } from "../../store/slices/uiSlice";
import { getEntry, BARCODE_1D_TYPES } from "@lwlabel/core/registry";
import { getPanel } from "../../registry/panels";
import { canGroupSelection, findObjectById, hasLockedAncestor, isGroup } from "@lwlabel/core/types/Group";
import { repeatSwitch } from "@lwlabel/core/lib/repeatCopies";
import { symbologyTargets } from "../../lib/symbologySwitch";
import { typeLabelFor } from "../../registry/palettePresets";
import { SymbologySelect } from "./SymbologySelect";
import { JUSTIFY_ICONS } from "./justifyIcons";
import { BWIP_APPROX_SEVERITY } from "@lwlabel/core/lib/bwipConstants";
import { stripZplCommandChars } from "@lwlabel/core/registry/zplHelpers";
import { dotsToMm, mmToDots } from "@lwlabel/core/lib/coordinates";
import { lineWidthKeysFor } from "@lwlabel/core/lib/lineWidthKeys";
import { objectBoundsDots } from "@lwlabel/core/lib/objectBounds";
import {
  mmToUnit,
  unitToMm,
  unitLabel,
  unitStep,
  SNAP_DEFAULT_MM,
} from "@lwlabel/core/lib/units";
import type { Unit } from "@lwlabel/core/lib/units";
import { useT } from "../../hooks/useT";
import { useChrome } from "../../hooks/useChrome";
import { formatTemplate } from "../../lib/formatTemplate";
import { useSystemDirectoryFonts } from "../../hooks/useSystemDirectoryFontGroup";
import { SectionCard, StaticSectionCard } from "./SectionCard";
import { UnitNumberInput } from "./UnitNumberInput";
import { FieldLabel } from "./ZplCmd";
import { Tooltip } from "../ui/Tooltip";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Select } from "../ui/Select";
import { positionTypeOf, supportsPositionToggle } from "../../lib/positionConvert";
import { rescaleWouldChange } from "../../lib/densityRescale";
import { fontPrimaryGroup, fontSelectGroups } from "./fontSelectGroups";
import {
  SYSTEM_FONT_PREFIX,
  loadSystemFont,
  parseSystemFontValue,
  systemFontValue,
  curatedSystemFonts,
} from "../../lib/systemFontPick";
import type { SystemFont } from "../../lib/systemFonts";
import { AlignToolbar } from "./AlignToolbar";
import { AcrossFields } from "./AcrossFields";
import { BatchFields } from "./BatchFields";
import { NamedStyleSection } from "./NamedStyleSection";
import { DensityRescaleModal } from "./DensityRescaleModal";
import { PrintConditionSection } from "./PrintConditionSection";
import { inputCls, labelCls } from "./styles";
import { fieldGridCols, fieldGridCell } from "../ui/formStyles";
import { getObjectStringContent } from "@lwlabel/core/lib/variableBinding";
import { textSourceIssue } from "@lwlabel/core/lib/textSource";
import { textSourceStrings } from "../../locales/textSourceStrings";
import { autoLengthStrings } from "../../locales/autoLengthStrings";
import { backgroundStrings } from "../../locales/backgroundStrings";
import { defaultStylesStrings } from "../../locales/defaultStylesStrings";
import { hasDefaultStyles } from "@lwlabel/core/lib/defaultStyles";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import { effectiveDpmm } from "@lwlabel/core/types/LabelConfig";
import type { LabelObjectBase } from "@lwlabel/core/types/LabelObject";

/** Tooltip-icon flagging that the canvas render is approximate for
 *  the given object type. Two severities collapse into one icon
 *  with a per-severity hint string. Returns null when the type's
 *  render is fully trusted (no entry in BWIP_APPROX_SEVERITY). */
function BwipApproxIcon({ type }: { type: string }) {
  const t = useT();
  const severity = BWIP_APPROX_SEVERITY.get(type);
  if (!severity) return null;
  const title =
    severity === "approx"
      ? t.properties.visualApproxHint
      : t.properties.visualApproxUnverifiedHint;
  return (
    <Tooltip content={title}>
      <InformationCircleIcon className="w-3.5 h-3.5 text-muted/60 cursor-help" />
    </Tooltip>
  );
}

/** POSITION section with align + distribute tools and the Align-To
 *  selector; same Figma/Sketch/Affinity convention used across leaf,
 *  group and multi-select panels. `unitSuffix` shows only when X/Y
 *  inputs sit below (leaf case). `useId` ties the section label to the
 *  toolbar group so screen readers announce a labelled button group. */
function PositionSectionHeader({
  unitSuffix,
  hideHeading,
  onAlign,
  onDistribute,
  onTidy,
  alignRef,
  onAlignRefChange,
  selectionCount,
}: {
  unitSuffix?: string;
  /** Hide the visible heading (kept for screen readers) when a card title
   *  already names the section, avoiding a duplicate label. */
  hideHeading?: boolean;
  onAlign: (op: AlignOp, ref: AlignRef) => void;
  onDistribute: (axis: DistributeAxis) => void;
  onTidy: () => void;
  alignRef: AlignSelectionRef;
  onAlignRefChange: (ref: AlignSelectionRef) => void;
  selectionCount: number;
}) {
  const t = useT();
  const labelId = useId();
  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className={hideHeading ? "sr-only" : labelCls}>
        {t.properties.positionSection}
        {unitSuffix ? ` (${unitSuffix})` : ""}
      </p>
      <AlignToolbar
        onAlign={onAlign}
        onDistribute={onDistribute}
        onTidy={onTidy}
        alignRef={alignRef}
        onAlignRefChange={onAlignRefChange}
        selectionCount={selectionCount}
        ariaLabelledBy={labelId}
      />
    </div>
  );
}

interface PropertiesPanelProps {
  /** Imperative handle on the canvas; required for actions that need
   *  live render bboxes (alignment). The inner null-check on `.current`
   *  covers the brief window before LabelCanvas mounts. */
  canvasRef: RefObject<LabelCanvasHandle | null>;
}

export function PropertiesPanel({ canvasRef }: PropertiesPanelProps) {
  const t = useT();
  const {
    selectedIds,
    updateObject,
    toggleRepeat,
    groupSelection,
    setLabelConfig,
    canvasSettings,
    setCanvasSettings,
    alignRef,
    setAlignRef,
    showZplCommands,
    variables,
  } = useLabelStore();
  // X/Y are this page's dots; the config panel below edits the design instead.
  const label = useLabelStore(currentPageLabel);
  const designLabel = useLabelStore((s) => s.label);
  const objects = useCurrentObjects();
  const unit = canvasSettings.unit;
  const locale = useLabelStore((s) => s.locale);
  const objAl = autoLengthStrings(locale);
  const textSourceTexts = textSourceStrings(locale);
  // Walk the tree: when the layers panel drills into a nested child, the
  // selection holds a leaf id that's not at top level. A plain
  // top-level .find would miss it and the panel would silently fall
  // through to LabelConfigPanel.
  const firstId = selectedIds[0];
  const obj = firstId !== undefined ? findObjectById(objects, firstId) : undefined;
  // Buffer the name field and commit on blur/Enter: a text source's name is
  // its reference identifier, so renaming one keystroke at a time would churn
  // marker rewrites and lose the old name while the field is cleared.
  const [nameDraft, setNameDraft] = useState<{ id: string; value: string } | null>(null);
  const commitName = (id: string, value: string) => {
    if (nameDraft?.id === id) updateObject(id, { name: value || undefined });
    setNameDraft(null);
  };
  const handleAlign = (op: AlignOp, ref: AlignRef) =>
    canvasRef.current?.alignSelection(op, ref);
  const handleDistribute = (axis: DistributeAxis) =>
    canvasRef.current?.distributeSelection(axis);
  const handleTidy = () => canvasRef.current?.tidySelection();

  if (selectedIds.length > 1) {
    const canGroup = canGroupSelection(objects, selectedIds);
    return (
      <div className="flex flex-col">
        <div className="px-3 py-2.5 border-b border-border flex items-center gap-2">
          <span className="font-mono text-xs text-accent">▣</span>
          <span className="text-xs font-medium text-text">
            {t.properties.multipleSelectedFmt.replace('{n}', String(selectedIds.length))}
          </span>
        </div>
        <div className="px-3 py-3 flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <PositionSectionHeader
              onAlign={handleAlign}
              onDistribute={handleDistribute}
              onTidy={handleTidy}
              alignRef={alignRef}
              onAlignRefChange={setAlignRef}
              selectionCount={selectedIds.length}
            />
            <p className="text-xs text-muted">
              {t.properties.x} / {t.properties.y}: {t.properties.multipleSelectedHint}
            </p>
          </div>
          <BatchFields ids={selectedIds} />
          {canGroup && (
            <button
              type="button"
              onClick={groupSelection}
              className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono bg-surface-2 text-text hover:bg-surface border border-border transition-colors"
            >
              <FolderPlusIcon className="w-3.5 h-3.5" />
              {t.properties.groupSelection}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!obj) {
    return (
      <LabelConfigPanel
        label={designLabel}
        onUpdate={setLabelConfig}
        unit={unit}
        onUnitChange={(u) =>
          setCanvasSettings({ unit: u, snapSizeMm: SNAP_DEFAULT_MM[u] })
        }
      />
    );
  }

  const definition = getEntry(obj.type);
  const TypePanel = getPanel(obj.type)?.PropertiesPanel;
  const groupRow = isGroup(obj);
  const repeat = repeatSwitch(objects, obj.id, label);
  // Groups intentionally have no registry entry; surface a folder-shape
  // glyph here so the header reads as something rather than blank.
  const icon = groupRow ? '⊞' : definition?.icon;
  // Power-user mode swaps the mnemonic chip for the type's ZPL command, matching
  // the palette icon slot. zplCmdFor resolves a props-dependent command (line
  // ^GB vs ^GD); groups have no command, so they keep the glyph.
  const headerBadge =
    showZplCommands && !groupRow
      ? definition?.zplCmdFor?.(obj as LabelObjectBase & { props: object }) ?? definition?.zplCmd ?? icon
      : icon;
  const typeLabel = groupRow ? t.types.group : typeLabelFor(obj.type, t);
  // Any content-bearing leaf can be named and then referenced as a text variable.
  const contentLeaf = !groupRow && getObjectStringContent(obj) !== undefined;
  const shownName = nameDraft?.id === obj.id ? nameDraft.value : (obj.name ?? '');
  const nameIssue = contentLeaf ? textSourceIssue(shownName, objects, variables, obj.id) : null;
  const switchTargets = groupRow ? [] : symbologyTargets(obj);
  // An ancestor lock blocks convertObjectType too, so the select must reflect it.
  const switchLocked = !!obj.locked || hasLockedAncestor(objects, obj.id);

  return (
    <div className="flex flex-col">
      {/* Type header: icon in an accent-tinted chip. */}
      <div className="px-3 py-2.5 border-b border-border flex items-center gap-2.5">
        <span className="flex items-center justify-center min-w-[22px] h-[22px] px-1 rounded-md bg-accent-dim text-accent font-mono text-xs font-semibold shrink-0">
          {headerBadge}
        </span>
        {switchTargets.length > 0 ? (
          <SymbologySelect obj={obj} targets={switchTargets} locked={switchLocked} />
        ) : (
          <span className="text-[13px] font-semibold text-text">
            {typeLabel}
          </span>
        )}
        <BwipApproxIcon type={obj.type} />
      </div>

      {/* Panel stays bg-surface (bg-bg would merge with the canvas); each
          SectionCard lifts off it via border + shadow. */}
      <div className="p-2 flex flex-col gap-2">
        {/* Name field: groups name the layer; a content leaf's name doubles as
            its reference name when used as a text variable. */}
        {(groupRow || contentLeaf) && (
          <StaticSectionCard title={t.properties.name}>
            <input
              type="text"
              className={inputCls}
              aria-label={t.properties.name}
              value={shownName}
              placeholder={typeLabel}
              onChange={(e) => setNameDraft({ id: obj.id, value: e.target.value })}
              onBlur={(e) => commitName(obj.id, e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
            />
            {contentLeaf && !nameIssue && (
              <p className="text-[10px] leading-snug text-muted mt-1.5">{textSourceTexts.nameHint}</p>
            )}
            {nameIssue && (
              <p className="text-[10px] leading-snug text-amber-400 mt-1.5">
                {nameIssue === "invalid"
                  ? textSourceTexts.issueInvalid
                  : nameIssue === "variable"
                    ? textSourceTexts.issueVariable
                    : textSourceTexts.issueDuplicate}
              </p>
            )}
          </StaticSectionCard>
        )}

        {/* Per-type panel first; each panel renders its own SectionCards
            (Content and/or Settings). Content editing (including variable
            binding) lives in the Variable-Builder modal opened from the
            panel, so the panel sees the raw obj and plain prop writes. */}
        {TypePanel && !groupRow && (
          // Key by id so switching objects remounts the panel and resets its
          // transient reveal state (e.g. the Typography "Advanced" toggle).
          <TypePanel
            key={obj.id}
            obj={obj}
            onChange={(props: object) => updateObject(obj.id, { props })}
            locked={switchLocked}
          />
        )}

        {/* Position & alignment. Groups have no per-leaf x/y (children store
            world coordinates), so the inputs are hidden; align still applies
            and expands to the group's leaves at the canvas layer. The card
            title names the section, so the inner heading is sr-only. */}
        <SectionCard
          id="properties-position"
          title={
            groupRow
              ? t.properties.positionSection
              : `${t.properties.positionSection} (${unitLabel(unit)})`
          }
        >
          {!groupRow && (
            <div className={`grid grid-cols-2 ${fieldGridCols}`}>
              <div className={fieldGridCell}>
                <FieldLabel cmd={obj.positionType === "FT" ? "^FT" : "^FO"}>
                  {t.properties.x}
                </FieldLabel>
                <input
                  type="number"
                  className={inputCls}
                  value={mmToUnit(dotsToMm(obj.x, effectiveDpmm(label)), unit)}
                  step={unitStep(unit)}
                  onChange={(e) =>
                    updateObject(obj.id, {
                      x: mmToDots(
                        unitToMm(Number(e.target.value), unit),
                        effectiveDpmm(label),
                      ),
                    })
                  }
                />
              </div>
              <div className={fieldGridCell}>
                <FieldLabel cmd={obj.positionType === "FT" ? "^FT" : "^FO"}>
                  {t.properties.y}
                </FieldLabel>
                <input
                  type="number"
                  className={inputCls}
                  value={mmToUnit(dotsToMm(obj.y, effectiveDpmm(label)), unit)}
                  step={unitStep(unit)}
                  onChange={(e) =>
                    updateObject(obj.id, {
                      y: mmToDots(
                        unitToMm(Number(e.target.value), unit),
                        effectiveDpmm(label),
                      ),
                    })
                  }
                />
              </div>
            </div>
          )}
          {/* Vertical anchor: bottom keeps a fixed gap from the label bottom so
              the object moves with auto length. Leaves only. */}
          {!groupRow && (
            <div className="flex flex-col gap-2">
              <span className={labelCls}>{objAl.verticalAnchor}</span>
              <SegmentedControl
                value={obj.verticalAnchor === "bottom" ? "bottom" : "top"}
                onChange={(v) => {
                  if (!v) return;
                  if (v === "bottom") {
                    const heightDots = mmToDots(label.heightMm, label.dpmm);
                    const box = objectBoundsDots(obj, { label });
                    updateObject(obj.id, {
                      verticalAnchor: "bottom",
                      bottomGapDots: Math.max(0, heightDots - obj.y - box.height),
                    });
                  } else {
                    updateObject(obj.id, { verticalAnchor: undefined, bottomGapDots: undefined });
                  }
                }}
                options={[
                  { value: "top", label: objAl.anchorTop },
                  { value: "bottom", label: objAl.anchorBottom },
                ]}
              />
              {obj.verticalAnchor === "bottom" && (
                <UnitNumberInput
                  label={objAl.bottomGap}
                  valueDots={obj.bottomGapDots ?? 0}
                  minDots={0}
                  onChangeDots={(dots) => {
                    if (dots === undefined) return;
                    updateObject(obj.id, { bottomGapDots: Math.max(0, dots) });
                  }}
                  scope="physical"
                />
              )}
            </div>
          )}
          {/* Anchor style (^FO top-left vs ^FT baseline): power-user emit-style
              choice, so it only appears with the ZPL-command preference. The
              flip keeps the visual position constant. Hidden objects are
              excluded: unmounted, so no measured footprint to convert against. */}
          {!groupRow && showZplCommands && supportsPositionToggle(obj.type) && obj.visible !== false && (
            <div className="flex items-center justify-between gap-2">
              <span className={labelCls}>{t.properties.anchorMode}</span>
              <SegmentedControl
                value={positionTypeOf(obj)}
                onChange={(target) => {
                  if (target) canvasRef.current?.convertObjectPositionType(obj.id, target);
                }}
                options={[
                  { value: "FO", label: "^FO", tooltip: t.properties.anchorTopLeftHint },
                  { value: "FT", label: "^FT", tooltip: t.properties.anchorBaselineHint },
                ]}
                aria-label={t.properties.anchorMode}
              />
            </div>
          )}
          {/* Origin semantics (which edge x pins), hence the position box. */}
          {!groupRow && BARCODE_1D_TYPES.has(obj.type) && (
            <div className="flex items-center justify-between gap-2">
              <Tooltip content={t.properties.valueAnchorHint}>
                <span className={labelCls}>{t.properties.valueAnchor}</span>
              </Tooltip>
              <SegmentedControl
                value={obj.fieldJustify ?? "L"}
                onChange={(v) => updateObject(obj.id, { fieldJustify: v === "L" ? undefined : v })}
                options={[
                  { value: "L", label: t.registry.text.justifyL, icon: JUSTIFY_ICONS.L, tooltip: t.registry.text.justifyL },
                  { value: "C", label: t.registry.text.justifyC, icon: JUSTIFY_ICONS.C, tooltip: t.registry.text.justifyC },
                  { value: "R", label: t.registry.text.justifyR, icon: JUSTIFY_ICONS.R, tooltip: t.registry.text.justifyR },
                ]}
                aria-label={t.properties.valueAnchor}
              />
            </div>
          )}
          <PositionSectionHeader
            hideHeading
            unitSuffix={!groupRow ? unitLabel(unit) : undefined}
            onAlign={handleAlign}
            onDistribute={handleDistribute}
            onTidy={handleTidy}
            alignRef={alignRef}
            onAlignRefChange={setAlignRef}
            selectionCount={selectedIds.length}
          />
        </SectionCard>

        {/* Conditional print: predicate over variable values that hides the
            object at print time. Available for leaves and groups alike. */}
        <PrintConditionSection key={`condition-${obj.id}`} objectId={obj.id} />

        {/* Named looks: save this leaf's appearance under a name and reapply it
            to any compatible object later. */}
        {!groupRow && <NamedStyleSection key={`style-${obj.id}`} obj={obj} />}

        {/* Options: comment (^FX, leaves only), lock, include-in-export.
            Collapsed by default since these are set rarely. */}
        <SectionCard
          id="properties-options"
          title={t.properties.optionsSection}
          defaultOpen={false}
        >
          {!groupRow && (
            <div className="flex flex-col gap-1">
              <FieldLabel cmd="^FX">{t.properties.comment}</FieldLabel>
              <textarea
                className={`${inputCls} resize-none`}
                rows={2}
                value={obj.comment ?? ""}
                onChange={(e) =>
                  updateObject(obj.id, { comment: stripZplCommandChars(e.target.value) || undefined })
                }
              />
            </div>
          )}

          {/* Lock mirrors the LayersPanel lock icon; meta-field bypass keeps
              the checkbox interactive even when the object is locked. */}
          <label className="flex items-center gap-2 text-xs text-text cursor-pointer select-none">
            <input
              type="checkbox"
              checked={!!obj.locked}
              onChange={(e) =>
                updateObject(obj.id, { locked: e.target.checked || undefined })
              }
            />
            <span>{t.properties.lock}</span>
            <Tooltip content={t.properties.lockHint}>
              <InformationCircleIcon className="w-3.5 h-3.5 text-muted/60 cursor-help shrink-0" />
            </Tooltip>
          </label>

          {/* includeInExport controls ZPL emission (vs the eye toggle's
              editor visibility); stored undefined when on. */}
          <label className="flex items-center gap-2 text-xs text-text cursor-pointer select-none">
            <input
              type="checkbox"
              checked={obj.includeInExport !== false}
              onChange={(e) =>
                updateObject(obj.id, { includeInExport: e.target.checked ? undefined : false })
              }
            />
            <span>{t.properties.includeInExport}</span>
            <Tooltip content={t.properties.includeInExportHint}>
              <InformationCircleIcon className="w-3.5 h-3.5 text-muted/60 cursor-help shrink-0" />
            </Tooltip>
          </label>

          {/* 逐标签重复：并排多栏时勾上就在每个标签上各印一份。 */}
          {repeat && (
            <label className="flex items-center gap-2 text-xs text-text cursor-pointer select-none">
              <input
                type="checkbox"
                checked={repeat.active}
                disabled={!repeat.canToggle}
                onChange={() => toggleRepeat([obj.id])}
              />
              <span>{t.layers.repeatOnLabels}</span>
            </label>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

// ── Label presets ──────────────────────────────────────────────────────────────

interface Preset {
  label: string;
  widthMm: number;
  heightMm: number;
  dpmm: number;
}

const PRESETS: Preset[] = [
  {
    label: '4" × 6" (101 × 152 mm)',
    widthMm: 101.6,
    heightMm: 152.4,
    dpmm: 8,
  },
  {
    label: '4" × 4" (101 × 101 mm)',
    widthMm: 101.6,
    heightMm: 101.6,
    dpmm: 8,
  },
  { label: '4" × 3" (101 × 76 mm)', widthMm: 101.6, heightMm: 76.2, dpmm: 8 },
  { label: '4" × 2" (101 × 51 mm)', widthMm: 101.6, heightMm: 50.8, dpmm: 8 },
  { label: '3" × 2" (76 × 51 mm)', widthMm: 76.2, heightMm: 50.8, dpmm: 8 },
  { label: '2" × 1" (51 × 25 mm)', widthMm: 50.8, heightMm: 25.4, dpmm: 8 },
  { label: "100 × 150 mm", widthMm: 100, heightMm: 150, dpmm: 8 },
  { label: "100 × 100 mm", widthMm: 100, heightMm: 100, dpmm: 8 },
  { label: "100 × 50 mm", widthMm: 100, heightMm: 50, dpmm: 8 },
  { label: "62 × 29 mm  (Brother)", widthMm: 62, heightMm: 29, dpmm: 12 },
  { label: "57 × 32 mm  (Brother)", widthMm: 57, heightMm: 32, dpmm: 12 },
  { label: "DIN A7 (74 × 105 mm)", widthMm: 74, heightMm: 105, dpmm: 8 },
  { label: "DIN A6 (105 × 148 mm)", widthMm: 105, heightMm: 148, dpmm: 8 },
  { label: "DIN A5 (148 × 210 mm)", widthMm: 148, heightMm: 210, dpmm: 8 },
  { label: "DIN A4 (210 × 297 mm)", widthMm: 210, heightMm: 297, dpmm: 8 },
];

// ── LabelConfigPanel ───────────────────────────────────────────────────────────

interface LabelConfigPanelProps {
  label: LabelConfig;
  onUpdate: (config: Partial<LabelConfig>) => void;
  unit: Unit;
  onUnitChange: (unit: Unit) => void;
}

function LabelConfigPanel({
  label,
  onUpdate,
  unit,
  onUnitChange,
}: LabelConfigPanelProps) {
  const t = useT();
  const c = useChrome();
  const al = autoLengthStrings(useLabelStore((s) => s.locale));
  const bg = backgroundStrings(useLabelStore((s) => s.locale));
  const ds = defaultStylesStrings(useLabelStore((s) => s.locale));
  const [pendingDpmm, setPendingDpmm] = useState<{ toDpmm: number; configPatch?: Partial<LabelConfig> } | null>(null);
  // Skip a dead rescale prompt: open only when rescaleDesign would actually
  // change a field for the pending target. Read on demand rather than
  // subscribed, so an unrelated pages-identity change can't re-render the panel.
  const wouldRescale = (patch: Partial<LabelConfig>, includeCalibrationFields: boolean) => {
    const s = useLabelStore.getState();
    return rescaleWouldChange(s.pages, s.label, includeCalibrationFields, patch);
  };
  const locked = useLabelStore(selectEditorFrozen);
  const setPrinterSettingsTab = useLabelStore((s) => s.setPrinterSettingsTab);
  // The select edits the design-wide mode; surface a page's persisted ^JM
  // override so a diverging page is not an invisible no-op target.
  const matchedPreset = PRESETS.find(
    (p) =>
      p.widthMm === label.widthMm &&
      p.heightMm === label.heightMm &&
      p.dpmm === label.dpmm,
  );
  const presetValue = matchedPreset
    ? PRESETS.indexOf(matchedPreset).toString()
    : "custom";

  const handlePreset = (value: string) => {
    if (value === "custom") return;
    const p = PRESETS[Number(value)];
    if (!p) return;
    // A preset that changes dpmm reinterprets stored dots, same as the dpmm
    // selector, so route it through the rescale prompt; the new size rides along
    // as a configPatch (cancel then reverts size too, keep/scale stamp it).
    const configPatch = { widthMm: p.widthMm, heightMm: p.heightMm };
    if (p.dpmm !== label.dpmm && wouldRescale({ dpmm: p.dpmm }, false)) {
      setPendingDpmm({ toDpmm: p.dpmm, configPatch });
    } else {
      onUpdate({ ...configPatch, dpmm: p.dpmm });
    }
  };

  // ^CF / ^A suggestions: the shared resolver returns the same union
  // (built-ins + every ^CW alias + every built-in preview binding) the
  // per-text font dropdown uses, so the global default selector and
  // the per-field selector show identical labels. A preview TTF wins
  // over the printer path in the suffix because it is what the canvas
  // is actually rendering with.
  const fontGroups = fontSelectGroups(
    label,
    t,
    t.label.defaultFontIdNone,
    // Built-ins keep imported ZPL and legacy labels editable, but their substitute
    // face is not what the label was designed with, so they are marked as compat.
    formatTemplate(c.compatOldFmt, { group: t.registry.text.fontGroupBuiltin }),
    label.defaultFontId,
  );

  // One selection that restyles every text on every page: the panel shows the
  // shared font when there is one and an empty picker when the label is mixed.
  const setAllTextFonts = useLabelStore((s) => s.setAllTextFonts);
  const setAllTextFontSize = useLabelStore((s) => s.setAllTextFontSize);
  // 统一字号的当前值：所有文字字高一致时显示该值，混合时留空（和字体选择同一套规则）。
  const unifiedHeight = useLabelStore((s) => {
    let seen: number | undefined;
    let mixed = false;
    const walk = (nodes: typeof s.pages[number]["objects"]) => {
      for (const n of nodes) {
        if (isGroup(n)) {
          walk(n.children);
          continue;
        }
        if (n.type !== 'text') continue;
        const h = (n.props as { fontHeight?: number }).fontHeight;
        if (seen === undefined) seen = h;
        else if (seen !== h) mixed = true;
      }
    };
    s.pages.forEach((page) => walk(page.objects));
    return mixed ? undefined : seen ?? 1;
  });
  // 统一线宽的当前值：所有带线对象的线宽一致时显示该值，混合或没有线对象时留空。
  const setAllLineWidths = useLabelStore((s) => s.setAllLineWidths);
  const unifiedLineWidth = useLabelStore((s) => {
    const values: number[] = [];
    const collect = (nodes: typeof s.pages[number]["objects"]): void => {
      for (const n of nodes) {
        if (isGroup(n)) {
          collect(n.children);
          continue;
        }
        const keys = lineWidthKeysFor(n.type);
        if (!keys) continue;
        for (const k of keys) {
          const v = (n.props as unknown as Record<string, unknown>)[k];
          if (typeof v === "number") values.push(v);
        }
      }
    };
    s.pages.forEach((page) => collect(page.objects));
    return values.length > 0 && values.every((v) => v === values[0]) ? values[0] : undefined;
  });
  const [sysFonts, setSysFonts] = useState<SystemFont[]>([]);
  useEffect(() => {
    void curatedSystemFonts().then(setSysFonts);
  }, []);
  const unifiedKey = useLabelStore((s) => {
    let seen: string | undefined;
    let mixed = false;
    const walk = (nodes: typeof s.pages[number]["objects"]) => {
      for (const n of nodes) {
        if (isGroup(n)) {
          walk(n.children);
          continue;
        }
        if (n.type !== 'text') continue;
        const p = n.props as { fontId?: string; printerFontName?: string };
        const key = p.fontId ? `id:${p.fontId}` : p.printerFontName ? `file:${p.printerFontName}` : '';
        if (seen === undefined) seen = key;
        else if (seen !== key) mixed = true;
      }
    };
    s.pages.forEach((page) => walk(page.objects));
    return mixed ? '' : seen ?? '';
  });
  // 「系统字体」分组里的本机字体也参与解析，否则选了会被当成未知值直接丢掉。
  const { fonts: dirFonts, group: systemDirGroup } = useSystemDirectoryFonts();
  const allSysFonts = useMemo(() => [...sysFonts, ...dirFonts], [sysFonts, dirFonts]);
  const sysMatch = unifiedKey.startsWith('file:')
    ? allSysFonts.find((f) => f.file_name.toLowerCase() === unifiedKey.slice(5).toLowerCase())
    : undefined;
  const primaryGroup = fontPrimaryGroup(t.label.defaultFontIdNone, sysFonts);
  const unifiedValue = sysMatch
    ? systemFontValue(sysMatch)
    : unifiedKey.startsWith('id:')
      ? unifiedKey.slice(3)
      : unifiedKey.startsWith('file:')
        ? `file:${unifiedKey.slice(5)}`
        : '';
  const fileGroup =
    unifiedKey.startsWith('file:') && !sysMatch
      ? [{ options: [{ value: unifiedValue, label: unifiedKey.slice(5) }] }]
      : [];
  // 内置位图字体平时不列；当前值本来就是某个内置 id 时才把那一项放回来。
  const fontGroupsUnified = fontSelectGroups(
    label,
    t,
    t.label.defaultFontIdNone,
    formatTemplate(c.compatOldFmt, { group: t.registry.text.fontGroupBuiltin }),
    unifiedKey.startsWith('id:') ? unifiedKey.slice(3) : '',
  );
  const applyFontEverywhere = (v: string) => {
    if (v.startsWith(SYSTEM_FONT_PREFIX)) {
      const font = parseSystemFontValue(v, allSysFonts);
      if (!font) return;
      const assign = () => setAllTextFonts({ printerFontName: font.file_name });
      void loadSystemFont(font).then(assign).catch(assign);
      return;
    }
    if (v.startsWith('file:')) return;
    setAllTextFonts(v ? { fontId: v } : {});
  };

  return (
    <div className="flex flex-col">
      <div className="px-3 py-2.5 border-b border-border">
        <span className="text-xs font-medium text-text">{t.label.heading}</span>
      </div>

      <div className="p-2 flex flex-col gap-2">
        <StaticSectionCard
          title={t.label.formatSection}
          headerAction={
            <Tooltip content={t.printerSettings.title}>
              <button
                type="button"
                onClick={() => setPrinterSettingsTab("output")}
                aria-label={t.printerSettings.title}
                className="text-muted hover:text-text transition-colors"
              >
                <Cog6ToothIcon className="w-3.5 h-3.5" />
              </button>
            </Tooltip>
          }
        >
        <div className="flex flex-col gap-1">
          <label className={labelCls}>{t.label.preset}</label>
          <Select<string>
            value={presetValue}
            disabled={locked}
            onChange={handlePreset}
            groups={[
              {
                options: [
                  { value: "custom", label: t.label.presetCustom },
                  ...PRESETS.map((p, i) => ({ value: String(i), label: p.label })),
                ],
              },
            ]}
          />
        </div>

        {/* 一行「宽度 / 高度」兼作下面两个输入的标题（右侧是单位切换），
            输入自身不再重复画标签。 */}
        <div className="flex items-center justify-between">
          <span className={labelCls}>
            {t.label.width} / {t.label.height}
          </span>
          <div className="flex rounded-md overflow-hidden border border-border bg-surface-2 font-mono text-[10px]">
            {(["mm", "cm", "in"] as const).map((u) => (
              <button
                key={u}
                onClick={() => onUnitChange(u)}
                aria-pressed={u === unit}
                className={`px-2 py-0.5 transition-colors ${u === unit ? "bg-accent text-bg" : "text-muted hover:text-text"}`}
              >
                {u}
              </button>
            ))}
          </div>
        </div>

        {/* ^PW/^LL are physical head dots, see deriveUnitScale, so bridge via raw dpmm.
            No allowUnset: a transient clear keeps the last valid value, not 0. */}
        <div className={`grid grid-cols-2 ${fieldGridCols}`}>
          <UnitNumberInput
            label={t.label.width}
            hideLabel
            valueDots={mmToDots(label.widthMm, label.dpmm)}
            minDots={mmToDots(1, label.dpmm)}
            onChangeDots={(dots) => {
              if (dots !== undefined) onUpdate({ widthMm: dotsToMm(dots, label.dpmm) });
            }}
            scope="physical"
            zplCmd="^PW"
            className={fieldGridCell}
          />
          <UnitNumberInput
            label={t.label.height}
            hideLabel
            disabled={locked || label.autoLength === true}
            valueDots={mmToDots(label.heightMm, label.dpmm)}
            minDots={mmToDots(1, label.dpmm)}
            onChangeDots={(dots) => {
              if (dots !== undefined) onUpdate({ heightMm: dotsToMm(dots, label.dpmm) });
            }}
            scope="physical"
            zplCmd="^LL"
            className={fieldGridCell}
          />
        </div>

        {/* Auto length: paper height follows the content; margin is the gap below it. */}
        <div className="flex flex-col gap-2 rounded-md border border-border bg-bg p-2.5">
          <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-text">
            <input
              type="checkbox"
              className="accent-accent"
              checked={label.autoLength === true}
              disabled={locked}
              onChange={(e) => onUpdate({ autoLength: e.target.checked || undefined })}
            />
            {al.autoLength}
          </label>
          <p className="text-xs text-muted">{al.autoLengthHint}</p>
          {label.autoLength === true && (
            <UnitNumberInput
              label={al.bottomMargin}
              valueDots={mmToDots(label.autoLengthMarginMm ?? 0, label.dpmm)}
              minDots={0}
              disabled={locked}
              onChangeDots={(dots) => {
                if (dots === undefined) return;
                onUpdate({ autoLengthMarginMm: dots > 0 ? dotsToMm(dots, label.dpmm) : undefined });
              }}
              scope="physical"
            />
          )}
        </div>

        {/* 并排标签数：一排多张的衬纸应用，画布按栏画、每栏读自己那条记录。 */}
        <AcrossFields label={label} unit={unit} onUpdate={onUpdate} />

        <div className="flex flex-col gap-1">
          <label className={labelCls}>{t.label.dpmm}</label>
          <Select<number>
            value={label.dpmm}
            // Every commit path is a no-op under the preview lock, so the
            // control has to read as unavailable instead of silently dropping.
            disabled={locked}
            onChange={(value) => {
              if (value !== label.dpmm && wouldRescale({ dpmm: value }, false)) setPendingDpmm({ toDpmm: value });
              else onUpdate({ dpmm: value });
            }}
            groups={[
              {
                options: [
                  { value: 8, label: t.label.dpmm8 },
                  { value: 12, label: t.label.dpmm12 },
                  { value: 24, label: t.label.dpmm24 },
                  { value: 6, label: t.label.dpmm6 },
                ],
              },
            ]}
          />
        </div>
        {/* 密度模式（^JM）、SAFE AREA、打印机端条码锚定、模板这几项
            在本地标签机场景里用不上，界面上不再展示；配置字段仍然保留，
            旧文件读进来、导出时都原样带着，只是不给用户改。 */}
        {pendingDpmm !== null && (
          <DensityRescaleModal
            pending={{ kind: 'dpmm', toDpmm: pendingDpmm.toDpmm, configPatch: pendingDpmm.configPatch }}
            onClose={() => setPendingDpmm(null)}
          />
        )}
        </StaticSectionCard>

        <SectionCard
          id="label-fonts"
          title={t.label.defaultFont}
          defaultOpen={false}
        >
        <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <FieldLabel cmd="^CF">{t.label.defaultFontId}</FieldLabel>
          <Select
            aria-label={t.label.defaultFontId}
            value={label.defaultFontId ?? ""}
            groups={[primaryGroup, ...fontGroups.slice(1)]}
            onChange={(v) => onUpdate({ defaultFontId: v || undefined })}
          />
        </div>
        {/* 两段「统一修改」的说明较长，收进标签旁的问号提示，面板不再被大段灰字撑高。 */}
        <div className="flex flex-col gap-1">
          <FieldLabel cmd="^A" hint={c.unifyFontHint}>
            {c.unifyFont}
          </FieldLabel>
          <Select
            aria-label={c.unifyFont}
            value={unifiedValue}
            groups={[primaryGroup, ...fontGroupsUnified.slice(1), ...fileGroup, ...systemDirGroup]}
            disabled={locked}
            onChange={applyFontEverywhere}
          />
        </div>
        <UnitNumberInput
          label={c.unifySizeLabel}
          hint={c.unifySizeHint}
          valueDots={unifiedHeight}
          minDots={1}
          allowUnset
          disabled={locked}
          onChangeDots={(h) => {
            if (h !== undefined) setAllTextFontSize(h);
          }}
          scope="design"
          zplCmd="^A"
        />
        <div className={`grid grid-cols-2 ${fieldGridCols}`}>
          <UnitNumberInput
            label={t.label.defaultFontHeight}
            valueDots={label.defaultFontHeight}
            minDots={1}
            allowUnset
            onChangeDots={(defaultFontHeight) => onUpdate({ defaultFontHeight })}
            scope="design"
            zplCmd="^CF"
            className={fieldGridCell}
          />
          <UnitNumberInput
            label={t.label.defaultFontWidth}
            valueDots={label.defaultFontWidth}
            minDots={0}
            allowUnset
            onChangeDots={(defaultFontWidth) => onUpdate({ defaultFontWidth })}
            scope="design"
            zplCmd="^CF"
            className={fieldGridCell}
          />
        </div>
        </div>
        </SectionCard>

        {/* 线宽的「统一修改」：和上面统一字号同一套规则，管的是矩形、椭圆、
            直线、形状、图标和表格（内线与外框）的线。 */}
        <SectionCard id="label-lines" title={c.defaultLineStyle}>
          <UnitNumberInput
            label={c.unifyLineWidth}
            hint={c.unifyLineWidthHint}
            valueDots={unifiedLineWidth}
            minDots={1}
            allowUnset
            disabled={locked}
            onChangeDots={(w) => {
              if (w !== undefined) setAllLineWidths(w);
            }}
            scope="design"
          />
        </SectionCard>

        {/* 背景：整标底色，深色打印成实心块，可关闭打印仅作画布参考。 */}
        <div className="flex flex-col gap-2 rounded-md border border-border bg-bg p-2.5">
          <p className="shrink-0 whitespace-nowrap text-sm text-text">{bg.background}</p>
          <p className="text-xs text-muted">{bg.backgroundHint}</p>
          <div className="flex items-center gap-2">
            <input
              type="color"
              className="h-8 w-10 shrink-0 cursor-pointer rounded border border-border bg-white"
              value={label.backgroundColor ?? '#ffffff'}
              disabled={locked}
              onChange={(e) => onUpdate({ backgroundColor: e.target.value })}
            />
            <span className="text-xs text-muted">{bg.pickColor}</span>
            {label.backgroundColor && (
              <button
                type="button"
                className="ml-auto shrink-0 rounded px-2 py-1 text-xs text-muted hover:bg-hover hover:text-text"
                disabled={locked}
                onClick={() => onUpdate({ backgroundColor: undefined })}
              >
                {bg.clear}
              </button>
            )}
          </div>
          {label.backgroundColor && (
            <label className="flex shrink-0 items-center gap-2 whitespace-nowrap text-sm text-text">
              <input
                type="checkbox"
                className="accent-accent"
                checked={label.backgroundPrint !== false}
                disabled={locked}
                onChange={(e) => onUpdate({ backgroundPrint: e.target.checked || undefined })}
              />
              {bg.printBackground}
            </label>
          )}
        </div>

        {/* 默认图形样式：新建 box/line/shape 继承线宽与颜色。 */}
        <div className="flex flex-col gap-2 rounded-md border border-border bg-bg p-2.5">
          <p className="shrink-0 whitespace-nowrap text-sm text-text">{ds.defaultStyles}</p>
          <p className="text-xs text-muted">{ds.defaultStylesHint}</p>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              className={`${inputCls} w-20`}
              aria-label={ds.thickness}
              value={label.defaultStyles?.lineThicknessDots ?? ''}
              disabled={locked}
              onChange={(e) => {
                const n = Number(e.target.value);
                const prev = label.defaultStyles ?? {};
                onUpdate({
                  defaultStyles: { ...prev, lineThicknessDots: Number.isFinite(n) && n > 0 ? Math.round(n) : undefined },
                });
              }}
            />
            <span className="text-xs text-muted">{ds.thickness}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-20">
              <Select<string>
                value={label.defaultStyles?.shapeColor ?? ''}
                aria-label={ds.color}
                disabled={locked}
                onChange={(value) => {
                  const prev = label.defaultStyles ?? {};
                  onUpdate({
                    defaultStyles: { ...prev, shapeColor: value === 'B' || value === 'W' ? value : undefined },
                  });
                }}
                groups={[{
                  options: [
                    { value: '', label: '—' },
                    { value: 'B', label: ds.black },
                    { value: 'W', label: ds.white },
                  ],
                }]}
              />
            </div>
            <span className="text-xs text-muted">{ds.color}</span>
            {hasDefaultStyles(label.defaultStyles) && (
              <button
                type="button"
                className="ml-auto shrink-0 rounded px-2 py-1 text-xs text-muted hover:bg-hover hover:text-text"
                disabled={locked}
                onClick={() => onUpdate({ defaultStyles: undefined })}
              >
                {ds.reset}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

