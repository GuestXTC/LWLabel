import type { LabelConfig } from "../types/LabelConfig";
import type { RfidWriteFormat } from "../types/LabelConfig";

export type RfidWriteConfig = NonNullable<LabelConfig["rfidWrite"]>;

const MARKER = /«[^»]+»/g;
const CONTROL = /[\^~\r\n]/g;

/** Strips bytes that would end the ^FD field early, enforcing the chosen format on literal spans. */
export function sanitizeRfidData(format: RfidWriteFormat, raw: string): string {
  const markers: string[] = [];
  const masked = raw.replace(MARKER, (m) => {
    markers.push(m);
    return `\uE000${markers.length - 1}\uE001`;
  });
  let cleaned = masked.replace(CONTROL, "");
  if (format === "H") cleaned = cleaned.toUpperCase().replace(/[^0-9A-F\uE000\uE001]/g, "");
  else cleaned = cleaned.replace(/[^\x20-\x7e\uE000\uE001]/g, "");
  cleaned = cleaned.replace(/\uE000(\d+)\uE001/g, (_m, index: string) => markers[Number(index)] ?? "");
  return cleaned;
}

/** Replaces «name» markers with values resolved for this row, then sanitizes the wire bytes. */
export function resolveRfidData(
  data: string,
  format: RfidWriteFormat,
  resolve: (name: string) => string | undefined,
): string {
  const replaced = data.replace(MARKER, (marker) => {
    const name = marker.slice(1, -1);
    return resolve(name) ?? "";
  });
  return sanitizeRfidData(format, replaced);
}

/** The wire command for ^RF, with ^FD/^FS attached so a label carries it as one field. */
export function rfidWriteCommand(
  write: RfidWriteConfig,
  resolve: (name: string) => string | undefined = () => undefined,
): string {
  const data = resolveRfidData(write.data, write.format, resolve);
  return `^RF${write.operation},${write.format},${write.block},${write.length},${write.bank}^FD${data}^FS`;
}