import type { ObjectTypeCore } from '../types/ObjectType';
import { clockCtxFromLabel, resolveContentPreview } from '../lib/markerResolve';
import { barcodeNeedsAdvancedRaster, type BarcodeAdvancedProps } from '../lib/barcodeAdvanced';
import { advancedBarcodeZplFragment, buildAdvancedBarcodeBox } from '../lib/advancedBarcodeRaster';

/** Types allowed to divert to the advanced raster when custom advanced props are set. */
export const ADVANCED_BARCODE_TYPES: ReadonlySet<string> = new Set([
  'code128', 'code39', 'ean13', 'ean8', 'upca', 'upce', 'interleaved2of5', 'code93',
  'pdf417', 'qrcode', 'datamatrix', 'code11', 'industrial2of5', 'standard2of5', 'codabar',
  'logmars', 'msi', 'plessey', 'gs1databar', 'aztec', 'micropdf417', 'codablock', 'tlc39',
  'code49', 'upcEanExtension', 'microqrcode', 'hanxin', 'dotcode', 'telepen', 'telepenNumeric',
  'code16k', 'pharmacode', 'pharmacode2', 'identcode', 'leitcode', 'imb', 'rm4scc', 'auspost',
  'japanpost', 'maxicode',
]);

export function wrapAdvancedBarcodeEmit<P extends object>(entry: ObjectTypeCore<P>): ObjectTypeCore<P> {
  const orig = entry.toZPL.bind(entry);
  return {
    ...entry,
    toZPL: (obj, ctx) => {
      const props = obj.props as BarcodeAdvancedProps & Record<string, unknown>;
      if (!ADVANCED_BARCODE_TYPES.has(obj.type as string) || !barcodeNeedsAdvancedRaster(obj.type as string, props)) {
        return orig(obj, ctx);
      }
      const raw = typeof (obj.props as { content?: unknown }).content === 'string'
        ? (obj.props as { content: string }).content
        : '';
      const resolved = resolveContentPreview(
        raw,
        ctx?.variables ?? [],
        ctx ? clockCtxFromLabel(ctx.label, ctx.now) : undefined,
        { sources: ctx?.sources },
      );
      const dpmm = Number((ctx?.label as { dpmm?: unknown } | undefined)?.dpmm ?? 8) || 8;
      const box = buildAdvancedBarcodeBox({
        type: obj.type as string,
        content: resolved,
        props,
        dpmm,
        longTailSymbology: typeof (props as { symbology?: unknown }).symbology === 'string'
          ? String((props as { symbology: string }).symbology)
          : undefined,
      });
      if (!box) return orig(obj, ctx);
      const x0 = Math.round(obj.x);
      const y0 = obj.positionType === 'FT' ? Math.round(obj.y) - box.heightDots : Math.round(obj.y);
      return advancedBarcodeZplFragment(box, x0, y0, String(props.rotation ?? 'N'));
    },
  };
}
