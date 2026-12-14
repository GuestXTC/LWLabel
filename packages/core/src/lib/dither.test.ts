import { describe, expect, it } from "vitest";
import { packMonoBits, type DitherMode } from "./imageToZpl";

/** w×h solid-gray RGBA buffer, paddedWidth stride. */
function grayPixels(w: number, h: number, value: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = value;
    out[i * 4 + 1] = value;
    out[i * 4 + 2] = value;
    out[i * 4 + 3] = 255;
  }
  return out;
}

function popcount(bytes: Uint8Array): number {
  let n = 0;
  for (const b of bytes) n += b.toString(2).replace(/0/g, '').length;
  return n;
}

const MODES: DitherMode[] = ['none', 'floyd', 'ordered'];

describe('packMonoBits dithering', () => {
  it('keeps the plain threshold when dither is none', () => {
    expect(popcount(packMonoBits(grayPixels(16, 8, 10), 16, 8, 128))).toBe(16 * 8);
    expect(popcount(packMonoBits(grayPixels(16, 8, 250), 16, 8, 128))).toBe(0);
    expect(popcount(packMonoBits(grayPixels(16, 8, 120), 16, 8, 128))).toBe(16 * 8);
  });

  it('mixes dots for a flat mid-gray once dithering is on', () => {
    for (const mode of ['floyd', 'ordered'] as const) {
      const dots = popcount(packMonoBits(grayPixels(16, 8, 120), 16, 8, 128, mode));
      expect(dots, mode).toBeGreaterThan(0);
      expect(dots, mode).toBeLessThan(16 * 8);
    }
  });

  it('is deterministic for preview/print parity', () => {
    for (const mode of MODES) {
      const a = packMonoBits(grayPixels(24, 8, 100), 24, 8, 128, mode);
      const b = packMonoBits(grayPixels(24, 8, 100), 24, 8, 128, mode);
      expect([...a]).toEqual([...b]);
    }
  });

  it('never inks blank rows of an all-white image', () => {
    for (const mode of MODES) {
      expect(popcount(packMonoBits(grayPixels(8, 4, 255), 8, 4, 128, mode))).toBe(0);
    }
  });

  it('fills an all-black image under every mode', () => {
    for (const mode of MODES) {
      expect(popcount(packMonoBits(grayPixels(8, 4, 0), 8, 4, 128, mode))).toBe(8 * 4);
    }
  });
});
