import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const Core = require("../js/core.js");
const WpsSheet = require("../js/host.js");

test("normalizeTable: 首行作表头，空白列补名、重名追加序号、空行跳过", () => {
  const table = Core.normalizeTable(
    [
      [" 料号 ", "料号", ""],
      ["A-001", "螺丝", 25],
      ["", "", ""],
      ["B-002", "螺母", 30],
    ],
    true,
  );
  assert.deepEqual(table.columns, ["料号", "料号_2", "列3"]);
  assert.deepEqual(table.rows, [
    ["A-001", "螺丝", "25"],
    ["B-002", "螺母", "30"],
  ]);
  assert.equal(table.skipped, 1);
});

test("normalizeTable: 不把首行当表头时全部行都是数据", () => {
  const table = Core.normalizeTable([["A-1", "x"], ["B-2"]], false);
  assert.deepEqual(table.columns, ["列1", "列2"]);
  assert.deepEqual(table.rows, [["A-1", "x"], ["B-2", ""]]);
});

test("normalizeTable: 空选区返回空表", () => {
  assert.deepEqual(Core.normalizeTable([], true), { columns: [], rows: [], skipped: 0 });
});

test("matchKey 对全半角、大小写、空格和分隔符不敏感", () => {
  assert.equal(Core.matchKey("  料 号_A-1 "), Core.matchKey("料号a1"));
  assert.equal(Core.matchKey("ＣＯＤＥ"), "code");
});

test("autoBindings: 精确匹配优先，其次归一化匹配；保存的对应关系按变量名生效", () => {
  const vars = [
    { id: "v1", name: "料号" },
    { id: "v2", name: "品名" },
    { id: "v3", name: "数量" },
  ];
  const result = Core.autoBindings(vars, ["品 名", "料号", "备注"], { 数量: "备注" });
  assert.deepEqual(result.bindings, { v1: "料号", v2: "品 名", v3: "备注" });
  assert.deepEqual(result.unmapped, []);
});

test("autoBindings: 保存的列已不存在时回退自动匹配并报告未绑定变量", () => {
  const vars = [{ id: "v1", name: "料号" }, { id: "v2", name: "颜色" }];
  const result = Core.autoBindings(vars, ["料号"], { 颜色: "旧列名" });
  assert.deepEqual(result.bindings, { v1: "料号" });
  assert.deepEqual(result.unmapped, ["颜色"]);
});

test("buildPrintPayload: 过滤空绑定、钳制份数并写入来源描述", () => {
  const payload = Core.buildPrintPayload({
    template: "外箱/箱唛.lw",
    printer: "QR-588",
    copies: "0",
    columns: ["料号", "品名"],
    rows: [["A-1", "螺丝"]],
    bindings: { v1: "料号", v2: "", v3: undefined },
    sheetName: "出货明细",
    address: "A1:B9",
  });
  assert.equal(payload.copies, 1);
  assert.deepEqual(payload.bindings, { v1: "料号" });
  assert.equal(payload.source, "WPS 表格 · 出货明细!A1:B9");
  assert.equal(Core.labelsPlanned(3, 2000), 3 * 999);
  assert.equal(Core.labelsPlanned(0, 5), 0);
});

test("explainError 把常见错误码翻译成可操作提示", () => {
  assert.match(Core.explainError({ code: "no_template_dir", error: "x" }), /模板库/);
  assert.match(Core.explainError({ code: "no_binding", error: "x" }), /字段对应/);
  assert.match(Core.explainError({ code: "print_failed", error: "打印机离线" }), /打印机离线/);
  assert.match(Core.explainError({ code: "weird", error: "异常" }), /异常.*weird/);
  assert.equal(Core.channelLabel("raw"), "原始字节直发");
});

test("WpsSheet.readSelection: 多格选区返回二维数组并附带工作表与地址", () => {
  globalThis.window = {
    Application: {
      Selection: { Value2: [["料号", "品名"], ["A-1", "螺丝"]], Address: () => "$A$1:$B$2", Areas: { Count: 1 } },
      ActiveSheet: { Name: "Sheet1" },
    },
  };
  const res = WpsSheet.readSelection();
  assert.equal(res.ok, true);
  assert.deepEqual(res.matrix, [["料号", "品名"], ["A-1", "螺丝"]]);
  assert.equal(res.sheetName, "Sheet1");
  assert.equal(res.address, "$A$1:$B$2");
});

test("WpsSheet.readSelection: 单格标量与多块选区", () => {
  globalThis.window = { Application: { Selection: { Value2: "A-1", Address: () => "$A$1", Areas: { Count: 1 } }, ActiveSheet: { Name: "S" } } };
  assert.deepEqual(WpsSheet.readSelection().matrix, [["A-1"]]);
  globalThis.window = { Application: { Selection: { Value2: 1, Areas: { Count: 2 } } } };
  const multi = WpsSheet.readSelection();
  assert.equal(multi.ok, false);
  assert.match(multi.error, /连续/);
  delete globalThis.window;
});