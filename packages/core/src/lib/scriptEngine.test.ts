import { describe, expect, it } from "vitest";
import {
  applyHookToRecord,
  checkScriptSyntax,
  preprocessVb,
  runRecordHook,
  runScript,
  runValueScript,
} from "./scriptEngine";

describe("sandboxed script engine", () => {
  it("runs a JS subset with vars, loops, helpers and mutations", () => {
    const result = runScript(
      `
      function initial(s) { return s.trim().toUpperCase(); }
      let total = 0;
      for (let i = 0; i < record.qty.length; i++) total++;
      const tag = index > 0 ? "复" : "首";
      if (Number(record.qty) > 10) {
        record.level = "A";
      } else {
        record.level = "B";
      }
      variables.code = initial(record.sku) + "-" + tag;
      log("total", total);
      return { level: record.level, code: variables.code };
      `,
      { record: { sku: " ab-1 ", qty: "12" }, variables: { code: "" }, index: 1 },
      { event: "onRecord" },
    );
    expect(result.ok, JSON.stringify(result.error)).toBe(true);
    expect(result.record).toEqual({ sku: " ab-1 ", qty: "12", level: "A" });
    expect(result.variables).toEqual({ code: "AB-1-复" });
    expect(result.output).toEqual({ level: "A", code: "AB-1-复" });
    expect(result.logs).toEqual(["total 2"]);
  });

  it("supports for-of / for-in and object/array operations", () => {
    const result = runScript(
      `
      const keys = Object.keys(record);
      let out = [];
      for (const k of keys) {
        if (k.startsWith("a")) out.push(record[k]);
      }
      record.joined = out.join("/");
      return keys.length;
      `,
      { record: { a1: "x", b: "y", a2: "z" } },
      { event: "onRecord" },
    );
    expect(result.ok).toBe(true);
    expect(result.record?.joined).toBe("x/z");
    expect(result.output).toBe(3);
  });

  it("blocks host globals and prototype escape attempts", () => {
    for (const code of [
      "fetch('https://example.com')",
      "window.location.href",
      "record.constructor.constructor('return 1')()",
      "const x = record['__proto__']",
      "record['__proto__'] = {}",
      "eval('1+1')",
    ]) {
      const result = runScript(code, { record: { a: "1" } }, { event: "onRecord" });
      expect(result.ok, code).toBe(false);
      expect(result.error?.message).toBeTruthy();
    }
  });

  it("enforces the step limit and reports line numbers", () => {
    const result = runScript("let i = 0;\nwhile (true) {\n  i++;\n}\n", {}, { maxSteps: 100 });
    expect(result.ok).toBe(false);
    expect(result.error?.line).toBeGreaterThanOrEqual(2);
    expect(result.error?.message).toContain("步数超过上限");
  });

  it("reports syntax errors with a line number", () => {
    const err = checkScriptSyntax("let a = 1;\nif (a > 0) {\n  record.x = 'y'\n");
    expect(err?.line).toBeGreaterThanOrEqual(3);
    expect(err?.message).toBeTruthy();
  });

  it("preprocesses common VB/VBScript forms", () => {
    const vb = [
      "Dim tag As String",
      "Dim i As Integer",
      "If CInt(record.qty) > 10 Then",
      '  tag = "大单"',
      "Else",
      '  tag = "普通"',
      "End If",
      'record.code = Replace(UCase(record.sku), "-", "")',
      'For i = 1 To 2',
      '  record.note = record.note + "!"',
      "Next i",
      "record.ok = IIf(Len(record.sku) > 3, \"Y\", \"N\")",
      "record.tag = tag",
    ].join("\n");
    const pre = preprocessVb(vb);
    expect(pre.vbMode).toBe(true);
    const result = runScript(vb, { record: { sku: "ab-12", qty: "15", note: "", ok: "", tag: "", code: "" } }, { event: "onRecord" });
    expect(result.ok, result.error?.message).toBe(true);
    expect(result.vbMode).toBe(true);
    expect(result.record).toMatchObject({
      code: "AB12",
      note: "!!",
      ok: "Y",
      tag: "大单",
    });
  });

  it("runs a VB Sub handler when wrapped in a procedure", () => {
    const vb = [
      "Sub onRecord(record, variables)",
      "  If record.sku = \"A\" Then",
      "    variables.label = \"首件\"",
      "  Else",
      "    variables.label = \"批量\"",
      "  End If",
      "End Sub",
    ].join("\n");
    const result = runScript(vb, { record: { sku: "A" }, variables: { label: "" } }, { event: "onRecord", handler: "onRecord" });
    expect(result.ok, result.error?.message).toBe(true);
    expect(result.variables?.label).toBe("首件");
  });

  it("runs transform value scripts by return or mutation", () => {
    expect(runValueScript('return value.split("").reverse().join("")', "abc")).toEqual({ ok: true, value: "cba" });
    expect(runValueScript('value = value.trim().toUpperCase()', " x ")).toEqual({ ok: true, value: "X" });
    const bad = runValueScript("throwNotDefined()", "x");
    expect(bad.ok).toBe(false);
  });

  it("applies hooks to dataset rows by header", () => {
    const hooked = applyHookToRecord(
      'record.code = record.code + "-" + index',
      "onRecord",
      ["code", "name"],
      ["A1", "螺丝"],
      { label: "" },
      3,
    );
    expect(hooked?.cells).toEqual(["A1-3", "螺丝"]);
    expect(hooked?.result.ok).toBe(true);
    expect(applyHookToRecord("   ", "onRecord", ["a"], ["1"])).toBeNull();
  });

  it("exposes runRecordHook output and keeps failures non-throwing", () => {
    const result = runRecordHook("return record.a", "onProcess", { a: "ok" });
    expect(result.ok).toBe(true);
    expect(result.output).toBe("ok");
    const failure = runRecordHook("missingVar = 1", "onProcess", { a: "ok" });
    expect(failure.ok).toBe(false);
    expect(failure.record).toEqual({ a: "ok" });
  });
});