import type { ObjectTypeUi } from './panelTypes';
import { useT } from '../hooks/useT';
import { UnitNumberInput } from '../components/Properties/UnitNumberInput';
import { SectionCard, StaticSectionCard } from '../components/Properties/SectionCard';
import { ContentEditorButton } from '../components/Properties/ContentEditorButton';
import { fieldGridCols, fieldGridCell } from '../components/ui/formStyles';
import { LONG_TAIL_SPECS } from '@lwlabel/core/lib/longTailBarcodes';
import type { RasterBarcodeProps } from '@lwlabel/core/registry/longTail';

/** Shared Properties panel for every raster-emitted long-tail symbology. */
export const rasterBarcodePanel: ObjectTypeUi<RasterBarcodeProps> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const t = useT();
    const p = obj.props;
    const spec = LONG_TAIL_SPECS[p.symbology];
    return (
      <>
        <StaticSectionCard title={t.properties.contentSection} cmd="^GF">
          <ContentEditorButton obj={obj} />
          {spec?.hint ? <p className="mt-2 text-xs text-text-muted">{spec.hint}</p> : null}
        </StaticSectionCard>

        <SectionCard id={`${obj.type}-settings`} title={t.properties.settingsSection}>
          <div className={`grid grid-cols-2 ${fieldGridCols}`}>
            <UnitNumberInput
              label={t.label.width}
              scope="page"
              valueDots={p.width}
              minDots={8}
              onChangeDots={(width) => onChange({ width })}
              zplCmd="^GF"
              className={fieldGridCell}
            />
            <UnitNumberInput
              label={t.label.height}
              scope="page"
              valueDots={p.height}
              minDots={8}
              onChangeDots={(height) => onChange({ height })}
              zplCmd="^GF"
              className={fieldGridCell}
            />
          </div>
        </SectionCard>
      </>
    );
  },
};