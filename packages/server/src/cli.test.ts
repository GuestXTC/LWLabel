import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished, describe, expect, it, vi } from "vitest";
import { runCli, type CliIo } from "./cli.js";
import { received, stubPrinter } from "./printerStub.js";

const ZPL = "^XA^FO10,10^A0N,30,30^FDHello^FS^XZ";

function capture() {
  let out = "";
  let err = "";
  const io: CliIo = {
    stdout: (text) => {
      out += text;
    },
    stderr: (text) => {
      err += text;
    },
  };
  return { io, get out() { return out; }, get err() { return err; } };
}

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "lwlabel-cli-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

describe("lwlabel CLI", () => {
  it("prints help and returns 2 with no command", async () => {
    const noArgs = capture();
    expect(await runCli([], noArgs.io)).toBe(2);
    expect(noArgs.out).toContain("LWLabel CLI");
    const help = capture();
    expect(await runCli(["--help"], help.io)).toBe(0);
    expect(help.out).toContain("lwlabel export");
  });

  it("validates raw ZPL and reports invalid ZPL as an error", async () => {
    const dir = await tempDir();
    const good = join(dir, "good.zpl");
    await writeFile(good, ZPL, "utf8");
    const ok = capture();
    expect(await runCli(["validate", good], ok.io)).toBe(0);
    expect(ok.out).toContain("ok");
    const bad = join(dir, "bad.zpl");
    await writeFile(bad, "hello", "utf8");
    const failed = capture();
    expect(await runCli(["validate", bad], failed.io)).toBe(1);
    expect(failed.err).not.toBe("");
  });

  it("imports ZPL into a design file and exports it back to ZPL", async () => {
    const dir = await tempDir();
    const zplPath = join(dir, "in.zpl");
    const designPath = join(dir, "out.lw");
    const exported = join(dir, "out.zpl");
    await writeFile(zplPath, ZPL, "utf8");
    const imported = capture();
    expect(await runCli(["import", zplPath, "-o", designPath], imported.io)).toBe(0);
    const design = JSON.parse(await readFile(designPath, "utf8")) as { pages: unknown[] };
    expect(design.pages.length).toBe(1);
    const ex = capture();
    expect(await runCli(["export", designPath, "-o", exported], ex.io)).toBe(0);
    expect(await readFile(exported, "utf8")).toContain("^XA");
  });

  it("exports a design with a CSV batch", async () => {
    const dir = await tempDir();
    const zplPath = join(dir, "in.zpl");
    const designPath = join(dir, "template.lw");
    const csvPath = join(dir, "rows.csv");
    const exported = join(dir, "batch.zpl");
    await writeFile(zplPath, "^XA^FO10,10^A0N,30,30^FNK1^FN1^FS^FD«sku»^FS^XZ", "utf8");
    // A hand-built design with one variable and its mapping is simpler than relying on ZPL parsing to create variables.
    const design = {
      schemaVersion: 6,
      label: { widthMm: 100, heightMm: 50, dpmm: 8 },
      variables: [{ id: "v1", name: "sku", defaultValue: "", fnNumber: 1 }],
      csvMapping: { bindings: { v1: "SKU" }, headerSnapshot: ["SKU"] },
      pages: [{ objects: [{ id: "t1", type: "text", x: 10, y: 10, rotation: 0, props: { content: "«sku»", fontHeight: 30, fontWidth: 30 } }] }],
    };
    await writeFile(designPath, JSON.stringify(design), "utf8");
    await writeFile(csvPath, "SKU\nA1\nA2\nA3\n", "utf8");
    const run = capture();
    expect(await runCli(["export", designPath, "--data", csvPath, "-o", exported], run.io)).toBe(0);
    const zpl = await readFile(exported, "utf8");
    expect((zpl.match(/\^XFR:/g) ?? []).length).toBe(3);
  });

  it("sends a ZPL file to a TCP printer address", async () => {
    const dir = await tempDir();
    const file = join(dir, "job.zpl");
    await writeFile(file, ZPL, "utf8");
    let payload = "";
    const printer = await stubPrinter((socket) => {
      void received(socket).then((text) => {
        payload = text;
      });
    });
    const run = capture();
    expect(await runCli(["send", `${printer.host}:${printer.port}`, file], run.io)).toBe(0);
    await vi.waitFor(() => expect(payload).toBe(ZPL));
    expect(run.out).toContain("sent");
  });

  it("prints the object schema", async () => {
    const run = capture();
    expect(await runCli(["schema"], run.io)).toBe(0);
    expect(JSON.parse(run.out)).toHaveProperty("types");
  });
});