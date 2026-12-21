import { describe, expect, it } from "vitest";
import { printCopiesOf, withPrintCopies } from "./printCopies";

describe("printCopiesOf", () => {
  it("uses one when the label has no quantity or an invalid one", () => {
    expect(printCopiesOf(undefined)).toBe(1);
    expect(printCopiesOf({})).toBe(1);
    expect(printCopiesOf({ printQuantity: 0 })).toBe(1);
    expect(printCopiesOf({ printQuantity: -3 })).toBe(1);
    expect(printCopiesOf({ printQuantity: Number.NaN })).toBe(1);
  });

  it("keeps a positive whole quantity", () => {
    expect(printCopiesOf({ printQuantity: 5 })).toBe(5);
    expect(printCopiesOf({ printQuantity: 2.6 })).toBe(3);
  });
});

describe("withPrintCopies", () => {
  it("overrides an imported ^PQ while keeping its extended parameters", () => {
    expect(withPrintCopies("^XA^FO10,10^FDx^FS^PQ2,2,3,Y^XZ", 5)).toBe("^XA^FO10,10^FDx^FS^PQ5,2,3,Y^XZ");
  });

  it("adds ^PQ when the frame has none, including recall frames", () => {
    expect(withPrintCopies("^XA^XFE:JOB.ZPL^FS^XZ", 4)).toBe("^XA^XFE:JOB.ZPL^FS^PQ4^XZ");
  });

  it("sets every printed frame in a multi-block document", () => {
    expect(withPrintCopies("^XA^FDa^FS^XZ\r\n^XA^FDb^FS^PQ3^XZ", 6)).toBe(
      "^XA^FDa^FS^PQ6^XZ\r\n^XA^FDb^FS^PQ6^XZ",
    );
  });

  it("leaves host-only commands and commands outside frames alone", () => {
    expect(withPrintCopies("~HS", 3)).toBe("~HS");
    expect(withPrintCopies("^XA^FDa^FS^XZ~HS", 3)).toBe("^XA^FDa^FS^PQ3^XZ~HS");
  });

  it("forces one copy when the field was lowered back to 1", () => {
    expect(withPrintCopies("^XA^FDa^FS^PQ2^XZ", 1)).toBe("^XA^FDa^FS^PQ1^XZ");
  });
});