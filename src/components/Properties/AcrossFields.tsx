import { LABELS_ACROSS_MAX, type LabelConfig } from "@lwlabel/core/types/LabelConfig";
import {
  acrossGapForWidthMm,
  acrossHeightMm,
  acrossRowGapForHeightMm,
  acrossWidthMm,
  labelsAcrossWithCount,
  labelsAcrossWithRows,
  maxSheetRows,
  sheetLayoutDots,
} from "@lwlabel/core/lib/labelsAcross";
import { mmToUnit, unitLabel, unitStep, unitToMm, type Unit } from "@lwlabel/core/lib/units";
import { useT } from "../../hooks/useT";
import { InformationCircleIcon } from "@heroicons/react/16/solid";
import { fieldGridCols, fieldGridCell, inputCls } from "../ui/formStyles";
import { Tooltip } from "../ui/Tooltip";
import { labelCls } from "./styles";
import { NumberInput } from "./NumberInput";

interface Props {
  label: LabelConfig;
  onUpdate: (config: Partial<LabelConfig>) => void;
  unit: Unit;
}

/** The labels a sheet carries in a grid: columns and rows, gaps, margins, label size and data order. */
export function AcrossFields({ label, onUpdate, unit }: Props) {
  const t = useT();
  const across = label.labelsAcross;
  const rows = across?.rows ?? 1;
  const hasMargins =
    (across?.marginTopMm ?? 0) > 0 ||
    (across?.marginBottomMm ?? 0) > 0 ||
    (across?.marginLeftMm ?? 0) > 0 ||
    (across?.marginRightMm ?? 0) > 0;
  const active = across !== undefined && (across.count > 1 || rows > 1 || hasMargins) ? across : null;
  const widthMm = acrossWidthMm(label);
  const heightMm = acrossHeightMm(label);
  const layout = sheetLayoutDots(label);
  // A ticked option stays open so a narrowed sheet can still drop it.
  const locked = layout === null && !active?.separate;
  const rowGapMm = active ? (active.rowGapMm ?? active.gapMm) : 0;
  const setMargin = (key: "marginTopMm" | "marginBottomMm" | "marginLeftMm" | "marginRightMm", value: number) => {
    if (!active) return;
    onUpdate({ labelsAcross: { ...active, [key]: value > 0 ? value : undefined } });
  };
  return (
    <div className="flex flex-col gap-1">
      <div className={`grid grid-cols-2 ${fieldGridCols}`}>
        <NumberInput
          label={t.label.labelsAcross}
          hint={t.label.labelsAcrossHint}
          value={across?.count ?? 1}
          min={1}
          max={LABELS_ACROSS_MAX}
          step={1}
          onChange={(count) => onUpdate({ labelsAcross: labelsAcrossWithCount(across, count) })}
          className={fieldGridCell}
        />
        <NumberInput
          label={t.label.labelsAcrossRows}
          hint={t.label.labelsAcrossRowsHint}
          value={rows}
          min={1}
          max={maxSheetRows(across)}
          step={1}
          onChange={(nextRows) => onUpdate({ labelsAcross: labelsAcrossWithRows(across, nextRows) })}
          className={fieldGridCell}
        />
      </div>
      {active && (
        <>
          <div className={`grid grid-cols-2 ${fieldGridCols}`}>
            <NumberInput
              label={`${t.label.labelsAcrossGap} (${unitLabel(unit)})`}
              value={mmToUnit(active.gapMm, unit)}
              min={0}
              step={unitStep(unit)}
              onChange={(gap) => onUpdate({ labelsAcross: { ...active, gapMm: unitToMm(gap, unit) } })}
              className={fieldGridCell}
            />
            <NumberInput
              label={`${t.label.labelsAcrossWidth} (${unitLabel(unit)})`}
              value={mmToUnit(widthMm ?? 0, unit)}
              min={0}
              step={unitStep(unit)}
              onChange={(width) => {
                // An emptied field reads as 0, which would spread the labels over the whole sheet.
                if (width > 0) onUpdate({ labelsAcross: { ...active, gapMm: acrossGapForWidthMm(label, unitToMm(width, unit)) } });
              }}
              className={fieldGridCell}
            />
          </div>
          <div className={`grid grid-cols-2 ${fieldGridCols}`}>
            <NumberInput
              label={`${t.label.labelsAcrossRowGap} (${unitLabel(unit)})`}
              value={mmToUnit(rowGapMm, unit)}
              min={0}
              step={unitStep(unit)}
              onChange={(gap) => onUpdate({ labelsAcross: { ...active, rowGapMm: unitToMm(gap, unit) } })}
              className={fieldGridCell}
            />
            <NumberInput
              label={`${t.label.labelsAcrossHeight} (${unitLabel(unit)})`}
              value={mmToUnit(heightMm ?? 0, unit)}
              min={0}
              step={unitStep(unit)}
              onChange={(height) => {
                if (height > 0) onUpdate({ labelsAcross: { ...active, rowGapMm: acrossRowGapForHeightMm(label, unitToMm(height, unit)) } });
              }}
              className={fieldGridCell}
            />
          </div>
          <div className="flex flex-col gap-1">
            <span className={labelCls}>{t.label.labelsAcrossMargins}</span>
            <div className={`grid grid-cols-2 ${fieldGridCols}`}>
              <NumberInput
                label={`${t.label.labelsAcrossMarginTop} (${unitLabel(unit)})`}
                value={mmToUnit(active.marginTopMm ?? 0, unit)}
                min={0}
                step={unitStep(unit)}
                onChange={(v) => setMargin("marginTopMm", unitToMm(v, unit))}
                className={fieldGridCell}
              />
              <NumberInput
                label={`${t.label.labelsAcrossMarginBottom} (${unitLabel(unit)})`}
                value={mmToUnit(active.marginBottomMm ?? 0, unit)}
                min={0}
                step={unitStep(unit)}
                onChange={(v) => setMargin("marginBottomMm", unitToMm(v, unit))}
                className={fieldGridCell}
              />
              <NumberInput
                label={`${t.label.labelsAcrossMarginLeft} (${unitLabel(unit)})`}
                value={mmToUnit(active.marginLeftMm ?? 0, unit)}
                min={0}
                step={unitStep(unit)}
                onChange={(v) => setMargin("marginLeftMm", unitToMm(v, unit))}
                className={fieldGridCell}
              />
              <NumberInput
                label={`${t.label.labelsAcrossMarginRight} (${unitLabel(unit)})`}
                value={mmToUnit(active.marginRightMm ?? 0, unit)}
                min={0}
                step={unitStep(unit)}
                onChange={(v) => setMargin("marginRightMm", unitToMm(v, unit))}
                className={fieldGridCell}
              />
            </div>
          </div>
          {active.count > 1 && rows > 1 && (
            <div className="flex flex-col gap-1">
              <label className={labelCls}>{t.label.labelsAcrossOrder}</label>
              <select
                aria-label={t.label.labelsAcrossOrder}
                className={inputCls}
                value={active.order ?? "row"}
                onChange={(e) =>
                  onUpdate({
                    labelsAcross: { ...active, order: e.target.value === "column" ? "column" : undefined },
                  })
                }
              >
                <option value="row">{t.label.labelsAcrossOrderRow}</option>
                <option value="column">{t.label.labelsAcrossOrderColumn}</option>
              </select>
            </div>
          )}
          {layout === null && <p className="text-[10px] leading-snug text-error">{t.label.labelsAcrossTooSmall}</p>}
          <label className={`flex items-start gap-2 ${locked ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
            <input
              type="checkbox"
              className="mt-0.5 accent-accent"
              disabled={locked}
              checked={active.separate ?? false}
              onChange={(e) => onUpdate({ labelsAcross: { ...active, separate: e.target.checked || undefined } })}
            />
            <span className={labelCls}>
              {t.label.labelsAcrossSeparate}
              <Tooltip content={t.label.labelsAcrossSeparateHint}>
                <InformationCircleIcon className="w-3.5 h-3.5 ml-1 inline-block align-text-bottom text-muted cursor-help" />
              </Tooltip>
            </span>
          </label>
        </>
      )}
    </div>
  );
}