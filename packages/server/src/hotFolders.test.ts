import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished, describe, expect, it } from "vitest";
import { createDraft } from "@lwlabel/headless";
import { parseCsvText } from "./csv.js";
import { HotFolderService, parseHotFolders, type HotFolderRule } from "./hotFolders.js";

const ZPL = "^XA^FO10,10^A0N,30,30^FDHello^FS^XZ";

async function tempRoot(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "lwlabel-hot-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  return root;
}

function ruleAt(root: string, overrides: Partial<HotFolderRule> = {}): HotFolderRule {
  return {
    id: "orders",
    dir: join(root, "in"),
    outDir: join(root, "out"),
    archiveDir: join(root, "processed"),
    errorDir: join(root, "failed"),
    pollMs: 50,
    stableMs: 100,
    ...overrides,
  };
}

function batchDesign(): unknown {
  const created = createDraft({
    widthMm: 100,
    heightMm: 50,
    dpmm: 8,
    objects: [{ type: "text", x: 10, y: 10, props: { content: "«sku»", fontHeight: 30, fontWidth: 30 } }],
    variables: [{ name: "sku", defaultValue: "" }],
  });
  if (!created.ok) throw new Error(created.errors.join("; "));
  const file = created.designFile as unknown as { variables?: { id: string }[] } & Record<string, unknown>;
  const id = file.variables?.[0]?.id;
  if (!id) throw new Error("createDraft returned no variable id");
  file.csvMapping = { bindings: { [id]: "SKU" }, headerSnapshot: ["SKU"] };
  return file;
}

describe("parseCsvText", () => {
  it("reads BOM, quoted delimiters, doubled quotes, embedded newlines and ragged rows", () => {
    const parsed = parseCsvText('\uFEFFSKU;Name\r\nA1;"Widget; large"\r\nA2;"He said ""hi""\nthere";extra');
    expect(parsed).toEqual({
      ok: true,
      value: {
        headers: ["SKU", "Name"],
        rows: [
          ["A1", "Widget; large"],
          ["A2", 'He said "hi"\nthere'],
        ],
      },
    });
  });

  it("refuses empty input and unterminated quotes", () => {
    expect(parseCsvText("  \n").ok).toBe(false);
    expect(parseCsvText('A,B\n"oops,1').ok).toBe(false);
  });
});

describe("parseHotFolders", () => {
  it("resolves relative paths and fills defaults", () => {
    const parsed = parseHotFolders(JSON.stringify([{ id: "a", dir: "in", outDir: "out" }]), "/work");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.rules[0]).toMatchObject({
      id: "a",
      dir: expect.stringMatching(/in$/),
      outDir: expect.stringMatching(/out$/),
      archiveDir: expect.stringMatching(/in[\\/]processed$/),
      errorDir: expect.stringMatching(/in[\\/]failed$/),
      pollMs: 500,
      stableMs: 400,
    });
  });

  it("refuses duplicate ids and rules without a destination", () => {
    const dup = parseHotFolders(JSON.stringify([
      { id: "a", dir: "in", outDir: "out" },
      { id: "a", dir: "in2", outDir: "out2" },
    ]));
    expect(dup.ok).toBe(false);
    const empty = parseHotFolders(JSON.stringify([{ id: "a", dir: "in" }]));
    expect(empty.ok).toBe(false);
  });
});

describe("HotFolderService", () => {
  it("waits for a stable file, exports ZPL to outDir and archives the source", async () => {
    const root = await tempRoot();
    const rule = ruleAt(root);
    await mkdir(rule.dir, { recursive: true });
    await writeFile(join(rule.dir, "job.zpl"), ZPL, "utf8");
    const service = new HotFolderService([rule], { log: () => undefined });

    await service.scanOnce(1_000);
    expect(existsSync(join(root, "out", "job.zpl"))).toBe(false);
    expect(service.status()[0]).toMatchObject({ processed: 0, pending: 1 });

    await service.scanOnce(1_200);
    expect(await readFile(join(root, "out", "job.zpl"), "utf8")).toBe(ZPL);
    expect(existsSync(join(rule.dir, "job.zpl"))).toBe(false);
    expect(await readFile(join(rule.archiveDir, "job.zpl"), "utf8")).toBe(ZPL);
    expect(service.status()[0]).toMatchObject({ processed: 1, failed: 0 });
    expect(service.status()[0]?.last?.outcome).toBe("exported");
  });

  it("keeps sibling folders whose names share a prefix independent", async () => {
    const root = await tempRoot();
    const outA = join(root, "out-a");
    const outB = join(root, "out-b");
    const first = ruleAt(root, { id: "a", dir: join(root, "in"), outDir: outA, archiveDir: join(root, "done-a"), errorDir: join(root, "err-a") });
    const second = ruleAt(root, { id: "b", dir: join(root, "in2"), outDir: outB, archiveDir: join(root, "done-b"), errorDir: join(root, "err-b") });
    await mkdir(first.dir, { recursive: true });
    await mkdir(second.dir, { recursive: true });
    await writeFile(join(second.dir, "job.zpl"), ZPL, "utf8");
    const service = new HotFolderService([first, second], { log: () => undefined });

    // The first rule's scan must not drop the pending entry of the second
    // folder just because "in2" starts with "in".
    await service.scanOnce(1_000);
    expect(service.status().find((s) => s.id === "a")?.pending).toBe(0);
    expect(service.status().find((s) => s.id === "b")?.pending).toBe(1);

    await service.scanOnce(1_200);
    expect(await readFile(join(outB, "job.zpl"), "utf8")).toBe(ZPL);
    expect(service.status().find((s) => s.id === "b")).toMatchObject({ processed: 1, failed: 0, pending: 0 });
  });

  it("resends a modified file only after it becomes stable again", async () => {
    const root = await tempRoot();
    const rule = ruleAt(root);
    await mkdir(rule.dir, { recursive: true });
    const file = join(rule.dir, "job.zpl");
    await writeFile(file, ZPL, "utf8");
    const service = new HotFolderService([rule], { log: () => undefined });
    await service.scanOnce(1_000);
    await writeFile(file, `${ZPL}\n`, "utf8");
    await service.scanOnce(1_200);
    expect(existsSync(join(root, "out", "job.zpl"))).toBe(false);
    await service.scanOnce(1_400);
    expect(existsSync(join(root, "out", "job.zpl"))).toBe(true);
  });

  it("sends to the configured printer through the transport hook", async () => {
    const root = await tempRoot();
    const rule = ruleAt(root, { outDir: undefined, printer: "dock" });
    await mkdir(rule.dir, { recursive: true });
    await writeFile(join(rule.dir, "job.zpl"), ZPL, "utf8");
    const sent: { zpl: string; file: string }[] = [];
    const service = new HotFolderService([rule], {
      log: () => undefined,
      send: async (_rule, zpl, meta) => {
        sent.push({ zpl, file: meta.file });
        return { ok: true, detail: "job=1" };
      },
    });
    await service.scanOnce(1_000);
    await service.scanOnce(1_200);
    expect(sent).toEqual([{ zpl: ZPL, file: "job.zpl" }]);
    expect(service.status()[0]?.last).toMatchObject({ outcome: "sent", detail: "job=1" });
    expect(existsSync(join(rule.archiveDir, "job.zpl"))).toBe(true);
  });

  it("moves failures to errorDir with a sibling error note", async () => {
    const root = await tempRoot();
    const rule = ruleAt(root, { printer: "dock" });
    delete rule.outDir;
    await mkdir(rule.dir, { recursive: true });
    await writeFile(join(rule.dir, "job.zpl"), ZPL, "utf8");
    const service = new HotFolderService([rule], {
      log: () => undefined,
      send: async () => ({ ok: false, error: "printer dock: refused" }),
    });
    await service.scanOnce(1_000);
    await service.scanOnce(1_200);
    expect(existsSync(join(root, "out", "job.zpl"))).toBe(false);
    expect(existsSync(join(rule.archiveDir, "job.zpl"))).toBe(false);
    expect(existsSync(join(rule.errorDir, "job.zpl"))).toBe(true);
    expect(await readFile(join(rule.errorDir, "job.zpl.error.txt"), "utf8")).toContain("refused");
    expect(service.status()[0]).toMatchObject({ processed: 0, failed: 1 });
  });

  it("exports a design with its sibling CSV as a batch", async () => {
    const root = await tempRoot();
    const rule = ruleAt(root);
    await mkdir(rule.dir, { recursive: true });
    await writeFile(join(rule.dir, "job.lw"), JSON.stringify(batchDesign()), "utf8");
    await writeFile(join(rule.dir, "job.csv"), "SKU\nA1\nA2\n", "utf8");
    const service = new HotFolderService([rule], { log: () => undefined });
    await service.scanOnce(1_000);
    await service.scanOnce(1_200);
    const out = await readFile(join(root, "out", "job.zpl"), "utf8");
    expect(out).toContain("^XA");
    expect((out.match(/\^XFR:/g) ?? []).length).toBe(2);
    expect(existsSync(join(rule.dir, "job.csv"))).toBe(false);
    expect(existsSync(join(rule.archiveDir, "job.csv"))).toBe(true);
  });

  it("turns dropped CSV data into a batch using the configured template", async () => {
    const root = await tempRoot();
    const template = join(root, "template.lw");
    await writeFile(template, JSON.stringify(batchDesign()), "utf8");
    const rule = ruleAt(root, { template });
    await mkdir(rule.dir, { recursive: true });
    await writeFile(join(rule.dir, "orders.csv"), "SKU\nB1\nB2\nB3\n", "utf8");
    const service = new HotFolderService([rule], { log: () => undefined });
    await service.scanOnce(1_000);
    await service.scanOnce(1_200);
    const out = await readFile(join(root, "out", "orders.zpl"), "utf8");
    expect((out.match(/\^XFR:/g) ?? []).length).toBe(3);
    expect(existsSync(join(rule.archiveDir, "orders.csv"))).toBe(true);
  });

  it("records unsupported text as failed instead of sending it", async () => {
    const root = await tempRoot();
    const rule = ruleAt(root);
    await mkdir(rule.dir, { recursive: true });
    await writeFile(join(rule.dir, "notes.txt"), "not zpl", "utf8");
    const service = new HotFolderService([rule], { log: () => undefined });
    await service.scanOnce(1_000);
    await service.scanOnce(1_200);
    expect(existsSync(join(rule.errorDir, "notes.txt"))).toBe(true);
    expect(service.status()[0]?.failed).toBe(1);
  });
});