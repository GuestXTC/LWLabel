import { getEntry } from "@lwlabel/core/registry";

export const TEMPLATE_SCHEMA_VERSION = 1 as const;

/** The four core element families the AI is allowed to create, plus the two
 *  simple primitives that are useful for borders/rulers. */
export const TEMPLATE_ELEMENT_TYPES = [
  "text",
  "code128",
  "code39",
  "ean13",
  "qrcode",
  "datamatrix",
  "table",
  "box",
  "line",
] as const;
export type TemplateElementType = (typeof TEMPLATE_ELEMENT_TYPES)[number];

export interface TemplateVariableDef {
  name: string;
  defaultValue?: string;
  comment?: string;
}

export interface TemplatePaper {
  widthMm: number;
  heightMm: number;
  dpmm?: 6 | 8 | 12 | 24;
}

export interface TemplateElement {
  id: string;
  type: TemplateElementType;
  x: number;
  y: number;
  positionType?: "FO" | "FT";
  fieldJustify?: "L" | "C" | "R";
  binding?: string;
  props: Record<string, unknown>;
}

export interface TemplateDocument {
  schemaVersion: typeof TEMPLATE_SCHEMA_VERSION;
  name: string;
  paper: TemplatePaper;
  elements: TemplateElement[];
  variables?: TemplateVariableDef[];
  fieldMapping?: Record<string, string>;
}

/** Properties exposed per element type. Everything is still constrained by the
 *  registry's own PropSpec (min/max/enum) when the JSON Schema is generated. */
const EXPOSED_PROPS: Record<TemplateElementType, readonly string[]> = {
  text: [
    "content",
    "fontId",
    "printerFontName",
    "fontHeight",
    "fontWidth",
    "rotation",
    "bold",
    "reverse",
    "blockWidth",
    "blockLines",
    "blockJustify",
  ],
  code128: [
    "content",
    "height",
    "moduleWidth",
    "printInterpretation",
    "printInterpretationAbove",
    "checkDigit",
    "rotation",
    "gs1",
  ],
  code39: [
    "content",
    "height",
    "moduleWidth",
    "printInterpretation",
    "printInterpretationAbove",
    "checkDigit",
    "rotation",
  ],
  ean13: [
    "content",
    "height",
    "moduleWidth",
    "printInterpretation",
    "printInterpretationAbove",
    "rotation",
  ],
  qrcode: ["content", "magnification", "errorCorrection", "model", "rotation"],
  datamatrix: ["content", "dimension", "quality", "rotation", "gs1", "aspectRatio"],
  table: [
    "rows",
    "cols",
    "cellW",
    "cellH",
    "lineWidth",
    "outerLineWidth",
    "cellFontSize",
    "align",
    "cells",
    "fontId",
    "printerFontName",
  ],
  box: ["width", "height", "thickness", "filled", "color", "rounding"],
  line: ["angle", "length", "thickness", "color"],
};

const PROP_DESCRIPTIONS: Record<string, string> = {
  content: "打印内容；需要变量绑定时写 «变量名»（如 «sku»），可混排固定文字",
  fontId: "字体/字形 ID：内置字体 0、A-H 或自定义别名；与 printerFontName 二选一",
  printerFontName: "打印机字体名（如 E:ARIAL.TTF）；与 fontId 二选一",
  fontHeight: "字号：字符高度，单位 dots（203dpi 下 1mm≈8 dots）",
  fontWidth: "字符宽度 dots；0 表示按字高自动等比",
  rotation: "旋转：N=0°，R=90°，I=180°，B=270°",
  bold: "加粗（仅文本）",
  reverse: "反白",
  blockWidth: "文本块宽度 dots（可选，用于自动换行）",
  blockLines: "文本块最多行数（可选）",
  blockJustify: "文本块对齐 L/C/R（可选）",
  height: "一维条码高度 dots",
  moduleWidth: "条码模块宽度 dots（1-10，越大越宽）",
  printInterpretation: "是否在人眼可读位置打印条码内容",
  printInterpretationAbove: "可读文字是否在条码上方",
  checkDigit: "是否包含校验位",
  gs1: "是否启用 GS1 模式（条码内容按 (01)... 片段书写）",
  magnification: "二维码放大倍数（模块尺寸），整数 1-100，常用 4-10",
  errorCorrection: "二维码纠错等级 L/M/Q/H",
  model: "二维码模型（2 为常用 Model 2）",
  dimension: "Data Matrix 模块尺寸（1-12，常用 5）",
  quality: "Data Matrix 质量等级",
  aspectRatio: "Data Matrix 长宽比 1 或 2",
  rows: "表格行数 1-30",
  cols: "表格列数 1-30",
  cellW: "表格列宽 dots",
  cellH: "表格行高 dots",
  lineWidth: "表格内线宽 dots",
  outerLineWidth: "表格外线宽 dots",
  cellFontSize: "表格单元格字号 dots",
  align: "表格文字对齐 L/C/R",
  cells: "二维字符串数组，cells[row][col] 为单元格文本；行数/列数应与 rows/cols 一致",
  width: "矩形宽度 dots",
  height_box: "矩形高度 dots",
  thickness: "线宽 dots",
  filled: "是否实心填充",
  color: "颜色 B=黑 / W=白",
  rounding: "圆角 0-8",
  angle: "线段角度（度，-359..359）",
  length: "线段长度 dots",
};

function propSchemaFor(type: TemplateElementType, key: string): Record<string, unknown> | null {
  if (type === "table" && key === "cells") {
    return {
      type: "array",
      description: PROP_DESCRIPTIONS.cells,
      minItems: 1,
      maxItems: 30,
      items: {
        type: "array",
        minItems: 1,
        maxItems: 30,
        items: { type: "string" },
      },
    };
  }
  if (type === "box" && key === "height") {
    const spec = getEntry(type)?.propSpecs?.["height"] as { min?: number; max?: number } | undefined;
    return {
      type: "number",
      description: PROP_DESCRIPTIONS.height_box,
      ...(spec?.min !== undefined ? { minimum: spec.min } : {}),
      ...(spec?.max !== undefined ? { maximum: spec.max } : {}),
    };
  }
  const entry = getEntry(type);
  const spec = entry?.propSpecs?.[key] as
    | {
        type?: string;
        min?: number;
        max?: number;
        integer?: boolean;
        values?: readonly unknown[];
      }
    | undefined;
  if (!spec) {
    if (key === "content") return { type: "string", description: PROP_DESCRIPTIONS.content };
    return null;
  }
  const description = PROP_DESCRIPTIONS[key];
  if (spec.type === "number") {
    return {
      type: spec.integer ? "integer" : "number",
      ...(description ? { description } : {}),
      ...(spec.min !== undefined ? { minimum: spec.min } : {}),
      ...(spec.max !== undefined ? { maximum: spec.max } : {}),
      ...(spec.values ? { enum: spec.values } : {}),
    };
  }
  if (spec.type === "string") {
    return {
      type: "string",
      ...(description ? { description } : {}),
      ...(spec.values ? { enum: spec.values } : {}),
    };
  }
  if (spec.type === "boolean") {
    return { type: "boolean", ...(description ? { description } : {}) };
  }
  if (spec.type === "array") {
    return { type: "array", ...(description ? { description } : {}) };
  }
  return { ...(description ? { description } : {}) };
}

function buildPropsSchema(type: TemplateElementType): Record<string, unknown> {
  const entry = getEntry(type);
  const properties: Record<string, unknown> = {};
  for (const key of EXPOSED_PROPS[type]) {
    if (key !== "content" && key !== "height" && entry && !Object.hasOwn(entry.propSpecs, key)) continue;
    const schema = propSchemaFor(type, key);
    if (schema) properties[key] = schema;
  }
  const requiresContent = type === "text" || type === "code128" || type === "code39" || type === "ean13" || type === "qrcode" || type === "datamatrix";
  return {
    type: "object",
    description: "对象属性（省略的字段采用该类型默认值）",
    additionalProperties: false,
    ...(requiresContent ? { required: ["content"] } : {}),
    properties,
  };
}

function buildElementSchema(type: TemplateElementType): Record<string, unknown> {
  const propsSchema = buildPropsSchema(type);
  return {
    type: "object",
    additionalProperties: false,
    required: ["id", "type", "x", "y", "props"],
    properties: {
      id: {
        type: "string",
        pattern: "^[a-z][a-z0-9_]{0,31}$",
        description: "稳定且唯一的命名规则：小写字母开头，只含小写字母/数字/下划线，如 title、sku_text、barcode_main",
      },
      type: { const: type, description: `元素类型：${type}` },
      x: { type: "number", minimum: 0, description: "左上角 X 坐标，单位 dots" },
      y: { type: "number", minimum: 0, description: "左上角 Y 坐标，单位 dots" },
      positionType: { type: "string", enum: ["FO", "FT"], description: "定位基准：FO=左上角（默认），FT=字段左上角定位" },
      fieldJustify: { type: "string", enum: ["L", "C", "R"], description: "字段对齐（可选）" },
      binding: {
        type: "string",
        description: "可选：单字段数据绑定变量名；若 props.content 为空则自动写成 «变量名»",
      },
      props: propsSchema,
    },
  };
}

let cachedSchema: Record<string, unknown> | null = null;

/** Code-generated, stable JSON Schema for the unified template document.
 *  It describes paper, element types, positions, fonts/sizes, data bindings
 *  and naming rules; the model never emits raw ZPL or canvas commands. */
export function buildTemplateJsonSchema(): Record<string, unknown> {
  if (cachedSchema) return cachedSchema;
  const typeSchemas = TEMPLATE_ELEMENT_TYPES.map((type) => buildElementSchema(type));
  cachedSchema = {
    $schema: "http://json-schema.org/draft-07/schema#",
    title: "LWLabel Template Document",
    description:
      "LWLabel 统一标签模板 JSON。坐标与字号均为 dots（1mm = dpmm dots，默认 8 dots/mm）。" +
      "只能输出此结构，不要输出 ZPL、脚本或画布指令。命名规则：元素 id 唯一且符合 ^[a-z][a-z0-9_]{0,31}$；" +
      "变量名在 variables 中声明，元素内容用 «变量名» 引用，或通过 binding 绑定单字段。",
    type: "object",
    additionalProperties: false,
    required: ["schemaVersion", "name", "paper", "elements"],
    properties: {
      schemaVersion: { const: TEMPLATE_SCHEMA_VERSION, description: "模板结构版本，固定为 1" },
      name: { type: "string", minLength: 1, maxLength: 120, description: "标签模板名称" },
      paper: {
        type: "object",
        additionalProperties: false,
        required: ["widthMm", "heightMm"],
        properties: {
          widthMm: { type: "number", minimum: 5, maximum: 300, description: "标签纸宽度 mm" },
          heightMm: { type: "number", minimum: 5, maximum: 500, description: "标签纸高度 mm" },
          dpmm: { type: "integer", enum: [6, 8, 12, 24], description: "打印密度 dots/mm，默认 8（203dpi）" },
        },
      },
      elements: {
        type: "array",
        minItems: 1,
        maxItems: 120,
        description: "元素列表；所有元素必须位于纸张范围内且避免非预期重叠",
        items: { oneOf: typeSchemas },
      },
      variables: {
        type: "array",
        maxItems: 99,
        description: "变量声明（数据绑定目标）",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["name"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 32, description: "变量名（不含 «»）" },
            defaultValue: { type: "string", description: "默认值（示例数据或占位）" },
            comment: { type: "string", description: "变量说明" },
          },
        },
      },
      fieldMapping: {
        type: "object",
        description: "可选：数据集列名 -> 变量名 的字段映射",
        additionalProperties: { type: "string" },
      },
    },
  };
  return cachedSchema;
}

/** Compact prompt-side summary because `json_object` / `none` providers never
 *  receive the JSON Schema itself. */
export const TEMPLATE_SCHEMA_PROMPT = `统一模板 JSON（必须严格遵守，只输出 JSON，不要输出解释或 markdown）：
{
  "schemaVersion": 1,
  "name": "模板名称",
  "paper": { "widthMm": number, "heightMm": number, "dpmm": 8 },
  "elements": [
    {
      "id": "唯一命名，小写字母开头，仅小写字母/数字/下划线，如 title、sku_text、barcode_main",
      "type": "text | code128 | code39 | ean13 | qrcode | datamatrix | table | box | line",
      "x": number, "y": number,
      "binding": "可选：单字段绑定的变量名",
      "props": {
        // text: content, fontId(如 "0"/"A"/"H"), printerFontName?, fontHeight(字号 dots), fontWidth?, rotation("N"/"R"/"I"/"B"), bold?, reverse?, blockWidth?, blockLines?
        // code128/code39/ean13: content, height(dots), moduleWidth, printInterpretation?, rotation?
        // qrcode: content, magnification(1-100 常用4-10), errorCorrection("L"/"M"/"Q"/"H"), rotation?
        // datamatrix: content, dimension(1-12 常用5), rotation?
        // table: rows, cols, cellW(dots), cellH(dots), lineWidth?, outerLineWidth?, cellFontSize?, align("L"/"C"/"R"), cells(二维字符串数组)
        // box: width, height, thickness, filled?, color("B"/"W"), rounding?
        // line: angle, length, thickness, color?
      }
    }
  ],
  "variables": [ { "name": "变量名，不含«»", "defaultValue": "示例值", "comment": "说明" } ],
  "fieldMapping": { "数据列名": "变量名" }
}
约束：
1) 所有坐标、尺寸、字号单位都是 dots，1mm = dpmm dots（默认 dpmm=8，即 1mm=8 dots）。
2) 元素必须在纸张范围内（0 ≤ x < widthMm*dpmm，0 ≤ y < heightMm*dpmm，x+宽/高不越界），按从上到下、从左到右排布，避免元素重叠。
3) 数据绑定：变量必须先在 variables 中声明；文本/条码内容中引用变量用 «变量名»（例如 "料号：«sku»"），或对单字段元素设置 "binding": "sku"。
4) 字体用 fontId（"0"、A-H 等内置字体或别名）或 printerFontName；字号用 fontHeight（dots）。
5) 只输出上述 JSON 结构，不能操作画布，不要输出 ZPL 或任何其它字段。`;

export const MODIFY_OPS_PROMPT = `修改任务输出格式（只输出 JSON，不要输出解释或 markdown）：
{
  "schemaVersion": 1,
  "task": "modify",
  "summary": "一句话说明改了什么",
  "ops": [
    // 仅允许以下操作，按顺序执行；每个操作只做最小必要修改
    { "op": "update", "id": "现有元素 id", "x"?: number, "y"?: number, "props"?: { 要改的属性: 新值 } },
    { "op": "remove", "id": "现有元素 id" },
    { "op": "add", "pageIndex"?: 0, "object": { "id"?: "新元素 id", "type": "text|code128|...|table|box|line", "x": number, "y": number, "props": { ... } } },
    { "op": "addVariable", "variable": { "name": "变量名", "defaultValue"?: string, "comment"?: string } },
    { "op": "updateVariable", "name": "变量名", "newName"?: string, "defaultValue"?: string, "comment"?: string },
    { "op": "removeVariable", "name": "变量名" }
  ]
}
规则：
- 只能使用“当前设计摘要”里真实存在的元素 id / 变量名；新增元素 id 不要与现有冲突。
- “放大一点/移动/改字/改颜色/改字体/改字号”等修改只输出对应 update 的最小 props 变更（如 fontHeight、height、moduleWidth、x、y），不要删除重建。
- 坐标单位为 dots（1mm = dpmm dots）。修改后元素不能越界、不能与其它元素非预期重叠。
- 若指令涉及新字段，先 addVariable，再 update 相关元素 content 使用 «新变量»。
- 不要输出 ZPL、画布指令或多余字段。`;

export const MAPPING_PROMPT = `字段映射任务输出格式（只输出 JSON，不要输出解释或 markdown）：
{
  "schemaVersion": 1,
  "task": "map_fields",
  "summary": "一句话说明映射关系",
  "mappings": [ { "variable": "现有或新增变量名", "column": "数据列名（必须在数据列中存在）" } ],
  "newVariables": [ { "name": "新增变量名", "defaultValue": "", "comment": "说明" } ]
}
规则：
- 只能把数据列映射到变量；若变量尚未存在，先在 newVariables 里声明并在 mappings 中引用。
- 优先复用现有变量；仅当没有合适变量时才新增。
- column 必须来自“可用数据列”列表；variable 必须来自“现有变量”或 newVariables。
- 不要修改画布元素或输出 ZPL。`;