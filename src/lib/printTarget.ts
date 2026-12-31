import type { PreviewProvider } from "../store/slices/uiSlice";
import type { PrinterBinding } from "@lwlabel/core/types/PrinterBinding";

export type PrintTransport = PrinterBinding["transport"];

/** A way out of the output dialog. The system dialog hands a rendered label to the operating system, so it
 *  binds no device and answers nothing. */
export type PrintWay = PrintTransport | "system";

export type QueryTarget =
  | { kind: "network"; host: string; port: number }
  | { kind: "usb"; id: string }
  | { kind: "server"; id: string };

/** Names the device, so a cached render or a read state is dropped when the target changes. */
export const queryTargetKey = (target: QueryTarget): string => (target.kind === "network" ? `net:${target.host}:${target.port}` : `${target.kind}:${target.id}`);

/** Where labels go: the way to send and the device bound per way. A printer query uses the same way when
 *  it is bidirectional and the network address otherwise. Same shape as the `.lw` printer binding. */
export type PrintTarget = PrinterBinding;

/** What the build reaches a printer through: the raw channels of the desktop shell or the LWLabel server. */
export interface PrintReach {
  desktop: boolean;
  server: boolean;
  /** Browser WebUSB / Web Bluetooth direct path (mobile Chrome, Bluefy). */
  direct?: boolean;
}

export const DEFAULT_PRINT_PORT = 9100;

export const DEFAULT_PRINT_TARGET: PrintTarget = {
  transport: "local",
  host: "",
  port: DEFAULT_PRINT_PORT,
  usbId: "",
  browserPrintUid: "",
  localPrinter: "",
  serverPrinter: "",
  localChannel: "auto",
  profileId: "",
};

/** A raw port, or null when it is not a TCP port. */
export function parsePort(value: string | number): number | null {
  const text = String(value).trim();
  const port = Number(text);
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null;
}

interface DevicesPresent {
  local: boolean;
  usb: boolean;
  server: boolean;
}

/** The ways a build can ever offer, in the order they are listed. The desktop shell leads with the
 *  local printer: it is always the first way and the default one. The web build no longer offers the
 *  closed-source Zebra Browser Print agent; its label path is the universal system print dialog. */
export function reachableTransports(reach: PrintReach): PrintTransport[] {
  return [
    ...(reach.desktop ? (["local"] as const) : []),
    "network",
    ...(reach.desktop ? (["usb"] as const) : reach.direct === true ? (["usb"] as const) : []),
    ...(reach.server ? (["server"] as const) : []),
  ];
}

/** The ways a build offers, a device way only while its list has something to offer. The local way is
 *  always the first tab of the desktop shell, even while its list is empty or loading; the browser
 *  direct way stays visible before pairing so its picker can be reached and asked for a device. */
export function offeredTransports(reach: PrintReach, present: DevicesPresent): PrintTransport[] {
  return reachableTransports(reach).filter(
    (way) => way === "local" || way === "network" || way === "browserprint" || present[way] || (way === "usb" && reach.direct === true),
  );
}

/** The ways the output dialog offers. Only a label that can be drawn gates the system dialog. */
export function offeredWays(reach: PrintReach, present: DevicesPresent, renderable: boolean): PrintWay[] {
  return [...offeredTransports(reach, present), ...(renderable ? ["system" as const] : [])];
}

/** The ways a status read blocks, plus the system dialog while the printer itself renders. */
export function needsRawChannel(way: PrintWay, renderer: PreviewProvider): boolean {
  return way === "network" || way === "usb" || way === "server" || (way === "system" && renderer === "printer");
}

/** An answer comes back over the desktop network and USB ways or through the server. */
export function carriesReply(way: PrintWay, reach: PrintReach): boolean {
  return way === "server" ? reach.server : reach.desktop && (way === "network" || way === "usb");
}

/** The stored way when the build offers it, else the first way the build offers (the local printer on
 *  desktop, the network form on the web), without rewriting the choice. */
export function effectiveTransport(transport: PrintTransport, offered: readonly PrintWay[]): PrintTransport {
  if (offered.includes(transport)) return transport;
  return offered.find((way): way is PrintTransport => way !== "system") ?? "network";
}

const LEGACY_KEYS = {
  host: "zebra_print_ip",
  port: "zebra_print_port",
  usbId: "zebra_print_usb",
  previewTransport: "zebra_preview_transport",
  browserPrintUid: "zebra_print_uid",
  localPrinter: "zebra_print_local",
} as const;

/** The target releases before 0.7.0 kept in loose browser keys, taken over once and cleared. The old preview
 *  channel was the only stored preference for a way, so USB there becomes the USB way. */
export function readLegacyPrintTarget(storage: Pick<Storage, "getItem" | "removeItem"> = localStorage): PrintTarget {
  const read = (key: string): string => storage.getItem(key) ?? "";
  const usbId = read(LEGACY_KEYS.usbId);
  const target: PrintTarget = {
    transport: usbId && read(LEGACY_KEYS.previewTransport) === "usb" ? "usb" : "network",
    host: read(LEGACY_KEYS.host).trim(),
    port: parsePort(read(LEGACY_KEYS.port)) ?? DEFAULT_PRINT_PORT,
    usbId,
    browserPrintUid: read(LEGACY_KEYS.browserPrintUid),
    localPrinter: read(LEGACY_KEYS.localPrinter),
    serverPrinter: "",
    localChannel: "auto",
    profileId: "",
  };
  for (const key of Object.values(LEGACY_KEYS)) storage.removeItem(key);
  return target;
}

/** The channel a query for `transport` takes, the stored way by default. A USB way without a device falls through to the network, so a re-plug restores it. */
export function queryChannel(target: PrintTarget, transport: PrintTransport = target.transport): QueryTarget["kind"] {
  if (transport === "server") return "server";
  return transport === "usb" && target.usbId ? "usb" : "network";
}

/** Whether the build reads what the printer behind `transport` answers. */
export function readsPrinter(target: PrintTarget, reach: PrintReach, transport?: PrintTransport): boolean {
  return carriesReply(queryChannel(target, transport), reach);
}

/** The device a query for `transport` reaches, or the failure when its channel has none set. */
export function resolveQueryTarget(target: PrintTarget, transport?: PrintTransport): { target: QueryTarget } | { failure: { kind: "unconfigured" } } {
  const channel = queryChannel(target, transport);
  if (channel === "usb") return { target: { kind: "usb", id: target.usbId } };
  if (channel === "server") return target.serverPrinter ? { target: { kind: "server", id: target.serverPrinter } } : { failure: { kind: "unconfigured" } };
  return target.host ? { target: { kind: "network", host: target.host, port: target.port } } : { failure: { kind: "unconfigured" } };
}

/** An unconfigured target has no device, so its failure files under the empty key. */
export function queryKeyFor(target: PrintTarget, transport?: PrintTransport): string {
  const resolved = resolveQueryTarget(target, transport);
  return "failure" in resolved ? "" : queryTargetKey(resolved.target);
}
