import { describe, expect, it } from 'vitest';
import { applyBitmapCompression, compressGfaInZpl } from './bitmapCompression';
import { parseGfWrapper } from './zplParser/decoders/crc';
import { tryInflateZlib } from './zplParser/decoders/gfa';

describe('bitmapCompression', () => {
  it('rewrites a hex ^GFA into a Z64 wrapper that decodes back to the same bytes', () => {
    const hex = 'FF00AA55';
    const zpl = `^XA^GFA,4,4,2,${hex}^FS^XZ`;
    const out = applyBitmapCompression(zpl, 'z64');
    expect(out).not.toContain(hex);
    expect(out).toMatch(/\^GFA,4,4,2,:Z64:[A-Za-z0-9+/=]+:[0-9A-F]{4}\^FS\^XZ$/);
    const payload = /,:Z64:[^:]+:[0-9A-F]{4}/.exec(out)?.[0]?.slice(1) ?? '';
    const wrapper = parseGfWrapper(payload);
    expect(wrapper?.kind).toBe('z64');
    expect(wrapper?.crcOk).toBe(true);
    expect([...(tryInflateZlib(wrapper?.bytes ?? new Uint8Array()) ?? [])]).toEqual([255, 0, 170, 85]);
  });

  it('leaves the stream alone when the setting is none or absent', () => {
    const zpl = '^XA^GFA,4,4,2,FF00AA55^FS^XZ';
    expect(applyBitmapCompression(zpl, undefined)).toBe(zpl);
    expect(applyBitmapCompression(zpl, 'none')).toBe(zpl);
  });

  it('skips RLE payloads and malformed headers instead of corrupting them', () => {
    const rle = '^XA^GFA,8,8,1,GG^FS^XZ';
    expect(compressGfaInZpl(rle)).toBe(rle);
    const odd = '^XA^GFA,4,4,2,FF0^FS^XZ';
    expect(compressGfaInZpl(odd)).toBe(odd);
    const zeroRow = '^XA^GFA,4,4,0,FF00^FS^XZ';
    expect(compressGfaInZpl(zeroRow)).toBe(zeroRow);
  });

  it('compresses multiple graphics in one stream', () => {
    const zpl = '^XA^GFA,2,2,1,FFFF^FS^GFA,2,2,1,0000^FS^XZ';
    const out = compressGfaInZpl(zpl);
    expect(out.match(/:Z64:/g)).toHaveLength(2);
  });

  it('ignores a payload that does not end at a command boundary', () => {
    const zpl = '^XA^GFA,2,2,1,FFFFX^XZ';
    expect(compressGfaInZpl(zpl)).toBe(zpl);
  });
});