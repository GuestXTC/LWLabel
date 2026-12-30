import { describe, expect, it } from "vitest";
import { STOCK_LIBRARY, searchStock, stockToLabelConfig } from "./stockLibrary";
import {
  outlinePolygonMm, pointInPolygonMm, objectsOutsideOutlineMm, outlineSvgPathMm, labelOutlineCssClipPath,
  orientedDimensionsMm, rotateObjectsInBox, getTemplatePagesMeta, upsertTemplatePageMeta,
  partitionLayers, orderBackgroundFirst, groupNodesByIds, ungroupNodeById,
  canDragOrResizeObject, canEditContentObject, togglePositionLock, dualSnapMm,
  mirrorObjectsAcrossAxisMm, planDuplexSequence, planHeteroNUpCells, composeHeteroNUpZpl,
} from "./labelGeometry";
import {
  PRINTER_HARDWARE_PROFILES, resolvePrinterHardwareProfile, nativeSpeedOptionsIps,
  deriveTsplMediaOptions, effectiveObjectDarkness,
} from "./printerMedia";
import {
  applyHmsOffset, formatDateTokens, shiftDayIso, resolveShiftWindow, monthOffset, weekOffsetAlign,
  buildRtcQueryJob, parseRtcResponses, validateDateValue,
} from "./dateShift";
import { labelConfigSchema, type LabelConfig } from "../../types/LabelConfig";
import { generateZPL } from "../zplGenerator";
import { importZplText } from "../zplImportService";
import { getAllLeaves, type LabelObject, type Page } from "../../types/Group";
import { tsplFromMono } from "../../../../../src/lib/tspl";

function fixtureLeaf(content = "HELLO", xDots = 40, yDots = 40): LabelObject {
  const [leaf] = getAllLeaves(importZplText("^XA\n^FO20,30^A0N,30,30^FDx^FS\n^XZ", 8).pages[0]?.objects ?? []);
  if (!leaf) throw new Error("fixture missing");
  const { dirty: _dirty, ...plain } = leaf;
  return { ...plain, x: xDots, y: yDots, props: { ...leaf.props, content } } as LabelObject;
}

const baseLabel: LabelConfig = { widthMm: 50, heightMm: 40, dpmm: 8 };

describe("stockLibrary", () => {
  it("searches stock by text and converts to label config", () => {
    expect(STOCK_LIBRARY.length).toBeGreaterThanOrEqual(15);
    expect(searchStock("QR-D").length).toBe(3);
    const item = STOCK_LIBRARY.find((s) => s.sku === "UPM-S10X40");
    if (!item) throw new Error("missing stock");
    const cfg = stockToLabelConfig(item);
    expect(cfg.widthMm).toBe(50);
    expect(cfg.mediaType).toBe("T");
    expect(cfg.labelsAcross?.count).toBe(2);
    expect(labelConfigSchema.parse({ ...baseLabel, ...cfg }).stockRef?.vendor).toBe("UPM Raflatac");
  });
});

describe("labelGeometry", () => {
  it("outline polygon + containment + outside-object preflight + svg/css", () => {
    const tri: LabelConfig = { ...baseLabel, outline: { shape: "triangle" } };
    const poly = outlinePolygonMm(tri);
    expect(poly).toHaveLength(3);
    expect(pointInPolygonMm({ x: 25, y: 30 }, poly)).toBe(true);
    expect(pointInPolygonMm({ x: 1, y: 1 }, poly)).toBe(false);
    expect(outlineSvgPathMm(tri)).toMatch(/^M25 0 L/);
    expect(labelOutlineCssClipPath(tri)).toContain("polygon");
    const insideObj = fixtureLeaf("IN", 25 * 8, 28 * 8);
    const outsideObj = fixtureLeaf("OUT", 0, 0);
    const bad = objectsOutsideOutlineMm([insideObj, outsideObj], tri);
    expect(bad).toContain(outsideObj.id);
    expect(bad).not.toContain(insideObj.id);
  });

  it("separates label orientation from page orientation and rotates objects", () => {
    expect(orientedDimensionsMm({ widthMm: 100, heightMm: 60, labelOrientationDeg: 90, pageOrientationDeg: 0 })).toMatchObject({ widthMm: 60, heightMm: 100 });
    const obj = fixtureLeaf("R", 0, 0);
    const [r90] = rotateObjectsInBox([obj], 50, 50, 8, 90);
    expect(r90).toMatchObject({ x: 400, y: 0, rotation: (obj.rotation + 90) % 360 });
  });

  it("manages multi-page meta, background layer order and grouping", () => {
    const pages: Pick<Page, "objects">[] = [{ objects: [] }, { objects: [] }, { objects: [] }];
    const label: LabelConfig = { ...baseLabel, templatePagesMeta: [{ pageIndex: 1, name: "背标", role: "back", enabled: false }] };
    expect(getTemplatePagesMeta(pages, label)[1]).toMatchObject({ name: "背标", role: "back", enabled: false });
    expect(upsertTemplatePageMeta([], { pageIndex: 0, name: "正标", role: "front" })[0]?.name).toBe("正标");
    const bg = { ...fixtureLeaf("BG"), id: "bg1", layerRole: "background" as const };
    const fg = { ...fixtureLeaf("FG"), id: "fg1" };
    expect(orderBackgroundFirst([fg, bg]).map((o) => o.id)).toEqual(["bg1", "fg1"]);
    expect(partitionLayers([fg, bg]).background).toHaveLength(1);
    const groupedTree = groupNodesByIds([fg, bg], "g1", ["fg1", "bg1"]);
    expect(ungroupNodeById(groupedTree, "g1").map((o) => o.id).sort()).toEqual(["bg1", "fg1"]);
  });

  it("position lock vs content lock + 0.1mm dual snap + mirror", () => {
    const pLocked = { ...fixtureLeaf(), positionLocked: true };
    expect(canDragOrResizeObject(pLocked)).toBe(false);
    expect(canEditContentObject(pLocked)).toBe(true);
    expect(togglePositionLock([pLocked], [pLocked.id])[0]?.positionLocked).toBe(false);
    expect(dualSnapMm(12.34, 0.1, true, [], false)).toEqual({ valueMm: 12.3, source: "grid" });
    expect(dualSnapMm(12.34, 0.1, true, [12.35], true, 0.2).source).toBe("smart");
    const o = { ...fixtureLeaf(), id: "m1", type: "box", x: 80, props: { width: 160, height: 80 } } as unknown as LabelObject;
    expect(mirrorObjectsAcrossAxisMm([o], ["m1"], "vertical", 50, 8)[0]).toMatchObject({ x: 560, flipH: true });
  });

  it("plans duplex sequence and hetero N-up cells + merged ZPL", () => {
    const pages = [{ objects: [] }, { objects: [] }, { objects: [] }, { objects: [] }];
    const seq = planDuplexSequence(pages, { duplex: { enabled: true, flipOn: "short-edge" } });
    expect(seq.map((s) => `${s.side}:${s.pageIndex}:${s.rotationDeg}`)).toEqual(["front:0:0", "back:1:180", "front:2:0", "back:3:180"]);
    const sheetLabel: LabelConfig = { ...baseLabel, labelsAcross: { count: 2, rows: 1, gapMm: 2, cellPages: [1, 0] } };
    expect(planHeteroNUpCells(sheetLabel, 2).map((c) => c.pageIndex)).toEqual([1, 0]);
    const merged = composeHeteroNUpZpl([
      { zpl: "^XA\n^PW400\n^FO10,20^FDa^FS\n^XZ", xDots: 0, yDots: 0 },
      { zpl: "^XA\n^FO10,20^FDb^FS\n^XZ", xDots: 400, yDots: 0 },
    ]);
    expect(merged).toContain("^FO10,20");
    expect(merged).toContain("^FO410,20");
    expect(merged).not.toContain("^PW400");
  });
});

describe("printerMedia", () => {
  it("resolves profiles, native speeds and TSPL header commands", () => {
    const qr = resolvePrinterHardwareProfile("QR-588");
    expect(qr.commandSet).toBe("tspl");
    expect(nativeSpeedOptionsIps(qr)).toEqual([2, 3, 4, 5, 6]);
    const zt = PRINTER_HARDWARE_PROFILES.find((p) => p.id === "zebra-zt411");
    if (zt) expect(nativeSpeedOptionsIps(zt, 12)).toEqual([2, 3, 4, 6]);
    expect(deriveTsplMediaOptions({ ...baseLabel, printSpeed: 4, mediaMode: "P" })).toMatchObject({ speedIps: 4, peel: true });
    const bytes = tsplFromMono({ width: 8, height: 2, mono: new Uint8Array(2) }, { widthMm: 50, heightMm: 40, speedIps: 4, peel: true, cutter: "label", offsetMm: 2 });
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("SPEED 4\r\n");
    expect(text).toContain("SET PEEL ON\r\n");
    expect(text).toContain("SET CUTTER ON\r\n");
    expect(text).toContain("OFFSET 2 mm\r\n");
  });

  it("emits SGD before ^XA, ~TA, ^PW override and per-object ^MD pair", () => {
    const zpl = generateZPL({
      ...baseLabel, printWidthMm: 40, darkness: 18, tearOffsetDots: 12,
      sensorThreshold: 45, sensorGain: 60, rewindTorque: "high", ribbonSaveEnabled: true, headSleepMinutes: 30,
    }, [{ ...fixtureLeaf("HOT"), heatOffset: 5 }]);
    const xaIdx = zpl.indexOf("^XA");
    expect(zpl.indexOf("sensor.gap.thold")).toBeLessThan(xaIdx);
    expect(zpl.indexOf('ribbon.tension" "high"')).toBeLessThan(xaIdx);
    expect(zpl).toContain('! U1 setvar "power.energy_star.timeout" "30"');
    expect(zpl).toContain("~JSB");
    expect(zpl).toContain("~TA12");
    expect(zpl).toContain("^PW320");
    expect(zpl).toContain("^MD23");
    expect(zpl).toContain("^MD18");
    expect(effectiveObjectDarkness(18, undefined)).toBeNull();
  });
});

describe("dateShift", () => {
  it("applies H/M/S offsets and resolves cross-midnight shifts by cutoff hour", () => {
    expect(formatDateTokens(applyHmsOffset(new Date(2026, 11, 30, 23, 50, 0), { hours: 1, minutes: 15, seconds: 30 }))).toBe("2026-12-31 01:05:30");
    expect(shiftDayIso(new Date(2026, 11, 31, 1, 30, 0), 8)).toBe("2026-12-30");
    const windows = [
      { id: "day", name: "白班", startMinutes: 480, endMinutes: 1200 },
      { id: "night", name: "夜班", startMinutes: 1200, endMinutes: 480 },
    ];
    const hit = resolveShiftWindow(new Date(2026, 11, 31, 1, 30, 0), 8, windows);
    expect(hit?.shift.id).toBe("night");
    expect(hit?.shiftDayIso).toBe("2026-12-30");
    expect(resolveShiftWindow(new Date(2026, 11, 30, 10, 0, 0), 8, windows)?.shift.id).toBe("day");
  });

  it("month-end policies and week alignment", () => {
    expect(monthOffset(new Date(2028, 0, 31), 1, "clamp").getDate()).toBe(29);
    expect(formatDateTokens(monthOffset(new Date(2027, 0, 31), 1, "endOfMonth"), "yyyy-MM-dd")).toBe("2027-02-28");
    expect(monthOffset(new Date(2028, 0, 31), 1, "preserveEom").getDate()).toBe(29);
    expect(weekOffsetAlign(new Date(2026, 11, 30), 1, 1).getDay()).toBe(1);
  });

  it("RTC query/parse and date validity range", () => {
    expect(buildRtcQueryJob()).toContain('! U1 getvar "rtc.date"');
    const p = parseRtcResponses('yes\r\n"30 Dec 2026"\r\n"02:15:09 PM"\r\n"1790000000"\r\n');
    expect(p).toMatchObject({ dateIso: "2026-12-30", timeHms: "14:15:09", unixSeconds: 1790000000 });
    expect(validateDateValue("2026-12-30", { minIso: "2026-12-01", maxIso: "2026-12-31" }).ok).toBe(true);
    expect(validateDateValue("2026-11-30", { minIso: "2026-12-01" }).code).toBe("beforeMin");
    expect(validateDateValue("2026-12-31", { disallowWeekends: true }).ok).toBe(true);
    expect(validateDateValue("2027-01-02", { disallowWeekends: true }).code).toBe("weekend");
    expect(validateDateValue("2026-12-31", { holidays: ["2026-12-31"] }).code).toBe("holiday");
  });
});