import type { ObjectTypeUi } from "./panelTypes";
import { useT } from "../hooks/useT";
import { ContentEditorButton } from "../components/Properties/ContentEditorButton";
import { RotationSelect } from "../components/Properties/RotationSelect";
import { NumberInput } from "../components/Properties/NumberInput";
import { BarcodeContrastWarning, BarcodeXDimensionInput } from "../components/Properties/BarcodeXDimensionInput";
import { UnitNumberInput } from "../components/Properties/UnitNumberInput";
import { SectionCard, StaticSectionCard } from "../components/Properties/SectionCard";
import { fieldGridCols, fieldGridCell } from "../components/ui/formStyles";
import { MICROPDF417_PROP_SPECS, type MicroPdf417Props } from '@lwlabel/core/registry/micropdf417';

export const micropdf417Panel: ObjectTypeUi<MicroPdf417Props> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const t = useT();
    const p = obj.props;
    const loc = t.registry.micropdf417;
    return (
      <>
        <StaticSectionCard title={t.properties.contentSection} cmd="^FD">
          <ContentEditorButton obj={obj} />
        </StaticSectionCard>

        <SectionCard id={`${obj.type}-settings`} title={t.properties.settingsSection}>
          <BarcodeContrastWarning />
          <div className={`grid grid-cols-2 ${fieldGridCols}`}>
            <UnitNumberInput
              label={loc.rowHeight}
              scope="page"
              valueDots={p.rowHeight}
              minDots={1}
              onChangeDots={(rowHeight) => onChange({ rowHeight })}
              zplCmd="^BF"
              className={fieldGridCell}
            />
            <BarcodeXDimensionInput
              label={loc.moduleWidth}
              valueDots={p.moduleWidth}
              minDots={MICROPDF417_PROP_SPECS.moduleWidth.min}
              maxDots={MICROPDF417_PROP_SPECS.moduleWidth.max}
              onChangeDots={(moduleWidth) => onChange({ moduleWidth })}
              zplCmd="^BY"
              className={fieldGridCell}
            />
          </div>

          <NumberInput
            label={loc.mode}
            value={p.mode}
            min={MICROPDF417_PROP_SPECS.mode.min}
            max={MICROPDF417_PROP_SPECS.mode.max}
            onChange={(mode) => onChange({ mode })}
            zplCmd="^BF"
          />

          <RotationSelect value={p.rotation} onChange={(rotation) => onChange({ rotation })} zplCmd="^BF" />
        </SectionCard>
      </>
    );
  },
};
