import { describe, expect, it } from "vitest";
import { extractPdfLayout, extractTextRunsFromContent } from "./legacyRestorePdf";
import { buildImageRestorePrompt, splitVariableField, templateFromPdfLayout } from "./legacyRestore";

function ascii(s: string): Uint8Array {
  return Uint8Array.from([...s].map((c) => c.charCodeAt(0) & 0xff));
}

function minimalPdf(content: string, box = "[0 0 288 144]"): Uint8Array {
  return ascii(
    `%PDF-1.4\n1 0 obj << /Type /Page /MediaBox ${box} >> endobj\n` +
      `2 0 obj << /Length ${content.length} >> stream\n${content}\nendstream endobj\n%%EOF`,
  );
}

describe("legacy PDF layout extraction", () => {
  it("extracts Tm/Tj/TJ text runs with positions and hex decoding", () => {
    const runs = extractTextRunsFromContent(
      "BT /F1 10 Tf 1 0 0 1 40 100 Tm (Hello) Tj 0 -14 Td [(World)-120(!!)] TJ ET",
    );
    expect(runs).toHaveLength(2);
    expect(runs[0]).toMatchObject({ text: "Hello", x: 40, y: 100, size: 10 });
    expect(runs[1]).toMatchObject({ text: "World!!", x: 40, y: 86 });
  });

  it("reads MediaBox in mm and converts bottom-left coordinates to top-left", () => {
    const pdf = minimalPdf("BT /F1 12 Tf 1 0 0 1 72 72 Tm (LOT: ABC123) Tj ET");
    const layout = extractPdfLayout(pdf);
    expect(layout.widthMm).toBeCloseTo(101.6, 1);
    expect(layout.heightMm).toBeCloseTo(50.8, 1);
    expect(layout.hasText).toBe(true);
    expect(layout.items[0]?.text).toBe("LOT: ABC123");
    expect(layout.items[0]?.xMm).toBeCloseTo(25.4, 1);
    // y = 144 - 72 - 12 = 60pt from top → 21.2mm
    expect(layout.items[0]?.yMm).toBeCloseTo(21.2, 1);
  });

  it("reports no text layer for a PDF without BT blocks", () => {
    const layout = extractPdfLayout(minimalPdf("0 0 100 100 re f"));
    expect(layout.hasText).toBe(false);
  });
});

describe("legacy template restoration", () => {
  it("splits labelled variable fields and keeps prefixes", () => {
    const names = new Set<string>();
    const hit = splitVariableField("批号：20261219", names);
    expect(hit?.variable).toMatchObject({ name: "lot", defaultValue: "20261219" });
    expect(`${hit?.prefix}${hit?.placeholder}`).toBe("批号：«lot»");

    const second = splitVariableField("LOT   XYZ", names);
    expect(second?.variable.name).toBe("lot2");
    expect(second?.placeholder).toBe("«lot2»");

    expect(splitVariableField("普通说明文字", names)).toBeNull();
    expect(splitVariableField("(01)00012345600012", names)).toBeNull();
  });

  it("maps PDF layout items to text, code128, ean13 and GS1 DataMatrix elements", () => {
    const fullGs1 = "(01)00012345600012(17)270200(10)LOT1(21)SN1";
    const escapedGs1 = fullGs1.replace(/[()]/g, "\\$&");
    const gs1Run = extractTextRunsFromContent(
      `BT /F1 10 Tf 1 0 0 1 20 40 Tm (${escapedGs1}) Tj ET`,
    );
    const barcodeRun = extractTextRunsFromContent("BT /F1 10 Tf 1 0 0 1 20 70 Tm (1234567890123) Tj ET");
    const textRun = extractTextRunsFromContent("BT /F1 12 Tf 1 0 0 1 20 110 Tm (LOT: ABC123) Tj ET");
    const layout = {
      widthMm: 100,
      heightMm: 60,
      hasText: true,
      items: [...textRun, ...barcodeRun, ...gs1Run].map((r, i) => ({
        text: r.text,
        xMm: 10 + i,
        yMm: 5 + i * 10,
        fontSizeMm: 4,
      })),
    };
    const doc = templateFromPdfLayout(layout, { name: "旧标签", widthMm: 100, heightMm: 60, dpmm: 8 });
    expect(doc.schemaVersion).toBe(1);
    expect(doc.paper).toEqual({ widthMm: 100, heightMm: 60, dpmm: 8 });
    const types = doc.elements.map((e) => e.type);
    expect(types).toContain("text");
    expect(types).toContain("ean13");
    expect(types).toContain("datamatrix");

    const textEl = doc.elements.find((e) => e.type === "text");
    expect(textEl?.props.content).toBe("LOT: «lot»");
    expect(doc.variables).toEqual([{ name: "lot", defaultValue: "ABC123", comment: "批号" }]);

    const dm = doc.elements.find((e) => e.type === "datamatrix");
    expect(dm?.props.gs1).toBe(true);
    expect(String(dm?.props.content)).toContain("0100012345600012");
    expect(String(dm?.props.content)).not.toContain("(");

    const ean = doc.elements.find((e) => e.type === "ean13");
    expect(ean?.props.content).toBe("1234567890123");
  });

  it("prompts the vision model with paper size and variable guidance", () => {
    const prompt = buildImageRestorePrompt(80, 30, 8);
    expect(prompt).toContain("80mm");
    expect(prompt).toContain("30mm");
    expect(prompt).toContain("8 dpmm");
    expect(prompt).toContain("variables");
    expect(prompt).toContain("«变量名»");
  });
});