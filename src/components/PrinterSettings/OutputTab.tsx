import { InformationCircleIcon, MapPinIcon, PrinterIcon } from "@heroicons/react/24/outline";
import { useT } from "../../hooks/useT";
import { useLabelStore } from "../../store/labelStore";
import { UnitNumberInput } from "../Properties/UnitNumberInput";
import { Tooltip } from "../ui/Tooltip";
import { fieldGridCell } from "../ui/formStyles";
import { RegionFocus } from "./printerIllustration";
import { commandTagCls, ZplBoundedIntInput, ZplCheckbox } from "./zplFieldPrimitives";
import { PrintQuantityInput } from "./PrintQuantityInput";
import { LABEL_HOME_RANGE, LABEL_SHIFT_RANGE, LABEL_TOP_RANGE } from "@lwlabel/core/types/LabelConfig";

const cardCls = "flex flex-col gap-4 rounded-lg border border-border bg-surface-2/40 p-4";
const headingCls = "flex items-center gap-1.5 text-[13px] font-semibold text-text";
const hintIconCls = "w-4 h-4 text-muted cursor-help";
/** Subgrid columns: `gap-x` is set here only, so it can't lose to fieldGridCols' own gap. */
const offsetGrid = "grid grid-cols-4 gap-x-3 gap-y-1 grid-rows-[auto_auto]";
const pairGrid = "grid grid-cols-2 gap-x-4 gap-y-1 grid-rows-[auto_auto]";

/** Print-time output settings (offsets, shift, quantities). These are
 *  per-label ZPL (^LH/^LT/^LS/^PQ) and stay in labelConfig; they live here
 *  rather than in the label panel because they position the print on the
 *  DEVICE, which the printer illustration visualizes per focused field.
 *  Two cards: where the print lands (offsets), and how many come out (quantity,
 *  pauses and copies). No new strings: each card is named by a label the
 *  fields already have. */
export function OutputTab() {
  const t = useT();
  const label = useLabelStore((s) => s.label);
  const setLabelConfig = useLabelStore((s) => s.setLabelConfig);

  return (
    <div className="flex flex-col gap-4">
      <section className={cardCls}>
        <div className={headingCls}>
          <MapPinIcon className="w-4 h-4 text-accent" />
          <h3>{t.label.offsetsHeading}</h3>
          <Tooltip content={t.label.offsetsHint}>
            <InformationCircleIcon className={hintIconCls} />
          </Tooltip>
        </div>
        <div className={offsetGrid}>
          <RegionFocus region="originX" className={fieldGridCell}>
            <UnitNumberInput
              label={t.label.labelHomeX}
              valueDots={label.labelHomeX}
              minDots={LABEL_HOME_RANGE.min}
              maxDots={LABEL_HOME_RANGE.max}
              allowUnset
              onChangeDots={(labelHomeX) => setLabelConfig({ labelHomeX })}
              scope="design"
              zplCmd="^LH"
              className="contents"
            />
          </RegionFocus>
          <RegionFocus region="originY" className={fieldGridCell}>
            <UnitNumberInput
              label={t.label.labelHomeY}
              valueDots={label.labelHomeY}
              minDots={LABEL_HOME_RANGE.min}
              maxDots={LABEL_HOME_RANGE.max}
              allowUnset
              onChangeDots={(labelHomeY) => setLabelConfig({ labelHomeY })}
              scope="design"
              zplCmd="^LH"
              className="contents"
            />
          </RegionFocus>
          <RegionFocus region="top" className={fieldGridCell}>
            <UnitNumberInput
              label={t.label.labelTop}
              valueDots={label.labelTop}
              minDots={LABEL_TOP_RANGE.min}
              maxDots={LABEL_TOP_RANGE.max}
              allowUnset
              onChangeDots={(labelTop) => setLabelConfig({ labelTop })}
              scope="design"
              zplCmd="^LT"
              className="contents"
            />
          </RegionFocus>
          <RegionFocus region="shift" className={fieldGridCell}>
            <UnitNumberInput
              label={t.label.labelShift}
              valueDots={label.labelShift}
              // ^LS shifts content left; the canvas viewport frames a non-negative
              // shift. Negatives round-trip from import but aren't authored here
              // (spec: "if print position is less than 0, set ^LS to 0").
              minDots={0}
              maxDots={LABEL_SHIFT_RANGE.max}
              allowUnset
              onChangeDots={(labelShift) => setLabelConfig({ labelShift })}
              scope="design"
              zplCmd="^LS"
              className="contents"
            />
          </RegionFocus>
        </div>
      </section>

      <RegionFocus region="stack">
        <section className={cardCls}>
          <div className="flex items-center justify-between gap-2">
            <div className={headingCls}>
              <PrinterIcon className="w-4 h-4 text-accent" />
              <h3>{t.label.printQuantity}</h3>
            </div>
            <span className={commandTagCls}>^PQ</span>
          </div>
          <PrintQuantityInput hideLabel width="w-40" />
          <div className="h-px bg-border" />
          <div className={pairGrid}>
            <ZplBoundedIntInput
              label={t.label.pauseCount}
              command="^PQ"
              min={0}
              max={99999999}
              value={label.pauseCount}
              onChange={(pauseCount) => setLabelConfig({ pauseCount })}
              width="w-full"
            />
            <ZplBoundedIntInput
              label={t.label.replicates}
              command="^PQ"
              min={0}
              max={99999999}
              value={label.replicates}
              onChange={(replicates) => setLabelConfig({ replicates })}
              width="w-full"
            />
          </div>
          <div className="flex flex-wrap items-start gap-x-8 gap-y-3 rounded-lg bg-surface px-3 py-2.5">
            <ZplCheckbox
              text={t.label.programmablePause}
              command="^PP"
              checked={label.programmablePause === true}
              onChange={(v) => setLabelConfig({ programmablePause: v || undefined })}
            />
            <ZplCheckbox
              text={t.label.overridePauseCount}
              command="^PQ"
              checked={label.overridePauseCount === "Y"}
              onChange={(checked) =>
                setLabelConfig({ overridePauseCount: checked ? "Y" : undefined })
              }
              hint={t.label.overridePauseCountHint}
            />
          </div>
        </section>
      </RegionFocus>
    </div>
  );
}
