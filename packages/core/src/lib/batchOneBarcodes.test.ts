import { describe, it, expect } from 'vitest';
import { buildForcedCode128, symbolsToInvocationFd } from './code128Manual';
import { code128FdToSymbols } from './code128Subset';
import { barcodeNeedsAdvancedRaster } from './barcodeAdvanced';
import { buildAdvancedBarcodeBox, advancedBarcodeZplFragment } from './advancedBarcodeRaster';
import { wrapAdvancedBarcodeEmit } from '../registry/advancedBarcodeWrap';
import type { ObjectTypeCore } from '../types/ObjectType';

function must<T>(v: T | null | undefined): T { if (v == null) throw new Error('expected non-null'); return v; }

describe('Batch 1 barcode core (domain 5 & 6)', () => {
  it('builds forced Code128 B subset invocation FD and round-trips through code128FdToSymbols', () => {
    const f = must(buildForcedCode128('HELLO123', 'B'));
    expect(f.values.length).toBeGreaterThan(0);
    const syms = code128FdToSymbols(f.fd);
    expect(syms).not.toBeNull();
    expect(syms).toEqual(f.values);
    expect(f.bwipRaw.startsWith('^')).toBe(true);
  });

  it('handles odd-length content in Code128 C subset by switching to B and back to C', () => {
    const f = must(buildForcedCode128('12345', 'C'));
    expect(code128FdToSymbols(f.fd)).toEqual(f.values);
    expect(f.values).toContain(105); // Code C start
  });

  it('inserts FNC1/2/3 markers and fncInsertCode into symbol stream', () => {
    const f = must(buildForcedCode128('AA[FNC1]BB[FNC2]CC[FNC3]D', 'B'));
    expect(f.values).toContain(102); // FNC1 in B/C
    expect(symbolsToInvocationFd([104, 102, 34, 34, 102, 42])).toContain('>');
    const fnc1Only = must(buildForcedCode128('1234', 'C', '1'));
    expect(fnc1Only.values).toContain(102);
    expect(code128FdToSymbols(fnc1Only.fd)).toEqual(fnc1Only.values);
  });

  it('routes custom advanced parameters to advanced raster engine and builds valid boxes + ZPL', () => {
    expect(barcodeNeedsAdvancedRaster('code128', { code128Subset: 'B' })).toBe(true);
    expect(barcodeNeedsAdvancedRaster('code128', { fncInsertCode: '1' })).toBe(true);
    expect(barcodeNeedsAdvancedRaster('ean13', { eanAddonDigits: '12' })).toBe(true);
    expect(barcodeNeedsAdvancedRaster('ean8', { eanAddonDigits: '12345' })).toBe(true);
    expect(barcodeNeedsAdvancedRaster('gs1databar', { databarSeparatorHeight: 3 })).toBe(true);
    expect(barcodeNeedsAdvancedRaster('pdf417', { pdfAspectTarget: 3 })).toBe(true);

    const b1 = must(buildAdvancedBarcodeBox({ type: 'code128', content: '123456', props: { code128Subset: 'C', fncInsertCode: '1' }, dpmm: 8 }));
    expect(b1.raster.widthDots).toBeGreaterThan(20);
    expect(b1.raster.heightDots).toBeGreaterThan(20);

    const b2 = must(buildAdvancedBarcodeBox({ type: 'ean13', content: '5901234123457', props: { eanAddonDigits: '12' }, dpmm: 8 }));
    expect(b2.widthDots).toBeGreaterThan(0);

    const b3 = must(buildAdvancedBarcodeBox({ type: 'pdf417', content: 'PDF-TEST', props: { pdfAspectTarget: 3, macroSaEnabled: true, macroSaIndex: 0, macroSaTotal: 2, macroFileId: '12' }, dpmm: 8 }));
    expect(b3, 'b3 pdf417 macro').not.toBeNull(); expect(b3.raster.widthDots).toBeGreaterThan(10);

    const b4 = must(buildAdvancedBarcodeBox({ type: 'qrcode', content: 'QR-TEST', props: { qrFnc1Second: true, qrSaEnabled: true, qrSaIndex: 1, qrSaTotal: 3, qrLogoSizePercent: 20 }, dpmm: 8 }));
    expect(b4, 'b4 qrcode fnc/sa').not.toBeNull(); expect(b4.raster.widthDots).toBeGreaterThan(10);
    const frag = advancedBarcodeZplFragment(b1, 10, 20, 'N');
    expect(frag).toContain('^GFA');
  });

  it('wrapAdvancedBarcodeEmit emits ^GFA for forced Code128 subset and delegates plain code128 to native', () => {
    const base = { type: 'code128', toZPL: () => '^BCN,100^FDABC123^FS' } as unknown as ObjectTypeCore<Record<string, unknown>>;
    const wrapped = wrapAdvancedBarcodeEmit(base);
    const objForced = { id: 'b1', type: 'code128', x: 0, y: 0, rotation: 0, props: { content: 'ABC123', code128Subset: 'B' } };
    const zplForced = String(wrapped.toZPL(objForced as never, { label: { dpmm: 8 } } as never));
    expect(zplForced).toContain('^GFA');
    const objPlain = { id: 'b2', type: 'code128', x: 0, y: 0, rotation: 0, props: { content: 'ABC123' } };
    const zplPlain = String(wrapped.toZPL(objPlain as never, {} as never));
    expect(zplPlain).toBe('^BCN,100^FDABC123^FS');
  });
});


