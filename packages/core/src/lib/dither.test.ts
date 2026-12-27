import { describe, expect, it } from "vitest";
import { packMonoBits, toneLuminance, type DitherMode } from "./imageToZpl";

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

const MODES: DitherMode[] = ['none', 'floyd', 'ordered', 'atkinson', 'jarvis'];

describe('packMonoBits dithering', () => {
  it('keeps the plain threshold when dither is none', () => {
    expect(popcount(packMonoBits(grayPixels(16, 8, 10), 16, 8, 128))).toBe(16 * 8);
    expect(popcount(packMonoBits(grayPixels(16, 8, 250), 16, 8, 128))).toBe(0);
    expect(popcount(packMonoBits(grayPixels(16, 8, 120), 16, 8, 128))).toBe(16 * 8);
  });

  it('mixes dots for a flat mid-gray once dithering is on', () => {
    for (const mode of ['floyd', 'ordered', 'atkinson', 'jarvis'] as const) {
      const dots = popcount(packMonoBits(grayPixels(16, 8, 120), 16, 8, 128, mode));
      expect(dots, mode).toBeGreaterThan(0);
      expect(dots, mode).toBeLessThan(16 * 8);
    }
  });

  it('shapes luminance with brightness, contrast and gamma before thresholding', () => {
    expect(toneLuminance(128)).toBe(128);
    expect(toneLuminance(255, { gamma: 2 })).toBe(255);
    expect(toneLuminance(0, { gamma: 0.5 })).toBe(0);
    expect(toneLuminance(100, { contrast: 100 })).toBeLessThan(20);
    expect(toneLuminance(100, { brightness: 100 })).toBe(255);
    expect(toneLuminance(140, { gamma: 3 })).toBeGreaterThan(180);
    // Brightness pushes a mid-gray below/above the cut.
    expect(popcount(packMonoBits(grayPixels(8, 4, 200), 8, 4, 128, 'none', { brightness: -60 }))).toBe(32);
    expect(popcount(packMonoBits(grayPixels(8, 4, 100), 8, 4, 128, 'none', { brightness: 30 }))).toBe(0);
    // Gamma > 1 lifts mid-tones; gamma < 1 deepens them.
    expect(popcount(packMonoBits(grayPixels(8, 4, 140), 8, 4, 128, 'none', { gamma: 3 }))).toBe(0);
    expect(popcount(packMonoBits(grayPixels(8, 4, 100), 8, 4, 128, 'none', { gamma: 0.2 }))).toBe(32);
    // Neutral tone leaves the plain threshold untouched.
    expect(packMonoBits(grayPixels(8, 4, 120), 8, 4, 128, 'none', { brightness: 0, contrast: 0, gamma: 1 }))
      .toEqual(packMonoBits(grayPixels(8, 4, 120), 8, 4, 128));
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
