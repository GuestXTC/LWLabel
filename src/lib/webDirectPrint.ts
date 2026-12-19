import { errorMessage } from "./errorMessage";
import type { UsbPrinter, UsbPrintResult } from "./usbPrint";

/** Mobile/web direct printing over WebUSB (Android Chromium) and Web Bluetooth
 *  (Android Chromium, Bluefy on iOS). Desktop Tauri uses the native paths. */

export interface WebDirectPrinter extends UsbPrinter {
  kind: "usb" | "bluetooth";
}

interface UsbEndpointLike {
  endpointNumber: number;
  direction: "in" | "out";
  type: string;
}

interface UsbAlternateLike {
  interfaceClass: number;
  interfaceSubclass?: number;
  endpoints: UsbEndpointLike[];
}

interface UsbInterfaceLike {
  interfaceNumber: number;
  alternates: UsbAlternateLike[];
}

interface UsbConfigLike {
  configurationValue: number;
  interfaces: UsbInterfaceLike[];
}

interface UsbDeviceLike {
  vendorId: number;
  productId: number;
  serialNumber?: string;
  productName?: string;
  manufacturerName?: string;
  opened: boolean;
  configuration: UsbConfigLike | null;
  configurations?: UsbConfigLike[];
  open(): Promise<void>;
  close(): Promise<void>;
  selectConfiguration(configurationValue: number): Promise<void>;
  claimInterface(interfaceNumber: number): Promise<void>;
  releaseInterface(interfaceNumber: number): Promise<void>;
  transferOut(endpointNumber: number, data: Uint8Array): Promise<{ status: string; bytesWritten?: number }>;
}

interface UsbApiLike {
  getDevices(): Promise<UsbDeviceLike[]>;
  requestDevice(options: { filters: { classCode: number }[] }): Promise<UsbDeviceLike>;
}

interface BtCharacteristicLike {
  uuid: string;
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValue?(value: Uint8Array): Promise<void>;
  writeValueWithResponse?(value: Uint8Array): Promise<void>;
  writeValueWithoutResponse?(value: Uint8Array): Promise<void>;
}

interface BtServiceLike {
  uuid: string;
  getCharacteristics(): Promise<BtCharacteristicLike[]>;
}

interface BtServerLike {
  connected: boolean;
  connect(): Promise<BtServerLike>;
  disconnect(): void;
  getPrimaryServices(): Promise<BtServiceLike[]>;
}

interface BtDeviceLike {
  id: string;
  name?: string;
  gatt: BtServerLike;
}

interface BtApiLike {
  getDevices?(): Promise<BtDeviceLike[]>;
  requestDevice(options: { acceptAllDevices: boolean; optionalServices?: string[] }): Promise<BtDeviceLike>;
}

/** Common BLE printer services. Web Bluetooth only grants services listed here. */
const PRINTER_GATT_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000ae30-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "0000fee7-0000-1000-8000-00805f9b34fb",
];

const USB_CHUNK = 16 * 1024;
const BT_CHUNK = 180;
const BT_MIN_CHUNK = 20;

const usbDevices = new Map<string, UsbDeviceLike>();
const btDevices = new Map<string, BtDeviceLike>();

function usbApi(): UsbApiLike | undefined {
  try {
    return (navigator as unknown as { usb?: UsbApiLike }).usb;
  } catch {
    return undefined;
  }
}

function btApi(): BtApiLike | undefined {
  try {
    return (navigator as unknown as { bluetooth?: BtApiLike }).bluetooth;
  } catch {
    return undefined;
  }
}

const hex4 = (value: number): string => value.toString(16).padStart(4, "0");

function usbDescriptor(device: UsbDeviceLike, index: number): WebDirectPrinter {
  const vid = hex4(device.vendorId);
  const pid = hex4(device.productId);
  const serial = device.serialNumber?.trim() || `d${index}`;
  const id = `webusb:${vid}:${pid}:${serial}`;
  usbDevices.set(id, device);
  const name =
    [device.manufacturerName, device.productName]
      .map((part) => part?.trim())
      .filter((part): part is string => Boolean(part))
      .join(" ") || `USB Printer (${vid}:${pid})`;
  return { id, name, vendor_id: vid, kind: "usb" };
}

function btDescriptor(device: BtDeviceLike): WebDirectPrinter {
  const id = `webbt:${device.id}`;
  btDevices.set(id, device);
  return {
    id,
    name: device.name?.trim() || "Bluetooth Printer",
    vendor_id: "0000",
    kind: "bluetooth",
  };
}

async function describeUsb(): Promise<WebDirectPrinter[]> {
  const api = usbApi();
  if (!api) return [];
  let devices: UsbDeviceLike[];
  try {
    devices = await api.getDevices();
  } catch {
    return [];
  }
  return devices.map(usbDescriptor);
}

async function describeBluetooth(): Promise<WebDirectPrinter[]> {
  const api = btApi();
  if (!api) return [];
  let devices: BtDeviceLike[];
  try {
    devices = api.getDevices ? await api.getDevices() : Array.from(btDevices.values());
  } catch {
    devices = Array.from(btDevices.values());
  }
  return devices.map(btDescriptor);
}

/** Whether this browser exposes WebUSB or Web Bluetooth. */
export function webDirectSupported(): boolean {
  return Boolean(usbApi() || btApi());
}

export async function listWebDirectPrinters(): Promise<WebDirectPrinter[]> {
  const [usb, bluetooth] = await Promise.all([describeUsb(), describeBluetooth()]);
  return [...usb, ...bluetooth];
}

const cancelled = (e: unknown): boolean => {
  const name = (e as { name?: string } | null)?.name;
  return name === "NotFoundError" || name === "AbortError";
};

/** Pairs/authorizes one device. Must be called from a user gesture. */
export async function requestWebDirectPrinter(kind: "usb" | "bluetooth"): Promise<WebDirectPrinter | null> {
  try {
    if (kind === "usb") {
      const api = usbApi();
      if (!api) throw new Error("WebUSB is not available in this browser");
      const device = await api.requestDevice({ filters: [{ classCode: 7 }, { classCode: 0xff }] });
      const known = await api.getDevices().catch(() => []);
      const index = known.findIndex((d) => d === device);
      return usbDescriptor(device, index >= 0 ? index : known.length);
    }
    const api = btApi();
    if (!api) throw new Error("Web Bluetooth is not available in this browser");
    const device = await api.requestDevice({
      acceptAllDevices: true,
      optionalServices: PRINTER_GATT_SERVICES,
    });
    return btDescriptor(device);
  } catch (e) {
    if (cancelled(e)) return null;
    throw e;
  }
}

function findUsbEndpoint(device: UsbDeviceLike): { interfaceNumber: number; endpointNumber: number } | null {
  const scan = (config: UsbConfigLike | null) => {
    if (!config) return null;
    let fallback: { interfaceNumber: number; endpointNumber: number } | null = null;
    for (const iface of config.interfaces) {
      for (const alt of iface.alternates) {
        const endpoint = alt.endpoints.find((ep) => ep.direction === "out" && (ep.type === "bulk" || ep.type === "interrupt"));
        if (!endpoint) continue;
        const found = { interfaceNumber: iface.interfaceNumber, endpointNumber: endpoint.endpointNumber };
        if (alt.interfaceClass === 7) return found;
        fallback ??= found;
      }
    }
    return fallback;
  };
  return scan(device.configuration) ?? scan(device.configurations?.[0] ?? null);
}

async function sendUsb(device: UsbDeviceLike, data: Uint8Array): Promise<void> {
  if (!device.opened) await device.open();
  let target = findUsbEndpoint(device);
  if (!target) {
    const config = device.configurations?.find((c) => findUsbEndpoint({ ...device, configuration: c })) ?? device.configurations?.[0];
    if (!config) throw new Error("USB device exposes no configuration");
    if (device.configuration?.configurationValue !== config.configurationValue) {
      await device.selectConfiguration(config.configurationValue);
    }
    target = findUsbEndpoint(device) ?? findUsbEndpoint({ ...device, configuration: config });
  }
  if (!target) throw new Error("USB device has no writable printer endpoint");
  await device.claimInterface(target.interfaceNumber);
  try {
    let offset = 0;
    while (offset < data.length) {
      const part = data.slice(offset, offset + USB_CHUNK);
      const result = await device.transferOut(target.endpointNumber, part);
      if (result.status !== "ok") throw new Error(`USB transfer failed: ${result.status}`);
      const written = result.bytesWritten ?? part.length;
      if (written <= 0) throw new Error("USB transfer wrote 0 bytes");
      offset += written;
    }
  } finally {
    await device.releaseInterface(target.interfaceNumber).catch(() => undefined);
    await device.close().catch(() => undefined);
  }
}

function serviceRank(uuid: string): number {
  const at = PRINTER_GATT_SERVICES.indexOf(uuid.toLowerCase());
  return at < 0 ? PRINTER_GATT_SERVICES.length : at;
}

async function findWritableCharacteristic(device: BtDeviceLike): Promise<BtCharacteristicLike> {
  let server = device.gatt;
  if (!server.connected) server = await server.connect();
  const services = await server.getPrimaryServices();
  const ordered = [...services].sort((a, b) => serviceRank(a.uuid) - serviceRank(b.uuid));
  for (const service of ordered) {
    let characteristics: BtCharacteristicLike[];
    try {
      characteristics = await service.getCharacteristics();
    } catch {
      continue;
    }
    for (const characteristic of characteristics) {
      if (characteristic.properties.writeWithoutResponse || characteristic.properties.write) return characteristic;
    }
  }
  throw new Error("Bluetooth printer exposes no writable characteristic");
}

async function writeBtChunk(characteristic: BtCharacteristicLike, chunk: Uint8Array): Promise<void> {
  if (characteristic.properties.writeWithoutResponse && characteristic.writeValueWithoutResponse) {
    await characteristic.writeValueWithoutResponse(chunk);
    return;
  }
  if (characteristic.writeValueWithResponse) {
    await characteristic.writeValueWithResponse(chunk);
    return;
  }
  if (characteristic.writeValue) {
    await characteristic.writeValue(chunk);
    return;
  }
  throw new Error("Bluetooth characteristic cannot be written");
}

async function sendBluetooth(device: BtDeviceLike, data: Uint8Array): Promise<void> {
  const characteristic = await findWritableCharacteristic(device);
  let chunkSize = BT_CHUNK;
  let offset = 0;
  while (offset < data.length) {
    const end = Math.min(offset + chunkSize, data.length);
    const part = data.slice(offset, end);
    try {
      await writeBtChunk(characteristic, part);
      offset = end;
    } catch (e) {
      // Small BLE modules use a 20-byte ATT payload; fall back once and retry.
      if (chunkSize > BT_MIN_CHUNK) {
        chunkSize = BT_MIN_CHUNK;
        continue;
      }
      throw e;
    }
  }
}

/** Sends raw label bytes over a previously authorized WebUSB/Web Bluetooth device. */
export async function sendWebDirectPrinter(id: string, data: Uint8Array): Promise<UsbPrintResult> {
  if (!usbDevices.has(id) && !btDevices.has(id)) await listWebDirectPrinters();
  const usb = usbDevices.get(id);
  if (usb) {
    try {
      await sendUsb(usb, data);
      return { kind: "sent" };
    } catch (e) {
      return { kind: "error", message: errorMessage(e) };
    }
  }
  const bluetooth = btDevices.get(id);
  if (bluetooth) {
    try {
      await sendBluetooth(bluetooth, data);
      return { kind: "sent" };
    } catch (e) {
      return { kind: "error", message: errorMessage(e) };
    }
  }
  return { kind: "not_found" };
}