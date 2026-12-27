import type { LabelConfig } from "../types/LabelConfig";
import type { RfidWriteFormat } from "../types/LabelConfig";

export type RfidWriteConfig = NonNullable<LabelConfig["rfidWrite"]>;

const MARKER = /«[^»]+»/g;
const CONTROL = /[\^~\r\n]/g;

const TID_TOKEN = /#[HFESQP]/g;

/** Strips bytes that would end the ^FD field early, enforcing the chosen format on literal spans.
 *  When `tidTokens` is set (after ^RU), Zebra's #H/#F/#E/#S/#P/#Q TID
 *  substitution tokens are preserved instead of being filtered as literals. */
export function sanitizeRfidData(format: RfidWriteFormat, raw: string, tidTokens = false): string {
  const markers: string[] = [];
  const masked = raw.replace(MARKER, (m) => {
    markers.push(m);
    return `\uE000${markers.length - 1}\uE001`;
  });
  const tids: string[] = [];
  const maskedTid = tidTokens
    ? masked.replace(TID_TOKEN, (m) => {
        tids.push(m);
        return `\uE002${tids.length - 1}\uE003`;
      })
    : masked;
  let cleaned = maskedTid.replace(CONTROL, "");
  if (format === "H") cleaned = cleaned.toUpperCase().replace(/[^0-9A-F\uE000\uE001\uE002\uE003]/g, "");
  else cleaned = cleaned.replace(/[^\x20-\x7e\uE000\uE001\uE002\uE003]/g, "");
  cleaned = cleaned.replace(/\uE002(\d+)\uE003/g, (_m, index: string) => tids[Number(index)] ?? "");
  cleaned = cleaned.replace(/\uE000(\d+)\uE001/g, (_m, index: string) => markers[Number(index)] ?? "");
  return cleaned;
}

/** Replaces «name» markers with values resolved for this row, then sanitizes the wire bytes. */
export function resolveRfidData(
  data: string,
  format: RfidWriteFormat,
  resolve: (name: string) => string | undefined,
  tidTokens = false,
): string {
  const replaced = data.replace(MARKER, (marker) => {
    const name = marker.slice(1, -1);
    return resolve(name) ?? "";
  });
  return sanitizeRfidData(format, replaced, tidTokens);
}

/** The wire command for ^RF, with ^FD/^FS attached so a label carries it as one field. */
export function rfidWriteCommand(
  write: RfidWriteConfig,
  resolve: (name: string) => string | undefined = () => undefined,
  options: { tidTokens?: boolean } = {},
): string {
  const data = resolveRfidData(write.data, write.format, resolve, options.tidTokens === true);
  return `^RF${write.operation},${write.format},${write.block},${write.length},${write.bank}^FD${data}^FS`;
}