import type { ObjectTypeUi } from "./panelTypes";
import { useT } from "../hooks/useT";
import { RotationSelect } from "../components/Properties/RotationSelect";
import { NumberInput } from "../components/Properties/NumberInput";
import { BarcodeContrastWarning, BarcodeXDimensionInput } from "../components/Properties/BarcodeXDimensionInput";
import { SectionCard } from "../components/Properties/SectionCard";
import { TypedContentSection } from "./typedContentSection";
import { AZTEC_PROP_SPECS, type AztecProps } from '@lwlabel/core/registry/aztec';

export const aztecPanel: ObjectTypeUi<AztecProps> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const t = useT();
    const p = obj.props;
    const loc = t.registry.aztec;
    return (
      <>
        <TypedContentSection obj={obj} />

        <SectionCard id={`${obj.type}-settings`} title={t.properties.settingsSection}>
          <BarcodeContrastWarning />
          <BarcodeXDimensionInput
            label={loc.magnification}
            valueDots={p.magnification}
            minDots={AZTEC_PROP_SPECS.magnification.min}
            maxDots={AZTEC_PROP_SPECS.magnification.max}
            onChangeDots={(magnification) => onChange({ magnification })}
            zplCmd="^B0"
          />

          <NumberInput
            label={loc.ecLevel}
            value={p.ecLevel}
            min={AZTEC_PROP_SPECS.ecLevel.min}
            max={AZTEC_PROP_SPECS.ecLevel.max}
            onChange={(ecLevel) => onChange({ ecLevel })}
            zplCmd="^B0"
          />

          <RotationSelect value={p.rotation} onChange={(rotation) => onChange({ rotation })} zplCmd="^B0" />
        </SectionCard>
      </>
    );
  },
};
