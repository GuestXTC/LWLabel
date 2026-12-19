import { afterEach, describe, expect, it, vi } from "vitest";
import { listWebDirectPrinters, requestWebDirectPrinter, sendWebDirectPrinter, webDirectSupported } from "./webDirectPrint";

afterEach(() => vi.unstubAllGlobals());

describe("webDirectSupported", () => {
  it("is false without WebUSB or Web Bluetooth", () => {
    vi.stubGlobal("navigator", {} as Navigator);
    expect(webDirectSupported()).toBe(false);
  });

  it("is true when either API is exposed", () => {
    vi.stubGlobal("navigator", { usb: {} } as unknown as Navigator);
    expect(webDirectSupported()).toBeTruthy();
  });
});

describe("WebUSB direct printing", () => {
  function usbFixture(prefix: string) {
    const config = {
      configurationValue: 1,
      interfaces: [
        {
          interfaceNumber: 2,
          alternates: [
            {
              interfaceClass: 7,
              endpoints: [{ endpointNumber: 3, direction: "out" as const, type: "bulk" }],
            },
          ],
        },
      ],
    };
    const out: number[] = [];
    const calls: string[] = [];
    const device = {
      vendorId: 0x0a5f,
      productId: 0x0166,
      serialNumber: prefix,
      productName: "ZD230",
      manufacturerName: "Zebra",
      opened: false,
      configuration: null as typeof config | null,
      configurations: [config],
      async open() {
        this.opened = true;
      },
      async close() {
        this.opened = false;
      },
      async selectConfiguration(value: number) {
        if (value !== 1) throw new Error("unexpected configuration");
        this.configuration = config;
      },
      async claimInterface(n: number) {
        calls.push(`claim:${n}`);
      },
      async releaseInterface(n: number) {
        calls.push(`release:${n}`);
      },
      async transferOut(endpoint: number, data: Uint8Array) {
        calls.push(`out:${endpoint}`);
        for (const byte of data) out.push(byte);
        return { status: "ok", bytesWritten: data.length };
      },
    };
    return { device, out, calls };
  }

  it("lists an authorized device and sends the whole payload in chunks", async () => {
    const { device, out, calls } = usbFixture("ZD1");
    vi.stubGlobal("navigator", { usb: { getDevices: async () => [device], requestDevice: async () => device } } as unknown as Navigator);

    const printers = await listWebDirectPrinters();
    expect(printers).toEqual([
      { id: "webusb:0a5f:0166:ZD1", name: "Zebra ZD230", vendor_id: "0a5f", kind: "usb" },
    ]);

    const payload = new Uint8Array(40_000);
    for (let i = 0; i < payload.length; i++) payload[i] = i & 0xff;
    const result = await sendWebDirectPrinter("webusb:0a5f:0166:ZD1", payload);

    expect(result).toEqual({ kind: "sent" });
    expect(out).toHaveLength(payload.length);
    expect(out[0]).toBe(0);
    expect(out.at(-1)).toBe((payload.length - 1) & 0xff);
    expect(calls.filter((c) => c === "claim:2")).toHaveLength(1);
    expect(calls).toContain("release:2");
    expect(calls.filter((c) => c === "out:3").length).toBeGreaterThan(1);
    expect(device.opened).toBe(false);
  });

  it("reports not_found without listing the device", async () => {
    vi.stubGlobal("navigator", { usb: { getDevices: async () => [], requestDevice: async () => null } } as unknown as Navigator);
    expect(await sendWebDirectPrinter("webusb:dead", new Uint8Array([1]))).toEqual({ kind: "not_found" });
  });
});

describe("Web Bluetooth direct printing", () => {
  it("retries with 20-byte chunks when a small BLE module rejects a larger write", async () => {
    const chunks: number[] = [];
    const characteristic = {
      uuid: "00002af1-0000-1000-8000-00805f9b34fb",
      properties: { write: true, writeWithoutResponse: true },
      async writeValueWithoutResponse(data: Uint8Array) {
        if (data.length > 20) throw new Error("ATT payload too long");
        chunks.push(data.length);
      },
    };
    const service = {
      uuid: "000018f0-0000-1000-8000-00805f9b34fb",
      getCharacteristics: async () => [characteristic],
    };
    const server = {
      connected: false,
      async connect() {
        this.connected = true;
        return this;
      },
      disconnect() {
        this.connected = false;
      },
      async getPrimaryServices() {
        return [service];
      },
    };
    const device = { id: "bt-1", name: "Thermal BT", gatt: server };
    vi.stubGlobal("navigator", {
      bluetooth: {
        getDevices: async () => [device],
        requestDevice: async () => device,
      },
    } as unknown as Navigator);

    const printers = await listWebDirectPrinters();
    expect(printers).toEqual([
      { id: "webbt:bt-1", name: "Thermal BT", vendor_id: "0000", kind: "bluetooth" },
    ]);

    const result = await sendWebDirectPrinter("webbt:bt-1", new Uint8Array(45));
    expect(result).toEqual({ kind: "sent" });
    expect(chunks.reduce((a, b) => a + b, 0)).toBe(45);
    expect(chunks).toEqual([20, 20, 5]);
  });
});

describe("requestWebDirectPrinter", () => {
  it("returns null when the chooser is cancelled", async () => {
    const cancel = Object.assign(new Error("cancelled"), { name: "NotFoundError" });
    vi.stubGlobal("navigator", {
      usb: { getDevices: async () => [], requestDevice: async () => { throw cancel; } },
    } as unknown as Navigator);
    expect(await requestWebDirectPrinter("usb")).toBeNull();
  });

  it("rethrows real errors and returns the picked WebUSB device", async () => {
    const denied = Object.assign(new Error("permission denied"), { name: "NotAllowedError" });
    vi.stubGlobal("navigator", {
      usb: { getDevices: async () => [], requestDevice: async () => { throw denied; } },
    } as unknown as Navigator);
    await expect(requestWebDirectPrinter("usb")).rejects.toThrow("permission denied");

    const picked = {
      vendorId: 0x04b8,
      productId: 0x0202,
      serialNumber: "",
      productName: "TM-T88",
      manufacturerName: "Epson",
    };
    const requestDevice = vi.fn(async () => picked);
    vi.stubGlobal("navigator", {
      usb: { getDevices: async () => [picked], requestDevice },
    } as unknown as Navigator);
    const printer = await requestWebDirectPrinter("usb");
    expect(requestDevice).toHaveBeenCalledWith({ filters: [{ classCode: 7 }, { classCode: 0xff }] });
    expect(printer).toMatchObject({ id: "webusb:04b8:0202:d0", kind: "usb", name: "Epson TM-T88" });
  });

  it("requests a Bluetooth device with common printer services enabled", async () => {
    const device = {
      id: "bt-picked",
      name: "BLE Printer",
      gatt: { connected: false, connect: async () => { throw new Error("unused"); } },
    };
    const requestDevice = vi.fn(async (options: { acceptAllDevices: boolean; optionalServices?: string[] }) => {
      if (!options.acceptAllDevices) throw new Error("expected acceptAllDevices");
      return device;
    });
    vi.stubGlobal("navigator", {
      bluetooth: { requestDevice },
    } as unknown as Navigator);
    const printer = await requestWebDirectPrinter("bluetooth");
    expect(printer).toMatchObject({ id: "webbt:bt-picked", kind: "bluetooth" });
    const options = requestDevice.mock.calls[0]?.[0];
    expect(options?.acceptAllDevices).toBe(true);
    expect(options?.optionalServices).toContain("000018f0-0000-1000-8000-00805f9b34fb");
  });
});