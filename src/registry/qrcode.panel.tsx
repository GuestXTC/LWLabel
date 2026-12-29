import { editBounds } from '@lwlabel/core/types/propSpec';
import type { ObjectTypeUi } from './panelTypes';
import { useT } from '../hooks/useT';
import { useLabelStore } from '../store/labelStore';
import { RotationSelect } from '../components/Properties/RotationSelect';
import { BarcodeContrastWarning, BarcodeXDimensionInput } from '../components/Properties/BarcodeXDimensionInput';
import { CheckboxRow } from '../components/Properties/CheckboxRow';
import { barcodeStrings } from '../locales/barcodeStrings';
import { SectionCard } from '../components/Properties/SectionCard';
import { TypedContentSection } from './typedContentSection';
import { FieldLabel } from '../components/Properties/ZplCmd';
import { Select } from '../components/ui/Select';
import { QRCODE_PROP_SPECS, type QrCodeProps } from '@lwlabel/core/registry/qrcode';

export const qrcodePanel: ObjectTypeUi<QrCodeProps> = {
  PropertiesPanel: ({ obj, onChange }) => {
    const t = useT();
    const p = obj.props;
    const showZpl = useLabelStore((s) => s.showZplCommands);
    const locale = useLabelStore((s) => s.locale);
    const bs = barcodeStrings(locale);
    const magBounds = editBounds(QRCODE_PROP_SPECS.magnification);
    return (
      <>
        <TypedContentSection obj={obj} />

        <SectionCard id={`${obj.type}-settings`} title={t.properties.settingsSection}>
          <BarcodeContrastWarning />
          <BarcodeXDimensionInput
            label={t.registry.qrcode.magnification}
            valueDots={p.magnification}
            minDots={magBounds.min}
            maxDots={magBounds.max}
            onChangeDots={(magnification) => onChange({ magnification })}
            zplCmd="^BQ"
          />

          <CheckboxRow
            checked={p.utf8Eci !== false}
            onChange={(utf8Eci) => onChange({ utf8Eci })}
            label={bs.eciUtf8}
            cmd="^CI28"
          />
          <span className="text-[10px] leading-snug text-muted">{bs.eciUtf8Hint}</span>

          <div className="flex flex-col gap-1">
            <FieldLabel cmd="^BQ">{t.registry.qrcode.errorCorrection}</FieldLabel>
            <Select<QrCodeProps['errorCorrection']>
              value={p.errorCorrection}
              onChange={(errorCorrection) => onChange({ errorCorrection })}
              aria-label={t.registry.qrcode.errorCorrection}
              groups={[{ options: [
                { value: 'L', label: t.registry.qrcode.ecL, badge: showZpl ? 'L' : undefined },
                { value: 'M', label: t.registry.qrcode.ecM, badge: showZpl ? 'M' : undefined },
                { value: 'Q', label: t.registry.qrcode.ecQ, badge: showZpl ? 'Q' : undefined },
                { value: 'H', label: t.registry.qrcode.ecH, badge: showZpl ? 'H' : undefined },
              ] }]}
            />
          </div>

          <div className="flex flex-col gap-1">
            <FieldLabel cmd="^BQ">{bs.qrMask}</FieldLabel>
            <Select<number>
              value={p.mask ?? -1}
              onChange={(value) => onChange({ mask: value < 0 ? undefined : value })}
              aria-label={bs.qrMask}
              groups={[{ options: [
                { value: -1, label: bs.qrMaskAuto },
                ...Array.from({ length: 8 }, (_, i) => ({ value: i, label: String(i) })),
              ] }]}
            />
            <span className="text-[10px] leading-snug text-muted">{bs.qrMaskHint}</span>
          </div>

          {showZpl && (
            <div className="flex flex-col gap-1">
              <FieldLabel cmd="^BQ">{t.registry.qrcode.model}</FieldLabel>
              <Select<QrCodeProps['model']>
                value={p.model}
                onChange={(model) => onChange({ model })}
                aria-label={t.registry.qrcode.model}
                groups={[{ options: [
                  { value: 2, label: t.registry.qrcode.modelEnhanced, badge: '2' },
                  { value: 1, label: t.registry.qrcode.modelOriginal, badge: '1' },
                ] }]}
              />
              <span className="text-[10px] text-muted">{t.registry.qrcode.modelHint}</span>
            </div>
          )}

          <RotationSelect value={p.rotation} onChange={(rotation) => onChange({ rotation })} zplCmd="^BQ" />
        </SectionCard>
      </>
    );
  },
};
