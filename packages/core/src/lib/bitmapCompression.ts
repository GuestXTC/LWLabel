/**
 * Optional wire compression for inline `^GFA` bitmaps.
 *
 * `^GFA` hex doubles every byte. Zebra's `:Z64:` wrapper ships the same bytes
 * zlib-compressed and base64-encoded with a CRC-16/XMODEM over the base64 text
 * (the inverse of the decoder in zplParser/decoders/gfa.ts). Only plain
 * format-A hex payloads are rewritten; RLE-compressed or verbatim/raw graphics
 * stay untouched so nothing is ever corrupted by an optimistic conversion.
 */
import { zlibSync } from 'fflate';
import { crc16Xmodem } from './zplParser/decoders/crc';
import type { BitmapCompression } from '../types/PrinterProfile';

/** `^GFA,<total>,<total>,<bytesPerRow>,<hex>` followed by another command or the end. */
const GFA_HEX_FIELD_RE = /\^GFA,(\d+),(\d+),(\d+),([0-9A-Fa-f]*)(?=\^|~|$)/g;

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length >> 1);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const byte of bytes) bin += String.fromCharCode(byte);
  return btoa(bin);
}

/** Rewrite one hex `^GFA` field into `:Z64:`; returns null when not convertible. */
export function compressGfaField(match: string): string | null {
  const m = /^\^GFA,(\d+),(\d+),(\d+),([0-9A-Fa-f]*)$/.exec(match);
  if (!m) return null;
  const total = Number(m[1]);
  const total2 = Number(m[2]);
  const bytesPerRow = Number(m[3]);
  const hex = m[4] ?? '';
  // Generated rasters repeat total for both count slots and pad hex to whole bytes.
  if (total !== total2 || total === 0 || bytesPerRow === 0 || hex.length !== total * 2) return null;
  if (total % bytesPerRow !== 0) return null;
  const bytes = hexToBytes(hex);
  const compressed = zlibSync(bytes, { level: 6 });
  const b64 = bytesToBase64(compressed);
  const crc = crc16Xmodem(b64).toString(16).padStart(4, '0').toUpperCase();
  return `^GFA,${total},${total},${bytesPerRow},:Z64:${b64}:${crc}`;
}

/** Convert every convertible hex `^GFA` in a ZPL stream to `:Z64:`. */
export function compressGfaInZpl(zpl: string): string {
  if (!zpl.includes('^GFA,')) return zpl;
  return zpl.replace(GFA_HEX_FIELD_RE, (whole) => compressGfaField(whole) ?? whole);
}

/** Apply the profile/design setting: `z64` compresses, anything else is a no-op. */
export function applyBitmapCompression(zpl: string, setting: BitmapCompression | undefined): string {
  return setting === 'z64' ? compressGfaInZpl(zpl) : zpl;
}