import { describe, expect, it } from "vitest";
import { bytesToBase64, dotsAt, packDibRows, scaleMono } from "./localBitmap";

/** Builds a raster of `width` × `height` where (x, y) is ink when `ink` says so. */
function raster(width: number, height: number, ink: (x: number, y: number) => boolean) {
  const stride = Math.ceil(width / 8);
  const mono = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (ink(x, y)) mono[y * stride + (x >> 3)] = (mono[y * stride + (x >> 3)] ?? 0) | (0x80 >> (x & 7));
    }
  }
  return { width, height, mono };
}

const dot = (r: { width: number; mono: Uint8Array }, x: number, y: number): number => {
  const stride = Math.ceil(r.width / 8);
  return ((r.mono[y * stride + (x >> 3)] ?? 0) >> (7 - (x & 7))) & 1;
};

describe("scaleMono", () => {
  it("returns the same raster when the size already matches", () => {
    const src = raster(16, 4, (x) => x === 3);
    expect(scaleMono(src, 16, 4)).toBe(src);
  });

  it("copies dots instead of blending when it grows", () => {
    const src = raster(4, 2, (x, y) => x === 1 && y === 0);
    const out = scaleMono(src, 8, 4);
    // Nearest neighbour: source column 1 covers output columns 2 and 3.
    expect(dot(out, 2, 0)).toBe(1);
    expect(dot(out, 3, 0)).toBe(1);
    expect(dot(out, 0, 0)).toBe(0);
    expect(dot(out, 2, 2)).toBe(0);
  });

  it("keeps a full vertical bar a bar when it shrinks", () => {
    const src = raster(8, 8, (x) => x === 4);
    const out = scaleMono(src, 4, 4);
    expect([0, 1, 2, 3].map((y) => dot(out, 2, y))).toEqual([1, 1, 1, 1]);
  });
});

describe("packDibRows", () => {
  it("pads every row to a 4-byte boundary without touching the bits", () => {
    const src = raster(9, 2, (x, y) => x === 0 && y === 0);
    const packed = packDibRows(src);
    // 9 dots -> 2 bytes of ink, padded to 4 bytes a row.
    expect(packed.length).toBe(8);
    expect(packed[0]).toBe(0x80);
    expect(packed[1]).toBe(0);
    expect(packed[2]).toBe(0);
    expect(packed[3]).toBe(0);
    // The second row starts at byte 4 and is blank.
    expect(packed[4]).toBe(0);
  });

  it("puts row two at the padded stride, not the tight stride", () => {
    const src = raster(9, 2, (x, y) => x === 8 && y === 1);
    const packed = packDibRows(src);
    // Dot 8 lives in the second ink byte of row two.
    expect(packed[4]).toBe(0);
    expect(packed[5]).toBe(0x80);
  });

  it("leaves an empty raster empty", () => {
    const packed = packDibRows(raster(32, 1, () => false));
    expect(Array.from(packed)).toEqual([0, 0, 0, 0]);
  });
});

describe("bytesToBase64", () => {
  it("round-trips through atob", () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255, 128]);
    expect(atob(bytesToBase64(bytes))).toBe(String.fromCharCode(...bytes));
  });

  it("handles a buffer larger than one chunk", () => {
    const bytes = new Uint8Array(0x8000 + 7).fill(65);
    expect(bytesToBase64(bytes).length).toBe(Math.ceil(bytes.length / 3) * 4);
  });
});

describe("dotsAt", () => {
  it("converts millimetres at the target dpi", () => {
    expect(dotsAt(203, 100, 150)).toEqual({ width: 799, height: 1199 });
    expect(dotsAt(300, 100, 150)).toEqual({ width: 1181, height: 1772 });
  });

  it("never returns a zero dimension", () => {
    expect(dotsAt(203, 0, 0)).toEqual({ width: 1, height: 1 });
  });
});
