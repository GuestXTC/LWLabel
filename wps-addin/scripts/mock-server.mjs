// 模拟 LWLabel 桌面端本地桥（127.0.0.1:17878）+ 静态预览（http://127.0.0.1:17879/ui/taskpane.html）
// 用途：不开 LWLabel 桌面端、不在 WPS 里，也能调试任务窗格界面与接口字段。
// 用法：node scripts/mock-server.mjs [--port 17878] [--preview-port 17879]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flagValue = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] ? Number(args[i + 1]) : fallback;
};
const PORT = flagValue("--port", 17878);
const PREVIEW_PORT = flagValue("--preview-port", 17879);

const TEMPLATES = [
  {
    path: "外箱/箱唛.lw",
    name: "箱唛",
    folder: "/外箱",
    widthMm: 100,
    heightMm: 70,
    dpi: 203,
    modifiedMs: Date.now(),
    variables: [
      { id: "v1", name: "料号", defaultValue: "A-000" },
      { id: "v2", name: "品名", defaultValue: "" },
      { id: "v3", name: "数量", defaultValue: "0" },
    ],
  },
  {
    path: "产品标签 50x40.lw",
    name: "产品标签 50x40",
    folder: "/",
    widthMm: 50,
    heightMm: 40,
    dpi: 203,
    modifiedMs: Date.now(),
    variables: [
      { id: "v1", name: "料号", defaultValue: "A-000" },
      { id: "v2", name: "品名", defaultValue: "" },
    ],
  },
];

const PRINTABLE_ORIGINS = [/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i, /^https?:\/\/([a-z0-9-]+\.)*(wps\.cn|wps\.com|kingsoft\.com|wpscdn\.cn)$/i];
const originAllowed = (origin) => !origin || origin === "null" || origin.startsWith("file://") || PRINTABLE_ORIGINS.some((re) => re.test(origin));

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json" };

function sendJson(res, status, body, origin) {
  const text = JSON.stringify(body);
  const headers = { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(text), "Cache-Control": "no-store" };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Vary"] = "Origin";
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type, X-LWLabel-Bridge";
  }
  res.writeHead(status, headers);
  res.end(text);
}

const api = http.createServer((req, res) => {
  const origin = req.headers.origin || "";
  if (!originAllowed(origin)) return sendJson(res, 403, { ok: false, code: "forbidden_origin", error: "Origin not allowed" });
  const cors = origin || "";
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": cors || "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-LWLabel-Bridge",
      "Access-Control-Max-Age": "600",
    });
    return res.end();
  }
  const url = new URL(req.url, "http://127.0.0.1");
  if (req.method === "GET" && url.pathname === "/v1/health") {
    return sendJson(res, 200, { ok: true, app: "LWLabel", version: "0.0.54-mock", bridge: 1 }, cors);
  }
  if (req.method === "GET" && url.pathname === "/v1/printers") {
    return sendJson(
      res,
      200,
      {
        ok: true,
        printers: [
          { id: "QR-588", name: "QR-588", driver: "TSC Printer Driver", port: "USB001" },
          { id: "Zebra ZD421", name: "Zebra ZD421", driver: "ZDesigner ZD421-203dpi ZPL", port: "USB002" },
        ],
      },
      cors,
    );
  }
  if (req.method === "GET" && url.pathname === "/v1/templates") {
    return sendJson(res, 200, { ok: true, dir: "C:\\mock\\templates", templates: TEMPLATES }, cors);
  }
  if (req.method === "POST" && url.pathname === "/v1/print") {
    if (req.headers["x-lwlabel-bridge"] !== "1") {
      return sendJson(res, 403, { ok: false, code: "missing_bridge_header", error: "Missing X-LWLabel-Bridge header" }, cors);
    }
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      let body;
      try {
        body = JSON.parse(raw || "{}");
      } catch {
        return sendJson(res, 400, { ok: false, code: "bad_request", error: "打印参数不是有效的 JSON" }, cors);
      }
      const rows = Array.isArray(body.rows) ? body.rows.length : 0;
      const copies = Math.min(999, Math.max(1, Math.round(Number(body.copies) || 1)));
      console.log("[mock print]", JSON.stringify({ ...body, rows: `[${rows} rows]` }));
      if (!body.template || !body.printer || rows === 0) {
        return sendJson(res, 422, { ok: false, code: rows === 0 ? "no_rows" : "bad_request", error: rows === 0 ? "选区没有可打印的数据行" : "缺少模板或打印机" }, cors);
      }
      sendJson(res, 200, { ok: true, sent: rows, copies, channel: "raw", labels: rows * copies }, cors);
    });
    return;
  }
  sendJson(res, 404, { ok: false, code: "not_found", error: "Unknown route" }, cors);
});

const preview = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  let rel = decodeURIComponent(url.pathname);
  if (rel === "/") rel = "/ui/taskpane.html";
  const target = path.resolve(root, "." + rel);
  if (!target.startsWith(root) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Not found");
  }
  res.writeHead(200, { "Content-Type": MIME[path.extname(target)] || "application/octet-stream" });
  fs.createReadStream(target).pipe(res);
});

api.listen(PORT, "127.0.0.1", () => {
  preview.listen(PREVIEW_PORT, "127.0.0.1", () => {
    console.log(`模拟 LWLabel 桥：http://127.0.0.1:${PORT}`);
    console.log(`任务窗格预览：  http://127.0.0.1:${PREVIEW_PORT}/ui/taskpane.html`);
  });
});