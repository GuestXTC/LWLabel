import { createBarcode1DPanel } from './barcode1d.panel';
import { Itf14Button } from '../components/Properties/Itf14Button';

export const interleaved2of5Panel = createBarcode1DPanel({
  zplCommand: '^B2',
  locale: (t) => t.registry.interleaved2of5,
  hasCheckDigit: true,
  hriAboveConfigurable: true,
  contentRows: ({ obj, onChange, bound }) =>
    obj.props.serial ? null : (
      <Itf14Button
        content={obj.props.content ?? ''}
        bound={bound}
        onChange={(content) => onChange({ content })}
      />
    ),
});