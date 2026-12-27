import type { LabelObject } from "@lwlabel/core/types/Group";

/**
 * Frozen golden label corpus for the print-channel regression suite.
 *
 * All coordinates are model dots at 8 dpmm / 203 dpi. For the 300, 406 and
 * 600 dpi runs the harness scales geometry by dpmm / 8, which keeps the
 * physical label (mm) identical while exercising every dot-level renderer at
 * the density real printers use. Samples deliberately cover the categories
 * from the P3-5 plan: 50x40, 100x70, A4 imposition, GS1-128, UDI, long
 * product names, reverse panels, serial templates, image placeholders,
 * reprints, 1D/2D symbologies, rotation, shapes, tables and CJK copy.
 */
export interface GoldenSample {
  id: string;
  title: string;
  widthMm: number;
  heightMm: number;
  objects: LabelObject[];
  tags: string[];
}

type Obj = LabelObject;
const o = (v: Record<string, unknown>): Obj => v as unknown as Obj;

function text(
  id: string,
  x: number,
  y: number,
  content: string,
  fontHeight: number,
  extra: Record<string, unknown> = {},
): Obj {
  return o({
    id,
    type: "text",
    x,
    y,
    props: {
      content,
      fontHeight,
      fontWidth: 0,
      rotation: "N",
      ...extra,
    },
  });
}

function box(
  id: string,
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Record<string, unknown> = {},
): Obj {
  return o({
    id,
    type: "box",
    x,
    y,
    props: {
      width,
      height,
      thickness: 3,
      filled: false,
      color: "B",
      rounding: 0,
      ...extra,
    },
  });
}

function code128(id: string, x: number, y: number, content: string, height = 60, moduleWidth = 2): Obj {
  return o({
    id,
    type: "code128",
    x,
    y,
    props: { content, height, moduleWidth, printInterpretation: false, checkDigit: false, rotation: "N" },
  });
}

function qr(id: string, x: number, y: number, content: string, magnification = 3): Obj {
  return o({
    id,
    type: "qrcode",
    x,
    y,
    props: { content, magnification, errorCorrection: "M", model: 2, rotation: "N" },
  });
}

export const goldenSamples: GoldenSample[] = [
  {
    id: "ship-50x40",
    title: "50x40 shipping mark",
    widthMm: 50,
    heightMm: 40,
    tags: ["50x40", "code128"],
    objects: [
      box("b1", 12, 12, 376, 296, { thickness: 4 }),
      text("t1", 28, 28, "LWLABEL SHIP", 28),
      text("t2", 28, 68, "ORDER 2026-1227", 18),
      code128("c1", 28, 120, "SHIP261227", 80, 2),
      text("t3", 28, 232, "Suzhou -> EU", 20),
    ],
  },
  {
    id: "warehouse-100x70",
    title: "100x70 warehouse label",
    widthMm: 100,
    heightMm: 70,
    tags: ["100x70", "qr", "code128"],
    objects: [
      box("b1", 16, 16, 768, 528, { thickness: 4 }),
      text("t1", 36, 32, "WAREHOUSE RECEIPT", 30),
      qr("q1", 36, 96, "WH-2026-12-27-BIN-A17", 4),
      text("t2", 260, 110, "LOC A-17-03", 34),
      text("t3", 260, 160, "LOT 261227", 22),
      text("t4", 260, 196, "QTY 120 PCS", 22),
      code128("c1", 36, 360, "WH202612270017", 80, 2),
      text("t5", 36, 470, "SCAN TO RECEIVE", 22),
    ],
  },
  {
    id: "a4-imposition-sheet",
    title: "A4 3x4 imposition sheet",
    widthMm: 210,
    heightMm: 297,
    tags: ["A4", "imposition", "multi-up"],
    objects: (() => {
      const out: Obj[] = [text("hdr", 40, 30, "A4 IMPOSITION 3x4 / 12 UP", 28)];
      const cols = 3;
      const rows = 4;
      const cellW = 500;
      const cellH = 540;
      const gapX = 40;
      const gapY = 36;
      const startX = 40;
      const startY = 96;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const n = r * cols + c + 1;
          const x = startX + c * (cellW + gapX);
          const y = startY + r * (cellH + gapY);
          out.push(box(`cell-${n}`, x, y, cellW, cellH, { thickness: 3 }));
          out.push(text(`cell-title-${n}`, x + 18, y + 18, `LABEL ${String(n).padStart(2, "0")}`, 26));
          out.push(text(`cell-sub-${n}`, x + 18, y + 58, `BATCH A4-${n}`, 16));
          if (n === 1 || n === 6 || n === 12) {
            out.push(code128(`cell-bc-${n}`, x + 18, y + 110, `A4CELL${String(n).padStart(2, "0")}`, 60, 2));
          } else {
            out.push(box(`cell-photo-${n}`, x + 18, y + 110, 190, 120, { thickness: 2 }));
            out.push(text(`cell-sku-${n}`, x + 230, y + 130, `SKU-${9000 + n}`, 20));
          }
        }
      }
      return out;
    })(),
  },
  {
    id: "gs1-shipping-100x60",
    title: "GS1-128 logistic label",
    widthMm: 100,
    heightMm: 60,
    tags: ["GS1-128", "logistics"],
    objects: [
      box("b1", 16, 16, 768, 448, { thickness: 3 }),
      text("t1", 32, 30, "GS1-128 LOGISTIC", 24),
      code128("c1", 32, 78, "GS1-09501101530003", 92, 2),
      text("t2", 32, 188, "(01) 09501101530003", 20),
      text("t3", 32, 220, "EXP 2027-12-31  LOT L2612", 18),
      box("s1", 32, 268, 320, 160, { thickness: 2 }),
      text("t4", 48, 290, "SSCC / PALLET", 20),
      text("t5", 48, 330, "PALLET-0071", 26),
    ],
  },
  {
    id: "udi-device-60x40",
    title: "UDI medical device label",
    widthMm: 60,
    heightMm: 40,
    tags: ["UDI", "qr"],
    objects: [
      box("b1", 12, 12, 456, 296, { thickness: 3 }),
      qr("q1", 24, 30, "https://example.invalid/udi/0109512345678902", 3),
      text("t1", 190, 30, "UDI-DI", 22),
      text("t2", 190, 62, "09512345678902", 18),
      text("t3", 190, 88, "LOT A2612", 16),
      text("t4", 190, 110, "EXP 2028-11", 16),
      text("t5", 24, 244, "(01)09512345678902", 16),
      text("t6", 24, 268, "STERILE R  Rx only", 14),
    ],
  },
  {
    id: "long-product-name-100x50",
    title: "Long wrapped product name",
    widthMm: 100,
    heightMm: 50,
    tags: ["long-name", "text-block"],
    objects: [
      box("b1", 16, 16, 768, 368, { thickness: 3 }),
      text("t1", 34, 34, "High-Temperature Polyimide Film Adhesive Tape 50mm x 33m", 30, {
        textMode: "fb",
        blockWidth: 720,
      }),
      text("t2", 34, 150, "MODEL PI-5050 / 3M-COMPATIBLE", 22),
      code128("c1", 34, 200, "PI5050-33M", 70, 2),
      text("t3", 34, 314, "Vendor: LW Materials  Origin: CN", 18),
    ],
  },
  {
    id: "reverse-panel-70x50",
    title: "White-on-black reverse panel",
    widthMm: 70,
    heightMm: 50,
    tags: ["reverse", "contrast"],
    objects: [
      box("bg", 16, 16, 528, 368, { filled: true, thickness: 3, color: "B", rounding: 2 }),
      text("t1", 40, 46, "FRAGILE", 56, { reverse: true }),
      text("t2", 40, 126, "DO NOT STACK", 34, { reverse: true }),
      text("t3", 40, 188, "THIS SIDE UP", 30, { reverse: true }),
      box("c1bg", 34, 256, 350, 76, { filled: true, thickness: 1, color: "W" }),
      code128("c1", 40, 262, "FRAGILE-0007", 64, 2),
    ],
  },
  {
    id: "serial-template-50x30",
    title: "Serial number template",
    widthMm: 50,
    heightMm: 30,
    tags: ["serial", "template"],
    objects: [
      box("b1", 12, 12, 376, 216, { thickness: 3 }),
      text("t1", 26, 26, "SERIAL", 20),
      text("t2", 26, 58, "SN:{seq}", 34),
      code128("c1", 26, 118, "SN000001", 64, 2),
    ],
  },
  {
    id: "photo-placeholder-80x60",
    title: "Image placeholder label",
    widthMm: 80,
    heightMm: 60,
    tags: ["image", "photo"],
    objects: [
      box("b1", 16, 16, 608, 448, { thickness: 3 }),
      o({
        id: "img1",
        type: "image",
        x: 36,
        y: 40,
        props: { imageId: "golden-photo", widthDots: 260, heightDots: 180, threshold: 128, dither: "none" },
      }),
      text("t1", 330, 44, "PHOTO", 28),
      text("t2", 330, 86, "PART IMG-8842", 20),
      text("t3", 330, 118, "QTY 2", 20),
      code128("c1", 36, 280, "IMG8842-A", 68, 2),
      text("t4", 36, 386, "PHOTO REFERENCE ONLY", 18),
    ],
  },
  {
    id: "reprint-60x40",
    title: "Reprint duplicate label",
    widthMm: 60,
    heightMm: 40,
    tags: ["reprint", "audit"],
    objects: [
      box("b1", 12, 12, 456, 296, { thickness: 3 }),
      text("t1", 26, 26, "REPRINT", 36),
      text("t2", 26, 82, "COPY 2 OF 3", 24),
      code128("c1", 26, 132, "ORIG-000123", 76, 2),
      text("t3", 26, 246, "REASON: DAMAGED", 16),
    ],
  },
  {
    id: "retail-ean13-60x40",
    title: "Retail EAN-13 label",
    widthMm: 60,
    heightMm: 40,
    tags: ["EAN-13", "retail"],
    objects: [
      box("b1", 12, 12, 456, 296, { thickness: 3 }),
      text("t1", 28, 28, "RETAIL UNIT", 24),
      o({
        id: "e1",
        type: "ean13",
        x: 48,
        y: 96,
        props: {
          content: "590123412345",
          height: 100,
          moduleWidth: 2,
          printInterpretation: true,
          checkDigit: false,
          rotation: "N",
        },
      }),
      text("t2", 28, 236, "RRP 19.90", 20),
    ],
  },
  {
    id: "asset-code39-70x30",
    title: "Asset tag Code 39",
    widthMm: 70,
    heightMm: 30,
    tags: ["Code39", "asset"],
    objects: [
      box("b1", 12, 12, 536, 216, { thickness: 3 }),
      text("t1", 26, 24, "IT ASSET", 20),
      o({
        id: "c1",
        type: "code39",
        x: 26,
        y: 64,
        props: { content: "ASSET-0042", height: 72, moduleWidth: 2, printInterpretation: false, checkDigit: false, rotation: "N" },
      }),
      text("t2", 26, 158, "PROPERTY OF LW", 18),
    ],
  },
  {
    id: "datamatrix-part-50x40",
    title: "DataMatrix part label",
    widthMm: 50,
    heightMm: 40,
    tags: ["DataMatrix", "part"],
    objects: [
      box("b1", 12, 12, 376, 296, { thickness: 3 }),
      o({
        id: "d1",
        type: "datamatrix",
        x: 28,
        y: 40,
        props: { content: "PART-8842-LOT-07", dimension: 4, quality: 200, rotation: "N", gs1: false },
      }),
      text("t1", 180, 46, "PART", 18),
      text("t2", 180, 76, "8842", 28),
      text("t3", 180, 116, "LOT 07", 20),
      text("t4", 28, 200, "QTY 50 PCS", 22),
    ],
  },
  {
    id: "rotated-instructions-80x50",
    title: "Rotated text and rule",
    widthMm: 80,
    heightMm: 50,
    tags: ["rotation", "line"],
    objects: [
      box("b1", 16, 16, 608, 368, { thickness: 3 }),
      text("t1", 40, 40, "LIFT HERE", 30),
      text("t2", 560, 60, "SIDE A", 30, { rotation: "R" }),
      o({
        id: "l1",
        type: "line",
        x: 40,
        y: 150,
        props: { length: 420, thickness: 4, angle: 0, color: "B" },
      }),
      text("t3", 40, 190, "KEEP DRY", 26),
      code128("c1", 40, 250, "ROT-8090", 64, 2),
    ],
  },
  {
    id: "shapes-gallery-80x60",
    title: "Shape primitives gallery",
    widthMm: 80,
    heightMm: 60,
    tags: ["shapes", "rounding"],
    objects: [
      box("b1", 24, 24, 180, 100, { thickness: 5, rounding: 2 }),
      box("b2", 230, 24, 180, 100, { filled: true, thickness: 5 }),
      o({
        id: "el1",
        type: "ellipse",
        x: 28,
        y: 160,
        props: { width: 180, height: 120, thickness: 5, filled: false, color: "B" },
      }),
      o({
        id: "l1",
        type: "line",
        x: 250,
        y: 170,
        props: { length: 150, thickness: 6, angle: 45, color: "B" },
      }),
      text("t1", 440, 40, "BOX", 24),
      text("t2", 440, 84, "FILL", 24),
      text("t3", 440, 170, "ELLIPSE", 20),
      text("t4", 440, 210, "LINE 45", 20),
      text("t5", 28, 330, "PRIMITIVES 80x60", 30),
    ],
  },
  {
    id: "table-bom-100x60",
    title: "BOM table label",
    widthMm: 100,
    heightMm: 60,
    tags: ["table", "grid"],
    objects: (() => {
      const out: Obj[] = [text("hdr", 30, 24, "BILL OF MATERIALS", 26)];
      const x0 = 30;
      const y0 = 74;
      const rowH = 62;
      const cols = [0, 160, 420, 550, 738];
      const rows = ["ITEM", "PART", "QTY", "LOC"];
      const values: string[][] = [
        ["01", "PI-5050", "20", "A1"],
        ["02", "ADH-33M", "04", "B2"],
        ["03", "CORE-3IN", "04", "C3"],
      ];
      for (let r = 0; r <= values.length; r++) {
        out.push(box(`row-${r}`, x0, y0 + r * rowH, 738, rowH, { thickness: 2 }));
      }
      for (let c = 1; c < cols.length; c++) {
        out.push({
          id: `vline-${c}`,
          type: "line",
          x: x0 + (cols[c] ?? 0),
          y: y0,
          props: { length: rowH * (values.length + 1), thickness: 2, angle: 90, color: "B" },
        } as unknown as Obj);
      }
      out.push(text("rh", x0 + 8, y0 + 18, rows[0] ?? "", 18));
      out.push(text("rh1", x0 + 168, y0 + 18, rows[1] ?? "", 18));
      out.push(text("rh2", x0 + 428, y0 + 18, rows[2] ?? "", 18));
      out.push(text("rh3", x0 + 558, y0 + 18, rows[3] ?? "", 18));
      values.forEach((row, i) => {
        const y = y0 + (i + 1) * rowH + 18;
        out.push(text(`r${i}c0`, x0 + 8, y, row[0] ?? "", 18));
        out.push(text(`r${i}c1`, x0 + 168, y, row[1] ?? "", 18));
        out.push(text(`r${i}c2`, x0 + 428, y, row[2] ?? "", 18));
        out.push(text(`r${i}c3`, x0 + 558, y, row[3] ?? "", 18));
      });
      return out;
    })(),
  },
  {
    id: "chinese-product-80x50",
    title: "Chinese product label",
    widthMm: 80,
    heightMm: 50,
    tags: ["CJK", "code128"],
    objects: [
      box("b1", 16, 16, 608, 368, { thickness: 3 }),
      text("t1", 34, 36, "产品名称：热敏标签纸", 32),
      text("t2", 34, 90, "50x40mm / 1000pcs", 22),
      code128("c1", 34, 146, "CN-5040-1000", 76, 2),
      text("t3", 34, 272, "批号：20261227", 22),
      text("t4", 34, 310, "执行标准：GB/T 2828.1", 18),
    ],
  },
  {
    id: "dense-small-text-70x45",
    title: "Dense small-print label",
    widthMm: 70,
    heightMm: 45,
    tags: ["dense", "small-text"],
    objects: [
      box("b1", 12, 12, 536, 336, { thickness: 2 }),
      text("l1", 24, 24, "1. STORE IN COOL DRY PLACE", 16),
      text("l2", 24, 48, "2. AVOID DIRECT SUNLIGHT", 16),
      text("l3", 24, 72, "3. DO NOT PUNCTURE OR CRUSH", 16),
      text("l4", 24, 96, "4. USE BEFORE EXPIRY DATE", 16),
      text("l5", 24, 120, "5. KEEP OUT OF REACH OF CHILDREN", 16),
      text("l6", 24, 144, "6. DISPOSE PER LOCAL RULES", 16),
      code128("c1", 24, 196, "DENSE-70-45-0001", 72, 2),
      text("t1", 24, 300, "LOT D261227 / MADE IN CN", 16),
    ],
  },
  {
    id: "two-column-locator-100x50",
    title: "Two-bin locator label",
    widthMm: 100,
    heightMm: 50,
    tags: ["multi-barcode", "bin"],
    objects: [
      box("b1", 16, 16, 368, 368, { thickness: 3 }),
      box("b2", 416, 16, 368, 368, { thickness: 3 }),
      text("t1", 32, 32, "BIN A-01", 28),
      code128("c1", 32, 96, "BINA01", 84, 2),
      text("t2", 32, 246, "PICK FIRST", 20),
      text("t3", 432, 32, "BIN B-02", 28),
      code128("c2", 432, 96, "BINB02", 84, 2),
      text("t4", 432, 246, "OVERFLOW", 20),
    ],
  },
  {
    id: "fnsku-qr-60x40",
    title: "FNSKU QR compliance label",
    widthMm: 60,
    heightMm: 40,
    tags: ["FNSKU", "QR", "compliance"],
    objects: [
      box("b1", 12, 12, 456, 296, { thickness: 3 }),
      qr("q1", 24, 30, "X001ABCDEF", 3),
      text("t1", 176, 36, "FNSKU", 22),
      text("t2", 176, 70, "X001ABCDEF", 18),
      text("t3", 176, 100, "NEW", 16),
      text("t4", 24, 216, "FBA 2026-Q4", 18),
    ],
  },
];

/** Categories the suite must cover (asserted by the golden test so a future
 *  edit cannot silently drop a required scenario). */
export const GOLDEN_REQUIRED_TAGS = [
  "50x40",
  "100x70",
  "A4",
  "GS1-128",
  "UDI",
  "long-name",
  "reverse",
  "serial",
  "image",
  "reprint",
] as const;

/** Four representative head densities: 203, 300, 406 and 600 dpi. */
export const GOLDEN_DPMMS = [8, 12, 16, 24] as const;

export function dpiOf(dpmm: number): number {
  return Math.round(dpmm * 25.4);
}