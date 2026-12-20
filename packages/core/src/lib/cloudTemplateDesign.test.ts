import { describe, expect, it } from "vitest";
import {
  canonicalCloudTemplateDesign,
  canonicalCloudTemplateDesignFromText,
  MAX_CLOUD_TEMPLATE_BYTES,
} from "./cloudTemplateDesign";

const base = {
  schemaVersion: 7,
  label: { widthMm: 50, heightMm: 30, dpmm: 8 },
  pages: [{ objects: [] }],
};

describe("canonicalCloudTemplateDesign", () => {
  it("keeps known design fields and strips arbitrary payloads and render caches", () => {
    const value = {
      ...base,
      payload: "MZ pretend executable",
      pages: [
        {
          ...base.pages[0],
          hidden: "<script>alert(1)</script>",
          objects: [
            {
              id: "o1",
              type: "text",
              x: 10,
              y: 10,
              rotation: 0,
              payload: "extra object field",
              props: {
                content: "HELLO",
                fontHeight: 30,
                fontWidth: 0,
                rotation: "N",
                _gfaCache: "^GFA,999999,999999,1,FF",
                evil: "<script>alert(1)</script>",
              },
            },
          ],
        },
      ],
    };
    const result = canonicalCloudTemplateDesign(value);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.schemaVersion).toBe(7);
    expect(result.value.label).toMatchObject(base.label);
    expect(result.value.pages).toHaveLength(1);
    const text = result.json;
    expect(text).not.toContain("pretend");
    expect(text).not.toContain("script");
    expect(text).not.toContain("_gfaCache");
    expect(text).not.toContain("999999");
    expect(text).toContain('"content": "HELLO"');
  });

  it("accepts a valid ^GF graphic and rejects a forged rawGf payload", () => {
    const image = (rawGf: string) => ({
      ...base,
      pages: [
        {
          objects: [
            {
              id: "img1",
              type: "image",
              x: 0,
              y: 0,
              rotation: 0,
              props: { imageId: "missing", widthDots: 8, threshold: 128, rawGf },
            },
          ],
        },
      ],
    });
    const good = canonicalCloudTemplateDesign(image("^GFA,8,8,1,FF"));
    expect(good.ok).toBe(true);
    if (good.ok) expect(good.json).toContain("^GFA,8,8,1,FF");
    expect(canonicalCloudTemplateDesign(image("^GFA,8,8,1,:B64:AAAAAAAAAAA=")).ok).toBe(true);

    expect(canonicalCloudTemplateDesign(image("MZ\x90\x00payload")).ok).toBe(false);
    expect(canonicalCloudTemplateDesign(image("^GFA,8,8,1,FF<script>")).ok).toBe(false);
    expect(canonicalCloudTemplateDesign(image("^GFA,8,8,1,FF^FDpwn^FS")).ok).toBe(false);
  });

  it("refuses unknown object types, duplicate ids, binary text and non-design JSON", () => {
    expect(
      canonicalCloudTemplateDesign({
        ...base,
        pages: [{ objects: [{ id: "x1", type: "unknown-type", x: 0, y: 0, rotation: 0, props: {} }] }],
      }).ok,
    ).toBe(false);
    expect(
      canonicalCloudTemplateDesign({
        ...base,
        pages: [
          {
            objects: [
              { id: "dup", type: "text", x: 0, y: 0, rotation: 0, props: { content: "a" } },
              { id: "dup", type: "text", x: 0, y: 0, rotation: 0, props: { content: "b" } },
            ],
          },
        ],
      }).ok,
    ).toBe(false);
    expect(canonicalCloudTemplateDesignFromText("MZ\x90\x00\x03\x00\x00\x00").ok).toBe(false);
    expect(canonicalCloudTemplateDesignFromText("[1,2,3]").ok).toBe(false);
    expect(canonicalCloudTemplateDesignFromText("^XA^FDx^FS^XZ").ok).toBe(false);
  });

  it("refuses designs over the upload size cap", () => {
    const huge = {
      ...base,
      pages: [{ objects: [{ id: "t", type: "text", x: 0, y: 0, rotation: 0, props: { content: "x".repeat(MAX_CLOUD_TEMPLATE_BYTES + 1) } }] }],
    };
    expect(canonicalCloudTemplateDesign(huge)).toEqual({ ok: false, error: "too_large" });
  });
});