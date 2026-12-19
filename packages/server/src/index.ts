import { existsSync } from "node:fs";
import type { Server } from "node:http";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { withDesigner } from "./designer.js";
import { HotFolderService, parseHotFolders } from "./hotFolders.js";
import { finishJob, startJob } from "./printJobs.js";
import { parsePrinters } from "./printers.js";
import { sendToPrinter } from "./printerSocket.js";
import { shutdown } from "./shutdown.js";

// Docker's default stop timeout is 10 s, so open requests get half of that.
const SHUTDOWN_GRACE_MS = 5000;

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function main(): void {
  const token = process.env.ZPLAB_TOKEN;
  if (!token) fail("ZPLAB_TOKEN is required; every design and printer route needs the bearer token");
  // An empty variable from a compose file or .env means the default, not port 0.
  const port = Number(process.env.ZPLAB_PORT || "8787");
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail("ZPLAB_PORT must be a port number from 1 to 65535");
  // Same for the host: empty must not mean every interface.
  const hostname = process.env.ZPLAB_HOST || "127.0.0.1";

  const listed = parsePrinters(process.env.ZPLAB_PRINTERS);
  if (!listed.ok) fail(`ZPLAB_PRINTERS must be a JSON list of printers: ${listed.errors.join("; ")}`);

  const hot = parseHotFolders(process.env.ZPLAB_HOT_FOLDERS);
  if (!hot.ok) fail(`ZPLAB_HOT_FOLDERS must be a JSON list of hot folders: ${hot.errors.join("; ")}`);
  for (const rule of hot.rules) {
    if (rule.printer && !listed.printers.has(rule.printer)) {
      fail(`hot folder "${rule.id}" names printer "${rule.printer}", which is not in ZPLAB_PRINTERS`);
    }
  }

  const designer = process.env.ZPLAB_DESIGNER_DIR;
  if (designer && !existsSync(join(designer, "index.html"))) fail("ZPLAB_DESIGNER_DIR must be the directory of a designer build, with its index.html");

  // Browser callers need CORS; the desktop shell's webview is one of them.
  // Empty keeps the desktop origins, "*" opens it to any origin.
  const corsEnv = process.env.ZPLAB_CORS_ORIGINS?.trim();
  const corsOrigins = !corsEnv ? undefined : corsEnv === "*" ? ("*" as const) : corsEnv.split(",").map((o) => o.trim()).filter(Boolean);

  // The template library and the print log live in one file; a container mounts it.
  const db = openDb(process.env.ZPLAB_DB || "zplab.db");
  const api = createApp({
    token,
    version: process.env.ZPLAB_VERSION || "dev",
    printers: listed.printers,
    db,
    ...(corsOrigins === undefined ? {} : { corsOrigins }),
  });
  const hotFolders = new HotFolderService(hot.rules, {
    log: (line) => process.stdout.write(`${line}\n`),
    send: async (rule, zpl) => {
      const printer = rule.printer ? listed.printers.get(rule.printer) : undefined;
      if (!printer) return { ok: false, error: `no printer "${rule.printer ?? ""}"` };
      const job = startJob(db, {
        printerId: printer.id,
        channel: "raw",
        payload: zpl,
        operator: "hot-folder",
        copies: 1,
      });
      const result = await sendToPrinter(printer, zpl);
      if (result.kind !== "sent") {
        finishJob(db, job.id, "failed", result.kind);
        return { ok: false, error: `printer ${printer.id}: ${result.kind}` };
      }
      finishJob(db, job.id, "sent");
      return { ok: true, detail: `job=${job.id}` };
    },
  });
  const app = designer ? withDesigner(api, designer) : api;
  // serve() types the result for HTTP/2 too, so the cast to Server is needed for plain HTTP.
  const server = serve({ fetch: app.fetch, hostname, port }, (info) => {
    process.stdout.write(`zplab-server listening on http://${info.address}:${info.port}/api/v1\n`);
    if (hot.rules.length > 0) process.stdout.write(`hot folders: ${hot.rules.map((rule) => `${rule.id}=${rule.dir}`).join(", ")}\n`);
    hotFolders.start();
  }) as Server;
  server.on("error", (err) => fail(`zplab-server cannot listen on ${hostname}:${port}: ${err.message}`));
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => void hotFolders.stop().then(() => shutdown(server, SHUTDOWN_GRACE_MS)).then(() => process.exit(0)));
  }
}

main();
