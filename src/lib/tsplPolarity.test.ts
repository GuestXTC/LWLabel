import { describe, expect, it } from "vitest";
import { tsplFromMono } from "./tspl";

/** 把程序发出的 TSPL 报文按规范解回来：BITMAP 数据段是原始字节，0=黑（会被打出来），1=白。 */
const decode = (data: Uint8Array) => {
  let ink = 0;
  for (const b of data) {
    for (let bit = 0; bit < 8; bit++) if (((b >> (7 - bit)) & 1) === 0) ink++;
  }
  return ink;
};

const text = (bytes: Uint8Array) =>
  Array.from(bytes)
    .map((b) => String.fromCharCode(b))
    .join("");

describe("TSPL 极性", () => {
  it("黑块以 0 发给打印机，背景以 1 发出去，且数据段是二进制不是 hex 文本", () => {
    // 16×16，左上 8×8 是墨（我们内部 1=黑）。
    const w = 16;
    const h = 16;
    const stride = w / 8;
    const mono = new Uint8Array(stride * h);
    for (let y = 0; y < 8; y++) mono[y * stride] = 0xff;

    const bytes = tsplFromMono({ width: w, height: h, mono }, { widthMm: 50, heightMm: 40 });
    const raw = text(bytes);
    const marker = "BITMAP 0,0,2,16,0,";
    const at = raw.indexOf(marker);
    expect(at).toBeGreaterThan(-1);
    const payload = bytes.subarray(at + marker.length, at + marker.length + stride * h);

    // 64 个黑点（8×8）发出去应是 64 个 0 位；整张 256 点里剩 192 个白点用 1 表示。
    expect(decode(payload)).toBe(64);
    // 首行第一个字节全黑 → 0x00，说明没有把墨当成白纸。
    expect(payload[0]).toBe(0x00);
    // 第 8 行起是白底：整行（2 字节）应是 0xff ff。
    expect(Array.from(payload.subarray(8 * stride, 8 * stride + 2))).toEqual([0xff, 0xff]);
  });
});
