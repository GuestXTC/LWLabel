import { describe, expect, it } from "vitest";
import { printerCommandSet, tsplFromMono } from "./tspl";

const raster = (width: number, height: number, fill: (y: number, b: number) => number) => {
  const stride = Math.ceil(width / 8);
  const mono = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) for (let b = 0; b < stride; b++) mono[y * stride + b] = fill(y, b);
  return { width, height, mono };
};

/** 报文是按字节拼的，测试里用「文本 + 二进制」的混合视角看：文本部分当 ASCII 读，
 *  BITMAP 后面那一段（直到 CRLF）当原始字节读。 */
const text = (bytes: Uint8Array) =>
  Array.from(bytes)
    .map((b) => String.fromCharCode(b))
    .join("");

/** 取第 n 条 BITMAP 的数据段长度与首字节。 */
const bitmap = (bytes: Uint8Array, stride: number, rows: number, offset: number) => {
  const raw = text(bytes);
  const marker = `BITMAP 0,${offset},${stride},${rows},0,`;
  const at = raw.indexOf(marker);
  expect(at).toBeGreaterThan(-1);
  const start = at + marker.length;
  return bytes.subarray(start, start + stride * rows);
};

describe("tspl", () => {
  it("writes the media setup, one BITMAP band, and the copy count as raw bytes", () => {
    // 8 dots wide (1 byte), 3 rows.
    const bytes = tsplFromMono(raster(8, 3, (y) => [0x80, 0x0f, 0xff][y] ?? 0), { widthMm: 50, heightMm: 40, copies: 3 });
    const raw = text(bytes);
    expect(raw.startsWith("SIZE 50 mm,40 mm\r\n")).toBe(true);
    expect(raw).toContain("GAP 2 mm,0 mm");
    expect(raw).toContain("BITMAP 0,0,1,3,0,");
    expect(raw.trimEnd().endsWith("PRINT 3,1")).toBe(true);
    // 数据段是二进制：0x80/0x0f/0xff 取反成 0x7f/0xf0/0x00，不是 "800fff" 这种 hex 文本。
    expect(Array.from(bitmap(bytes, 1, 3, 0))).toEqual([0x7f, 0xf0, 0x00]);
  });

  it("splits a tall raster into bands that carry their own Y offset and row count", () => {
    const bytes = tsplFromMono(raster(8, 130, () => 0x01), { widthMm: 100, heightMm: 70, rowsPerBand: 64 });
    const raw = text(bytes);
    expect(raw).toContain("BITMAP 0,0,1,64,0,");
    expect(raw).toContain("BITMAP 0,64,1,64,0,");
    expect(raw).toContain("BITMAP 0,128,1,2,0,");
  });

  it("turns 1=ink into TSPL's 0=print, and keeps the row padding white", () => {
    // 12 dots wide: one full byte plus 4 used bits; bits 1 = ink in our raster.
    const bytes = tsplFromMono(raster(12, 1, () => 0xff), { widthMm: 50, heightMm: 40 });
    // 0xff 全是墨 → 取反成 0x00；行尾 4 个补位还原成 1（白），所以第二字节是 0x0f。
    expect(Array.from(bitmap(bytes, 2, 1, 0))).toEqual([0x00, 0x0f]);
  });

  it("keeps the density inside the TSPL range", () => {
    expect(text(tsplFromMono(raster(8, 1, () => 0), { widthMm: 50, heightMm: 40, density: 20 }))).toContain("DENSITY 15");
    expect(text(tsplFromMono(raster(8, 1, () => 0), { widthMm: 50, heightMm: 40, density: -3 }))).toContain("DENSITY 0");
  });

  it("picks TSPL for the QR/TSC family and ZPL for Zebra queues", () => {
    expect(printerCommandSet({ driver_name: "QR-588 LABEL", name: "100X70" })).toBe("tspl");
    expect(printerCommandSet({ driver_name: "TSC TE200", name: "label" })).toBe("tspl");
    expect(printerCommandSet({ driver_name: "ZDesigner ZD230-203dpi ZPL", name: "Zebra" })).toBe("zpl");
    expect(printerCommandSet({ driver_name: "Microsoft IPP Class Driver", name: "HP209DE8" })).toBe("zpl");
  });
});
