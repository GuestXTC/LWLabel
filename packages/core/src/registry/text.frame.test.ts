import { describe, it, expect } from "vitest";
import { text, splitFbParagraphs } from "./text";
import { fbRows } from "../lib/textBoxLayout";

const label = { widthMm: 100, heightMm: 60, dpmm: 8 };

type Props = Record<string, unknown>;

const obj = (props: Props = {}) =>
  ({
    id: "t1",
    type: "text",
    x: 100,
    y: 50,
    rotation: 0,
    positionType: "FO",
    props: { ...text.defaultProps, content: "AB", ...props },
  }) as unknown as Parameters<typeof text.toZPL>[0];

const zpl = (props: Props = {}) => text.toZPL(obj(props), { label } as never);

const anchors = (s: string): [number, number][] =>
  [...s.matchAll(/\^FO(-?\d+),(-?\d+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe("text.toZPL opt-in typography extensions", () => {
  it("is byte-identical when none of the new fields are set", () => {
    expect(zpl({})).toBe(zpl({ textBox: undefined, valign: undefined, blockParaSpacing: undefined }));
    expect(zpl({})).not.toContain("^GB");
  });

  it("emits a ^GB frame before the field and pads the text anchor", () => {
    const plain = zpl({});
    const framed = zpl({ textBox: { padding: 4, border: 1, rounding: 0, fill: false, color: "B" } });
    expect(framed.startsWith("^FO96,46^GB")).toBe(true);
    const gb = /^\^FO96,46\^GB(\d+),(\d+),(\d+),B,0\^FS/.exec(framed);
    expect(gb).not.toBeNull();
    expect(Number(gb![3])).toBe(1);
    expect(anchors(framed).slice(-1)[0]).toEqual([104, 59]);
    expect(plain).toContain("^FO100,55");
  });

  it("fills solid when fill is set (thickness = shorter side)", () => {
    const framed = zpl({ textBox: { padding: 2, border: 1, rounding: 2, fill: true, color: "W" } });
    const gb = /\^GB(\d+),(\d+),(\d+),W,2\^FS/.exec(framed);
    expect(gb).not.toBeNull();
    expect(Number(gb![3])).toBe(Math.min(Number(gb![1]), Number(gb![2])));
  });

  it("omits the frame when border is 0 and fill is off", () => {
    const z = zpl({ textBox: { padding: 4, border: 0, rounding: 0, fill: false, color: "B" } });
    expect(z).not.toContain("^GB");
  });

  it("shifts an ^FB block down for middle / bottom vertical alignment", () => {
    const p = { content: "A\nB", blockWidth: 200, blockLines: 4 };
    const top = anchors(zpl({ ...p, valign: "T" }))[0]!;
    const mid = anchors(zpl({ ...p, valign: "M" }))[0]!;
    const bottom = anchors(zpl({ ...p, valign: "B" }))[0]!;
    // 4-row cap = 120 dots, content 2 rows = 60 → middle +30, bottom +60.
    expect(mid[1] - top[1]).toBe(30);
    expect(bottom[1] - top[1]).toBe(60);
    expect(mid[0]).toBe(top[0]);
  });

  it("emits one ^FB field per paragraph when blockParaSpacing is set", () => {
    const p = { content: "A\n\nB", blockWidth: 200, blockLines: 4, blockParaSpacing: 12 };
    const z = zpl(p);
    expect((z.match(/\^FB/g) ?? []).length).toBe(2);
    const a = anchors(z);
    expect(a.length).toBe(2);
    // Second paragraph sits where fbRows() puts the row after the blank row.
    const rows = fbRows({ ...p, fontHeight: 30, fontWidth: 0, rotation: "N" } as never);
    expect(a[1]![1] - a[0]![1]).toBe(rows[2]!.offsetDots);
  });

  it("keeps a single ^FB field without blockParaSpacing", () => {
    const z = zpl({ content: "A\n\nB", blockWidth: 200, blockLines: 4 });
    expect((z.match(/\^FB/g) ?? []).length).toBe(1);
  });
});

describe("splitFbParagraphs", () => {
  it("splits on whitespace-only rows and keeps single newlines inside a block", () => {
    expect(splitFbParagraphs("A1\nA2\n\n\nB")).toEqual(["A1\nA2", "B"]);
    expect(splitFbParagraphs("only")).toEqual(["only"]);
    expect(splitFbParagraphs("  \n\n")).toEqual([]);
  });
});