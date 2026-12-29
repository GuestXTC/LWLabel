import { createBarcode1DPanel } from './barcode1d.panel';
import { barcodeStrings } from '../locales/barcodeStrings';
import { CheckboxRow } from '../components/Properties/CheckboxRow';
import type { Code39Props } from '@lwlabel/core/registry/code39';

export const code39Panel = createBarcode1DPanel<Code39Props>({
  zplCommand: '^B3',
  locale: (t) => t.registry.code39,
  hasCheckDigit: true,
  hriAboveConfigurable: true,
  settingsRows: ({ obj, onChange, locale }) => {
    const bs = barcodeStrings(locale);
    return (
      <>
        <CheckboxRow
          checked={obj.props.fullAscii === true}
          onChange={(fullAscii) => onChange({ fullAscii })}
          label={bs.code39FullAscii}
          cmd="^B3"
        />
        <CheckboxRow
          checked={obj.props.hriStartStop !== false}
          onChange={(hriStartStop) => onChange({ hriStartStop })}
          label={bs.code39ShowStartStop}
          cmd="^B3"
        />
        {obj.props.fullAscii === true && (
          <p className="text-[10px] leading-snug text-muted">{bs.code39FullAsciiHint}</p>
        )}
      </>
    );
  },
});
