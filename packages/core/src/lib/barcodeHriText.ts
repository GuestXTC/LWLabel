// Pure HRI post-processing (no registry import): safe for registry entries to
// use directly while the ObjectRegistry is still being assembled.
import type { HriFormatProps } from '../types/ZplEmit';

/** Number of trailing check digits a symbology's encoded HRI may append. */
export function hriCheckDigitCount(type: string, props?: HriFormatProps): number {
  switch (type) {
    case "ean13":
    case "ean8":
    case "upca":
    case "upce":
    case "logmars":
      return 1;
    case "interleaved2of5":
      return props?.checkDigit ? 1 : 0;
    case "code39":
      return props?.checkDigit ? 1 : 0;
    case "code11":
      return props?.checkDigit ? 1 : 2;
    case "msi":
      return props?.checkDigit ? (props.msiCheckMode === "C" ? 2 : 1) : 0;
    default:
      return 0;
  }
}

/** Apply the standalone HRI options on top of a formatted/encoded line. */
export function applyHriOptions(
  type: string,
  formatted: string,
  content: string,
  props?: HriFormatProps,
): string {
  let text = formatted;
  if (props?.hriValueMode === "raw") text = content;
  if (props?.hriShowCheckDigit === false) {
    const n = hriCheckDigitCount(type, props);
    if (n > 0 && text.length > n) text = text.slice(0, -n);
  }
  return text;
}