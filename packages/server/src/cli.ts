import { readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { dpmmSchema, exportZpl, getSchema, importZpl, validateDraft, validateZpl, type ToolError } from "@lwlabel/headless";
import { parseBatchData } from "./batchData.js";
import { HotFolderService, type HotFolderRule } from "./hotFolders.js";
import { sendToPrinter } from "./printerSocket.js";

export interface CliIo {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
}

const defaultIo: CliIo = {
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
};

const HELP = `LWLabel CLI

Usage:
  lwlabel validate <design.lw|label.zpl> [--json]
  lwlabel export <design.lw> [-o out.zpl] [--data rows.csv|rows.json] [--metadata]
  lwlabel import <label.zpl> [-o design.lw] [--dpmm 8]
  lwlabel send <host[:port]> <design.lw|label.zpl> [--data rows.csv|rows.json] [--metadata]
  lwlabel schema
  lwlabel watch --dir <dir> (--printer <host[:port]> | --out-dir <dir>) [--template design.lw]
                [--archive-dir <dir>] [--error-dir <dir>] [--poll-ms 500] [--stable-ms 400]
  lwlabel --help

Runs the same parser/generator/preflight engine as the desktop app and HTTP server.
Hot folders process .zpl/.prn/.txt, .lw/.json designs (with optional sibling .csv batch),
and .csv/.json data files when --template names a design.`;

function errorText(result: ToolError): string {
  return result.errors.join("\n");
}

type ParsedArgs =
  | { ok: true; positionals: string[]; values: Record<string, string | true> }
  | { ok: false; error: string };

const VALUE_OPTIONS = new Set([
  "-o",
  "--output",
  "--data",
  "--dpmm",
  "--dir",
  "--printer",
  "--out-dir",
  "--template",
  "--archive-dir",
  "--error-dir",
  "--poll-ms",
  "--stable-ms",
]);
const FLAG_OPTIONS = new Set(["--json", "--metadata", "--help", "-h"]);

function parseArgv(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const values: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === undefined) continue;
    if (!arg.startsWith("-") || arg === "-") {
      positionals.push(arg);
      continue;
    }
    const eq = arg.indexOf("=");
    const key = eq === -1 ? arg : arg.slice(0, eq);
    if (FLAG_OPTIONS.has(key)) {
      if (eq !== -1) return { ok: false, error: `${key} does not take a value` };
      values[key] = true;
      continue;
    }
    if (VALUE_OPTIONS.has(key)) {
      const value = eq === -1 ? argv[++i] : arg.slice(eq + 1);
      if (value === undefined || value === "") return { ok: false, error: `${key} needs a value` };
      values[key] = value;
      continue;
    }
    return { ok: false, error: `unknown option: ${key}` };
  }
  return { ok: true, positionals, values };
}

function stringValue(values: Record<string, string | true>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = values[key];
    if (typeof value === "string") return value;
  }
  return undefined;
}

function parseDpmm(raw: string | undefined) {
  if (raw === undefined) return { ok: true as const, value: 8 as const };
  const parsed = dpmmSchema.safeParse(Number(raw));
  if (!parsed.success) return { ok: false as const, error: `--dpmm must be one of ${[...dpmmSchema.values].join(", ")}` };
  return { ok: true as const, value: parsed.data };
}

async function readBatchFile(path: string) {
  const text = await readFile(path, "utf8");
  const parsed = parseBatchData(basename(path), text);
  if (!parsed.ok) throw new Error(`${path}: ${parsed.error}`);
  return { headers: parsed.value.headers, rows: parsed.value.rows };
}

async function exportDesignFile(design: unknown, opts: { data?: string; metadata?: boolean }): Promise<string> {
  const batch = opts.data ? await readBatchFile(opts.data) : undefined;
  const result = exportZpl(design, {
    ...(opts.metadata ? { metadata: true } : {}),
    ...(batch ? { batch } : {}),
  });
  if (!result.ok) throw new Error(`export failed:\n${errorText(result)}`);
  for (const warning of result.warnings) process.stderr.write(`warning: ${warning}\n`);
  return result.zpl;
}

function parseHostPort(spec: string): { host: string; port: number } {
  let host = spec;
  let portText: string | undefined;
  if (spec.startsWith("[")) {
    const end = spec.indexOf("]");
    if (end === -1) throw new Error("printer address has an unclosed [");
    host = spec.slice(1, end);
    if (spec[end + 1] === ":") portText = spec.slice(end + 2);
  } else {
    const colon = spec.lastIndexOf(":");
    if (colon !== -1 && spec.indexOf(":") === colon) {
      host = spec.slice(0, colon);
      portText = spec.slice(colon + 1);
    }
  }
  if (!host) throw new Error("printer host is empty");
  const port = portText === undefined ? 9100 : Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("printer port must be 1..65535");
  return { host, port };
}

function printReport(io: CliIo, result: { ok: true } & Record<string, unknown>, json: boolean): void {
  if (json) {
    io.stdout(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }
  const warnings = Array.isArray(result.warnings) ? result.warnings : [];
  io.stdout(`ok (${warnings.length} warning${warnings.length === 1 ? "" : "s"})\n`);
  for (const warning of warnings) io.stdout(`warning: ${String(warning)}\n`);
}

function watchCommand(_positionals: string[], values: Record<string, string | true>, io: CliIo): Promise<number> {
  return new Promise((resolvePromise) => {
    void (async () => {
      try {
        const dirRaw = stringValue(values, "--dir");
        if (!dirRaw) throw new Error("watch needs --dir <dir>");
        const printerRaw = stringValue(values, "--printer");
        const outDirRaw = stringValue(values, "--out-dir");
        if (!printerRaw && !outDirRaw) throw new Error("watch needs --printer <host[:port]> or --out-dir <dir>");
        const dir = resolve(dirRaw);
        const archive = stringValue(values, "--archive-dir");
        const errors = stringValue(values, "--error-dir");
        const template = stringValue(values, "--template");
        const pollMs = Number(stringValue(values, "--poll-ms") ?? "500");
        const stableMs = Number(stringValue(values, "--stable-ms") ?? "400");
        if (!Number.isInteger(pollMs) || pollMs < 20 || pollMs > 60_000) throw new Error("--poll-ms must be 20..60000");
        if (!Number.isInteger(stableMs) || stableMs < 0 || stableMs > 60_000) throw new Error("--stable-ms must be 0..60000");
        const rule: HotFolderRule = {
          id: "cli",
          dir,
          ...(printerRaw ? { printer: printerRaw } : {}),
          ...(outDirRaw ? { outDir: resolve(outDirRaw) } : {}),
          archiveDir: resolve(archive ?? resolve(dir, "processed")),
          errorDir: resolve(errors ?? resolve(dir, "failed")),
          ...(template ? { template: resolve(template) } : {}),
          pollMs,
          stableMs,
        };
        const service = new HotFolderService([rule], {
          log: (line) => io.stdout(`${line}\n`),
          send: async (_rule, zpl) => {
            if (!printerRaw) return { ok: false, error: "no printer address" };
            const target = parseHostPort(printerRaw);
            const result = await sendToPrinter({ id: "cli", name: printerRaw, ...target }, zpl);
            return result.kind === "sent"
              ? { ok: true, detail: `sent=${printerRaw}` }
              : { ok: false, error: `printer ${printerRaw}: ${result.kind}` };
          },
        });
        service.start();
        io.stdout(`watching ${dir}${printerRaw ? ` -> ${printerRaw}` : ""}${outDirRaw ? ` -> ${outDirRaw}` : ""}\n`);
        const finish = () => {
          void service.stop().then(() => resolvePromise(0));
        };
        process.once("SIGINT", finish);
        process.once("SIGTERM", finish);
      } catch (err) {
        io.stderr(`error: ${(err as Error).message}\n`);
        resolvePromise(1);
      }
    })();
  });
}

/** Run one CLI invocation. Exported so tests can drive commands without spawning a process. */
export async function runCli(argv: string[], io: CliIo = defaultIo): Promise<number> {
  const parsed = parseArgv(argv);
  if (!parsed.ok) {
    io.stderr(`error: ${parsed.error}\n\n${HELP}\n`);
    return 2;
  }
  const { positionals, values } = parsed;
  if (positionals.length === 0 || values["--help"] || values["-h"] || positionals[0] === "help" || positionals[0] === "--help") {
    io.stdout(`${HELP}\n`);
    return positionals.length === 0 && !values["--help"] && !values["-h"] ? 2 : 0;
  }
  const command = positionals[0] ?? "";
  const args = positionals.slice(1);
  try {
    switch (command) {
      case "validate": {
        const file = args[0];
        if (!file) throw new Error("validate needs a file");
        const text = await readFile(file, "utf8");
        const head = text.replace(/^\uFEFF/, "").trimStart();
        let result;
        if (head.startsWith("{")) {
          result = validateDraft(JSON.parse(head) as unknown);
        } else {
          const dpmm = parseDpmm(stringValue(values, "--dpmm"));
          if (!dpmm.ok) throw new Error(dpmm.error);
          result = validateZpl(text, dpmm.value);
        }
        if (!result.ok) {
          io.stderr(`${errorText(result)}\n`);
          return 1;
        }
        printReport(io, result as { ok: true } & Record<string, unknown>, Boolean(values["--json"]));
        return 0;
      }
      case "export": {
        const file = args[0];
        if (!file) throw new Error("export needs a design file");
        const design = JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")) as unknown;
        const zpl = await exportDesignFile(design, {
          ...(stringValue(values, "--data") ? { data: stringValue(values, "--data") } : {}),
          ...(values["--metadata"] ? { metadata: true } : {}),
        });
        const out = stringValue(values, "-o", "--output");
        if (out) {
          await writeFile(out, zpl, "utf8");
          io.stdout(`wrote ${out} (${Buffer.byteLength(zpl, "utf8")} bytes)\n`);
        } else {
          io.stdout(zpl);
        }
        return 0;
      }
      case "import": {
        const file = args[0];
        if (!file) throw new Error("import needs a ZPL file");
        const dpmm = parseDpmm(stringValue(values, "--dpmm"));
        if (!dpmm.ok) throw new Error(dpmm.error);
        const result = importZpl(await readFile(file, "utf8"), dpmm.value);
        if (!result.ok) {
          io.stderr(`${errorText(result)}\n`);
          return 1;
        }
        const out = stringValue(values, "-o", "--output");
        const serialized = JSON.stringify(result.designFile, null, 2);
        if (out) {
          await writeFile(out, `${serialized}\n`, "utf8");
          io.stdout(`wrote ${out}\n`);
        } else {
          io.stdout(`${serialized}\n`);
        }
        return 0;
      }
      case "send": {
        const spec = args[0];
        const file = args[1];
        if (!spec || !file) throw new Error("send needs <host[:port]> <file>");
        const text = await readFile(file, "utf8");
        const head = text.replace(/^\uFEFF/, "").trimStart();
        let payload: string;
        if (head.startsWith("{")) {
          payload = await exportDesignFile(JSON.parse(head) as unknown, {
            ...(stringValue(values, "--data") ? { data: stringValue(values, "--data") } : {}),
            ...(values["--metadata"] ? { metadata: true } : {}),
          });
        } else {
          payload = text;
        }
        const target = parseHostPort(spec);
        const result = await sendToPrinter({ id: "cli", name: spec, ...target }, payload);
        if (result.kind !== "sent") {
          io.stderr(`send failed: ${result.kind}\n`);
          return 1;
        }
        io.stdout(`sent ${Buffer.byteLength(payload, "utf8")} bytes to ${spec}\n`);
        return 0;
      }
      case "schema":
        io.stdout(`${JSON.stringify(getSchema(), null, 2)}\n`);
        return 0;
      case "watch":
        return await watchCommand(args, values, io);
      default:
        io.stderr(`error: unknown command "${command}"\n\n${HELP}\n`);
        return 2;
    }
  } catch (err) {
    io.stderr(`error: ${(err as Error).message}\n`);
    return 1;
  }
}

// SEA bundles run without VITEST; tests import runCli directly.
if (!process.env.VITEST) {
  void runCli(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}