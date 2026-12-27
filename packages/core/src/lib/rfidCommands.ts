import type { LabelConfig } from "../types/LabelConfig";
import { encodeRfidTagData, partitionRowFor, type RfidTagData } from "./rfidTagData";
import { rfidWriteCommand, type RfidWriteConfig } from "./rfidWrite";

const MARKER = /«([^»]+)»/g;

function resolveText(raw: string, resolve: (name: string) => string | undefined): string {
  return raw.replace(MARKER, (_m, name: string) => resolve(name) ?? "");
}

/** Replace «variable» markers in every string field before EPC encoding. */
export function resolveRfidTagData(
  data: RfidTagData,
  resolve: (name: string) => string | undefined,
): RfidTagData {
  const out: RfidTagData = { ...data };
  const keys = [
    "companyPrefix",
    "gtin",
    "itemReference",
    "serial",
    "sscc",
    "extensionDigit",
    "serialReference",
    "gln",
    "locationReference",
    "extension",
    "grai",
    "assetType",
    "giai",
    "assetReference",
  ] as const;
  for (const key of keys) {
    const value = out[key];
    if (typeof value === "string" && value.includes("«")) out[key] = resolveText(value, resolve);
  }
  return out;
}

/** ^RB partition descriptor for the structured EPC scheme. */
export function rfidRbLine(data: RfidTagData): string | null {
  if (data.scheme === "sgtin-64") return "^RB64,2,3,14,20,25";
  const row = partitionRowFor(data.scheme, data.companyPrefix?.length ?? 0);
  if (!row) return null;
  const cp = row.cpBits;
  const rest = row.restBits;
  switch (data.scheme) {
    case "sgtin-96":
      return `^RB96,8,3,3,${cp},${rest},38`;
    case "sscc-96":
      return `^RB96,8,3,3,${cp},${rest},24`;
    case "sgln-96":
      return `^RB96,8,3,3,${cp},${rest},41`;
    case "grai-96":
      return `^RB96,8,3,3,${cp},${rest},38`;
    case "giai-96":
      return `^RB96,8,3,3,${cp},${rest}`;
  }
}

/** Encodes the structured EPC after resolving row variables. Throws on bad input. */
export function rfidEpcOf(
  label: Pick<LabelConfig, "rfidTagData">,
  resolve: (name: string) => string | undefined = () => undefined,
): { data: RfidTagData; hex: string; bits: number; tagUri: string; pureUri: string; rbLine: string | null } | null {
  if (!label.rfidTagData) return null;
  const resolved = resolveRfidTagData(label.rfidTagData as RfidTagData, resolve);
  const encoded = encodeRfidTagData(resolved);
  return { data: resolved, ...encoded, rbLine: rfidRbLine(resolved) };
}

function passwordLine(label: Pick<LabelConfig, "rfidAccessPassword" | "rfidKillPassword">): string | null {
  const access = label.rfidAccessPassword?.toUpperCase();
  const kill = label.rfidKillPassword?.toUpperCase();
  if (!access && !kill) return null;
  const data = access && kill ? `${access},${kill}` : access ? access : `,${kill}`;
  return `^RFW,H,P^FD${data}^FS`;
}

function lockLines(label: Pick<LabelConfig, "rfidLock">): string[] {
  const lock = label.rfidLock;
  if (!lock) return [];
  const lines: string[] = [];
  if (lock.permalockSections) {
    lines.push(`^RLB,${lock.permalockSections.start},${lock.permalockSections.count}^FS`);
  }
  const slots = [lock.kill, lock.access, lock.epc, lock.user];
  if (slots.some((v) => v !== undefined)) {
    const trimmed = [...slots];
    while (trimmed.length > 0 && trimmed[trimmed.length - 1] === undefined) trimmed.pop();
    lines.push(`^RLM${trimmed.map((v) => v ?? "").join(",")}^FS`);
  }
  if (lock.permalockAll) lines.push("^RLP^FS");
  return lines;
}

/** ^RS / ^RU style setup lines that belong before the label body. */
export function rfidPreambleLines(label: LabelConfig): string[] {
  const lines: string[] = [];
  if (label.rfidTidReadback || label.rfidPrintOrder === "write-verify-print") {
    lines.push("^RU");
  }
  return lines;
}

/**
 * RFID write/password/lock commands split by print order:
 * - `before`: emitted before label object fields (write-print / write-verify-print)
 * - `after`: emitted after label object fields (print-write)
 *
 * A `write-verify-print` also emits a TID read-back (^RFR + ^HV) right after
 * the write so the printer returns the 8-byte TID to the host.
 */
export function rfidActionLines(
  label: LabelConfig,
  resolve: (name: string) => string | undefined,
  phase: "before" | "after",
): string[] {
  const order = label.rfidPrintOrder ?? "write-print";
  const wantsAfter = order === "print-write";
  if ((phase === "after") !== wantsAfter) return [];
  const lines: string[] = [];
  const epc = rfidEpcOf(label, resolve);
  if (epc) {
    if (epc.rbLine) lines.push(epc.rbLine);
    lines.push(`^RFW,H^FD${epc.hex}^FS`);
  }
  if (label.rfidWrite) {
    lines.push(
      rfidWriteCommand(label.rfidWrite as RfidWriteConfig, resolve, {
        tidTokens: label.rfidTidReadback === true || order === "write-verify-print",
      }),
    );
  }
  const pwd = passwordLine(label);
  if (pwd) lines.push(pwd);
  lines.push(...lockLines(label));
  if (order === "write-verify-print" || label.rfidTidReadback) {
    lines.push("^RFR,H,0,8,2^FN9999^FS^HV9999,,TID:^FS");
  }
  return lines;
}

/** Human-readable hardware caveats that must never be hidden from the user. */
export function rfidHardwareWarnings(label: LabelConfig): string[] {
  const warnings: string[] = [];
  if (label.rfidKillAfterWrite) {
    warnings.push(
      "Kill tag after write: Link-OS ZPL can store the kill password with ^RFW,H,P but printers cannot issue the Gen2 air-interface Kill command; use an RFID reader/application that supports Kill. Not executed by the printer.",
    );
  }
  const lock = label.rfidLock;
  const access = label.rfidAccessPassword?.toUpperCase();
  const reversible = lock && [lock.kill, lock.access, lock.epc, lock.user].some((v) => v === "U" || v === "L");
  if (reversible && (!access || access === "00000000")) {
    warnings.push(
      "Reversible Lock/Unlock (^RLM U/L) requires a non-zero access password written or supplied to the tag; with 00000000 the printer ignores the lock.",
    );
  }
  if (label.rfidTagData?.scheme === "sgtin-64") {
    warnings.push(
      "SGTIN-64 uses a 14-bit GS1 Company Prefix Index (CPI); the index value must come from the GS1 CPI translation table and raw EPC encoding should be validated on the target printer (待真机验证).",
    );
  }
  return warnings;
}

