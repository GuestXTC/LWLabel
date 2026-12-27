import net from "node:net";

/**
 * Line-oriented TCP device gateway (P4-3): serial scanners, electronic scales
 * and PLC serial adapters that expose a raw TCP stream can be attached without
 * extra middleware. Supported lines:
 *   SCAN|<barcode>                 -> serial-scanner event, payload = barcode
 *   WEIGHT|<number>[,stable|unstable] -> scale event, value = number
 *   <JSON>                         -> {deviceId, protocol, value?, fields?, stable?}
 * Anything else is treated as a scanner barcode.
 */
export interface DeviceLineEvent {
  deviceId: string;
  protocol: "serial-scanner" | "scale" | "plc" | "opcua" | "mqtt" | "http";
  payload?: unknown;
  value?: number;
  fields?: Record<string, unknown>;
  stable?: boolean;
}

export function parseDeviceLine(line: string, defaultDeviceId: string): DeviceLineEvent | null {
  const text = line.trim();
  if (!text) return null;
  const upper = text.toUpperCase();
  if (upper.startsWith("SCAN|")) {
    const code = text.slice(5).trim();
    if (!code) return null;
    return { deviceId: defaultDeviceId, protocol: "serial-scanner", payload: code };
  }
  if (upper.startsWith("WEIGHT|")) {
    const parts = text.slice(7).split(/[|,]/).map((s) => s.trim());
    const value = Number(parts[0]);
    if (!Number.isFinite(value)) return null;
    const stable = parts[1] === undefined ? undefined : parts[1].toLowerCase() === "stable";
    return { deviceId: defaultDeviceId, protocol: "scale", value, payload: text, ...(stable !== undefined ? { stable } : {}) };
  }
  if (text.startsWith("{")) {
    try {
      const obj = JSON.parse(text) as Record<string, unknown>;
      const protocol = typeof obj.protocol === "string" ? obj.protocol : "serial-scanner";
      if (!["serial-scanner", "scale", "plc", "opcua", "mqtt", "http"].includes(protocol)) return null;
      const deviceId = typeof obj.deviceId === "string" && obj.deviceId ? obj.deviceId : defaultDeviceId;
      const value = typeof obj.value === "number" && Number.isFinite(obj.value) ? obj.value : undefined;
      return {
        deviceId,
        protocol: protocol as DeviceLineEvent["protocol"],
        payload: obj.payload ?? text,
        ...(value !== undefined ? { value } : {}),
        ...(obj.fields && typeof obj.fields === "object" ? { fields: obj.fields as Record<string, unknown> } : {}),
        ...(typeof obj.stable === "boolean" ? { stable: obj.stable } : {}),
      };
    } catch {
      // fall through to scanner barcode
    }
  }
  return { deviceId: defaultDeviceId, protocol: "serial-scanner", payload: text };
}

export interface DeviceLineServerOptions {
  port: number;
  host?: string;
  defaultDeviceId?: string;
  onEvent: (event: DeviceLineEvent) => void | Promise<void>;
  onLog?: (line: string) => void;
}

export function startDeviceLineServer(options: DeviceLineServerOptions): net.Server {
  const log = options.onLog ?? (() => undefined);
  const deviceId = options.defaultDeviceId ?? "serial-gateway";
  const server = net.createServer((socket) => {
    let buffered = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk: string) => {
      buffered += chunk;
      let idx: number;
      while ((idx = buffered.search(/[\r\n]/)) !== -1) {
        const line = buffered.slice(0, idx);
        buffered = buffered.slice(idx + 1).replace(/^\n/, "");
        const event = parseDeviceLine(line, deviceId);
        if (!event) continue;
        void Promise.resolve(options.onEvent(event)).catch((error: unknown) => {
          log(`device line error: ${error instanceof Error ? error.message : String(error)}`);
        });
      }
      if (buffered.length > 64 * 1024) buffered = "";
    });
    socket.on("error", (err) => log(`device line socket error: ${err.message}`));
  });
  server.on("error", (err) => log(`device line server error: ${err.message}`));
  server.listen(options.port, options.host ?? "127.0.0.1", () => log(`device line server listening on ${options.host ?? "127.0.0.1"}:${options.port}`));
  return server;
}