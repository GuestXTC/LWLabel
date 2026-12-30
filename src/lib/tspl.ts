import type { MonoRaster } from "./labelRaster";

/** Command set a label printer speaks. Zebra-compatible queues take ZPL; the QR/TSC family
 *  (and its clones) take TSPL. A queue whose driver says neither keeps the old ZPL path. */
export type PrinterCommandSet = "zpl" | "tspl";

const TSPL_DRIVERS = [
  "tspl", "tsc", "qr-", "qr ", "godex", "argox", "xprinter", "hprt", "gainscha",
  "sato", "citizen", "cab ", "deli", "zebra?tspl", "t600", "t450", "g500",
];

/** Picks the command set from the driver name (and, as a weak hint, the queue name). */
export function printerCommandSet(printer: { driver_name: string; name: string }): PrinterCommandSet {
  const text = `${printer.driver_name} ${printer.name}`.toLowerCase();
  return TSPL_DRIVERS.some((v) => text.includes(v)) ? "tspl" : "zpl";
}

export interface TsplOptions {
  widthMm: number;
  heightMm: number;
  /** Label gap in mm; 2 mm is the usual die-cut gap for 50x40 / 100x70 stock. */
  gapMm?: number;
  copies?: number;
  /** Thermal darkness 0–15; 8 is the 203 dpi default most TSPL printers ship with. */
  density?: number;
  /** Print speed in inches per second (TSPL SPEED). Emitted when set. */
  speedIps?: number;
  /** Enable peel-off mode (SET PEEL ON). Defaults to off. */
  peel?: boolean;
  /** Cutter mode: "off" | "batch" (cut at job end) | "label" (cut every label). */
  cutter?: "off" | "batch" | "label";
  /** Media stop position offset relative to tear/peel bar in mm (TSPL OFFSET). */
  offsetMm?: number;
  /** Rows per BITMAP command. One band is one raw payload, so the band size only bounds how
   *  much data a single command line carries (32 rows ≈ 3 KB on a 100 mm label). */
  rowsPerBand?: number;
}

const CRLF = new Uint8Array([0x0d, 0x0a]);

/** TSPL 的 BITMAP 是「0=打印，1=白纸」，与 ZPL ^GF / 我们内部的 1=黑 正好相反。
 *  发送前整体取反；行尾不足一字节的补位要还原成 1（白），否则标签右边会多出一条黑边。 */
const flipByte = (v: number): number => 0xff ^ v;
const padMask = (width: number): number => {
  const rest = width % 8;
  return rest === 0 ? 0 : (1 << (8 - rest)) - 1;
};

/** The raster as a TSPL job: a 1:1 BITMAP of the label, so Chinese text, tables, fonts and
 *  images all print exactly as drawn — no ZPL→TSPL translation of commands or font names.
 *
 *  返回的是**字节流**：BITMAP 的数据段必须是原始二进制（0=打印），不是 ASCII 十六进制串——
 *  按 hex 发出去，打印机会把 "30 66 66" 这些字符当点位来打，出来就是满屏条纹／全黑。 */
export function tsplFromMono(raster: MonoRaster, opts: TsplOptions): Uint8Array {
  const gapMm = opts.gapMm ?? 2;
  const copies = Math.max(1, Math.round(opts.copies ?? 1));
  const density = Math.min(15, Math.max(0, Math.round(opts.density ?? 8)));
  const rowsPerBand = Math.max(1, Math.min(raster.height, Math.round(opts.rowsPerBand ?? 32)));
  const stride = Math.ceil(raster.width / 8);
  const pad = padMask(raster.width);
  const enc = new TextEncoder();

  const cutterLine = opts.cutter === "batch" ? "SET CUTTER BATCH" : opts.cutter === "label" ? "SET CUTTER ON" : "SET CUTTER OFF";
  const header = [
    `SIZE ${opts.widthMm} mm,${opts.heightMm} mm`,
    `GAP ${gapMm} mm,0 mm`,
    `DIRECTION 0,0`,
    `REFERENCE 0,0`,
    `OFFSET ${opts.offsetMm ?? 0} mm`,
    opts.peel ? "SET PEEL ON" : "SET PEEL OFF",
    cutterLine,
    ...(opts.speedIps !== undefined ? [`SPEED ${opts.speedIps}`] : []),
    `DENSITY ${density}`,
    `CLS`,
  ].map((line) => `${line}\r\n`).join("");
  // TSPL 的 PRINT m,n：m 是「序列号套数」，n 是「每套份数」。重复打同一张要用 n（TSPL 手册：
  // PRINT 1,20 = 同一内容 20 张）；写成 PRINT 份数,1 在 QR-588 这类机器上只出一张。
  const footer = `PRINT 1,${copies}\r\n`;

  const headBytes = enc.encode(header);
  const tailBytes = enc.encode(footer);
  // 每条 BITMAP 的指令头 + 原始数据 + CRLF
  const bands: { head: Uint8Array; data: Uint8Array }[] = [];
  for (let y = 0; y < raster.height; y += rowsPerBand) {
    const rows = Math.min(rowsPerBand, raster.height - y);
    const data = new Uint8Array(stride * rows);
    for (let r = 0; r < rows; r++) {
      const base = (y + r) * stride;
      for (let b = 0; b < stride; b++) {
        const last = b === stride - 1 ? pad : 0;
        data[r * stride + b] = (flipByte(raster.mono[base + b] ?? 0) | last) & 0xff;
      }
    }
    bands.push({ head: enc.encode(`BITMAP 0,${y},${stride},${rows},0,`), data });
  }

  const total =
    headBytes.length +
    tailBytes.length +
    bands.reduce((n, band) => n + band.head.length + band.data.length + CRLF.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  out.set(headBytes, at);
  at += headBytes.length;
  for (const band of bands) {
    out.set(band.head, at);
    at += band.head.length;
    out.set(band.data, at);
    at += band.data.length;
    out.set(CRLF, at);
    at += CRLF.length;
  }
  out.set(tailBytes, at);
  return out;
}
