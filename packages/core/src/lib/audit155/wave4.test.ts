import { describe, expect, it } from "vitest";
import {
  createPolyline, reducePolyline, polylineToPathD, polylineLengthMm, dashPatternInMm, resolveFillRender,
  sniffGraphicFormat, countTiffPages, parseEmfPhysicalSizeMm, parseSvgPrimitivesToVectorCommands, rasterizeToGfaPolylines,
  computeImagePlacement, physicalSizeFromPixels, pixelSizeForPhysicalMm, normalizeCropRect, applyCropFactor, makeColorTransparent,
  switchImageMode, effectiveImageSource, resolveDynamicImage, searchSpotColors, hexToRgb, rgbToCmyk, cmykToRgb,
  validateIccProfile, describeIccPurpose, planWhiteUnderbasePass, computeTrapSettings, checkPixelAlignment, computeKeyboardNudge, resolveBackgroundRender,
} from "./graphicsColor";
import {
  resolvePreviewData, computeLiveJobProgress, computePrinterQueueBadge, planParallelRenderChunks, estimateParallelRenderGain,
  createSendCheckpoint, recordConfirmedBatchItems, planCheckpointResume, QueryResultCache, planPoolAcquire,
  buildCustomInstallerDeployment, exportDriverProfileDat, importDriverProfileDat, buildGpoDeploymentFiles, normalizeComponentSelection,
  createSystemBackupBundle, planSystemRestore, DiagnosticLogBuffer, createZipArchive, buildRemoteDiagnosticBundle,
  evaluateSandboxAdmission, reduceSandboxWatchdog, createDocMetadata, touchDocMetadata, searchMetadataMatches,
  cloneTemplateContent, markDefaultTemplate, resolveStartupTemplate,
  type DriverConfigProfile, type SandboxState,
} from "./opsAndPreview";

describe("Wave 4 graphics, color, preview, ops and enterprise (#189-#214, #440-#466)", () => {
  it("#189 polyline node editing min-node guard and length", () => {
    let s = createPolyline([{ x: 0, y: 0 }, { x: 20, y: 0 }]);
    s = reducePolyline(s, { type: "addPoint", x: 20, y: 15 });
    expect(s.points).toHaveLength(3);
    expect(polylineLengthMm(s.points, true)).toBeCloseTo(60, 5);
    s = reducePolyline(s, { type: "moveNode", index: 1, x: 10, y: 0 });
    expect(s.points[1]?.x).toBe(10);
    expect(polylineToPathD(s, true)).toContain("C ");
  });

  it("#190 dash pattern pt->mm and #192 white knockout fill", () => {
    expect(dashPatternInMm("dashDot", 2)).toHaveLength(4);
    expect(dashPatternInMm("solid", 2)).toEqual([]);
    expect(resolveFillRender({ fillMode: "solid", colorHex: "#FFFFFF", opacityPct: 100 }).isKnockoutWhite).toBe(true);
    expect(resolveFillRender({ fillMode: "none", colorHex: "#FF0000", opacityPct: 100 }).fillOpacity).toBe(0);
  });

  it("#194 binary format sniffing & TIFF multi-page IFD chain & EMF size", () => {
    const b = new Uint8Array(8 + 4 * 6);
    b.set([0x49, 0x49, 0x2a, 0x00], 0); b.set([8, 0, 0, 0], 4);
    for (let i = 0; i < 4; i++) {
      const o = 8 + i * 6;
      const nxt = i < 3 ? o + 6 : 0;
      b[o + 2] = nxt & 0xff; b[o + 3] = (nxt >> 8) & 0xff; b[o + 4] = 0; b[o + 5] = 0;
    }
    expect(sniffGraphicFormat(b)).toBe("tiff");
    expect(countTiffPages(b).pageCount).toBe(4);
    const svg = new TextEncoder().encode("<svg width='10'></svg>");
    expect(sniffGraphicFormat(svg)).toBe("svg");
    // EMF header: type=1 at 0, rclFrame 0..5000 (0.01mm => 50mm) at 24..40, 'EMF' sig at 40
    const emf = new Uint8Array(88);
    emf.set([1, 0, 0, 0], 0);
    emf.set([0, 0, 0, 0, 0, 0, 0, 0, 0x88, 0x13, 0, 0, 0x88, 0x13, 0, 0], 24);
    emf[40] = 0x45; emf[41] = 0x4d; emf[42] = 0x46;
    expect(sniffGraphicFormat(emf)).toBe("emf");
    expect(parseEmfPhysicalSizeMm(emf)?.widthMm).toBe(50);
  });

  it("#195 SVG to native ZPL primitives and ^GFA polyline raster", () => {
    const r = parseSvgPrimitivesToVectorCommands('<svg><rect x="1" y="1" width="30" height="10"/><ellipse cx="10" cy="10" rx="5" ry="3"/><line x1="0" y1="0" x2="50" y2="20"/></svg>', 8);
    expect(r.nativeLines).toHaveLength(2);
    expect(r.nativeLines[0]).toContain("^GB");
    expect(r.nativeLines[1]).toContain("^GE");
    expect(rasterizeToGfaPolylines(r.polylines, 50, 20, 8).startsWith("^GFA,")).toBe(true);
  });

  it("#196-#198 image placement modes, physical vs px size, crop & color transparency", () => {
    expect(computeImagePlacement(800, 600, 100, 100, 254, "stretch").renderWmm).toBe(100);
    const fit = computeImagePlacement(800, 600, 100, 100, 254, "fit");
    expect(fit.renderWmm).toBe(100);
    expect(fit.renderHmm).toBe(75);
    expect(physicalSizeFromPixels(800, 400, 200)).toEqual({ widthMm: 101.6, heightMm: 50.8 });
    expect(pixelSizeForPhysicalMm(25.4, 25.4, 300)).toEqual({ widthPx: 300, heightPx: 300 });
    expect(normalizeCropRect(0.8, 0.9, 0.2, 0.1)).toEqual({ x: 0.2, y: 0.1, w: 0.6, h: 0.8 });
    const applied = applyCropFactor({ x: 0, y: 0, w: 1, h: 1 }, { x: 0.1, y: 0.2, w: 0.5, h: 0.5 });
    expect(applied).toEqual({ x: 0.1, y: 0.2, w: 0.5, h: 0.5 });
    const mt = makeColorTransparent(new Uint8Array([255, 255, 255, 255, 200, 0, 0, 255]), "#FFFFFF", 30);
    expect(mt.transparentCount).toBe(1);
    expect(mt.out[7]).toBe(255);
  });

  it("#203 dual mode image source & #204 dynamic field image security", () => {
    const ref = { id: "i1", fileName: "logo.png", mode: "linked" as const, externalPath: "https://cdn.example/logo.png", dataUrl: "data:image/png;base64,AAA", fileSizeBytes: 1024 };
    expect(effectiveImageSource(ref)).toBe("https://cdn.example/logo.png");
    expect(effectiveImageSource(switchImageMode(ref, "embedded"))).toBe("data:image/png;base64,AAA");
    expect(resolveDynamicImage("javascript:evil()").ok).toBe(false);
    expect(resolveDynamicImage("https://nas.test/img/sku1.png").ok).toBe(true);
    expect(resolveDynamicImage("batch.exe", { baseDir: "C:/img" }).ok).toBe(false);
  });

  it("#206-#208 Pantone spots, CMYK round-trip and ICC header validation", () => {
    expect(searchSpotColors("186").length).toBeGreaterThanOrEqual(1);
    const rgb = hexToRgb("#C8102E");
    expect(rgbToCmyk(rgb.r, rgb.g, rgb.b).k).toBeGreaterThan(0);
    expect(cmykToRgb(0, 100, 100, 0).toUpperCase()).toMatch(/^#[0-9A-F]{6}$/);
    const icc = new Uint8Array(128);
    const dv = new DataView(icc.buffer);
    dv.setUint32(0, 128); icc[36] = 0x61; icc[37] = 0x63; icc[38] = 0x73; icc[39] = 0x70;
    icc[12] = 0x70; icc[13] = 0x72; icc[14] = 0x74; icc[15] = 0x72;
    const v = validateIccProfile(icc);
    expect(v.valid).toBe(true);
    expect(describeIccPurpose(v.deviceClass || "prtr", "CMYK")).toContain("输出");
  });

  it("#209-#211 white underbase order, trap dots and pixel grid alignment", () => {
    const ub = planWhiteUnderbasePass({ enabled: true, chokeMm: 0.15, opacityPct: 85, applyUnderColoredAreasOnly: true }, "#0055FF");
    expect(ub.layers[0]?.channel).toContain("White");
    expect(computeTrapSettings({ enabled: true, mode: "choke", widthMm: 0.2, strokeOverprint: true, darkIntoLightRule: true }, 600, "#111111").trapWidthDots).toBe(5);
    expect(checkPixelAlignment(12.5, 10, 20, 10, 8).aligned).toBe(true);
    expect(checkPixelAlignment(12.53, 10, 20, 10, 8).aligned).toBe(false);
  });

  it("#213 ctrl 1-dot nudge and #214 background hide", () => {
    const n = computeKeyboardNudge("ArrowLeft", { ctrlKey: true, shiftKey: false, dpmm: 8 });
    expect(n?.dxMm).toBeCloseTo(-0.125, 5);
    expect(computeKeyboardNudge("Enter", { ctrlKey: false, shiftKey: false, dpmm: 8 })).toBeNull();
    expect(resolveBackgroundRender({ enabled: true, hidden: true, dataUrl: "x", opacityPct: 50, fileName: "b.png" }).zIndex).toBe(-1000);
    expect(resolveBackgroundRender({ enabled: true, hidden: true, dataUrl: "x", opacityPct: 50, fileName: "b.png" }).visible).toBe(false);
  });

  it("#440 live vs placeholder preview, #443 progress ETA and #444 queue badge", () => {
    const r = resolvePreviewData([{ id: "o1", content: "占位SKU", field: "sku" }], [{ sku: "REAL-99" }], 0, "live");
    expect(r.resolved[0]?.displayText).toBe("REAL-99");
    expect(resolvePreviewData([{ id: "o1", content: "占位SKU", field: "sku" }], [{ sku: "REAL-99" }], 0, "placeholder").resolved[0]?.displayText).toBe("占位SKU");
    const prog = computeLiveJobProgress({ id: "j", printerName: "P", currentPage: 25, totalPages: 100, status: "printing", startedAtMs: 0, elapsedMs: 5000 });
    expect(prog.percent).toBe(25);
    expect(prog.etaSeconds).toBe(15);
    expect(computePrinterQueueBadge({ printerName: "P", runningJobs: 1, waitingJobs: 3, failedJobs: 0, paused: false }).text).toBe("4");
  });

  it("#450 parallel chunk partition and #452 resume boundary & fingerprint guard", () => {
    const chunks = planParallelRenderChunks(17, 5);
    expect(chunks.reduce((s, c) => s + c.count, 0)).toBe(17);
    expect(chunks[0]?.startIndex).toBe(0);
    expect(chunks[chunks.length - 1]?.endIndexExclusive).toBe(17);
    expect(estimateParallelRenderGain(4, 0.1).speedup).toBeGreaterThan(3);
    let cp = createSendCheckpoint("B1", "batch-v1", 50);
    cp = recordConfirmedBatchItems(cp, [1, 0]); // boundary reaches 2
    expect(cp.confirmedBoundary).toBe(2);
    expect(planCheckpointResume(cp, "batch-v1").resumeFromIndex).toBe(2);
    expect(planCheckpointResume(cp, "changed-batch").canResume).toBe(false);
  });

  it("#453 query cache LRU/TTL and connection pool acquisition", () => {
    const cache = new QueryResultCache(2, 500);
    cache.set("a", [{ x: "1" }], 0); cache.set("b", [{ x: "2" }], 0);
    cache.get("a", 10); cache.set("c", [{ x: "3" }], 20); // evicts b
    expect(cache.get("b", 30)).toBeNull();
    expect(cache.get("a", 40)).toEqual([{ x: "1" }]);
    expect(cache.get("a", 600)).toBeNull(); // TTL expired
    expect(planPoolAcquire(2, 3, 5).action).toBe("reuseIdle");
    expect(planPoolAcquire(0, 5, 5).action).toBe("waitQueue");
  });

  it("#456 .dat driver profile round-trip and checksum tamper rejection", () => {
    const p: DriverConfigProfile = { modelName: "ZT411", commandLanguage: "ZPL", dpi: 300, speedIps: 8, darkness: 20, tearOffsetDots: 5, labelTopOffset: -2, mediaType: "thermalTransfer", customCommands: "~SD20" };
    const dat = exportDriverProfileDat(p);
    expect(importDriverProfileDat(dat).profile?.modelName).toBe("ZT411");
    const lines = dat.split("\r\n");
    const bad = [lines[0] ?? "", lines[1] ?? "", `${lines[2] ?? ""}x`].join("\r\n");
    expect(importDriverProfileDat(bad).ok).toBe(false);
  });

  it("#455 custom installer, #457 GPO bundle and #458 component pruning", () => {
    const ci = buildCustomInstallerDeployment({ companyName: "厂A", appDisplayName: "厂A标签", defaultPrinterName: "ZT411R", bundledDriverModel: "ZT411", silentInstall: true, preloadTemplates: false, createDesktopShortcut: true });
    expect(ci.powershellDeployScript).toContain("Start-Process");
    expect(buildGpoDeploymentFiles({ uncSharePath: "\\\\corp\\soft", versionTag: "1.0.9", useMachineStartupScript: true, installToAllUsers: true }).startupPs1).toContain("VERYSILENT");
    expect(normalizeComponentSelection({ designer: false, printEngineRuntime: false, printStation: true, aiLayoutModule: false, bundledFontPack: false }).normalized.printEngineRuntime).toBe(true);
  });

  it("#461 backup/restore integrity check and #462 log levels", () => {
    const b = createSystemBackupBundle([{ category: "tpl", name: "a", content: "<xml/>" }], "full");
    expect(planSystemRestore(b.json, "merge", ["tpl:a"]).ok).toBe(true);
    expect(planSystemRestore(b.json.replace("<xml/>", "<bad/>"), "merge", []).ok).toBe(false);
    const lb = new DiagnosticLogBuffer(10, "warn");
    expect(lb.push({ timeIso: "t", level: "info", category: "db", message: "hello" })).toBe(false);
    expect(lb.push({ timeIso: "t", level: "error", category: "db", message: "fail" })).toBe(true);
    lb.setDiagnosticMode(true);
    expect(lb.query({ keyword: "hello" })).toHaveLength(0); // was dropped while below threshold
  });

  it("#463 real ZIP structure and diagnostic sensitive field masking", () => {
    const b = buildRemoteDiagnosticBundle({ appVersion: "1.0.9", osInfo: "Windows 11", printers: ["ZT411"], configSummary: { dbPassword: "secret", server: "10.0.0.1" }, logs: [{ timeIso: "t", level: "info", category: "p", message: "ok" }], recentJobSummary: "job ok" });
    expect(b.sensitiveMaskedCount).toBe(1);
    expect(b.files.some((f) => f.content.includes("secret"))).toBe(false);
    expect(b.zipBytes[0]).toBe(0x50);
    expect(b.zipBytes[1]).toBe(0x4b);
    const dv = new DataView(b.zipBytes.buffer, b.zipBytes.byteOffset, b.zipBytes.byteLength);
    expect(dv.getUint32(b.zipBytes.length - 22, true)).toBe(0x06054b50);
    expect(createZipArchive([{ name: "a.txt", content: "ok" }])[0]).toBe(0x50);
  });

  it("#464 sandbox circuit breaker on repeated crashes & #465 metadata & #466 clone", () => {
    let st: SandboxState = { activeJobs: 0, recentCrashesMs: [], circuitOpenUntilMs: 0, crashedWorkerPid: null };
    const pol = { maxConcurrentJobs: 2, jobTimeoutMs: 20000, memoryCapMb: 256, maxRestartsInWindow: 2, circuitCooldownMs: 30000 };
    st = reduceSandboxWatchdog(st, "workerCrash", pol, 1000);
    st = reduceSandboxWatchdog(st, "workerCrash", pol, 2000);
    st = reduceSandboxWatchdog(st, "workerCrash", pol, 3000);
    expect(evaluateSandboxAdmission(st, pol, 4000).admitted).toBe(false);
    expect(evaluateSandboxAdmission(st, pol, 40000).admitted).toBe(true);
    let meta = createDocMetadata({ title: "箱唛", keywords: "UDI GS1", customProperties: { 客户料号: "PN-77" } }, "2026-01-01T00:00:00Z");
    meta = touchDocMetadata(meta, "2026-01-02T00:00:00Z");
    expect(meta.revisionNumber).toBe(2);
    expect(searchMetadataMatches(meta, "PN-77")).toBe(true);
    const cl = cloneTemplateContent(JSON.stringify({ name: "T1", objects: [{ id: "a", type: "text" }] }), "T1-副本");
    expect(cl.newObjectIds).toBe(1);
    const cloned = JSON.parse(cl.json) as { objects: { id: string }[] };
    expect(cloned.objects[0]?.id).not.toBe("a");
    const list = markDefaultTemplate([{ id: "1", name: "A", isDefault: true }, { id: "2", name: "B", isDefault: false }], "2");
    expect(resolveStartupTemplate(list)?.id).toBe("2");
  });
});
