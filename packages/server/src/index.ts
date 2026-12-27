import { existsSync, renameSync } from "node:fs";
import type { Server } from "node:http";
import { dirname, join } from "node:path";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import { withDesigner } from "./designer.js";
import { HotFolderService, parseHotFolders } from "./hotFolders.js";
import { finishJob, startJob } from "./printJobs.js";
import { parsePrinters } from "./printers.js";
import { sendToPrinter } from "./printerSocket.js";
import { shutdown } from "./shutdown.js";
import { parseSsoConfigFromEnv } from "./sso.js";
import { ingestDeviceEvent } from "./deviceTriggers.js";
import { connectMqttBridge, mqttMessageToDeviceEvent } from "./mqttBridge.js";
import { startDeviceLineServer } from "./deviceLineServer.js";
import { startClusterWorker } from "./clusterWorker.js";

import { isServerRole, type ServerRole } from "./permissions.js";

/** Parse LWLABEL_ROLE_TOKENS as a JSON object such as
 *  {"designer":"...","reviewer":"...","operator":"...","auditor":"..."}. */
function parseRoleTokens(raw: string | undefined): Partial<Record<ServerRole, string>> | undefined {
  const text = raw?.trim();
  if (!text) return undefined;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    fail("LWLABEL_ROLE_TOKENS must be a JSON object mapping role names to bearer tokens");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    fail("LWLABEL_ROLE_TOKENS must be a JSON object mapping role names to bearer tokens");
  }
  const out: Partial<Record<ServerRole, string>> = {};
  for (const [role, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!isServerRole(role) || role === "admin" || role === "viewer") {
      fail(`LWLABEL_ROLE_TOKENS contains unsupported role "${role}"`);
    }
    if (typeof value !== "string" || value.trim() === "") fail(`LWLABEL_ROLE_TOKENS.${role} must be a non-empty string`);
    out[role] = value.trim();
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

// Docker's default stop timeout is 10 s, so open requests get half of that.
const SHUTDOWN_GRACE_MS = 5000;

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

/** Read the LWLabel-prefixed variable, falling back to the upstream ZPLab name
 *  so existing server.env files and compose stacks keep working after upgrade. */
function envAny(name: string): string | undefined {
  return process.env[`LWLABEL_${name}`] ?? process.env[`ZPLAB_${name}`];
}

/** Use lwlabel.db by default, adopting an existing zplab.db from an upgraded
 *  container/working directory instead of silently opening an empty database. */
function resolveDbPath(configured: string | undefined): string {
  const target = configured || "lwlabel.db";
  if (!existsSync(target)) {
    const legacy = join(dirname(target), "zplab.db");
    if (existsSync(legacy)) {
      try {
        renameSync(legacy, target);
      } catch {
        return legacy;
      }
    }
  }
  return target;
}

function main(): void {
  const token = envAny("TOKEN");
  if (!token) fail("LWLABEL_TOKEN is required; every design and printer route needs the bearer token");
  // Optional read-only token: GET routes only, for dashboards and shop-floor screens.
  const readonlyToken = envAny("READONLY_TOKEN")?.trim() || undefined;
  if (readonlyToken && readonlyToken === token) fail("LWLABEL_READONLY_TOKEN must differ from LWLABEL_TOKEN");
  const roleTokens = parseRoleTokens(envAny("ROLE_TOKENS"));
  const signPassword = envAny("SIGN_PASSWORD")?.trim() || undefined;
  // An empty variable from a compose file or .env means the default, not port 0.
  const port = Number(envAny("PORT") || "8787");
  if (!Number.isInteger(port) || port < 1 || port > 65535) fail("LWLABEL_PORT must be a port number from 1 to 65535");
  // Same for the host: empty must not mean every interface.
  const hostname = envAny("HOST") || "127.0.0.1";

  const listed = parsePrinters(envAny("PRINTERS"));
  if (!listed.ok) fail(`LWLABEL_PRINTERS must be a JSON list of printers: ${listed.errors.join("; ")}`);

  const hot = parseHotFolders(envAny("HOT_FOLDERS"));
  if (!hot.ok) fail(`LWLABEL_HOT_FOLDERS must be a JSON list of hot folders: ${hot.errors.join("; ")}`);
  for (const rule of hot.rules) {
    if (rule.printer && !listed.printers.has(rule.printer)) {
      fail(`hot folder "${rule.id}" names printer "${rule.printer}", which is not in LWLABEL_PRINTERS`);
    }
  }

  const designer = envAny("DESIGNER_DIR");
  if (designer && !existsSync(join(designer, "index.html"))) fail("LWLABEL_DESIGNER_DIR must be the directory of a designer build, with its index.html");

  // Browser callers need CORS; the desktop shell's webview is one of them.
  // Empty keeps the desktop origins, "*" opens it to any origin.
  const corsEnv = envAny("CORS_ORIGINS")?.trim();
  const corsOrigins = !corsEnv ? undefined : corsEnv === "*" ? ("*" as const) : corsEnv.split(",").map((o) => o.trim()).filter(Boolean);

  let sso: ReturnType<typeof parseSsoConfigFromEnv>;
  try {
    sso = parseSsoConfigFromEnv(process.env);
  } catch (error) {
    fail(`LWLABEL SSO configuration is invalid: ${error instanceof Error ? error.message : String(error)}`);
  }

  // The template library and the print log live in one file; a container mounts it.
  const db = openDb(resolveDbPath(envAny("DB")));
  const api = createApp({
    token,
    ...(readonlyToken ? { readonlyToken } : {}),
    ...(roleTokens ? { roleTokens } : {}),
    ...(signPassword ? { signPassword } : {}),
    version: process.env.LWLABEL_VERSION || process.env.ZPLAB_VERSION || "dev",
    printers: listed.printers,
    db,
    ...(sso ? { sso } : {}),
    ...(corsOrigins === undefined ? {} : { corsOrigins }),
    backupDir: envAny("BACKUP_DIR")?.trim() || "backups",
    requireTenant: envAny("REQUIRE_TENANT") === "1" || envAny("REQUIRE_TENANT") === "true",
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
  const tenantId = envAny("TENANT")?.trim() || "default";
  const stoppers: (() => void)[] = [];
  const mqttUrl = envAny("MQTT_URL")?.trim();
  if (mqttUrl) {
    try {
      const bridge = connectMqttBridge({
        url: mqttUrl,
        onLog: (line) => process.stdout.write(`${line}\n`),
        onMessage: (message) => {
          const event = mqttMessageToDeviceEvent(message.topic, message.payload);
          const result = ingestDeviceEvent(db, { tenantId, ...event });
          process.stdout.write(`mqtt ${message.topic}: ${result.decision}, jobs=${result.jobs.length}${result.errors.length ? `, errors=${result.errors.join("; ")}` : ""}\n`);
        },
      });
      stoppers.push(bridge.stop);
    } catch (error) {
      process.stderr.write(`LWLABEL_MQTT_URL is invalid: ${error instanceof Error ? error.message : String(error)}\n`);
    }
  }
  const devicePort = Number(envAny("DEVICE_TCP_PORT") || "0");
  if (Number.isInteger(devicePort) && devicePort > 0 && devicePort < 65536) {
    const lineServer = startDeviceLineServer({
      port: devicePort,
      host: envAny("DEVICE_TCP_HOST") || "127.0.0.1",
      defaultDeviceId: envAny("DEVICE_ID")?.trim() || "serial-gateway",
      onLog: (line) => process.stdout.write(`${line}\n`),
      onEvent: (event) => {
        const result = ingestDeviceEvent(db, { tenantId, ...event });
        process.stdout.write(`device ${event.deviceId}/${event.protocol}: ${result.decision}, jobs=${result.jobs.length}\n`);
      },
    });
    stoppers.push(() => lineServer.close());
  }
  if (envAny("CLUSTER_WORKER") === "1" || envAny("CLUSTER_WORKER") === "true") {
    const worker = startClusterWorker({
      db,
      printers: listed.printers,
      tenantId,
      version: process.env.LWLABEL_VERSION || process.env.ZPLAB_VERSION || "dev",
      nodeId: envAny("NODE_ID")?.trim() || undefined,
      pollMs: Number(envAny("CLUSTER_POLL_MS") || "1000"),
      log: (line) => process.stdout.write(`${line}\n`),
    });
    stoppers.push(worker.stop);
    process.stdout.write(`cluster worker enabled (node=${envAny("NODE_ID") || "hostname"})\n`);
  }
  // serve() types the result for HTTP/2 too, so the cast to Server is needed for plain HTTP.
  const server = serve({ fetch: app.fetch, hostname, port }, (info) => {
    process.stdout.write(`lwlabel-server listening on http://${info.address}:${info.port}/api/v1\n`);
    if (hot.rules.length > 0) process.stdout.write(`hot folders: ${hot.rules.map((rule) => `${rule.id}=${rule.dir}`).join(", ")}\n`);
    hotFolders.start();
  }) as Server;
  server.on("error", (err) => fail(`lwlabel-server cannot listen on ${hostname}:${port}: ${err.message}`));
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      for (const stop of stoppers) stop();
      void hotFolders.stop().then(() => shutdown(server, SHUTDOWN_GRACE_MS)).then(() => process.exit(0));
    });
  }
}

main();
