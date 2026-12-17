import { beforeEach, describe, expect, it } from "vitest";
import { useLabelStore } from "../../store/labelStore";
import { buildTaskPrompt, currentValidationContext, designSummaryForPrompt, estimateTokens, fitRetryMessages } from "./engine";
import { buildModifyOpsJsonSchema, buildFieldMappingJsonSchema } from "./opsSchema";
import { chatCandidateSchemes, createSchemeFromPreset, defaultAiConfig, providerPreset } from "./providers";
import { buildTemplateJsonSchema, type TemplateDocument } from "./templateSchema";
import { parseModelJson, validateAiOutput, validateJsonSchema, type AiValidationContext } from "./validate";

function resetStore() {
  useLabelStore.setState({
    label: { widthMm: 50, heightMm: 30, dpmm: 8 },
    pages: [{ objects: [] }],
    currentPageIndex: 0,
    variables: [],
    columnMapping: null,
    dataset: null,
  });
}

function ctx(): AiValidationContext {
  return currentValidationContext();
}

const validTemplate: TemplateDocument = {
  schemaVersion: 1,
  name: "价格签",
  paper: { widthMm: 80, heightMm: 30, dpmm: 8 },
  elements: [
    { id: "title", type: "text", x: 16, y: 16, props: { content: "LWLabel 数据线", fontHeight: 30 } },
    { id: "barcode", type: "code128", x: 16, y: 120, props: { content: "«sku»", height: 60 } },
    { id: "qr", type: "qrcode", x: 430, y: 20, props: { content: "https://example.com", magnification: 2 } },
  ],
  variables: [{ name: "sku", defaultValue: "SKU001" }],
  fieldMapping: { SKU: "sku" },
};

describe("AI JSON parsing & schema validation", () => {
  it("accepts fenced JSON and rejects non-JSON", () => {
    expect(parseModelJson("```json\n{\"a\":1}\n```")).toEqual({ a: 1 });
    expect(parseModelJson("好的：{\"a\":2} 完成")).toEqual({ a: 2 });
    expect(() => parseModelJson("no json here")).toThrow();
  });

  it("ignores braces in explanation text and finds the real JSON object", () => {
    expect(parseModelJson('说明：输出字段 {占位符} 不是 JSON。\n```json\n{"a":1,"nested":{"b":2}}\n```\n完毕 {完}')).toEqual({
      a: 1,
      nested: { b: 2 },
    });
    expect(parseModelJson('先给个示例 {"x":1}，真正输出：{"schemaVersion":1,"elements":[]}')).toEqual({
      schemaVersion: 1,
      elements: [],
    });
    expect(parseModelJson('{"text":"字符串里有 } 和 { 也不影响"}')).toEqual({ text: "字符串里有 } 和 { 也不影响" });
  });

  it("validates the generated schemas structurally", () => {
    const templateSchema = buildTemplateJsonSchema();
    expect(templateSchema).toHaveProperty("properties.elements.items.oneOf");
    expect(buildModifyOpsJsonSchema()).toHaveProperty("properties.ops");
    expect(buildFieldMappingJsonSchema()).toHaveProperty("properties.mappings");
  });

  it("reports readable schema errors", () => {
    const errs = validateJsonSchema({ schemaVersion: 1, elements: "nope" }, buildTemplateJsonSchema());
    expect(errs.join("\n")).toContain("elements");
    const err2 = validateJsonSchema({ schemaVersion: 1, scheme: { id: "A1" } }, {
      type: "object",
      properties: { scheme: { type: "object", properties: { id: { type: "string", pattern: "^[a-z]+$" } }, required: ["id"] } },
    });
    expect(err2.join("\n")).toContain("格式不符合");
  });
});

describe("AI template / modify / mapping validation", () => {
  beforeEach(() => {
    resetStore();
  });

  it("compiles a valid template into an LWLabel design and renders ZPL", () => {
    const res = validateAiOutput("create", JSON.stringify(validTemplate), ctx());
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.result.kind).toBe("create");
    if (res.result.kind !== "create") return;
    expect(res.result.doc.pages[0]?.objects.map((o) => o.id)).toEqual(["title", "barcode", "qr"]);
    expect(res.result.doc.variables[0]?.name).toBe("sku");
    expect(res.result.doc.columnMapping?.headerSnapshot).toEqual(["SKU"]);
    expect(res.result.zplChars).toBeGreaterThan(20);
    expect(res.result.summary.join("\n")).toContain("渲染校验通过");
  });

  it("rejects out-of-bounds elements, overlapping elements and undeclared variable markers", () => {
    const out = {
      ...validTemplate,
      elements: [{ id: "t1", type: "text", x: 9000, y: 16, props: { content: "hi", fontHeight: 30 } }],
      variables: [],
      fieldMapping: {},
    };
    const r1 = validateAiOutput("create", JSON.stringify(out), ctx());
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.errors.join("\n")).toMatch(/越界/);

    const overlap = {
      ...validTemplate,
      elements: [
        { id: "a", type: "text", x: 16, y: 16, props: { content: "AAAA", fontHeight: 40 } },
        { id: "b", type: "text", x: 20, y: 20, props: { content: "BBBB", fontHeight: 40 } },
      ],
      variables: [],
      fieldMapping: {},
    };
    const r2 = validateAiOutput("create", JSON.stringify(overlap), ctx());
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.errors.join("\n")).toMatch(/重叠/);

    const unknownVar = {
      ...validTemplate,
      variables: [],
      fieldMapping: {},
    };
    const r3 = validateAiOutput("create", JSON.stringify(unknownVar), ctx());
    expect(r3.ok).toBe(false);
    if (!r3.ok) expect(r3.errors.join("\n")).toMatch(/未声明的变量 «sku»/);
  });

  it("allows a filled background box below text, but not one painted over it", () => {
    const layered: TemplateDocument = {
      ...validTemplate,
      elements: [
        { id: "bg", type: "box", x: 0, y: 0, props: { width: 640, height: 240, filled: true, color: "B" } },
        { id: "title", type: "text", x: 16, y: 16, props: { content: "LWLabel 数据线", fontHeight: 30 } },
        { id: "qr", type: "qrcode", x: 430, y: 20, props: { content: "https://example.com", magnification: 2 } },
      ],
      variables: [],
      fieldMapping: {},
    };
    const below = validateAiOutput("create", JSON.stringify(layered), ctx());
    expect(below.ok).toBe(true);

    const over = validateAiOutput(
      "create",
      JSON.stringify({ ...layered, elements: [...layered.elements.slice(1), layered.elements[0]] }),
      ctx(),
    );
    expect(over.ok).toBe(false);
    if (!over.ok) expect(over.errors.join("\n")).toMatch(/重叠/);
  });

  it("checks create fieldMapping columns against the loaded dataset", () => {
    const withData: AiValidationContext = { ...ctx(), datasetHeaders: ["SKU", "Price"] };
    const ok = validateAiOutput("create", JSON.stringify(validTemplate), withData);
    expect(ok.ok).toBe(true);

    const bad = validateAiOutput(
      "create",
      JSON.stringify({ ...validTemplate, fieldMapping: { Nope: "sku" } }),
      withData,
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.join("\n")).toContain("不在当前数据源中");
  });

  it("validates modify ops against the current design and reports what changed", () => {
    const created = validateAiOutput("create", JSON.stringify(validTemplate), ctx());
    expect(created.ok).toBe(true);
    if (!created.ok || created.result.kind !== "create") return;
    const docCtx: AiValidationContext = { ...ctx(), doc: created.result.doc };

    const ok = validateAiOutput(
      "modify",
      JSON.stringify({
        schemaVersion: 1,
        task: "modify",
        summary: "调整标题",
        ops: [{ op: "update", id: "title", x: 24, props: { fontHeight: 40 } }],
      }),
      docCtx,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok && ok.result.kind === "modify") {
      expect(ok.result.summary.join("\n")).toContain("x 16 → 24");
      expect(ok.result.summary.join("\n")).toContain("fontHeight");
      expect(ok.result.doc.pages[0]?.objects.find((o) => o.id === "title")?.x).toBe(24);
    }

    const bad = validateAiOutput(
      "modify",
      JSON.stringify({
        schemaVersion: 1,
        task: "modify",
        ops: [{ op: "update", id: "title", x: 9999 }],
      }),
      docCtx,
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.join("\n")).toMatch(/越界/);

    const missing = validateAiOutput(
      "modify",
      JSON.stringify({ schemaVersion: 1, task: "modify", ops: [{ op: "remove", id: "nope" }] }),
      docCtx,
    );
    expect(missing.ok).toBe(false);
  });

  it("does not fail modify because of pre-existing overlaps, but rejects newly created ones", () => {
    const created = validateAiOutput("create", JSON.stringify(validTemplate), ctx());
    expect(created.ok).toBe(true);
    if (!created.ok || created.result.kind !== "create") return;
    const doc = created.result.doc;
    const objects = [
      ...(doc.pages[0]?.objects ?? []),
      { ...doc.pages[0]?.objects[0], id: "overlay", x: 16, y: 16 },
    ];
    const ctxWithOverlap: AiValidationContext = {
      ...ctx(),
      doc: { ...doc, pages: [{ objects }] as never },
    };
    const moved = validateAiOutput(
      "modify",
      JSON.stringify({ schemaVersion: 1, task: "modify", ops: [{ op: "update", id: "qr", x: 436 }] }),
      ctxWithOverlap,
    );
    expect(moved.ok).toBe(true);

    const freshOverlap = validateAiOutput(
      "modify",
      JSON.stringify({ schemaVersion: 1, task: "modify", ops: [{ op: "update", id: "title", x: 430, y: 20 }] }),
      ctxWithOverlap,
    );
    expect(freshOverlap.ok).toBe(false);
    if (!freshOverlap.ok) expect(freshOverlap.errors.join("\n")).toMatch(/重叠/);
  });

  it("rejects modify ops that leave a removed variable marker in the final design", () => {
    const tpl: TemplateDocument = {
      schemaVersion: 1,
      name: "批次签",
      paper: { widthMm: 80, heightMm: 30, dpmm: 8 },
      elements: [{ id: "title", type: "text", x: 16, y: 16, props: { content: "批次 «lot»", fontHeight: 30 } }],
      variables: [{ name: "lot", defaultValue: "L1" }],
    };
    const created = validateAiOutput("create", JSON.stringify(tpl), ctx());
    expect(created.ok).toBe(true);
    if (!created.ok || created.result.kind !== "create") return;
    const docCtx: AiValidationContext = { ...ctx(), doc: created.result.doc };
    const res = validateAiOutput(
      "modify",
      JSON.stringify({
        schemaVersion: 1,
        task: "modify",
        ops: [
          { op: "removeVariable", name: "lot" },
          { op: "update", id: "title", props: { content: "«lot»" } },
        ],
      }),
      docCtx,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.join("\n")).toContain("未声明的变量 «lot»");
  });

  it("new design only keeps paper meta and does not inherit old design overrides", () => {
    useLabelStore.setState({
      label: {
        widthMm: 100,
        heightMm: 60,
        dpmm: 8,
        jmDensity: "B",
        labelsAcross: { count: 3, gapMm: 2 },
        printQuantity: 5,
        pauseCount: 2,
        backgroundColor: "#000000",
      },
    });
    const res = validateAiOutput("create", JSON.stringify(validTemplate), ctx());
    expect(res.ok).toBe(true);
    if (!res.ok || res.result.kind !== "create") return;
    expect(res.result.doc.label.widthMm).toBe(80);
    expect(res.result.doc.label.heightMm).toBe(30);
    expect(res.result.doc.label.dpmm).toBe(8);
    expect(res.result.doc.label.jmDensity).toBeUndefined();
    expect(res.result.doc.label.labelsAcross).toBeUndefined();
    expect(res.result.doc.label.printQuantity).toBeUndefined();
    expect(res.result.doc.label.backgroundColor).toBeUndefined();
  });

  it("rejects the same variable mapped to multiple columns", () => {
    const created = validateAiOutput("create", JSON.stringify(validTemplate), ctx());
    expect(created.ok).toBe(true);
    if (!created.ok || created.result.kind !== "create") return;
    const docCtx: AiValidationContext = {
      ...ctx(),
      doc: created.result.doc,
      datasetHeaders: ["SKU", "Price"],
    };
    const res = validateAiOutput(
      "map_fields",
      JSON.stringify({
        schemaVersion: 1,
        task: "map_fields",
        mappings: [
          { variable: "sku", column: "SKU" },
          { variable: "sku", column: "Price" },
        ],
      }),
      docCtx,
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.errors.join("\n")).toContain("被重复映射");
  });

  it("maps dataset columns to existing/new variables and rejects unknown columns", () => {
    const created = validateAiOutput("create", JSON.stringify(validTemplate), ctx());
    expect(created.ok).toBe(true);
    if (!created.ok || created.result.kind !== "create") return;
    const docCtx: AiValidationContext = {
      ...ctx(),
      doc: created.result.doc,
      datasetHeaders: ["SKU", "Price"],
    };
    const ok = validateAiOutput(
      "map_fields",
      JSON.stringify({
        schemaVersion: 1,
        task: "map_fields",
        mappings: [
          { variable: "sku", column: "SKU" },
          { variable: "price", column: "Price" },
        ],
        newVariables: [{ name: "price", defaultValue: "0" }],
      }),
      docCtx,
    );
    expect(ok.ok).toBe(true);
    if (ok.ok && ok.result.kind === "map_fields") {
      const sku = ok.result.variables.find((v) => v.name === "sku");
      const price = ok.result.variables.find((v) => v.name === "price");
      expect(sku).toBeTruthy();
      expect(price).toBeTruthy();
      expect(ok.result.mapping.bindings[sku?.id ?? ""]).toBe("SKU");
      expect(ok.result.mapping.bindings[price?.id ?? ""]).toBe("Price");
      expect(ok.result.mapping.headerSnapshot).toEqual(["SKU", "Price"]);
    }

    const bad = validateAiOutput(
      "map_fields",
      JSON.stringify({
        schemaVersion: 1,
        task: "map_fields",
        mappings: [{ variable: "sku", column: "Nope" }],
      }),
      docCtx,
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.errors.join("\n")).toContain("数据列 \"Nope\" 不存在");
  });
});

describe("AI prompt context & provider selection", () => {
  beforeEach(() => {
    resetStore();
  });

  it("estimates tokens for CJK and Latin text", () => {
    expect(estimateTokens("中文")).toBe(2);
    expect(estimateTokens("abcdefgh")).toBe(2);
  });

  it("trims large design context to maxContextChars while keeping valid JSON", () => {
    const objects = Array.from({ length: 80 }, (_, i) => ({
      id: `txt_${i}`,
      type: "text" as const,
      x: 10 + (i % 10) * 20,
      y: 10 + Math.floor(i / 10) * 15,
      props: { content: `很长很长的内容 ${"A".repeat(200)}`, fontHeight: 20 },
    }));
    useLabelStore.setState({ pages: [{ objects: objects as never }] });
    const config = { ...defaultAiConfig(), maxContextChars: 4000 };
    const built = buildTaskPrompt("modify", "把字号调大一点", ctx(), config);
    const system = built.messages[0]?.content ?? "";
    expect(system).toContain("已按上下文上限截断");
    expect(system.length).toBeLessThanOrEqual(4600);
    expect(designSummaryForPrompt(ctx()).length).toBeGreaterThan(4000);
    const contextText = system.slice(system.indexOf("【当前上下文】\n") + "【当前上下文】\n".length);
    const parsed = JSON.parse(contextText) as { _note?: string; page?: unknown; pages?: unknown[] };
    expect(parsed._note).toContain("已按上下文上限截断");
    expect(parsed.pages?.length).toBeGreaterThan(0);
  });

  it("retry trimming preserves schema rules and the last assistant output", () => {
    const objects = Array.from({ length: 80 }, (_, i) => ({
      id: `txt_${i}`,
      type: "text" as const,
      x: 10 + (i % 10) * 20,
      y: 10 + Math.floor(i / 10) * 15,
      props: { content: `很长很长的内容 ${"A".repeat(200)}`, fontHeight: 20 },
    }));
    useLabelStore.setState({ pages: [{ objects: objects as never }] });
    const config = { ...defaultAiConfig(), maxContextChars: 3000 };
    const built = buildTaskPrompt("modify", "把字号调大一点", ctx(), config);
    const raw = '```json\n{"schemaVersion":1,"task":"modify","ops":[{"op":"update","id":"nope","x":9999}]}\n```';
    const retry = fitRetryMessages(
      built,
      [
        ...built.messages,
        { role: "assistant", content: raw },
        { role: "user", content: "上一次输出没有通过 LWLabel 校验，请修复后重新输出完整 JSON" },
      ],
      2000,
    );
    expect(retry.map((m) => m.role)).toEqual(["system", "user", "assistant", "user"]);
    expect(retry[0]?.content.startsWith(built.taskPrompt)).toBe(true);
    expect(retry[0]?.content).toContain("ops");
    expect(retry[2]?.content).toBe('{"schemaVersion":1,"task":"modify","ops":[{"op":"update","id":"nope","x":9999}]}');
  });

  it("orders chat candidates with default then explicit fallback then opposite mode", () => {
    const online = createSchemeFromPreset("deepseek");
    const local = createSchemeFromPreset("ollama");
    const other = createSchemeFromPreset("openai");
    const config = {
      ...defaultAiConfig(),
      schemes: [other, local, online],
      defaultChatSchemeId: online.id,
      fallbackSchemeIds: [other.id],
    };
    expect(chatCandidateSchemes(config).map((s) => s.id)).toEqual([online.id, other.id, local.id]);
    expect(providerPreset("ollama").mode).toBe("local");
    expect(providerPreset("unknown").id).toBe("custom");
  });
});