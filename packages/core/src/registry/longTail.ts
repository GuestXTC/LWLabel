import type { PropSpecs } from '../types/propSpec';
import type { ObjectTypeCore } from '../types/ObjectType';
import type { LabelObjectBase } from '../types/LabelObject';
import { graphicBoxAnchor } from './zplHelpers';
import { ADVANCED_BARCODE_PROP_SPECS, barcodeNeedsAdvancedRaster, type BarcodeAdvancedProps } from '../lib/barcodeAdvanced';
import { advancedBarcodeZplFragment, buildAdvancedBarcodeBox } from '../lib/advancedBarcodeRaster';
import { clockCtxFromLabel, resolveContentPreview } from '../lib/markerResolve';
import {
  LONG_TAIL_SPECS,
  LONG_TAIL_SYMBOLOGIES,
  longTailContentSpec,
  longTailGfa,
  type LongTailSymbology,
} from '../lib/longTailBarcodes';

/** Raster-emitted long-tail symbology: rendered from a 1-bit matrix at the
 *  exact dot box (preview + ^GFA share it) because the ZPL firmware has no
 *  native command for these codes. */
export interface RasterBarcodeProps extends BarcodeAdvancedProps {
  content: string;
  symbology: LongTailSymbology;
  width: number;
  height: number;
}

export const RASTER_BARCODE_PROP_SPECS: PropSpecs<RasterBarcodeProps> = {
  ...ADVANCED_BARCODE_PROP_SPECS,
  content: { type: 'string' },
  symbology: { type: 'string', values: LONG_TAIL_SYMBOLOGIES },
  width: { type: 'number', scale: 'dots' },
  height: { type: 'number', scale: 'dots' },
};

export function rasterBarcodeAnchorBox(obj: LabelObjectBase & { props: RasterBarcodeProps }) {
  return { x: obj.x, y: obj.y, width: obj.props.width, height: obj.props.height };
}

export function createLongTailBarcode(symbology: LongTailSymbology): ObjectTypeCore<RasterBarcodeProps> {
  const spec = LONG_TAIL_SPECS[symbology];
  return {
    label: spec.label,
    icon: spec.icon,
    zplCmd: '^GF',
    group: spec.group,
    bindable: true,
    propSpecs: RASTER_BARCODE_PROP_SPECS,
    defaultProps: {
      content: '',
      symbology,
      width: spec.defaultWidth,
      height: spec.defaultHeight,
    },
    placeholderContent: spec.placeholder,
    defaultSize: { width: spec.defaultWidth, height: spec.defaultHeight },
    contentSpec: longTailContentSpec(symbology),

    commitTransform: (obj, ctx) => {
      return {
        width: Math.max(8, ctx.snap(Math.round(obj.props.width * ctx.sx))),
        height: Math.max(8, ctx.snap(Math.round(obj.props.height * ctx.sy))),
      };
    },

    anchorBox: rasterBarcodeAnchorBox,

    toZPL: (obj, ctx) => {
      const p = obj.props;
      const resolved = resolveContentPreview(
        p.content,
        ctx?.variables ?? [],
        ctx ? clockCtxFromLabel(ctx.label, ctx.now) : undefined,
        { sources: ctx?.sources },
      );
      if (resolved && barcodeNeedsAdvancedRaster(obj.type, p)) {
        const box = buildAdvancedBarcodeBox({ type: obj.type, content: resolved, props: p, longTailSymbology: p.symbology });
        if (box) {
          const x0 = Math.round(obj.x);
          const y0 = obj.positionType === 'FT' ? Math.round(obj.y) - box.heightDots : Math.round(obj.y);
          return advancedBarcodeZplFragment(box, x0, y0, 'N');
        }
      }
      const gfa = resolved ? longTailGfa(p.symbology, resolved, p.width, p.height) : null;
      const anchor = graphicBoxAnchor(obj, rasterBarcodeAnchorBox(obj));
      if (!gfa) {
        // Blank or unencodable content prints nothing (preflight reports it);
        // never burn a placeholder outline onto the label.
        return `${anchor}^FS`;
      }
      return `${anchor}${gfa}^FS`;
    },
  };
}

export const telepen = createLongTailBarcode('telepen');
export const telepenNumeric = createLongTailBarcode('telepenNumeric');
export const code16k = createLongTailBarcode('code16k');
export const pharmacode = createLongTailBarcode('pharmacode');
export const pharmacode2 = createLongTailBarcode('pharmacode2');
export const identcode = createLongTailBarcode('identcode');
export const leitcode = createLongTailBarcode('leitcode');
export const imb = createLongTailBarcode('imb');
export const rm4scc = createLongTailBarcode('rm4scc');
export const auspost = createLongTailBarcode('auspost');
export const japanpost = createLongTailBarcode('japanpost');
export const microqrcode = createLongTailBarcode('microqrcode');
export const hanxin = createLongTailBarcode('hanxin');
export const dotcode = createLongTailBarcode('dotcode');