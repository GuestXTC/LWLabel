import { BARCODE_1D_PROP_SPECS, createBarcode1DCore, type Barcode1DCoreConfig, type Barcode1DProps } from './barcode1d';
import { upperAZ } from './firmwareRules';
import { formatCode39Hri } from './hriFormatters';
import { encodeCode39FullAscii } from '../lib/code39FullAscii';
import type { PropSpecs } from '../types/propSpec';

export interface Code39Props extends Barcode1DProps {
  /** Extended Code 39 (Full ASCII): encode ASCII 0-127 with the standard pairs. */
  fullAscii?: boolean;
  /** Show the flanking start/stop `*` glyphs in the HRI overlay (default true). */
  hriStartStop?: boolean;
}

export const CODE39_PROP_SPECS: PropSpecs<Code39Props> = {
  ...BARCODE_1D_PROP_SPECS,
  fullAscii: { type: 'boolean' },
  hriStartStop: { type: 'boolean' },
};

export const code39CoreConfig: Barcode1DCoreConfig<Code39Props> = {
  label: 'Code 39',
  icon: '|·|',
  placeholderContent: 'CODE39',
  firmwareData: (content, props) =>
    props?.fullAscii ? encodeCode39FullAscii(content) : upperAZ(content),
  // Literal and single-bind payloads need the same escape in the ZPL field;
  // non-extended symbols remain verbatim.
  fdContent: (content, props) => (props?.fullAscii ? encodeCode39FullAscii(content) : content),
  group: 'code-1d',
  propSpecs: CODE39_PROP_SPECS,
  zplCommand: (p) => {
    const interp = p.printInterpretation ? 'Y' : 'N';
    const check = p.checkDigit ? 'Y' : 'N';
    return `^B3${p.rotation},${check},${p.height},${interp},${p.printInterpretationAbove ? 'Y' : 'N'}`;
  },
  // Start/stop is the asterisk; rendered as flanking glyphs (lowered to sit
  // centered like Labelary), so the data text carries no `*`.
  hri: { startStopGlyph: 'asterisk', formatHri: formatCode39Hri },
  contentSpec: (props) =>
    props.fullAscii
      ? { charset: '\\x00-\\x7F' }
      : { charset: '0-9A-Za-z\\-. $/+%' },
};

export const code39 = createBarcode1DCore(code39CoreConfig);