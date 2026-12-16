import { TEMPLATE_ELEMENT_TYPES } from "./templateSchema";

const PROPS_FREE: Record<string, unknown> = {
  type: "object",
  description: "对象属性；只写要改/要设置的字段，必须符合 LWLabel 对象属性规则",
  additionalProperties: true,
};

const ADD_OBJECT_SCHEMA: Record<string, unknown> = {
  type: "object",
  additionalProperties: false,
  required: ["type", "x", "y", "props"],
  properties: {
    id: { type: "string", pattern: "^[a-z][a-z0-9_]{0,31}$", description: "新对象的稳定 id（可选；不要与现有 id 冲突）" },
    type: { type: "string", enum: [...TEMPLATE_ELEMENT_TYPES] },
    x: { type: "number", minimum: 0 },
    y: { type: "number", minimum: 0 },
    positionType: { type: "string", enum: ["FO", "FT"] },
    fieldJustify: { type: "string", enum: ["L", "C", "R"] },
    props: PROPS_FREE,
  },
};

const OPS_SCHEMA: Record<string, unknown> = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "LWLabel Change Operations",
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "task", "ops"],
  properties: {
    schemaVersion: { const: 1 },
    task: { const: "modify" },
    summary: { type: "string", maxLength: 500 },
    ops: {
      type: "array",
      minItems: 1,
      maxItems: 120,
      items: {
        oneOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "id"],
            properties: {
              op: { const: "update" },
              id: { type: "string", minLength: 1 },
              x: { type: "number", minimum: 0 },
              y: { type: "number", minimum: 0 },
              positionType: { type: "string", enum: ["FO", "FT"] },
              fieldJustify: { type: "string", enum: ["L", "C", "R"] },
              props: PROPS_FREE,
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "id"],
            properties: {
              op: { const: "remove" },
              id: { type: "string", minLength: 1 },
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "object"],
            properties: {
              op: { const: "add" },
              pageIndex: { type: "integer", minimum: 0 },
              object: ADD_OBJECT_SCHEMA,
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "variable"],
            properties: {
              op: { const: "addVariable" },
              variable: {
                type: "object",
                additionalProperties: false,
                required: ["name"],
                properties: {
                  name: { type: "string", minLength: 1, maxLength: 32 },
                  defaultValue: { type: "string" },
                  comment: { type: "string" },
                },
              },
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "name"],
            properties: {
              op: { const: "updateVariable" },
              name: { type: "string", minLength: 1 },
              newName: { type: "string", minLength: 1, maxLength: 32 },
              defaultValue: { type: "string" },
              comment: { type: "string" },
            },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["op", "name"],
            properties: {
              op: { const: "removeVariable" },
              name: { type: "string", minLength: 1 },
            },
          },
        ],
      },
    },
  },
};

const MAPPING_SCHEMA: Record<string, unknown> = {
  $schema: "http://json-schema.org/draft-07/schema#",
  title: "LWLabel Field Mapping",
  type: "object",
  additionalProperties: false,
  required: ["schemaVersion", "task", "mappings"],
  properties: {
    schemaVersion: { const: 1 },
    task: { const: "map_fields" },
    summary: { type: "string", maxLength: 500 },
    mappings: {
      type: "array",
      minItems: 1,
      maxItems: 100,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["variable", "column"],
        properties: {
          variable: { type: "string", minLength: 1 },
          column: { type: "string", minLength: 1 },
        },
      },
    },
    newVariables: {
      type: "array",
      maxItems: 50,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["name"],
        properties: {
          name: { type: "string", minLength: 1, maxLength: 32 },
          defaultValue: { type: "string" },
          comment: { type: "string" },
        },
      },
    },
  },
};

let cachedOps: Record<string, unknown> | null = null;
let cachedMapping: Record<string, unknown> | null = null;

export function buildModifyOpsJsonSchema(): Record<string, unknown> {
  cachedOps ??= OPS_SCHEMA;
  return cachedOps;
}

export function buildFieldMappingJsonSchema(): Record<string, unknown> {
  cachedMapping ??= MAPPING_SCHEMA;
  return cachedMapping;
}