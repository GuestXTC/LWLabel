import { describe, expect, it } from "vitest";
import { invisibleCharCount, stripInvisibleChars } from "./invisibleChars";

describe("invisibleChars", () => {
  it("counts zero-width, BOM and bidi control characters", () => {
    expect(invisibleCharCount("A\u200BB")).toBe(1);
    expect(invisibleCharCount("\uFEFFA\u202EB\u2060")).toBe(3);
    expect(invisibleCharCount("正常文本\n第二行")).toBe(0);
  });

  it("strips invisible characters while keeping visible text and newlines", () => {
    expect(stripInvisibleChars("\uFEFFA\u200BB\nC\u202E")).toBe("AB\nC");
  });
});