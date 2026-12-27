import { describe, expect, it } from "vitest";
import { parseXmlLite, walkXml, xmlAttr, xmlChild, xmlChildren, xmlText } from "./xmlLite";

describe("parseXmlLite", () => {
  it("parses declaration, attributes, children, self-closing tags and comments", () => {
    const root = parseXmlLite(
      `<?xml version="1.0"?><!-- c --><Root a="1" B='two &amp; three'><Child x="a &gt; b">Hello &lt;world&gt; &#65;&#x42;</Child><Empty/></Root>`,
    );
    expect(root).not.toBeNull();
    expect(root!.name).toBe("Root");
    expect(xmlAttr(root!, "a")).toBe("1");
    expect(xmlAttr(root!, "b")).toBe("two & three");
    expect(xmlChildren(root!, "child")).toHaveLength(1);
    const child = xmlChild(root!, "CHILD")!;
    expect(xmlAttr(child, "x")).toBe("a > b");
    expect(xmlText(child)).toBe("Hello <world> AB");
    expect(xmlChildren(root!, "empty")[0]!.children).toEqual([]);
  });

  it("reads CDATA as literal text and skips comments inside elements", () => {
    const root = parseXmlLite("<r><t><![CDATA[a < b & c]]></t><!-- skip --><u>ok</u></r>")!;
    expect(xmlText(xmlChild(root, "t")!)).toBe("a < b & c");
    expect(xmlText(xmlChild(root, "u")!)).toBe("ok");
  });

  it("returns null for empty or malformed XML", () => {
    expect(parseXmlLite("")).toBeNull();
    expect(parseXmlLite("not xml")).toBeNull();
    expect(parseXmlLite("<a><b></a>")).toBeNull();
    expect(parseXmlLite("<a attr=noquote></a>")).toBeNull();
  });

  it("walks depth-first with a stable depth", () => {
    const root = parseXmlLite("<a><b><c/></b><d/></a>")!;
    const seen: string[] = [];
    walkXml(root, (node, depth) => seen.push(`${depth}:${node.name}`));
    expect(seen).toEqual(["0:a", "1:b", "2:c", "1:d"]);
  });
});