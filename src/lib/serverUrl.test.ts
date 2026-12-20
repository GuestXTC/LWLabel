import { describe, expect, it } from "vitest";
import { isValidServerUrl, normalizeServerUrl } from "./serverUrl";

describe("normalizeServerUrl", () => {
  it("adds the scheme and the API base to a bare host and port", () => {
    expect(normalizeServerUrl("192.168.1.10:8787")).toBe("http://192.168.1.10:8787/api/v1");
  });

  it("keeps an explicit path, so a proxy mount survives", () => {
    expect(normalizeServerUrl("https://lab.example.com/lwlabel/api/v1/")).toBe("https://lab.example.com/lwlabel/api/v1");
  });

  it("drops a trailing slash and a query", () => {
    expect(normalizeServerUrl("http://127.0.0.1:8787/api/v1/?x=1")).toBe("http://127.0.0.1:8787/api/v1");
  });

  it("treats empty and blank as unset", () => {
    expect(normalizeServerUrl("")).toBe("");
    expect(normalizeServerUrl("   ")).toBe("");
    expect(normalizeServerUrl(undefined)).toBe("");
  });

  it("refuses a non-http scheme", () => {
    expect(normalizeServerUrl("ftp://host")).toBe("");
  });
});

describe("isValidServerUrl", () => {
  it("accepts what normalizes and rejects what does not", () => {
    expect(isValidServerUrl("http://10.0.0.5:8787")).toBe(true);
    expect(isValidServerUrl("")).toBe(false);
    expect(isValidServerUrl("ftp://host")).toBe(false);
  });
});
