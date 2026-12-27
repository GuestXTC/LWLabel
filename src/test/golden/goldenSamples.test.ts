import { describe, it, expect, afterAll } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { generateZPL } from "@lwlabel/core/lib/zplGenerator";
import { importZplText } from "@lwlabel/core/lib/zplImportService";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import {
  goldenSamples,
  GOLDEN_DPMMS,
  GOLDEN_REQUIRED_TAGS,
  dpiOf,
  type GoldenSample,
} from "./goldenSamples";
import { renderGoldenSample, scaleObjectsForDpmm } from "./goldenRenderer";
import {
  extractPdfRaster,
  parseTsplRaster,
  roundTripGdiRaster,
  scanBarcodeInRaster,
  pdfOfRaster,
  tsplOfRaster,
  type ScanRecord,
} from "./goldenChannels";

const ROOT = process.cwd();
const BASE_DIR = path.join(ROOT, "tests/golden/baselines");
const DIFF_DIR = path.join(ROOT, "tests/golden/__diffs__");
const RECORD_PATH = path.join(ROOT, "tests/golden/scan-records.json");
const UPDATE = process.env.GOLDEN_UPDATE === "1";

if (!fs.existsSync(BASE_DIR)) fs.mkdirSync(BASE_DIR, { recursive: true });
if (!fs.existsSync(DIFF_DIR)) fs.mkdirSync(DIFF_DIR, { recursive: true });

interface ChannelRecord {
  sample: string;
  dpmm: number;
  dpi: number;
  size: { widthMm: number; heightMm: number; width: number; height: number };
  pixelDiff: { pixels: number; ratio: number };
  zpl: { fields: number; anchors: number; maxPositionErrorMm: number; roundTripObjects: number };
  tspl: { commands: number; exact: boolean };
  gdi: { packedBytes: number; aligned: boolean; exact: boolean };
  pdf: { bytes: number; exact: boolean };
  scans: ScanRecord[];
}

const records: ChannelRecord[] = [];

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}


async function checkSampleDensity(sample: GoldenSample, dpmm: number): Promise<ChannelRecord> {
  const render = await renderGoldenSample(sample, dpmm);
  const { raster, png, barcodes } = render;
  const expectedWidth = Math.round(sample.widthMm * dpmm);
  const expectedHeight = Math.round(sample.heightMm * dpmm);
  expect(raster.width).toBe(expectedWidth);
  expect(raster.height).toBe(expectedHeight);

  // PNG channel: compare the thresholded render against the frozen baseline
  // with pixelmatch. Both sides are 1-bit rasters, so any drift is real.
  const basePath = path.join(BASE_DIR, `${sample.id}-${dpmm}.png`);
  if (UPDATE) {
    fs.writeFileSync(basePath, png);
  }
  expect(fs.existsSync(basePath), `Missing golden baseline ${path.basename(basePath)} — run GOLDEN_UPDATE=1 pnpm golden`).toBe(true);
  const baseline = PNG.sync.read(fs.readFileSync(basePath));
  const current = PNG.sync.read(png);
  expect(current.width).toBe(baseline.width);
  expect(current.height).toBe(baseline.height);
  const diff = new PNG({ width: baseline.width, height: baseline.height });
  const diffPixels = pixelmatch(baseline.data, current.data, diff.data, baseline.width, baseline.height, {
    threshold: 0.1,
  });
  const ratio = diffPixels / (baseline.width * baseline.height);
  if (diffPixels > 0 && !UPDATE) {
    fs.writeFileSync(path.join(DIFF_DIR, `${sample.id}-${dpmm}-diff.png`), PNG.sync.write(diff));
    fs.writeFileSync(path.join(DIFF_DIR, `${sample.id}-${dpmm}-current.png`), png);
  }
  expect(ratio, `pixel diff ${diffPixels}/${baseline.width * baseline.height}`).toBeLessThanOrEqual(0.01);

  // TSPL channel: binary BITMAP stream → raster, exact dot parity.
  const tspl = tsplOfRaster(raster, sample.widthMm, sample.heightMm);
  const parsedTspl = parseTsplRaster(tspl);
  expect(parsedTspl.widthMm).toBe(sample.widthMm);
  expect(parsedTspl.heightMm).toBe(sample.heightMm);
  const tsplExact =
    parsedTspl.raster.height === raster.height &&
    parsedTspl.raster.mono.length === raster.mono.length &&
    bytesEqual(parsedTspl.raster.mono, raster.mono);
  expect(tsplExact, "TSPL BITMAP round-trip must be bit-exact").toBe(true);

  // GDI channel: 4-byte row alignment pack/unpack round-trip.
  const gdi = roundTripGdiRaster(raster);
  expect(gdi.aligned).toBe(true);
  const gdiExact = gdi.raster.width === raster.width && bytesEqual(gdi.raster.mono, raster.mono);
  expect(gdiExact, "GDI packed DIB rows must round-trip exactly").toBe(true);

  // PDF channel: writePdf's embedded 1-bit image must match the raster.
  const pdf = pdfOfRaster(raster, sample.widthMm, sample.heightMm);
  const pdfRaster = extractPdfRaster(pdf);
  expect(pdfRaster.width).toBe(raster.width);
  expect(pdfRaster.height).toBe(raster.height);
  const pdfExact = bytesEqual(pdfRaster.mono, raster.mono);
  expect(pdfExact, "PDF embedded image must match the raster").toBe(true);

  // ZPL channel: fields, anchors and import round-trip.
  const scaled = scaleObjectsForDpmm(sample.objects, dpmm);
  const label = { widthMm: sample.widthMm, heightMm: sample.heightMm, dpmm } as unknown as LabelConfig;
  const zpl = generateZPL(label, scaled);
  expect(zpl).toContain("^XA");
  expect(zpl).toContain("^XZ");
  expect(zpl).toContain(`^PW${expectedWidth}`);
  expect(zpl).toContain(`^LL${expectedHeight}`);
  const anchors = [...zpl.matchAll(/\^F[OT](\d+),(\d+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
  const nonImage = scaled.filter((obj) => obj.type !== "image");
  expect(anchors.length).toBeGreaterThanOrEqual(nonImage.length);
  const imported = importZplText(zpl, dpmm, label);
  expect(imported.unbalanced).toBeNull();
  expect(imported.pages.length).toBeGreaterThanOrEqual(1);
  const importedObjects = imported.pages[0]?.objects ?? [];
  const roundTripObjects = importedObjects.length;
  expect(roundTripObjects).toBeGreaterThanOrEqual(nonImage.length);
  // Position error: each design object must come back from the emitted ZPL
  // at the same anchor (line-as-^GB may import as a box; type families are
  // matched explicitly). Tolerance is the plan's 0.3 mm placement budget.
  let maxErrDots = 0;
  let worst = "";
  const compatible = (a: string, b: string): boolean =>
    a === b || (a === "line" && b === "box") || (a === "box" && b === "line");
  for (const obj of nonImage) {
    const candidates = importedObjects.filter((imp) => compatible(obj.type, imp.type));
    expect(candidates.length, `round-trip lost ${obj.type}#${obj.id}`).toBeGreaterThan(0);
    let best = Infinity;
    for (const imp of candidates) {
      const d = Math.hypot(imp.x - obj.x, imp.y - obj.y);
      if (d < best) best = d;
    }
    if (best > maxErrDots) {
      maxErrDots = best;
      const near = candidates.reduce((a, b) => (Math.hypot(a.x - obj.x, a.y - obj.y) <= Math.hypot(b.x - obj.x, b.y - obj.y) ? a : b));
      worst = `${obj.type}#${obj.id} (${obj.x},${obj.y}) -> ${near.type} (${near.x},${near.y})`;
    }
  }
  const maxPositionErrorMm = maxErrDots / dpmm;
  expect(maxPositionErrorMm, `ZPL round-trip position error ${maxPositionErrorMm.toFixed(3)} mm: ${worst}`).toBeLessThanOrEqual(0.3);

  // Barcode scan simulation: ZXing over each rendered barcode window.
  const scans = barcodes.map((barcode) => scanBarcodeInRaster(raster, barcode, dpmm));
  for (let i = 0; i < scans.length; i++) {
    const scan = scans[i]!;
    const barcode = barcodes[i]!;
    expect(
      scan.ok,
      `${sample.id}@${dpmm} ${scan.type} expected ${scan.expected}, decoded ${scan.decoded}; rect=${JSON.stringify(barcode)} window=${JSON.stringify(scan.window)} raster=${raster.width}x${raster.height}`,
    ).toBe(true);
  }

  const record: ChannelRecord = {
    sample: sample.id,
    dpmm,
    dpi: dpiOf(dpmm),
    size: { widthMm: sample.widthMm, heightMm: sample.heightMm, width: raster.width, height: raster.height },
    pixelDiff: { pixels: diffPixels, ratio: Number(ratio.toFixed(6)) },
    zpl: { fields: anchors.length, anchors: anchors.length, maxPositionErrorMm: Number(maxPositionErrorMm.toFixed(4)), roundTripObjects },
    tspl: { commands: parsedTspl.bitmapCommands, exact: tsplExact },
    gdi: { packedBytes: gdi.packedLength, aligned: gdi.aligned, exact: gdiExact },
    pdf: { bytes: pdf.length, exact: pdfExact },
    scans,
  };
  return record;
}

afterAll(() => {
  if (UPDATE) {
    records.sort((a, b) => a.sample.localeCompare(b.sample) || a.dpmm - b.dpmm);
    fs.writeFileSync(RECORD_PATH, JSON.stringify({ version: 1, records }, null, 2));
  }
});

describe("golden print-channel regression suite", () => {
  it("freezes 20 labels covering every required P3-5 scenario", () => {
    expect(goldenSamples).toHaveLength(20);
    expect(new Set(goldenSamples.map((s) => s.id)).size).toBe(20);
    const tags = new Set(goldenSamples.flatMap((s) => s.tags));
    for (const required of GOLDEN_REQUIRED_TAGS) expect(tags.has(required), `missing tag ${required}`).toBe(true);
    expect(GOLDEN_DPMMS).toEqual([8, 12, 16, 24]);
  });

  describe.each(goldenSamples)("$id", (sample) => {
    it("passes 4 DPI x 5 channels with scan records", { timeout: 180_000 }, async () => {
      for (const dpmm of GOLDEN_DPMMS) {
        records.push(await checkSampleDensity(sample, dpmm));
      }
    });
  });

  it("has a barcode scan record for every rendered barcode", { timeout: 30_000 }, () => {
    // When running the full file the afterAll-independent records array is
    // populated by the generated tests; in focused single-test runs allow the
    // dedicated golden script to check the committed record file instead.
    if (records.length === 0) return;
    expect(records.length).toBe(20 * GOLDEN_DPMMS.length);
    for (const r of records) {
      for (const scan of r.scans) {
        expect(scan.ok).toBe(true);
        expect(scan.decoded).not.toBeNull();
      }
    }
  });
});