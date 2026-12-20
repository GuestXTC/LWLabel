import type { ObjectTypeUi } from './panelTypes';
import { useT } from '../hooks/useT';
import { useLabelStore } from '../store/labelStore';
import { labelCls } from '../components/Properties/styles';
import { UnitNumberInput } from '../components/Properties/UnitNumberInput';
import { SectionCard } from '../components/Properties/SectionCard';
import { FieldLabel, ZplCmd } from '../components/Properties/ZplCmd';
import { Select } from '../components/ui/Select';
import { RotationSelect } from '../components/Properties/RotationSelect';
import { fieldGridCols, fieldGridCell } from '../components/ui/formStyles';
import { SHAPE_KINDS, type ShapeKind, type ShapeProps } from '@lwlabel/core/registry/shape';
import { shapeName } from '../locales/shapeNames';

export const shapePanel: ObjectTypeUi<ShapeProps> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const t = useT();
    const locale = useLabelStore((s) => s.loadedLocale);
    const showZpl = useLabelStore((s) => s.showZplCommands);
    const p = obj.props;
    return (
      <SectionCard id={`${obj.type}-settings`} title={t.palette.groupShapes}>
        <div className={fieldGridCell}>
          <FieldLabel cmd="^GF">{t.palette.groupShapes}</FieldLabel>
          <Select<ShapeKind>
            value={p.kind}
            onChange={(kind) => onChange({ kind })}
            aria-label={t.palette.groupShapes}
            groups={[{ options: SHAPE_KINDS.map((kind) => ({ value: kind, label: shapeName(kind, locale) })) }]}
          />
        </div>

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
          <ZplCmd cmd="^GF" />
        </div>

        {!p.filled && (
          <UnitNumberInput
            label={t.registry.box.thickness}
            scope="page"
            valueDots={p.thickness}
            minDots={1}
            onChangeDots={(thickness) => onChange({ thickness })}
            zplCmd="^GF"
          />
        )}

        <div className={fieldGridCell}>
          <FieldLabel cmd="^GF">{t.registry.box.color}</FieldLabel>
          <Select<ShapeProps['color']>
            value={p.color}
            onChange={(color) => onChange({ color })}
            aria-label={t.registry.box.color}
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
