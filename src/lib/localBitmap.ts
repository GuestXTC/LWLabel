import type { MonoRaster } from "./labelRaster";

/** Nearest-neighbour rescale of a 1-bit raster, used when the target head runs at
 *  another dpi than the template. 1-bit leaves no room for interpolation, so a
 *  dot is copied rather than averaged; at the usual ×1.5 (203→300) this keeps
 *  barcode bars intact. */
export function scaleMono(raster: MonoRaster, width: number, height: number): MonoRaster {
  if (raster.width === width && raster.height === height) return raster;
  const srcStride = Math.ceil(raster.width / 8);
  const stride = Math.ceil(width / 8);
  const mono = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const sy = Math.min(raster.height - 1, Math.floor((y * raster.height) / height));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(raster.width - 1, Math.floor((x * raster.width) / width));
      if (((raster.mono[sy * srcStride + (sx >> 3)] ?? 0) & (0x80 >> (sx & 7))) !== 0) {
        mono[y * stride + (x >> 3)] = (mono[y * stride + (x >> 3)] ?? 0) | (0x80 >> (x & 7));
      }
    }
  }
  return { width, height, mono };
}

/** Repacks 8-dot rows into the 4-byte-aligned rows a 1-bit Windows DIB expects.
 *  Bit 1 stays ink: the GDI palette is declared white/black so the bit order is
 *  the same as the raster's. */
export function packDibRows(raster: MonoRaster): Uint8Array {
  const srcStride = Math.ceil(raster.width / 8);
  const dstStride = Math.ceil(raster.width / 32) * 4;
  const out = new Uint8Array(dstStride * raster.height);
  for (let y = 0; y < raster.height; y++) {
    out.set(raster.mono.subarray(y * srcStride, y * srcStride + srcStride), y * dstStride);
  }
  return out;
}

/** Base64 for the IPC hop, chunked so a large label cannot blow the stack. */
export function bytesToBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK)));
  }
  return btoa(chunks.join(""));
}

/** The raster's size in dots at `dpi` for a label of `widthMm` × `heightMm`. */
export function dotsAt(dpi: number, widthMm: number, heightMm: number): { width: number; height: number } {
  return {
    width: Math.max(1, Math.round((widthMm / 25.4) * dpi)),
    height: Math.max(1, Math.round((heightMm / 25.4) * dpi)),
  };
}
