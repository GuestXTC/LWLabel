import { randomBytes } from "node:crypto";
import net from "node:net";
import tls from "node:tls";

/**
 * Dependency-free MQTT 3.1.1 subscriber used for shop-floor device triggers
 * (scales, PLC gateways, scanners via MQTT bridge). It implements CONNECT,
 * CONNACK, SUBSCRIBE, QoS 0 PUBLISH, PINGREQ/PINGRESP and reconnects with a
 * fixed backoff. TLS (`mqtts://`) uses Node's built-in TLS stack.
 */

export interface ParsedMqttUrl {
  host: string;
  port: number;
  tls: boolean;
  topic: string;
  clientId: string;
  username?: string;
  password?: string;
  keepaliveSec: number;
}

export function parseMqttUrl(raw: string, clientId?: string): ParsedMqttUrl {
  const url = new URL(raw);
  if (url.protocol !== "mqtt:" && url.protocol !== "mqtts:") throw new Error("MQTT URL must start with mqtt:// or mqtts://");
  const isTls = url.protocol === "mqtts:";
  const port = url.port ? Number(url.port) : isTls ? 8883 : 1883;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("invalid MQTT port");
  const topic = decodeURIComponent(url.pathname.replace(/^\/+/, "")) || "#";
  const keepalive = Number(url.searchParams.get("keepalive") ?? "60");
  return {
    host: url.hostname,
    port,
    tls: isTls,
    topic,
    clientId: clientId || url.searchParams.get("clientId") || `lwlabel-bridge-${randomBytes(4).toString("hex")}`,
    ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
    ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    keepaliveSec: Number.isFinite(keepalive) && keepalive >= 5 ? keepalive : 60,
  };
}

export function encodeRemainingLength(length: number): Buffer {
  const bytes: number[] = [];
  let x = length;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    bytes.push(digit);
  } while (x > 0);
  return Buffer.from(bytes);
}

export function encodeMqttString(value: string): Buffer {
  const body = Buffer.from(value, "utf8");
  const len = Buffer.alloc(2);
  len.writeUInt16BE(body.length, 0);
  return Buffer.concat([len, body]);
}

export function buildConnectPacket(
  opts: { clientId: string; keepaliveSec?: number; username?: string; password?: string; clean?: boolean },
): Buffer {
  const flags = (opts.username ? 0x80 : 0) | (opts.password ? 0x40 : 0) | (opts.clean === false ? 0 : 0x02);
  const parts: Buffer[] = [
    encodeMqttString("MQTT"),
    Buffer.from([4, flags]),
    Buffer.alloc(2),
  ];
  parts[2]?.writeUInt16BE(Math.max(0, Math.min(65535, Math.trunc(opts.keepaliveSec ?? 60))), 0);
  parts.push(encodeMqttString(opts.clientId));
  if (opts.username) parts.push(encodeMqttString(opts.username));
  if (opts.password) parts.push(encodeMqttString(opts.password));
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([0x10]), encodeRemainingLength(body.length), body]);
}

export function buildSubscribePacket(topic: string, packetId = 1): Buffer {
  const body = Buffer.concat([
    Buffer.from([(packetId >> 8) & 0xff, packetId & 0xff]),
    encodeMqttString(topic),
    Buffer.from([0x00]),
  ]);
  return Buffer.concat([Buffer.from([0x82]), encodeRemainingLength(body.length), body]);
}

export const MQTT_PINGREQ = Buffer.from([0xc0, 0x00]);

export interface MqttPublish {
  topic: string;
  payload: string;
  qos: number;
  retain: boolean;
}

/** Extract complete packets from a byte stream; returns parsed publishes and leftover bytes. */
export function consumeMqttPackets(buffer: Buffer, onPacket: (type: number, flags: number, body: Buffer) => void): Buffer {
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const header = buffer[offset] ?? 0;
    let multiplier = 1;
    let remaining = 0;
    let pos = offset + 1;
    let complete = false;
    for (let i = 0; i < 4 && pos < buffer.length; i++) {
      const digit = buffer[pos++] ?? 0;
      remaining += (digit & 0x7f) * multiplier;
      if ((digit & 0x80) === 0) {
        complete = true;
        break;
      }
      multiplier *= 128;
    }
    if (!complete) break;
    if (pos + remaining > buffer.length) break;
    const body = buffer.subarray(pos, pos + remaining);
    onPacket(header >> 4, header & 0x0f, body);
    offset = pos + remaining;
  }
  return buffer.subarray(offset);
}

export function parsePublishBody(flags: number, body: Buffer): MqttPublish | null {
  if (body.length < 2) return null;
  const topicLen = body.readUInt16BE(0);
  if (2 + topicLen > body.length) return null;
  const topic = body.subarray(2, 2 + topicLen).toString("utf8");
  let pos = 2 + topicLen;
  const qos = (flags >> 1) & 0x03;
  if (qos > 0) {
    if (pos + 2 > body.length) return null;
    pos += 2; // packet identifier; QoS 0 subscriber only acknowledges nothing
  }
  return { topic, payload: body.subarray(pos).toString("utf8"), qos, retain: (flags & 0x01) !== 0 };
}

export interface MqttBridgeOptions {
  url: string;
  onMessage: (message: MqttPublish) => void | Promise<void>;
  onLog?: (line: string) => void;
  reconnectMs?: number;
  connectTimeoutMs?: number;
  clientId?: string;
}

export interface MqttBridgeHandle {
  stop: () => void;
}

export function connectMqttBridge(options: MqttBridgeOptions): MqttBridgeHandle {
  const parsed = parseMqttUrl(options.url, options.clientId);
  const log = options.onLog ?? (() => undefined);
  const reconnectMs = options.reconnectMs ?? 5000;
  const connectTimeoutMs = options.connectTimeoutMs ?? 10_000;
  let stopped = false;
  let socket: net.Socket | null = null;
  let reconnectTimer: NodeJS.Timeout | null = null;
  let pingTimer: NodeJS.Timeout | null = null;
  let buf: Buffer = Buffer.alloc(0);

  const clearTimers = () => {
    if (reconnectTimer) clearTimeout(reconnectTimer);
    if (pingTimer) clearInterval(pingTimer);
    reconnectTimer = null;
    pingTimer = null;
  };
  const scheduleReconnect = (reason: string) => {
    if (stopped) return;
    log(`mqtt disconnected (${reason}); retrying in ${reconnectMs}ms`);
    clearTimers();
    try {
      socket?.destroy();
    } catch {
      /* already closed */
    }
    socket = null;
    reconnectTimer = setTimeout(connect, reconnectMs);
  };
  const handlePacket = (type: number, flags: number, body: Buffer) => {
    if (type === 2) {
      // CONNACK
      if (body.length >= 2 && body[1] !== 0) {
        scheduleReconnect(`connack code ${body[1]}`);
        return;
      }
      socket?.write(buildSubscribePacket(parsed.topic, 1));
      return;
    }
    if (type === 9) {
      log(`mqtt subscribed ${parsed.topic} on ${parsed.host}:${parsed.port}`);
      return;
    }
    if (type === 3) {
      const publish = parsePublishBody(flags, body);
      if (!publish) return;
      void Promise.resolve(options.onMessage(publish)).catch((error: unknown) => {
        log(`mqtt handler error: ${error instanceof Error ? error.message : String(error)}`);
      });
    }
  };
  const connect = () => {
    if (stopped) return;
    buf = Buffer.alloc(0);
    const onConnect = () => {
      const connectPacket = buildConnectPacket({
        clientId: parsed.clientId,
        keepaliveSec: parsed.keepaliveSec,
        ...(parsed.username ? { username: parsed.username } : {}),
        ...(parsed.password ? { password: parsed.password } : {}),
      });
      socket?.write(connectPacket);
      pingTimer = setInterval(() => {
        if (socket && !socket.destroyed) socket.write(MQTT_PINGREQ);
      }, Math.max(5, parsed.keepaliveSec / 2) * 1000);
      pingTimer.unref?.();
    };
    socket = parsed.tls
      ? tls.connect({ host: parsed.host, port: parsed.port, servername: parsed.host }, onConnect)
      : net.connect({ host: parsed.host, port: parsed.port }, onConnect);
    socket.setTimeout(connectTimeoutMs, () => scheduleReconnect("connect timeout"));
    socket.on("connect", () => socket?.setTimeout(0));
    socket.on("data", (chunk: Buffer) => {
      buf = Buffer.concat([buf, chunk]);
      buf = consumeMqttPackets(buf, handlePacket);
    });
    socket.on("error", (err) => scheduleReconnect(err.message));
    socket.on("close", () => {
      if (!stopped) scheduleReconnect("closed");
    });
  };
  connect();
  return {
    stop: () => {
      stopped = true;
      clearTimers();
      try {
        socket?.end();
        socket?.destroy();
      } catch {
        /* ignore */
      }
      socket = null;
    },
  };
}

/** Decode a device trigger message published on MQTT into a normalised event payload. */
export function mqttMessageToDeviceEvent(topic: string, payload: string): {
  deviceId: string;
  protocol: "mqtt";
  payload: unknown;
  value?: number;
  fields?: Record<string, unknown>;
  stable?: boolean;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload) as unknown;
  } catch {
    parsed = payload;
  }
  const obj = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  const deviceId = typeof obj?.deviceId === "string" && obj.deviceId ? obj.deviceId : topic;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : undefined);
  const value = num(obj?.value) ?? num(obj?.weight);
  return {
    deviceId,
    protocol: "mqtt",
    payload: parsed,
    ...(value !== undefined ? { value } : {}),
    ...(obj?.fields && typeof obj.fields === "object" ? { fields: obj.fields as Record<string, unknown> } : {}),
    ...(typeof obj?.stable === "boolean" ? { stable: obj.stable } : {}),
  };
}