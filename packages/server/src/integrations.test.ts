import { describe, it, expect } from "vitest";
import net, { type AddressInfo } from "node:net";
import { createApp } from "./app.js";
import { openDb, type Db } from "./db.js";
import { ERP_ADAPTERS, parseErpPayload } from "./erpAdapters.js";
import {
  createDeviceRule,
  deleteDeviceRule,
  evaluateDeviceCondition,
  ingestDeviceEvent,
  listDeviceEvents,
  listDeviceRules,
  updateDeviceRule,
} from "./deviceTriggers.js";
import {
  buildConnectPacket,
  buildSubscribePacket,
  connectMqttBridge,
  consumeMqttPackets,
  mqttMessageToDeviceEvent,
  parseMqttUrl,
  parsePublishBody,
} from "./mqttBridge.js";
import { parseDeviceLine, startDeviceLineServer } from "./deviceLineServer.js";
import { tickClusterWorker } from "./clusterWorker.js";
import { enqueueClusterJob } from "./cluster.js";
import { listJobs } from "./printJobs.js";

const DESIGN = {
  schemaVersion: 3,
  label: { widthMm: 100, heightMm: 50, dpmm: 8 },
  pages: [
    {
      objects: [
        {
          id: "t1",
          type: "text",
          x: 10,
          y: 10,
          rotation: 0,
          props: { content: "«lot»", fontHeight: 30, fontWidth: 0, rotation: "N", reverse: false },
        },
      ],
    },
  ],
  variables: [{ id: "v-lot", name: "lot" }],
  csvMapping: { bindings: { "v-lot": "Lot" }, headerSnapshot: ["Lot"] },
};

function seedTemplate(db: Db, id = "tpl-1"): void {
  const now = "2026-12-27T09:00:00.000Z";
  db.prepare(
    `INSERT INTO templates (id, name, folder, width_mm, height_mm, dpi, status, current_ver, variant_group, variant_label, created_at, updated_at)
     VALUES (?, 'Material label', 'default', 100, 50, 203, 'approved', 1, NULL, NULL, ?, ?)`,
  ).run(id, now, now);
  db.prepare(
    `INSERT INTO template_versions (id, template_id, version, design_json, note, author, sha256, created_at)
     VALUES (?, ?, 1, ?, 'init', 'tester', 'sha-1', ?)`,
  ).run(`${id}-v1`, id, JSON.stringify(DESIGN), now);
}

describe("ERP/MES adapters", () => {
  it("parses every vendor sample into canonical print records", () => {
    for (const adapter of ERP_ADAPTERS) {
      const result = parseErpPayload(adapter.vendor, adapter.sample, adapter.contentTypes[0]);
      expect(result.tasks.length, adapter.vendor).toBeGreaterThan(0);
      const data = result.tasks[0]!.data;
      expect(data.doc_no, adapter.vendor).toBe("SO-001");
      expect(data.material_code, adapter.vendor).toBe("M-100");
      expect(data.quantity, adapter.vendor).toBe("120");
      expect(data.batch_no, adapter.vendor).toBe("L01");
    }
  });

  it("parses Kingdee XML, generic CSV and preserves extra fields", () => {
    const kingdeeXml = `<Result><ResponseStatus><IsSuccess>true</IsSuccess></ResponseStatus><NeedReturnData><FBillNo>SO-XML</FBillNo><FEntity><FMaterialId><FNumber>M-200</FNumber><FName>面板</FName></FMaterialId><FQty>8</FQty><FLot><FNumber>L9</FNumber></FLot></FEntity></NeedReturnData></Result>`;
    const k = parseErpPayload("kingdee", kingdeeXml, "application/xml");
    expect(k.tasks[0]!.data).toMatchObject({ doc_no: "SO-XML", material_code: "M-200", material_name: "面板", quantity: "8", batch_no: "L9" });
    const csv = "billNo,materialCode,materialName,quantity,batchNo,custom\nSO-CSV,M-9,壳,5,B1,extra-value";
    const c = parseErpPayload("generic", csv, "text/csv");
    expect(c.tasks[0]!.data).toMatchObject({ doc_no: "SO-CSV", material_code: "M-9", quantity: "5", batch_no: "B1" });
    expect(c.tasks[0]!.data["custom"]).toBe("extra-value");
  });

  it("reports malformed or empty payloads as errors", () => {
    expect(() => parseErpPayload("generic", "  ")).toThrow(/empty/);
    expect(() => parseErpPayload("generic", "{bad json")).toThrow(/cannot parse/);
    const noItems = parseErpPayload("sap", "<IDOC><EDI_DC40><DOCNUM>D1</DOCNUM></EDI_DC40></IDOC>", "text/xml");
    expect(noItems.tasks).toHaveLength(0);
    expect(noItems.warnings.length).toBeGreaterThan(0);
  });
});

describe("device triggers", () => {
  it("evaluates scan, weight, range and stable-scale conditions", () => {
    expect(evaluateDeviceCondition({ type: "regex", pattern: "^M-\\d+$" }, { payload: "M-100" })).toBe(true);
    expect(evaluateDeviceCondition({ type: "regex", pattern: "^M-\\d+$" }, { payload: "X-1" })).toBe(false);
    expect(evaluateDeviceCondition({ type: "threshold", operator: "gte", value: 10 }, { value: "12.5" })).toBe(true);
    expect(evaluateDeviceCondition({ type: "threshold", operator: "lt", value: 10 }, {}, 12.5)).toBe(false);
    expect(evaluateDeviceCondition({ type: "range", min: 5, max: 15 }, { weight: "12.5" })).toBe(true);
    expect(evaluateDeviceCondition({ type: "stable-scale", min: 5, max: 15 }, { weight: "12.5" }, 12.5, false)).toBe(false);
    expect(evaluateDeviceCondition({ type: "equals", value: "OK", target: "fields.result" }, { "fields.result": "OK" })).toBe(true);
  });

  it("queues a rendered label when a scanner event matches, and ignores non-matches", () => {
    const db = openDb(":memory:");
    seedTemplate(db);
    const rule = createDeviceRule(db, {
      name: "Scan material",
      deviceId: "scanner-1",
      protocol: "serial-scanner",
      condition: { type: "regex", pattern: "^M-" },
      templateId: "tpl-1",
      printerId: "printer-1",
      mapping: { Lot: "fields.lot" },
    });
    expect(listDeviceRules(db, "default").map((r) => r.id)).toEqual([rule.id]);
    const hit = ingestDeviceEvent(db, {
      deviceId: "scanner-1",
      protocol: "serial-scanner",
      payload: "M-100",
      fields: { lot: "LOT-77" },
    });
    expect(hit.decision).toBe("queued");
    expect(hit.jobs).toHaveLength(1);
    expect(hit.jobs[0]!.payload).toContain("LOT-77");
    expect(hit.jobs[0]!.operator).toBe("device:scanner-1");

    const miss = ingestDeviceEvent(db, { deviceId: "scanner-1", protocol: "serial-scanner", payload: "X-9" });
    expect(miss.decision).toBe("ignored_no_match");
    expect(listDeviceEvents(db)).toHaveLength(2);
    expect(listDeviceEvents(db)[0]!.decision).toBe("ignored_no_match");
  });

  it("supports scales, wildcard device rules, updates, disabling, deletion and error reporting", () => {
    const db = openDb(":memory:");
    seedTemplate(db);
    const rule = createDeviceRule(db, {
      name: "Stable heavy scale",
      deviceId: "*",
      protocol: "scale",
      condition: { type: "stable-scale", min: 10, max: 50 },
      templateId: "tpl-1",
      printerId: "p1",
      mapping: { Lot: "=AUTO-LOT" },
    });
    expect(ingestDeviceEvent(db, { deviceId: "scale-9", protocol: "scale", value: 20, stable: false }).decision).toBe("ignored_no_match");
    const ok = ingestDeviceEvent(db, { deviceId: "scale-9", protocol: "scale", value: 20, stable: true });
    expect(ok.decision).toBe("queued");
    expect(ok.jobs[0]!.payload).toContain("AUTO-LOT");

    expect(updateDeviceRule(db, rule.id, { enabled: false })?.enabled).toBe(false);
    expect(ingestDeviceEvent(db, { deviceId: "scale-9", protocol: "scale", value: 20, stable: true }).decision).toBe("ignored_no_match");
    expect(updateDeviceRule(db, rule.id, { enabled: true, templateId: "missing" })?.templateId).toBe("missing");
    const err = ingestDeviceEvent(db, { deviceId: "scale-9", protocol: "scale", value: 20, stable: true });
    expect(err.decision).toBe("error");
    expect(err.errors[0]).toMatch(/has no current version/);
    expect(deleteDeviceRule(db, rule.id)).toBe(true);
    expect(deleteDeviceRule(db, rule.id)).toBe(false);
    expect(() => createDeviceRule(db, { name: "bad", protocol: "nope", templateId: "t", printerId: "p" })).toThrow(/protocol/);
    expect(() => createDeviceRule(db, { name: "bad", condition: { type: "regex", pattern: "[" }, templateId: "t", printerId: "p" })).toThrow(/invalid regex/);
    expect(() => ingestDeviceEvent(db, { deviceId: "", protocol: "scale" })).toThrow(/deviceId/);
  });
});

describe("MQTT bridge and device line gateway", () => {
  it("parses MQTT URLs and builds protocol packets", () => {
    const p = parseMqttUrl("mqtt://user:pass@broker.local:1884/devices/%23?clientId=lw1&keepalive=30");
    expect(p).toMatchObject({ host: "broker.local", port: 1884, tls: false, topic: "devices/#", clientId: "lw1", username: "user", password: "pass", keepaliveSec: 30 });
    const connect = buildConnectPacket({ clientId: "c1", keepaliveSec: 30, username: "u", password: "p" });
    expect(connect[0]).toBe(0x10);
    expect(connect.includes(Buffer.from("MQTT"))).toBe(true);
    const sub = buildSubscribePacket("devices/#", 1);
    expect(sub[0]).toBe(0x82);
    expect(sub.includes(Buffer.from("devices/#"))).toBe(true);
  });

  it("consumes a QoS 0 PUBLISH packet from a byte stream", () => {
    const topic = Buffer.from("devices/scale");
    const payload = Buffer.from('{"deviceId":"scale-1","value":12.5}');
    const body = Buffer.concat([Buffer.from([0, topic.length]), topic, payload]);
    const packet = Buffer.concat([Buffer.from([0x30, body.length]), body]);
    const seen: { topic: string; payload: string }[] = [];
    const rest = consumeMqttPackets(Buffer.concat([packet, packet]), (type, flags, pbody) => {
      if (type === 3) {
        const pub = parsePublishBody(flags, pbody);
        if (pub) seen.push(pub);
      }
    });
    expect(rest.length).toBe(0);
    expect(seen).toHaveLength(2);
    expect(seen[0]).toEqual({ topic: "devices/scale", payload: '{"deviceId":"scale-1","value":12.5}', qos: 0, retain: false });
  });

  it("subscribes to a real local fake MQTT broker and receives a publish", async () => {
    let receivedConnect = false;
    let receivedSubscribe = false;
    const server = net.createServer((socket) => {
      let buf: Uint8Array = Buffer.alloc(0);
      socket.on("data", (chunk: Buffer) => {
        buf = Buffer.concat([buf, chunk]);
        buf = consumeMqttPackets(Buffer.from(buf), (type) => {
          if (type === 1) {
            receivedConnect = true;
            socket.write(Buffer.from([0x20, 0x02, 0x00, 0x00]));
          } else if (type === 8) {
            receivedSubscribe = true;
            socket.write(Buffer.from([0x90, 0x03, 0x00, 0x01, 0x00]));
            const topic = Buffer.from("devices/scale");
            const payload = Buffer.from('{"deviceId":"scale-1","weight":15.5,"stable":true}');
            const body = Buffer.concat([Buffer.from([0, topic.length]), topic, payload]);
            socket.write(Buffer.concat([Buffer.from([0x30, body.length]), body]));
          } else if (type === 12) {
            socket.write(Buffer.from([0xd0, 0x00]));
          }
        });
      });
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as AddressInfo).port;
    const messages: { topic: string; payload: string }[] = [];
    const bridge = connectMqttBridge({
      url: `mqtt://127.0.0.1:${port}/devices/%23`,
      reconnectMs: 50,
      onMessage: (m) => {
        messages.push({ topic: m.topic, payload: m.payload });
      },
    });
    try {
      for (let i = 0; i < 50 && messages.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
      expect(receivedConnect).toBe(true);
      expect(receivedSubscribe).toBe(true);
      expect(messages[0]?.topic).toBe("devices/scale");
      const ev = mqttMessageToDeviceEvent(messages[0]!.topic, messages[0]!.payload);
      expect(ev).toMatchObject({ deviceId: "scale-1", protocol: "mqtt", value: 15.5, stable: true });
    } finally {
      bridge.stop();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("parses device lines and accepts SCAN/WEIGHT lines over TCP", async () => {
    expect(parseDeviceLine("SCAN|M-100", "gw")).toEqual({ deviceId: "gw", protocol: "serial-scanner", payload: "M-100" });
    expect(parseDeviceLine("WEIGHT|12.5,stable", "gw")).toEqual({ deviceId: "gw", protocol: "scale", value: 12.5, payload: "WEIGHT|12.5,stable", stable: true });
    expect(parseDeviceLine("WEIGHT|bad", "gw")).toBeNull();
    expect(parseDeviceLine('{"deviceId":"plc-1","protocol":"plc","fields":{"result":"OK"}}', "gw")).toMatchObject({ deviceId: "plc-1", protocol: "plc" });
    const got: string[] = [];
    const server = startDeviceLineServer({ port: 0, host: "127.0.0.1", defaultDeviceId: "gw", onEvent: (e) => {
      got.push(`${e.protocol}:${String(e.payload)}`);
    } });
    await new Promise<void>((resolve) => server.once("listening", () => resolve()));
    const port = (server.address() as AddressInfo).port;
    try {
      await new Promise<void>((resolve, reject) => {
        const socket = net.connect(port, "127.0.0.1", () => {
          socket.write("SCAN|ABC-1\nWEIGHT|3.25,stable\r\n", () => socket.end());
        });
        socket.on("close", () => resolve());
        socket.on("error", reject);
      });
      for (let i = 0; i < 30 && got.length < 2; i++) await new Promise((r) => setTimeout(r, 10));
      expect(got).toContain("serial-scanner:ABC-1");
      expect(got).toContain("scale:WEIGHT|3.25,stable");
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe("cluster worker and P4-3 HTTP routes", () => {
  const TOKEN = "test-token";
  const make = () =>
    createApp({ token: TOKEN, version: "0.0.94", printers: new Map(), db: openDb(":memory:"), backupDir: "backups-test" });
  const call = async (app: ReturnType<typeof createApp>, method: string, path: string, body?: unknown) => {
    const res = await app.request(`/api/v1${path}`, {
      method,
      headers: { authorization: `Bearer ${TOKEN}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };

  it("worker claims a cluster job, prints it and records the print job", async () => {
    const db = openDb(":memory:");
    const sent: string[] = [];
    enqueueClusterJob(db, { printerId: "p1", payload: "^XA^FDworker^FS^XZ" });
    const printer = { id: "p1", name: "P1", host: "127.0.0.1", port: 9100 };
    const printers = new Map([["p1", printer]]);
    const handled = await tickClusterWorker({
      db,
      printers,
      nodeId: "node-w",
      send: async (_printer, zpl) => {
        sent.push(zpl);
        return { kind: "sent" };
      },
    });
    expect(handled).toBe(true);
    expect(sent).toEqual(["^XA^FDworker^FS^XZ"]);
    expect(listJobs(db).jobs[0]!.status).toBe("sent");
    const queue = db.prepare("SELECT status, attempts, owner FROM cluster_queue").all() as { status: string; attempts: number; owner: string | null }[];
    expect(queue[0]).toMatchObject({ status: "sent", attempts: 1, owner: null });
    expect(await tickClusterWorker({ db, printers, nodeId: "node-w", send: async () => ({ kind: "sent" }) })).toBe(false);
    // A failed print returns the job to pending for retry.
    enqueueClusterJob(db, { printerId: "p1", payload: "fail", maxAttempts: 2 });
    await tickClusterWorker({ db, printers, nodeId: "node-w", send: async () => ({ kind: "error" }) });
    const failed = db.prepare("SELECT status, last_error FROM cluster_queue ORDER BY created_at DESC LIMIT 1").get() as { status: string; last_error: string };
    expect(failed).toMatchObject({ status: "pending", last_error: "error" });
    expect(listJobs(db).jobs[0]!.status).toBe("failed");
  });

  it("serves ERP adapters, parse, import and device rule/event routes", async () => {
    const app = make();
    const adapters = await call(app, "GET", "/integrations/erp/adapters");
    expect((adapters.body.adapters as unknown[]).length).toBe(6);
    const parsed = await call(app, "POST", "/integrations/erp/parse", { vendor: "kingdee", payload: ERP_ADAPTERS[0]!.sample });
    expect((parsed.body.tasks as { data: { doc_no: string } }[])[0]!.data.doc_no).toBe("SO-001");
    const badVendor = await call(app, "POST", "/integrations/erp/parse", { vendor: "nope", payload: "{}" });
    expect(badVendor.status).toBe(400);

    // Import without a template reports an export error per task, not a crash.
    const noTpl = await call(app, "POST", "/integrations/erp/import", {
      vendor: "generic",
      payload: '{"billNo":"B1","items":[{"materialCode":"M1","quantity":2}]}',
      templateId: "missing",
    });
    expect(noTpl.status).toBe(200);
    expect((noTpl.body.errors as string[]).length).toBe(1);
    expect(noTpl.body.queued).toBe(0);

    const protocols = await call(app, "GET", "/integrations/devices/protocols");
    expect((protocols.body.accepted as string[]).length).toBe(6);
    const rule = await call(app, "POST", "/integrations/devices/rules", {
      name: "HTTP trigger",
      deviceId: "mes-1",
      protocol: "http",
      condition: { type: "any" },
      templateId: "tpl-1",
      printerId: "p1",
      mapping: { Lot: "fields.lot" },
    });
    expect(rule.status).toBe(200);
    const ruleId = (rule.body.rule as { id: string }).id;
    // Template missing -> error is captured in event.
    const ev = await call(app, "POST", "/integrations/devices/events", { deviceId: "mes-1", protocol: "http", fields: { lot: "L1" } });
    expect(ev.status).toBe(200);
    expect(ev.body.decision).toBe("error");
    const events = await call(app, "GET", "/integrations/devices/events");
    expect((events.body.events as unknown[]).length).toBe(1);
    const patched = await call(app, "PATCH", `/integrations/devices/rules/${ruleId}`, { enabled: false });
    expect((patched.body.rule as { enabled: boolean }).enabled).toBe(false);
    const deleted = await call(app, "DELETE", `/integrations/devices/rules/${ruleId}`);
    expect(deleted.body.removed).toBe(true);
  });

  it("imports ERP tasks with a bound template into the cluster queue", async () => {
    const db = openDb(":memory:");
    seedTemplate(db);
    const app = createApp({ token: TOKEN, version: "0.0.94", printers: new Map(), db, backupDir: "backups-test" });
    const res = await call(app, "POST", "/integrations/erp/import", {
      vendor: "generic",
      payload: JSON.stringify({ billNo: "B2", items: [{ materialCode: "M2", quantity: 2, Lot: "LOT-ERP-1" }] }),
      templateId: "tpl-1",
      printerId: "p1",
      copies: 2,
    });
    expect(res.status).toBe(200);
    expect(res.body.queued).toBe(1);
    const jobs = (res.body.jobs as { payload: string; copies: number; operator: string }[]);
    expect(jobs[0]!.payload).toContain("LOT-ERP-1");
    expect(jobs[0]!.copies).toBe(2);
    expect(jobs[0]!.operator).toBe("erp:generic");

    // Device event route with the same template queues a job too.
    const rule = await call(app, "POST", "/integrations/devices/rules", {
      name: "MES",
      deviceId: "mes-2",
      protocol: "http",
      condition: { type: "equals", target: "fields.station", value: "OP10" },
      templateId: "tpl-1",
      printerId: "p1",
      mapping: { Lot: "fields.lot" },
    });
    expect(rule.status).toBe(200);
    const hit = await call(app, "POST", "/integrations/devices/events", { deviceId: "mes-2", protocol: "http", fields: { station: "OP10", lot: "LOT-MES" } });
    expect(hit.body.decision).toBe("queued");
    const queued = ((hit.body.jobs as { status: string }[])[0]!);
    expect(queued.status).toBe("pending");
    const attempt = await call(app, "POST", "/integrations/devices/events", { deviceId: "mes-2", protocol: "http", fields: { station: "OP20" } });
    expect(attempt.body.decision).toBe("ignored_no_match");
  });

  it("SDK client calls the API, sends tenant headers and surfaces API errors", async () => {
    const db = openDb(":memory:");
    seedTemplate(db);
    const app = createApp({ token: TOKEN, version: "0.0.94", printers: new Map(), db, backupDir: "backups-test" });
    const sdkUrl = new URL("../../sdk/src/index.mjs", import.meta.url).href;
    const sdk = (await import(/* @vite-ignore */ sdkUrl)) as {
      createClient: (opts: { baseUrl: string; token: string; tenant?: string; fetchImpl: typeof fetch }) => Record<string, (...args: unknown[]) => Promise<unknown>>;
      LwlabelApiError: new (message: string, status: number, body: unknown) => Error;
    };
    const fetchImpl: typeof fetch = async (input, init) =>
      await app.request(typeof input === "string" ? new URL(input).pathname + new URL(input).search : input, init);
    const client = sdk.createClient({ baseUrl: "http://lwlabel.test", token: TOKEN, tenant: "site-a", fetchImpl });
    const health = (await client.health!()) as { ok: boolean; version: string };
    expect(health).toMatchObject({ ok: true, version: "0.0.94" });
    const adapters = (await client.erpAdapters!()) as { adapters: unknown[] };
    expect(adapters.adapters).toHaveLength(6);
    const imported = (await client.importErp!({
      vendor: "generic",
      payload: JSON.stringify({ billNo: "SDK-1", items: [{ materialCode: "M1", quantity: 1, Lot: "SDK-LOT" }] }),
      templateId: "tpl-1",
      printerId: "p1",
    })) as { queued: number; jobs: { payload: string }[] };
    expect(imported.queued).toBe(1);
    expect(imported.jobs[0]!.payload).toContain("SDK-LOT");
    await expect(client.getTemplate!("missing")).rejects.toThrow(/no template/i);
  });
});