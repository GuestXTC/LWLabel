import type { ObjectTypeUi } from './panelTypes';
import { useT } from '../hooks/useT';
import { useLabelStore } from '../store/labelStore';
import { buttonCls, labelCls } from '../components/Properties/styles';
import { UnitNumberInput } from '../components/Properties/UnitNumberInput';
import { SectionCard } from '../components/Properties/SectionCard';
import { FieldLabel, ZplCmd } from '../components/Properties/ZplCmd';
import { Select } from '../components/ui/Select';
import { RotationSelect } from '../components/Properties/RotationSelect';
import { fieldGridCols, fieldGridCell } from '../components/ui/formStyles';
import type { VectorProps } from '@lwlabel/core/registry/vector';
import { objectEditorStrings } from '../locales/objectEditorStrings';

export const vectorPanel: ObjectTypeUi<VectorProps> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const t = useT();
    const objLbl = objectEditorStrings(useLabelStore((s) => s.loadedLocale));
    const showZpl = useLabelStore((s) => s.showZplCommands);
    const p = obj.props;
    return (
      <SectionCard id={`${obj.type}-settings`} title={objLbl.iconSection}>
        <div className={`grid grid-cols-2 ${fieldGridCols}`}>
          <UnitNumberInput
            label={t.registry.box.width}
            scope="page"
            valueDots={p.width}
            minDots={1}
            onChangeDots={(width) => onChange({ width })}
            zplCmd="^GF"
            className={fieldGridCell}
          />
          <UnitNumberInput
            label={t.registry.box.height}
            scope="page"
            valueDots={p.height}
            minDots={1}
            onChangeDots={(height) => onChange({ height })}
            zplCmd="^GF"
            className={fieldGridCell}
          />
        </div>

        <UnitNumberInput
          label={objLbl.strokeWidth}
          scope="page"
          valueDots={p.strokeWidth}
          minDots={1}
          onChangeDots={(strokeWidth) => onChange({ strokeWidth })}
          zplCmd="^GF"
        />

        {/* 线条颜色只作用于画布和点阵输出（标签机是单色）；打印机实际
            用哪种墨由下面的「打印颜色」决定，白色走 ^FR 反白。 */}
        <div className="flex flex-col gap-1">
          <span className="text-[10px] text-muted">{objLbl.strokeColor}</span>
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              aria-label={objLbl.strokeColor}
              className="h-7 w-10 shrink-0 rounded border border-border bg-transparent p-0.5"
              value={p.strokeColor ?? "#000000"}
              onChange={(e) => onChange({ strokeColor: e.target.value === "#000000" ? undefined : e.target.value })}
            />
            {p.strokeColor && (
              <button type="button" className={`${buttonCls} whitespace-nowrap`} onClick={() => onChange({ strokeColor: undefined })}>
                {objLbl.resetBlack}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <FieldLabel cmd="^GF">{objLbl.printColor}</FieldLabel>
          <Select<VectorProps['color']>
            value={p.color}
            onChange={(color) => onChange({ color })}
            aria-label={objLbl.printColor}
            groups={[{ options: [
              { value: 'B', label: t.registry.box.colorB, badge: showZpl ? 'B' : undefined },
              { value: 'W', label: t.registry.box.colorW, badge: showZpl ? 'W' : undefined },
            ] }]}
          />
        </div>

        {/* Quarter turn; the ^GFA raster is re-baked rotated (no ink rotation
            command exists), so the footprint swaps axes on 90/270. */}
        <RotationSelect
          value={p.rotation ?? 'N'}
          onChange={(rotation) => onChange({ rotation })}
          zplCmd="^GF"
        />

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
