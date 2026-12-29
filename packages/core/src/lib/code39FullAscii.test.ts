import { describe, expect, it } from "vitest";
import { encodeCode39FullAscii, isCode39FullAsciiEncodable } from "./code39FullAscii";

describe("encodeCode39FullAscii", () => {
  it("encodes lower-case letters as +A..+Z", () => {
    expect(encodeCode39FullAscii("abc")).toBe("+A+B+C");
  });

  it("encodes symbols and control characters with the standard pairs", () => {
    expect(encodeCode39FullAscii("A!*:")).toBe("A/A/J/Z");
    expect(encodeCode39FullAscii("\t")).toBe("$I");
    expect(encodeCode39FullAscii("~")).toBe("%S");
  });

  it("leaves basic Code 39 characters unchanged", () => {
    expect(encodeCode39FullAscii("CODE-39 10$/%+.")).toBe("CODE-39 10$/%+.");
  });

  it("reports non-ASCII characters as not encodable", () => {
    expect(isCode39FullAsciiEncodable("abc-39")).toBe(true);
    expect(isCode39FullAsciiEncodable("中文")).toBe(false);
    expect(encodeCode39FullAscii("A中")).toBe("A中");
  });
});
