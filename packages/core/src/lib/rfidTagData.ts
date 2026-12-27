/**
 * GS1 EPC Tag Data Standard (TDS) Gen2 EPC encoders/decoders.
 *
 * Covers the 96-bit schemes required for P4-1 (SGTIN-96, SSCC-96, SGLN-96,
 * GRAI-96, GIAI-96) and the legacy SGTIN-64 scheme. 64-bit SGTIN uses a
 * GS1 Company Prefix Index (CPI) instead of the prefix digits; the CPI
 * translation table is an external GS1 artefact, so the caller must supply
 * `companyPrefixIndex` and the decoder can only report that index.
 *
 * All encoders reject out-of-range fields instead of silently truncating.
 */

export const EPC_SCHEMES = [
  "sgtin-96",
  "sgtin-64",
  "sscc-96",
  "sgln-96",
  "grai-96",
  "giai-96",
] as const;
export type EpcScheme = (typeof EPC_SCHEMES)[number];

export interface RfidTagData {
  scheme: EpcScheme;
  /** 3-bit filter value (0..7); the meaning depends on the scheme. */
  filter: number;
  /** GS1 Company Prefix digits (6..12 digits). Not used directly by sgtin-64. */
  companyPrefix?: string;
  /** SGTIN-64 only: 14-bit index into the GS1 CPI translation table. */
  companyPrefixIndex?: number;
  /** SGTIN: full 14-digit GTIN including check digit. */
  gtin?: string;
  /** SGTIN-96/64: indicator + item reference digits (13 - CP length). */
  itemReference?: string;
  /** SGTIN-64: 20-bit item reference value. */
  itemReferenceValue?: number;
  /** SGTIN / GRAI / SGLN extension: decimal serial (no leading zeros). */
  serial?: string;
  /** SSCC: full 18-digit SSCC including check digit. */
  sscc?: string;
  /** SSCC: extension digit (first digit of the 18-digit SSCC). */
  extensionDigit?: string;
  /** SSCC: serial reference digits without extension digit (17 - CP length). */
  serialReference?: string;
  /** SGLN: 13-digit GLN with check digit. */
  gln?: string;
  /** SGLN: location reference digits (12 - CP length). */
  locationReference?: string;
  /** SGLN: numeric extension (0 means an unextended GLN). */
  extension?: string;
  /** GRAI: 12-digit CP + asset type body, or 13 digits with check digit. */
  grai?: string;
  /** GRAI: asset type digits (12 - CP length). */
  assetType?: string;
  /** GIAI: CP + numeric asset reference without check digit. */
  giai?: string;
  /** GIAI: individual asset reference digits. */
  assetReference?: string;
}

export type RfidTagDecode =
  | { ok: true; scheme: EpcScheme; hex: string; bits: number; data: RfidTagData; tagUri: string; pureUri: string }
  | { ok: false; error: string };

export interface PartitionRow {
  partition: number;
  cpDigits: number;
  cpBits: number;
  /** Bits for the remaining field (item ref / serial ref / loc / asset). */
  restBits: number;
  restDigits: number;
}

/** SGTIN partition table: CP(40..20 bits / 12..6 digits), itemRef 4..24 bits. */
export const SGTIN_PARTITIONS: readonly PartitionRow[] = [
  { partition: 0, cpDigits: 12, cpBits: 40, restBits: 4, restDigits: 1 },
  { partition: 1, cpDigits: 11, cpBits: 37, restBits: 7, restDigits: 2 },
  { partition: 2, cpDigits: 10, cpBits: 34, restBits: 10, restDigits: 3 },
  { partition: 3, cpDigits: 9, cpBits: 30, restBits: 14, restDigits: 4 },
  { partition: 4, cpDigits: 8, cpBits: 27, restBits: 17, restDigits: 5 },
  { partition: 5, cpDigits: 7, cpBits: 24, restBits: 20, restDigits: 6 },
  { partition: 6, cpDigits: 6, cpBits: 20, restBits: 24, restDigits: 7 },
];

/** SSCC-96: CP 40..20 bits, extension+serial reference 18..38 bits, 24 reserved. */
export const SSCC_PARTITIONS: readonly PartitionRow[] = [
  { partition: 0, cpDigits: 12, cpBits: 40, restBits: 18, restDigits: 5 },
  { partition: 1, cpDigits: 11, cpBits: 37, restBits: 21, restDigits: 6 },
  { partition: 2, cpDigits: 10, cpBits: 34, restBits: 24, restDigits: 7 },
  { partition: 3, cpDigits: 9, cpBits: 30, restBits: 28, restDigits: 8 },
  { partition: 4, cpDigits: 8, cpBits: 27, restBits: 31, restDigits: 9 },
  { partition: 5, cpDigits: 7, cpBits: 24, restBits: 34, restDigits: 10 },
  { partition: 6, cpDigits: 6, cpBits: 20, restBits: 38, restDigits: 11 },
];

/** SGLN-96: CP 40..20 bits, location reference 1..21 bits, extension 41 bits. */
export const SGLN_PARTITIONS: readonly PartitionRow[] = [
  { partition: 0, cpDigits: 12, cpBits: 40, restBits: 1, restDigits: 0 },
  { partition: 1, cpDigits: 11, cpBits: 37, restBits: 4, restDigits: 1 },
  { partition: 2, cpDigits: 10, cpBits: 34, restBits: 7, restDigits: 2 },
  { partition: 3, cpDigits: 9, cpBits: 30, restBits: 11, restDigits: 3 },
  { partition: 4, cpDigits: 8, cpBits: 27, restBits: 14, restDigits: 4 },
  { partition: 5, cpDigits: 7, cpBits: 24, restBits: 17, restDigits: 5 },
  { partition: 6, cpDigits: 6, cpBits: 20, restBits: 21, restDigits: 6 },
];

/** GRAI-96: CP 40..20 bits, asset type 4..24 bits, serial 38 bits. */
export const GRAI_PARTITIONS: readonly PartitionRow[] = [
  { partition: 0, cpDigits: 12, cpBits: 40, restBits: 4, restDigits: 0 },
  { partition: 1, cpDigits: 11, cpBits: 37, restBits: 7, restDigits: 1 },
  { partition: 2, cpDigits: 10, cpBits: 34, restBits: 10, restDigits: 2 },
  { partition: 3, cpDigits: 9, cpBits: 30, restBits: 14, restDigits: 3 },
  { partition: 4, cpDigits: 8, cpBits: 27, restBits: 17, restDigits: 4 },
  { partition: 5, cpDigits: 7, cpBits: 24, restBits: 20, restDigits: 5 },
  { partition: 6, cpDigits: 6, cpBits: 20, restBits: 24, restDigits: 6 },
];

/** GIAI-96: CP 40..20 bits, asset reference 42..62 bits. */
export const GIAI_PARTITIONS: readonly PartitionRow[] = [
  { partition: 0, cpDigits: 12, cpBits: 40, restBits: 42, restDigits: 13 },
  { partition: 1, cpDigits: 11, cpBits: 37, restBits: 45, restDigits: 14 },
  { partition: 2, cpDigits: 10, cpBits: 34, restBits: 48, restDigits: 15 },
  { partition: 3, cpDigits: 9, cpBits: 30, restBits: 52, restDigits: 16 },
  { partition: 4, cpDigits: 8, cpBits: 27, restBits: 55, restDigits: 17 },
  { partition: 5, cpDigits: 7, cpBits: 24, restBits: 58, restDigits: 18 },
  { partition: 6, cpDigits: 6, cpBits: 20, restBits: 62, restDigits: 19 },
];

export const EPC_HEADER_HEX: Record<EpcScheme, string> = {
  "sgtin-96": "30",
  "sscc-96": "31",
  "sgln-96": "32",
  "grai-96": "33",
  "giai-96": "34",
  "sgtin-64": "8", // 2-bit header `10`, handled as a special body
};

export function schemeBits(scheme: EpcScheme): number {
  return scheme === "sgtin-64" ? 64 : 96;
}

export const EPC_BITS_OF: Record<EpcScheme, number> = {
  "sgtin-96": 96,
  "sgtin-64": 64,
  "sscc-96": 96,
  "sgln-96": 96,
  "grai-96": 96,
  "giai-96": 96,
};

/** Partition row for a scheme + company-prefix digit count (null if invalid). */
export function partitionRowFor(scheme: EpcScheme, cpDigits: number): PartitionRow | null {
  if (scheme === "sgtin-64") return null;
  const table =
    scheme === "sgtin-96"
      ? SGTIN_PARTITIONS
      : scheme === "sscc-96"
        ? SSCC_PARTITIONS
        : scheme === "sgln-96"
          ? SGLN_PARTITIONS
          : scheme === "grai-96"
            ? GRAI_PARTITIONS
            : GIAI_PARTITIONS;
  return table.find((row) => row.cpDigits === cpDigits) ?? null;
}

class BitWriter {
  private value = 0n;
  private width = 0;
  write(value: bigint | number, bits: number): this {
    const b = BigInt(value);
    if (b < 0n || b >= 1n << BigInt(bits)) throw new Error(`value ${b} does not fit in ${bits} bits`);
    this.value = (this.value << BigInt(bits)) | b;
    this.width += bits;
    return this;
  }
  toHex(): string {
    return this.value.toString(16).toUpperCase().padStart(Math.ceil(this.width / 4), "0");
  }
}

class BitReader {
  private value: bigint;
  private position: number;
  private readonly totalBits: number;
  constructor(hex: string, totalBits: number) {
    const clean = hex.trim().replace(/^0x/i, "").replace(/\s+/g, "");
    this.value = BigInt(`0x${clean || "0"}`);
    this.position = 0;
    this.totalBits = totalBits;
  }
  read(bits: number): bigint {
    if (this.position + bits > this.totalBits) throw new Error("bit string is too short");
    const shift = BigInt(this.totalBits - this.position - bits);
    const mask = (1n << BigInt(bits)) - 1n;
    this.position += bits;
    return (this.value >> shift) & mask;
  }
  readNumber(bits: number): number {
    const n = Number(this.read(bits));
    if (!Number.isSafeInteger(n)) throw new Error("field exceeds safe integer range");
    return n;
  }
}

export function gs1CheckDigit(bodyWithoutCheck: string): number {
  if (!/^\d+$/.test(bodyWithoutCheck)) throw new Error("GS1 key must contain digits only");
  let sum = 0;
  for (let i = 0; i < bodyWithoutCheck.length; i++) {
    const digit = Number(bodyWithoutCheck[bodyWithoutCheck.length - 1 - i]);
    sum += digit * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10;
}

export function gs1KeyWithCheck(bodyWithoutCheck: string): string {
  return `${bodyWithoutCheck}${gs1CheckDigit(bodyWithoutCheck)}`;
}

export function isValidGs1Key(key: string): boolean {
  if (!/^\d+$/.test(key) || key.length < 2) return false;
  const body = key.slice(0, -1);
  return gs1CheckDigit(body) === Number(key[key.length - 1]);
}

function findPartition(table: readonly PartitionRow[], cpDigits: number, label: string): PartitionRow {
  const row = table.find((p) => p.cpDigits === cpDigits);
  if (!row) throw new Error(`${label}: company prefix must be ${table[table.length - 1]?.cpDigits}-${table[0]?.cpDigits} digits`);
  return row;
}

function digitsValue(raw: string, field: string): bigint {
  if (!/^\d+$/.test(raw)) throw new Error(`${field} must contain digits only`);
  return BigInt(raw);
}

function numericSerial(raw: string | undefined, bits: number, field: string): bigint {
  const text = (raw ?? "").trim();
  if (!/^(?:0|[1-9]\d*)$/.test(text)) {
    throw new Error(`${field} must be a non-negative decimal integer without leading zeros`);
  }
  const n = BigInt(text);
  if (n >= 1n << BigInt(bits)) throw new Error(`${field} exceeds the ${bits}-bit field limit`);
  return n;
}

function parsePrefixList(cp: string | undefined, field = "companyPrefix"): { prefix: string; digits: number } {
  if (!cp || !/^\d+$/.test(cp)) throw new Error(`${field} is required and must be digits only`);
  if (cp.length < 6 || cp.length > 12) throw new Error(`${field} must be 6-12 digits`);
  return { prefix: cp, digits: cp.length };
}

function filterBits(filter: number | undefined): number {
  const f = filter ?? 0;
  if (!Number.isInteger(f) || f < 0 || f > 7) throw new Error("filter must be an integer 0..7");
  return f;
}


function encodeSgtin96(data: RfidTagData): { hex: string; partition: PartitionRow; itemRef: string; serial: string } {
  const { prefix: cp, digits: cpDigits } = parsePrefixList(data.companyPrefix);
  const row = findPartition(SGTIN_PARTITIONS, cpDigits, "SGTIN-96");
  const gtin = (data.gtin ?? "").trim();
  if (!/^\d{14}$/.test(gtin) || !isValidGs1Key(gtin)) throw new Error("SGTIN requires a valid 14-digit GTIN with check digit");
  if (gtin.slice(1, 1 + cpDigits) !== cp) throw new Error("GTIN does not contain the supplied company prefix at its position");
  const itemRef = `${gtin[0]}${gtin.slice(1 + cpDigits, 13)}`;
  const itemValue = digitsValue(itemRef, "item reference");
  if (itemValue >= 1n << BigInt(row.restBits)) throw new Error("item reference exceeds the partition field width");
  const serial = numericSerial(data.serial, 38, "serial");
  const writer = new BitWriter()
    .write(0x30, 8)
    .write(filterBits(data.filter), 3)
    .write(row.partition, 3)
    .write(digitsValue(cp, "companyPrefix"), row.cpBits)
    .write(itemValue, row.restBits)
    .write(serial, 38);
  return { hex: writer.toHex(), partition: row, itemRef, serial: serial.toString() };
}

function encodeSgtin64(data: RfidTagData): { hex: string; itemRef: string; serial: string } {
  const cpi = data.companyPrefixIndex;
  if (cpi === undefined || !Number.isInteger(cpi) || cpi < 0 || cpi > 16383) {
    throw new Error("SGTIN-64 requires companyPrefixIndex (0..16383) from the GS1 CPI translation table");
  }
  let itemValue: bigint;
  let itemRef = data.itemReference?.trim() ?? "";
  if (data.gtin) {
    const gtin = data.gtin.trim();
    if (!/^\d{14}$/.test(gtin) || !isValidGs1Key(gtin)) throw new Error("SGTIN-64 requires a valid 14-digit GTIN with check digit");
    const { digits: cpDigits } = parsePrefixList(data.companyPrefix);
    if (gtin.slice(1, 1 + cpDigits) !== data.companyPrefix) throw new Error("GTIN does not contain the supplied company prefix");
    itemRef = `${gtin[0]}${gtin.slice(1 + cpDigits, 13)}`;
    itemValue = digitsValue(itemRef, "item reference");
  } else if (data.itemReferenceValue !== undefined) {
    itemValue = BigInt(data.itemReferenceValue);
    if (!Number.isInteger(data.itemReferenceValue) || itemValue < 0n || itemValue >= 1n << 20n) {
      throw new Error("SGTIN-64 itemReferenceValue must be 0..1048575");
    }
    itemRef = itemValue.toString();
  } else if (/^\d+$/.test(itemRef)) {
    itemValue = BigInt(itemRef);
  } else {
    throw new Error("SGTIN-64 requires itemReference/itemReferenceValue or a 14-digit GTIN plus companyPrefix");
  }
  if (itemValue >= 1n << 20n) throw new Error("SGTIN-64 item reference exceeds 20 bits");
  const serial = numericSerial(data.serial, 25, "serial");
  const writer = new BitWriter()
    .write(0b10, 2)
    .write(filterBits(data.filter), 3)
    .write(cpi, 14)
    .write(itemValue, 20)
    .write(serial, 25);
  return { hex: writer.toHex(), itemRef: itemRef.padStart(1, "0"), serial: serial.toString() };
}

function encodeSscc96(data: RfidTagData): { hex: string; serialRef: string } {
  const { prefix: cp, digits: cpDigits } = parsePrefixList(data.companyPrefix);
  const row = findPartition(SSCC_PARTITIONS, cpDigits, "SSCC-96");
  const sscc = (data.sscc ?? "").trim();
  if (!/^\d{18}$/.test(sscc) || !isValidGs1Key(sscc)) throw new Error("SSCC requires a valid 18-digit SSCC with check digit");
  const body = sscc.slice(0, 17);
  if (body.slice(1, 1 + cpDigits) !== cp) {
    throw new Error("SSCC does not contain the supplied company prefix after its extension digit");
  }
  const serialRef = `${body[0]}${body.slice(1 + cpDigits)}`;
  const refDigits = row.restDigits;
  const refValue = digitsValue(serialRef, "SSCC serial reference");
  if (refValue >= 1n << BigInt(row.restBits)) throw new Error("SSCC serial reference exceeds the partition field width");
  const writer = new BitWriter()
    .write(0x31, 8)
    .write(filterBits(data.filter), 3)
    .write(row.partition, 3)
    .write(digitsValue(cp, "companyPrefix"), row.cpBits)
    .write(refValue, row.restBits)
    .write(0, 24);
  return { hex: writer.toHex(), serialRef: serialRef.padStart(refDigits, "0") };
}

function encodeSgln96(data: RfidTagData): { hex: string; location: string; extension: string } {
  const { prefix: cp, digits: cpDigits } = parsePrefixList(data.companyPrefix);
  const row = findPartition(SGLN_PARTITIONS, cpDigits, "SGLN-96");
  const gln = (data.gln ?? "").trim();
  if (!/^\d{13}$/.test(gln) || !isValidGs1Key(gln)) throw new Error("SGLN requires a valid 13-digit GLN with check digit");
  const body = gln.slice(0, 12);
  if (body.slice(0, cpDigits) !== cp) throw new Error("GLN does not contain the supplied company prefix at its position");
  const location = body.slice(cpDigits);
  const locValue = location ? digitsValue(location, "location reference") : 0n;
  if (locValue >= 1n << BigInt(row.restBits)) throw new Error("location reference exceeds the partition field width");
  const extension = numericSerial(data.extension ?? "0", 41, "extension");
  const writer = new BitWriter()
    .write(0x32, 8)
    .write(filterBits(data.filter), 3)
    .write(row.partition, 3)
    .write(digitsValue(cp, "companyPrefix"), row.cpBits)
    .write(locValue, row.restBits)
    .write(extension, 41);
  return { hex: writer.toHex(), location, extension: extension.toString() };
}

function encodeGrai96(data: RfidTagData): { hex: string; assetType: string; serial: string } {
  const { prefix: cp, digits: cpDigits } = parsePrefixList(data.companyPrefix);
  const row = findPartition(GRAI_PARTITIONS, cpDigits, "GRAI-96");
  let grai = (data.grai ?? "").trim();
  if (grai.length === 13) {
    if (!isValidGs1Key(grai)) throw new Error("13-digit GRAI has an invalid check digit");
    grai = grai.slice(0, 12);
  }
  if (!/^\d{12}$/.test(grai)) throw new Error("GRAI requires the 12-digit CP + asset type body (or 13 digits with check)");
  if (grai.slice(0, cpDigits) !== cp) throw new Error("GRAI does not contain the supplied company prefix at its position");
  const asset = grai.slice(cpDigits);
  if (!asset && cpDigits < 12) throw new Error("GRAI asset type is required for this prefix length");
  const assetValue = asset ? digitsValue(asset, "asset type") : 0n;
  if (assetValue >= 1n << BigInt(row.restBits)) throw new Error("asset type exceeds the partition field width");
  const serial = numericSerial(data.serial, 38, "serial");
  const writer = new BitWriter()
    .write(0x33, 8)
    .write(filterBits(data.filter), 3)
    .write(row.partition, 3)
    .write(digitsValue(cp, "companyPrefix"), row.cpBits)
    .write(assetValue, row.restBits)
    .write(serial, 38);
  return { hex: writer.toHex(), assetType: asset, serial: serial.toString() };
}

function encodeGiai96(data: RfidTagData): { hex: string; assetRef: string } {
  const { prefix: cp, digits: cpDigits } = parsePrefixList(data.companyPrefix);
  const row = findPartition(GIAI_PARTITIONS, cpDigits, "GIAI-96");
  const giai = (data.giai ?? "").trim();
  if (!/^\d+$/.test(giai) || !giai.startsWith(cp) || giai.length <= cpDigits) {
    throw new Error("GIAI requires CP + numeric asset reference starting with the supplied company prefix");
  }
  const assetRef = giai.slice(cpDigits);
  if (assetRef.length > row.restDigits) throw new Error(`asset reference exceeds ${row.restDigits} digits for this partition`);
  if (assetRef.length > 1 && assetRef.startsWith("0")) throw new Error("GIAI asset reference must not have leading zeros");
  const asset = digitsValue(assetRef, "asset reference");
  if (asset >= 1n << BigInt(row.restBits)) throw new Error("asset reference exceeds the partition field width");
  const writer = new BitWriter()
    .write(0x34, 8)
    .write(filterBits(data.filter), 3)
    .write(row.partition, 3)
    .write(digitsValue(cp, "companyPrefix"), row.cpBits)
    .write(asset, row.restBits);
  return { hex: writer.toHex(), assetRef };
}

function partitionRow<T>(table: readonly T[], partition: number): T {
  const row = table[partition];
  if (!row) throw new Error(`unsupported partition ${partition}`);
  return row;
}

/** Encode a Gen2 EPC to hex. Throws a descriptive error for invalid input. */
export function encodeRfidTagData(data: RfidTagData): { hex: string; bits: number; tagUri: string; pureUri: string } {
  switch (data.scheme) {
    case "sgtin-96": {
      const { hex, itemRef, serial } = encodeSgtin96(data);
      const cp = data.companyPrefix ?? "";
      return {
        hex,
        bits: 96,
        tagUri: `urn:epc:tag:sgtin-96:${data.filter ?? 0}.${cp}.${itemRef}.${serial}`,
        pureUri: `urn:epc:id:sgtin:${cp}.${itemRef}.${serial}`,
      };
    }
    case "sgtin-64": {
      const { hex, itemRef, serial } = encodeSgtin64(data);
      return {
        hex,
        bits: 64,
        tagUri: `urn:epc:tag:sgtin-64:${data.filter ?? 0}.${itemRef}.${serial}`,
        pureUri: `urn:epc:id:sgtin:${itemRef}.${serial}`,
      };
    }
    case "sscc-96": {
      const { hex, serialRef } = encodeSscc96(data);
      return {
        hex,
        bits: 96,
        tagUri: `urn:epc:tag:sscc-96:${data.filter ?? 0}.${data.companyPrefix}.${serialRef}`,
        pureUri: `urn:epc:id:sscc:${data.companyPrefix}.${serialRef}`,
      };
    }
    case "sgln-96": {
      const { hex, location, extension } = encodeSgln96(data);
      return {
        hex,
        bits: 96,
        tagUri: `urn:epc:tag:sgln-96:${data.filter ?? 0}.${data.companyPrefix}.${location}.${extension}`,
        pureUri: `urn:epc:id:sgln:${data.companyPrefix}.${location}.${extension}`,
      };
    }
    case "grai-96": {
      const { hex, assetType, serial } = encodeGrai96(data);
      return {
        hex,
        bits: 96,
        tagUri: `urn:epc:tag:grai-96:${data.filter ?? 0}.${data.companyPrefix}.${assetType}.${serial}`,
        pureUri: `urn:epc:id:grai:${data.companyPrefix}.${assetType}.${serial}`,
      };
    }
    case "giai-96": {
      const { hex, assetRef } = encodeGiai96(data);
      return {
        hex,
        bits: 96,
        tagUri: `urn:epc:tag:giai-96:${data.filter ?? 0}.${data.companyPrefix}.${assetRef}`,
        pureUri: `urn:epc:id:giai:${data.companyPrefix}.${assetRef}`,
      };
    }
  }
}

/** Decode a 96-bit/64-bit hex EPC back into fields. */
export function decodeRfidTagHex(hex: string, scheme?: EpcScheme): RfidTagDecode {
  try {
    const clean = hex.trim().replace(/^0x/i, "").replace(/\s+/g, "").toUpperCase();
    if (!/^[0-9A-F]+$/.test(clean)) return { ok: false, error: "EPC hex contains non-hex characters" };
    const detected: EpcScheme =
      scheme ??
      (clean.length === 16
        ? "sgtin-64"
        : clean.length === 24
          ? (({
              "30": "sgtin-96",
              "31": "sscc-96",
              "32": "sgln-96",
              "33": "grai-96",
              "34": "giai-96",
            } as Record<string, EpcScheme>)[clean.slice(0, 2)] ?? (() => {
              throw new Error("unsupported EPC header");
            })())
          : (() => {
              throw new Error("EPC hex must be 16 or 24 hex digits");
            })());
    if (detected === "sgtin-64") {
      if (clean.length !== 16) throw new Error("SGTIN-64 must be 16 hex digits");
      const reader = new BitReader(clean, 64);
      const header = reader.readNumber(2);
      if (header !== 0b10) throw new Error("SGTIN-64 header is not 10b");
      const filter = reader.readNumber(3);
      const cpi = reader.readNumber(14);
      const itemValue = reader.readNumber(20);
      const serial = reader.read(25).toString();
      const data: RfidTagData = {
        scheme: "sgtin-64",
        filter,
        companyPrefixIndex: cpi,
        itemReferenceValue: itemValue,
        serial,
      };
      return {
        ok: true,
        scheme: detected,
        hex: clean,
        bits: 64,
        data,
        tagUri: `urn:epc:tag:sgtin-64:${filter}.${cpi}.${itemValue}.${serial}`,
        pureUri: `urn:epc:id:sgtin:${cpi}.${itemValue}.${serial}`,
      };
    }
    if (clean.length !== 24) throw new Error(`${detected} must be 24 hex digits`);
    const headerHex = clean.slice(0, 2);
    if (EPC_HEADER_HEX[detected] !== headerHex) throw new Error(`header ${headerHex} does not match ${detected}`);
    const reader = new BitReader(clean, 96);
    reader.read(8); // header
    const filter = reader.readNumber(3);
    const partition = reader.readNumber(3);
    let data: RfidTagData;
    if (detected === "sgtin-96") {
      const row = partitionRow(SGTIN_PARTITIONS, partition);
      const cp = reader.read(row.cpBits).toString().padStart(row.cpDigits, "0");
      const itemValue = reader.read(row.restBits).toString().padStart(row.restDigits, "0");
      const serial = reader.read(38).toString();
      data = { scheme: detected, filter, companyPrefix: cp, itemReference: itemValue, serial };
    } else if (detected === "sscc-96") {
      const row = partitionRow(SSCC_PARTITIONS, partition);
      const cp = reader.read(row.cpBits).toString().padStart(row.cpDigits, "0");
      const serialRef = reader.read(row.restBits).toString().padStart(row.restDigits, "0");
      const reserved = reader.read(24);
      if (reserved !== 0n) throw new Error("SSCC-96 reserved bits must be zero");
      data = { scheme: detected, filter, companyPrefix: cp, serialReference: serialRef, extensionDigit: serialRef[0] };
    } else if (detected === "sgln-96") {
      const row = partitionRow(SGLN_PARTITIONS, partition);
      const cp = reader.read(row.cpBits).toString().padStart(row.cpDigits, "0");
      const locValue = reader.read(row.restBits);
      const location = row.restDigits > 0 ? locValue.toString().padStart(row.restDigits, "0") : "";
      const extension = reader.read(41).toString();
      data = { scheme: detected, filter, companyPrefix: cp, locationReference: location, extension };
    } else if (detected === "grai-96") {
      const row = partitionRow(GRAI_PARTITIONS, partition);
      const cp = reader.read(row.cpBits).toString().padStart(row.cpDigits, "0");
      const assetValue = reader.read(row.restBits);
      const assetType = row.restDigits > 0 ? assetValue.toString().padStart(row.restDigits, "0") : "";
      const serial = reader.read(38).toString();
      data = { scheme: detected, filter, companyPrefix: cp, assetType, serial };
    } else {
      const row = partitionRow(GIAI_PARTITIONS, partition);
      const cp = reader.read(row.cpBits).toString().padStart(row.cpDigits, "0");
      const assetRef = reader.read(row.restBits).toString();
      data = { scheme: detected, filter, companyPrefix: cp, assetReference: assetRef };
    }
    // Rebuild the source-key fields so the URI encoder can re-serialize.
    if (data.scheme === "sgtin-96" && data.companyPrefix && data.itemReference) {
      data.gtin = gs1KeyWithCheck(`${data.itemReference[0]}${data.companyPrefix}${data.itemReference.slice(1)}`);
    } else if (data.scheme === "sscc-96" && data.companyPrefix && data.serialReference) {
      data.sscc = gs1KeyWithCheck(`${data.serialReference[0]}${data.companyPrefix}${data.serialReference.slice(1)}`);
    } else if (data.scheme === "sgln-96" && data.companyPrefix) {
      data.gln = gs1KeyWithCheck(`${data.companyPrefix}${data.locationReference ?? ""}`);
    } else if (data.scheme === "grai-96" && data.companyPrefix) {
      data.grai = `${data.companyPrefix}${data.assetType ?? ""}`;
    } else if (data.scheme === "giai-96" && data.companyPrefix && data.assetReference) {
      data.giai = `${data.companyPrefix}${data.assetReference}`;
    }
    const encoded = encodeRfidTagData(data);
    return { ok: true, scheme: detected, hex: clean, bits: 96, data, tagUri: encoded.tagUri, pureUri: encoded.pureUri };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

/** Human-readable GS1 key reconstructed from decoded EPC fields. */
export function gs1KeyOf(data: RfidTagData): string | null {
  switch (data.scheme) {
    case "sgtin-96": {
      if (!data.companyPrefix || !data.itemReference) return null;
      const body = `${data.itemReference[0] ?? "0"}${data.companyPrefix}${data.itemReference.slice(1)}`.slice(0, 13);
      return gs1KeyWithCheck(body);
    }
    case "sgtin-64":
      return null;
    case "sscc-96": {
      if (!data.companyPrefix || !data.serialReference) return null;
      const body = `${data.serialReference[0] ?? "0"}${data.companyPrefix}${data.serialReference.slice(1)}`.slice(0, 17);
      return gs1KeyWithCheck(body);
    }
    case "sgln-96": {
      if (!data.companyPrefix) return null;
      const body = `${data.companyPrefix}${data.locationReference ?? ""}`.slice(0, 12);
      return gs1KeyWithCheck(body);
    }
    case "grai-96": {
      if (!data.companyPrefix) return null;
      const body = `${data.companyPrefix}${data.assetType ?? ""}`.slice(0, 12);
      return gs1KeyWithCheck(body);
    }
    case "giai-96":
      return data.companyPrefix && data.assetReference ? `${data.companyPrefix}${data.assetReference}` : null;
  }
}

/** Serial value encoded on the tag (for dual-sequence consistency checks). */
export function rfidSerialOf(data: RfidTagData): string | null {
  switch (data.scheme) {
    case "sgtin-96":
    case "sgtin-64":
    case "sgln-96":
    case "grai-96":
      return data.serial ?? null;
    case "sscc-96":
      return data.serialReference ?? null;
    case "giai-96":
      return data.assetReference ?? null;
  }
}