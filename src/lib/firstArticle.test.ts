import { describe, expect, it } from "vitest";
import { firstArticleCompliance, findDuplicateCodes, firstArticleExpected, verifyFirstArticle, type FirstArticleState } from "./firstArticle";

const variable = { id: "v1", name: "sku", fnNumber: 1, defaultValue: "DEFAULT" };
const dataset = {
  headers: ["SKU"],
  rows: [["A-001"], ["B-002"]],
  activeRowIndex: 1,
};
const mapping = { bindings: { v1: "SKU" }, headerSnapshot: ["SKU"] };

const state = (over: Partial<FirstArticleState> = {}): FirstArticleState => ({
  pages: [
    {
      objects: [
        { id: "bc", type: "code128", x: 10, y: 10, props: { content: "«sku»" } } as never,
        { id: "txt", type: "text", x: 10, y: 50, props: { content: "批次 «sku»" } } as never,
      ],
    },
  ],
  variables: [variable],
  columnMapping: mapping,
  dataset,
  pageIndex: 0,
  ...over,
});

describe("firstArticle", () => {
  it("resolves barcode and text values for the active dataset row", () => {
    const expected = firstArticleExpected(state());
    expect(expected.codes).toEqual([{ objectId: "bc", type: "code128", value: "B-002" }]);
    expect(expected.texts).toEqual([{ objectId: "txt", type: "text", value: "批次 B-002" }]);
    expect(expected.fields).toEqual([{ name: "sku", value: "B-002" }]);
  });

  it("accepts the scanned barcode and rejects a wrong or empty scan even when it matches another field", () => {
    const expected = firstArticleExpected(state());
    expect(verifyFirstArticle(expected, "  B-002\r\n")).toMatchObject({ ok: true, kind: "barcode", value: "B-002" });
    expect(verifyFirstArticle(expected, "")).toMatchObject({ ok: false, reason: "empty" });
    expect(verifyFirstArticle(expected, "A-001")).toMatchObject({ ok: false, reason: "mismatch", expected: ["B-002"] });
    // "批次 B-002" is text, not the barcode; strict barcode mode refuses it.
    expect(verifyFirstArticle(expected, "批次 B-002")).toMatchObject({ ok: false });
  });

  it("falls back to text and variables when the design has no barcode", () => {
    const noBarcode = firstArticleExpected(state({
      pages: [{ objects: [{ id: "txt", type: "text", x: 10, y: 10, props: { content: "批次 «sku»" } } as never] }],
    }));
    expect(verifyFirstArticle(noBarcode, "批次 B-002")).toMatchObject({ ok: true, kind: "text" });

    const noBarcodeNoText = firstArticleExpected(state({
      pages: [{ objects: [{ id: "box", type: "box", x: 0, y: 0, props: { width: 10, height: 10 } } as never] }],
    }));
    expect(verifyFirstArticle(noBarcodeNoText, "B-002")).toMatchObject({ ok: true, kind: "variable", label: "sku" });
    expect(verifyFirstArticle(noBarcodeNoText, "nope")).toMatchObject({ ok: false, reason: "mismatch" });
  });

  it("changes the fingerprint when the active row changes, and reports nothing when empty", () => {
    const first = firstArticleExpected(state({ dataset: { ...dataset, activeRowIndex: 0 } }));
    const second = firstArticleExpected(state({ dataset: { ...dataset, activeRowIndex: 1 } }));
    expect(first.fingerprint).not.toBe(second.fingerprint);
    expect(verifyFirstArticle(firstArticleExpected(state({ pages: [{ objects: [] }], variables: [] })), "x")).toMatchObject({ ok: false, reason: "nothing" });
  });

  it("detects duplicate barcode values across dataset rows", () => {
    const dupState = state({
      dataset: { headers: ["SKU"], rows: [["A-001"], ["B-002"], ["A-001"]], activeRowIndex: 0 },
    });
    expect(findDuplicateCodes(dupState)).toEqual([
      { value: "A-001", type: "code128", objectId: "bc", rows: [1, 3] },
    ]);
    expect(findDuplicateCodes(state())).toEqual([]);
  });

  it("does not flag two barcode fields that repeat one value on the same label", () => {
    const twoFields = state({
      pages: [
        {
          objects: [
            { id: "bc1", type: "code128", x: 10, y: 10, props: { content: "«sku»" } } as never,
            { id: "bc2", type: "code128", x: 10, y: 60, props: { content: "«sku»" } } as never,
          ],
        },
      ],
      dataset: { headers: ["SKU"], rows: [["A-001"], ["B-002"]], activeRowIndex: 0 },
    });
    expect(findDuplicateCodes(twoFields)).toEqual([]);
    const repeated = state({
      ...twoFields,
      dataset: { headers: ["SKU"], rows: [["A-001"], ["B-002"], ["A-001"]], activeRowIndex: 0 },
    });
    expect(findDuplicateCodes(repeated)).toEqual([
      { value: "A-001", type: "code128", objectId: "bc1", rows: [1, 3] },
      { value: "A-001", type: "code128", objectId: "bc2", rows: [1, 3] },
    ]);
  });

  it("rejects scanning the same code twice in one session", () => {
    const expected = firstArticleExpected(state());
    expect(verifyFirstArticle(expected, "B-002", { seen: [] })).toMatchObject({ ok: true });
    expect(verifyFirstArticle(expected, "B-002", { seen: ["B-002"] })).toMatchObject({ ok: false, reason: "duplicate" });
  });

  it("validates GS1/UDI syntax and check digits on a scanned code", () => {
    expect(firstArticleCompliance("B-002")).toEqual({ hri: null, issues: [], blocked: false });
    const invalid = firstArticleCompliance("(01)06901234567891", new Date(2026, 11, 19));
    expect(invalid.blocked).toBe(true);
    expect(invalid.issues.some((i) => i.code === "invalidValue")).toBe(true);
  });
});