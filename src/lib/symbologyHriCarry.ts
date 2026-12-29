import { newId } from '@lwlabel/core/lib/ids';
import { hriText } from '@lwlabel/core/lib/barcodeHri';
import { getEntry } from '@lwlabel/core/registry';
import type { LabelObject } from '@lwlabel/core/types/Group';
import type { HriFormatProps } from '@lwlabel/core/types/ZplEmit';

/** When a 1D symbology with interpretation text (HRI) is switched to a
 *  symbology that cannot render HRI (QR/DataMatrix etc.), preserve the
 *  human-readable line as a separate editable text object above the symbol.
 *  Returns null unless the conversion is exactly that case. */
export function carriedHriTextObject(source: LabelObject, mapped: LabelObject): LabelObject | null {
  if (source === mapped || !('props' in source) || !('props' in mapped)) return null;
  const sourceEntry = getEntry(source.type);
  const targetEntry = getEntry(mapped.type);
  if (!sourceEntry || !targetEntry) return null;
  if (sourceEntry.barcodeClass !== '1d') return null;
  // The target still supports its own HRI: nothing needs to be split out.
  if ('printInterpretation' in (mapped.props as unknown as Record<string, unknown>)) return null;
  const sp = source.props as { content?: unknown; printInterpretation?: unknown } & HriFormatProps;
  if (sp.printInterpretation !== true) return null;
  const textEntry = getEntry('text');
  if (!textEntry) return null;
  const content = typeof sp.content === 'string' ? sp.content : '';
  const hri = hriText(source.type, content, sp);
  if (hri === '') return null;
  const defaults = textEntry.defaultProps as Record<string, unknown>;
  return {
    id: newId(),
    type: 'text',
    x: mapped.x,
    y: Math.max(0, mapped.y - 24),
    rotation: 0,
    props: {
      ...defaults,
      content: hri,
      fontHeight: 18,
    },
  } as LabelObject;
}