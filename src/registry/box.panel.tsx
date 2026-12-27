import type { ObjectTypeUi } from './panelTypes';
import { useT } from '../hooks/useT';
import { useLabelStore } from '../store/labelStore';
import { labelCls } from '../components/Properties/styles';
import { UnitNumberInput } from '../components/Properties/UnitNumberInput';
import { SectionCard } from '../components/Properties/SectionCard';
import { FieldLabel, ZplCmd } from '../components/Properties/ZplCmd';
import { Select } from '../components/ui/Select';
import { fieldGridCols, fieldGridCell } from '../components/ui/formStyles';
import { ShapeModeToggle } from '../components/Properties/ShapeModeToggle';
import { BOX_PROP_SPECS, boxEdgeWidths, hasIndependentBoxEdges, type BoxProps } from '@lwlabel/core/registry/box';
import { boxStrings } from '../locales/boxStrings';
import { boxCornerRadii } from '@lwlabel/core/lib/shapeGeometry';
import { editBounds } from '@lwlabel/core/types/propSpec';
import { effectiveDpmm } from '@lwlabel/core/types/LabelConfig';
import { dotsToUnit, unitLabel } from '@lwlabel/core/lib/units';
import { currentPageLabel } from '../store/labelStore.selectors';

const ROUNDING_BOUNDS = editBounds(BOX_PROP_SPECS.rounding);
const ROUNDING_STEPS = Array.from({ length: ROUNDING_BOUNDS.max - ROUNDING_BOUNDS.min + 1 }, (_, i) => ROUNDING_BOUNDS.min + i);
// An imported ^GB may carry an index past the spec range, so the list keeps it without a radius.
const roundingOptions = (current: number) => (ROUNDING_STEPS.includes(current) ? ROUNDING_STEPS : [...ROUNDING_STEPS, current]);

export const boxPanel: ObjectTypeUi<BoxProps> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const t = useT();
    const p = obj.props;
    const showZpl = useLabelStore((s) => s.showZplCommands);
    const locale = useLabelStore((s) => s.locale);
    const bs = boxStrings(locale);
    const independent = hasIndependentBoxEdges(p);
    const edgeWidths = boxEdgeWidths(p);
    const unit = useLabelStore((s) => s.canvasSettings.unit);
    const dpmm = useLabelStore((s) => effectiveDpmm(currentPageLabel(s)));
    const setPropsPreview = useLabelStore((s) => s.setPropsPreview);
    const radiusLabel = (rounding: number) => `${dotsToUnit(boxCornerRadii(p.width, p.height, p.thickness, rounding).outer, dpmm, unit)} ${unitLabel(unit)}`;
    return (
      <SectionCard
        id={`${obj.type}-settings`}
        title={t.registry.shapeMode.label}
        headerAction={<ShapeModeToggle obj={obj} />}
      >
        <div className={`grid grid-cols-2 ${fieldGridCols}`}>
          <UnitNumberInput
            label={t.registry.box.width}
            scope="page"
            valueDots={p.width}
            minDots={1}
            onChangeDots={(width) => onChange({ width })}
            zplCmd="^GB"
            className={fieldGridCell}
          />
          <UnitNumberInput
            label={t.registry.box.height}
            scope="page"
            valueDots={p.height}
            minDots={1}
            onChangeDots={(height) => onChange({ height })}
            zplCmd="^GB"
            className={fieldGridCell}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-accent"
              checked={p.filled}
              onChange={(e) => onChange({ filled: e.target.checked })}
            />
            <span className={labelCls}>{t.registry.box.filled}</span>
          </label>
          <ZplCmd cmd="^GB" />
        </div>

        {!p.filled && (
          <>
            <UnitNumberInput
              label={t.registry.box.thickness}
              scope="page"
              valueDots={p.thickness}
              minDots={1}
              onChangeDots={(thickness) => onChange({ thickness })}
              zplCmd="^GB"
            />
            <div className="flex flex-col gap-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="accent-accent"
                  checked={independent}
                  onChange={(e) => {
                    if (e.target.checked) {
                      onChange({ edgeTop: p.thickness, edgeRight: p.thickness, edgeBottom: p.thickness, edgeLeft: p.thickness });
                    } else {
                      onChange({ edgeTop: undefined, edgeRight: undefined, edgeBottom: undefined, edgeLeft: undefined });
                    }
                  }}
                />
                <span className={labelCls}>{bs.edgeWidths}</span>
              </label>
              {independent && (
                <>
                  <div className={`grid grid-cols-2 ${fieldGridCols}`}>
                    <UnitNumberInput
                      label={bs.edgeTop}
                      scope="page"
                      valueDots={edgeWidths.top}
                      minDots={0}
                      onChangeDots={(edgeTop) => onChange({ edgeTop })}
                      zplCmd="^GB"
                      className={fieldGridCell}
                    />
                    <UnitNumberInput
                      label={bs.edgeRight}
                      scope="page"
                      valueDots={edgeWidths.right}
                      minDots={0}
                      onChangeDots={(edgeRight) => onChange({ edgeRight })}
                      zplCmd="^GB"
                      className={fieldGridCell}
                    />
                    <UnitNumberInput
                      label={bs.edgeBottom}
                      scope="page"
                      valueDots={edgeWidths.bottom}
                      minDots={0}
                      onChangeDots={(edgeBottom) => onChange({ edgeBottom })}
                      zplCmd="^GB"
                      className={fieldGridCell}
                    />
                    <UnitNumberInput
                      label={bs.edgeLeft}
                      scope="page"
                      valueDots={edgeWidths.left}
                      minDots={0}
                      onChangeDots={(edgeLeft) => onChange({ edgeLeft })}
                      zplCmd="^GB"
                      className={fieldGridCell}
                    />
                  </div>
                  <p className="text-[10px] text-muted font-mono leading-snug">{bs.edgeHint}</p>
                </>
              )}
            </div>
          </>
        )}

        <div className={`grid grid-cols-2 ${fieldGridCols}`}>
          <div className={fieldGridCell}>
            <FieldLabel cmd="^GB">{t.registry.box.color}</FieldLabel>
            <Select<BoxProps['color']>
              value={p.color}
              onChange={(color) => onChange({ color })}
              aria-label={t.registry.box.color}
              groups={[{ options: [
                { value: 'B', label: t.registry.box.colorB, badge: showZpl ? 'B' : undefined },
                { value: 'W', label: t.registry.box.colorW, badge: showZpl ? 'W' : undefined },
              ] }]}
            />
          </div>
          <div className={fieldGridCell}>
            <FieldLabel cmd="^GB" hint={t.registry.box.roundingHint}>{t.registry.box.rounding}</FieldLabel>
            <Select<number>
              value={p.rounding}
              onChange={(rounding) => onChange({ rounding })}
              onHoverOption={(rounding) => setPropsPreview(rounding === null ? null : { id: obj.id, props: { rounding } })}
              aria-label={t.registry.box.rounding}
              groups={[{ options: roundingOptions(p.rounding).map((rounding) => ({ value: rounding, label: String(rounding), badge: ROUNDING_STEPS.includes(rounding) ? radiusLabel(rounding) : '' })) }]}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              className="accent-accent"
              checked={p.reverse ?? false}
              onChange={(e) => onChange({ reverse: e.target.checked })}
            />
            <span className={labelCls}>{t.registry.box.reverse}</span>
          </label>
          <ZplCmd cmd="^FR" />
        </div>
      </SectionCard>
    );
  },
};
