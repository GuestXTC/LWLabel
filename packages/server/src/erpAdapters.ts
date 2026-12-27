/**
 * ERP / MES inbound adapters (P4-3).
 *
 * Vendors do not share one payload shape, so each adapter first lifts the
 * vendor document into `{ header, items }` and then the common flattener emits
 * one print data record per line item with stable canonical keys. Field maps
 * are intentionally broad (English, Chinese UI labels and common technical
 * names) so exports from 金蝶/用友/SAP/Oracle/Dynamics work without a middleware
 * rewrite; unmatched extra fields are preserved with their original keys.
 */

export type ErpVendor = "kingdee" | "yonyou" | "sap" | "oracle" | "dynamics" | "generic";

export interface ErpPrintTask {
  vendor: ErpVendor;
  externalId: string;
  documentIndex: number;
  itemIndex: number;
  /** Canonical aliases + every original leaf field (stringified). */
  data: Record<string, string>;
}

export interface ErpParseResult {
  vendor: ErpVendor;
  documents: number;
  tasks: ErpPrintTask[];
  warnings: string[];
}

export interface ErpAdapterInfo {
  vendor: ErpVendor;
  label: string;
  contentTypes: string[];
  sample: string;
}

export const ERP_ADAPTERS: readonly ErpAdapterInfo[] = [
  {
    vendor: "kingdee",
    label: "金蝶云星空 / K/3 Cloud（JSON 或 XML）",
    contentTypes: ["application/json", "application/xml", "text/xml"],
    sample: '{"Result":{"ResponseStatus":{"IsSuccess":true},"NeedReturnData":[{"FBillNo":"SO-001","FCustId":{"FName":"客户A"},"FEntity":[{"FMaterialId":{"FNumber":"M-100","FName":"外壳"},"FQty":120,"FLot":{"FNumber":"L01"}}]}]}}',
  },
  {
    vendor: "yonyou",
    label: "用友 U8 / NC / YonBIP（XML 或 JSON）",
    contentTypes: ["application/xml", "text/xml", "application/json"],
    sample: '<ufinterface><bill id="SO-001"><entry><cinvcode>M-100</cinvcode><cinvname>外壳</cinvname><iquantity>120</iquantity><cbatch>L01</cbatch></entry></bill></ufinterface>',
  },
  {
    vendor: "sap",
    label: "SAP IDoc / OData（XML 或 JSON）",
    contentTypes: ["application/xml", "text/xml", "application/json"],
    sample: '<IDOC><EDI_DC40><DOCNUM>0001</DOCNUM></EDI_DC40><E1EDP01><VBELN>SO-001</VBELN><POSNR>10</POSNR><MATNR>M-100</MATNR><ARKTX>外壳</ARKTX><LFIMG>120</LFIMG><CHARG>L01</CHARG></E1EDP01></IDOC>',
  },
  {
    vendor: "oracle",
    label: "Oracle EBS / Fusion（JSON 或 XML）",
    contentTypes: ["application/json", "application/xml", "text/xml"],
    sample: '{"items":[{"ORDER_NUMBER":"SO-001","ITEM_CODE":"M-100","ITEM_DESCRIPTION":"外壳","QUANTITY":120,"LOT_NUMBER":"L01"}]}',
  },
  {
    vendor: "dynamics",
    label: "Microsoft Dynamics 365（OData JSON）",
    contentTypes: ["application/json"],
    sample: '{"value":[{"SalesOrderNumber":"SO-001","ItemNumber":"M-100","ProductName":"外壳","Quantity":120,"BatchId":"L01"}]}',
  },
  {
    vendor: "generic",
    label: "通用 JSON / XML / CSV（webhook、中间件、MES 文件）",
    contentTypes: ["application/json", "application/xml", "text/xml", "text/csv"],
    sample: '{"billNo":"SO-001","items":[{"materialCode":"M-100","materialName":"外壳","quantity":120,"batchNo":"L01"}]}',
  },
];

type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

function decodeEntities(s: string): string {
  return s
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(Number.parseInt(n, 16)));
}

/** Small, dependency-free XML reader for ERP payloads (elements, repeated tags, attributes, text). */
export function parseSimpleXml(xml: string): unknown {
  const text = xml.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, c: string) => c.replaceAll("&", "&amp;").replaceAll("<", "&lt;"));
  let pos = 0;
  function skipWs() {
    while (pos < text.length && /\s/.test(text[pos] ?? "")) pos++;
  }
  function parseElement(): [string, unknown] {
    skipWs();
    if (text[pos] !== "<") throw new Error("invalid XML: expected '<'");
    pos++;
    let name = "";
    while (pos < text.length && !/[\s/>]/.test(text[pos] ?? "")) name += text[pos++];
    if (!name) throw new Error("invalid XML: empty tag name");
    const attrs: Json = {};
    while (pos < text.length) {
      skipWs();
      if (text[pos] === "/" && text[pos + 1] === ">") {
        pos += 2;
        return [name, Object.keys(attrs).length ? { "@attrs": attrs } : ""];
      }
      if (text[pos] === ">") {
        pos++;
        break;
      }
      let key = "";
      while (pos < text.length && !/[\s=/>]/.test(text[pos] ?? "")) key += text[pos++];
      skipWs();
      if (text[pos] !== "=") throw new Error(`invalid XML attribute ${key}`);
      pos++;
      skipWs();
      const quote = text[pos++];
      if (quote !== '"' && quote !== "'") throw new Error("invalid XML attribute quote");
      const end = text.indexOf(quote, pos);
      if (end === -1) throw new Error("unterminated XML attribute");
      attrs[key] = decodeEntities(text.slice(pos, end));
      pos = end + 1;
    }
    const value: Json = {};
    let textChunks: string[] = [];
    const flushText = () => {
      const joined = textChunks.join("").trim();
      textChunks = [];
      return joined ? decodeEntities(joined) : "";
    };
    while (pos < text.length) {
      if (text.startsWith("</", pos)) {
        pos += 2;
        let close = "";
        while (pos < text.length && text[pos] !== ">") close += text[pos++];
        pos++;
        if (close.trim() !== name) throw new Error(`invalid XML: <${name}> closed by </${close.trim()}>`);
        const own = flushText();
        const children = Object.keys(value);
        if (children.length === 0) return [name, own];
        if (own) value["#text"] = own;
        if (Object.keys(attrs).length) value["@attrs"] = attrs;
        return [name, value];
      }
      if (text[pos] === "<") {
        const [childName, childValue] = parseElement();
        const existing = value[childName];
        if (existing === undefined) value[childName] = childValue;
        else if (Array.isArray(existing)) existing.push(childValue);
        else value[childName] = [existing, childValue];
      } else {
        const next = text.indexOf("<", pos);
        const end = next === -1 ? text.length : next;
        textChunks.push(text.slice(pos, end));
        pos = end;
      }
    }
    throw new Error(`invalid XML: <${name}> is not closed`);
  }
  skipWs();
  if (pos >= text.length) throw new Error("empty XML payload");
  const [root, value] = parseElement();
  return { [root]: value };
}

function parseCsv(text: string): Json[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  if (rows.length < 2) return [];
  const headers = (rows[0] ?? []).map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? "").trim()])));
}

function unwrap(v: unknown): unknown {
  if (isObj(v) && Object.keys(v).length === 1) {
    const [key] = Object.keys(v);
    if (key && ["value", "Result", "data", "Data", "result"].includes(key)) return unwrap(v[key]);
  }
  return v;
}

function flattenLeaf(obj: unknown, prefix = "", out: Record<string, string> = {}): Record<string, string> {
  if (obj === null || obj === undefined) return out;
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => flattenLeaf(item, prefix ? `${prefix}.${i}` : String(i), out));
    return out;
  }
  if (isObj(obj)) {
    for (const [k, v] of Object.entries(obj)) {
      flattenLeaf(v, prefix ? `${prefix}.${k}` : k, out);
    }
    return out;
  }
  if (prefix) out[prefix] = String(obj);
  return out;
}

/** Find a value by exact then case-insensitive leaf key or dotted path. */
function pick(obj: unknown, paths: readonly string[]): string | undefined {
  if (!isObj(obj)) return undefined;
  const flat = flattenLeaf(obj);
  const lower = new Map(Object.entries(flat).map(([k, v]) => [k.toLowerCase(), v]));
  for (const path of paths) {
    const direct = flat[path] ?? lower.get(path.toLowerCase());
    if (direct !== undefined && direct !== "") return direct;
    // Allow a one-level nested object reference like FMaterialId.FNumber (case-insensitive path).
    const lowPath = path.toLowerCase();
    for (const [k, v] of lower) {
      if (k.endsWith(`.${lowPath}`) && v !== "") return v;
    }
  }
  return undefined;
}

const FIELD_ALIASES = {
  docNo: ["FBillNo", "billno", "billNo", "VBELN", "DOCNUM", "ORDER_NUMBER", "OrderNumber", "SalesOrderNumber", "docNo", "documentNo", "orderNo", "@attrs.id", "id", "单据编号", "单号"],
  date: ["FDate", "FDATE", "docDate", "DocDate", "erdat", "BUDAT", "ORDER_DATE", "OrderDate", "OrderDate", "date", "日期"],
  customer: ["FCustId.FName", "customer", "customerName", "CUSTOMER_NAME", "CardName", "CustomerName", "客户", "客户名称"],
  material: ["FMaterialId.FNumber", "FNumber", "cinvcode", "MATNR", "ITEM_CODE", "ItemNumber", "itemCode", "materialCode", "materialNo", "sku", "料号", "物料编码"],
  materialName: ["FMaterialId.FName", "cinvname", "ARKTX", "MAKTX", "ITEM_DESCRIPTION", "ProductName", "itemName", "materialName", "name", "品名", "物料名称"],
  quantity: ["FQty", "iquantity", "LFIMG", "MENGE", "QUANTITY", "Quantity", "quantity", "qty", "数量"],
  unit: ["FUnitId.FName", "unit", "Unit", "UOM", "MEINS", "unitOfMeasure", "单位"],
  batch: ["FLot.FNumber", "cbatch", "CHARG", "LOT_NUMBER", "BatchId", "batch", "batchNo", "lot", "批号"],
  serial: ["FSerialNo", "serial", "SerialNumber", "SERIAL_NUMBER", "serialNo", "序列号"],
} as const;

const ITEM_KEYS = ["FEntity", "FEntityDetail", "FPOOrderEntry", "FEntry", "entry", "entries", "E1EDP01", "items", "Items", "value", "ROW", "row", "rows", "data", "records", "list"];

function unwrapErp(obj: unknown, vendor: ErpVendor): unknown {
  let root = unwrap(obj);
  for (let i = 0; i < 3; i++) {
    if (isObj(root) && (root.ufinterface !== undefined || root.IDOC !== undefined || root.Envelope !== undefined || root.Document !== undefined)) {
      root = unwrap(root.ufinterface ?? root.IDOC ?? root.Envelope ?? root.Document);
      continue;
    }
    break;
  }
  void vendor;
  return root;
}

function findDeepArray(value: unknown, depth: number): unknown[] {
  if (depth <= 0) return [];
  if (Array.isArray(value)) return value;
  if (!isObj(value)) return [];
  for (const key of ITEM_KEYS) {
    const v = value[key];
    if (Array.isArray(v) && v.length > 0) return v;
  }
  for (const v of Object.values(value)) {
    if (isObj(v) || Array.isArray(v)) {
      const found = findDeepArray(v, depth - 1);
      if (found.length > 0) return found;
    }
  }
  return [];
}

function findItemArray(obj: unknown, vendor: ErpVendor): unknown[] {
  const root = unwrapErp(obj, vendor);
  if (Array.isArray(root)) return root;
  if (!isObj(root)) return [];
  const found = findDeepArray(root, 4);
  if (found.length > 0) return found;
  if (vendor === "sap" && root.E1EDP01 !== undefined) return Array.isArray(root.E1EDP01) ? root.E1EDP01 : [root.E1EDP01];
  return [];
}

function findHeader(obj: unknown, vendor: ErpVendor): Json {
  let root = unwrapErp(obj, vendor);
  if (Array.isArray(root)) root = root[0];
  if (vendor === "yonyou" && isObj(root) && root.bill !== undefined) root = Array.isArray(root.bill) ? root.bill[0] : root.bill;
  if (!isObj(root)) return {};
  if (vendor === "kingdee") {
    const result = isObj(root.Result) ? root.Result : root;
    const data = (result as Json).NeedReturnData ?? (result as Json).data ?? result;
    const first = Array.isArray(data) ? data[0] : data;
    if (isObj(first)) {
      return Object.fromEntries(Object.entries(first).filter(([key]) => !ITEM_KEYS.includes(key)));
    }
    return {};
  }
  // For SAP IDoc, header fields live in EDI_DC40 and item fields inside E1EDP01.
  if (vendor === "sap") {
    const dc = (root as Json).EDI_DC40;
    const documents = (root as Json).IDOC;
    const source = isObj(documents) ? documents : root;
    return { ...(isObj(dc) ? dc : {}), ...Object.fromEntries(Object.entries(source as Json).filter(([k]) => k !== "E1EDP01" && k !== "EDI_DC40")) };
  }
  return root;
}

function buildData(header: Json, item: unknown, externalId: string): Record<string, string> {
  const base = flattenLeaf(header);
  const itemFlat = flattenLeaf(item);
  // Document-level fields first, then item fields override with item-specific values.
  const combined: Record<string, string> = { ...base };
  for (const [k, v] of Object.entries(itemFlat)) {
    const leaf = k.includes(".") ? k.slice(k.lastIndexOf(".") + 1) : k;
    if (!(leaf in combined) || leaf in itemFlat) combined[leaf] = v;
    combined[k] = v;
  }
  const data: Record<string, string> = { ...combined };
  const canonical: [string, readonly string[]][] = [
    ["doc_no", FIELD_ALIASES.docNo],
    ["date", FIELD_ALIASES.date],
    ["customer", FIELD_ALIASES.customer],
    ["material_code", FIELD_ALIASES.material],
    ["material_name", FIELD_ALIASES.materialName],
    ["quantity", FIELD_ALIASES.quantity],
    ["unit", FIELD_ALIASES.unit],
    ["batch_no", FIELD_ALIASES.batch],
    ["serial_no", FIELD_ALIASES.serial],
  ];
  data.doc_no = pick(header, FIELD_ALIASES.docNo) ?? pick(item, FIELD_ALIASES.docNo) ?? externalId;
  for (const [canonicalKey, aliases] of canonical) {
    const value = pick(item, aliases) ?? pick(header, aliases);
    if (value !== undefined) data[canonicalKey] = value;
  }
  // Short aliases used by common label templates.
  if (data.material_code !== undefined) data.material = data.material_code;
  if (data.material_name !== undefined) data.materialName = data.material_name;
  if (data.quantity !== undefined) data.qty = data.quantity;
  if (data.batch_no !== undefined) data.batch = data.batch_no;
  return data;
}

export function parseErpPayload(vendor: ErpVendor, raw: string, contentType?: string): ErpParseResult {
  const warnings: string[] = [];
  const trimmed = raw.trim();
  if (!trimmed) throw new Error("ERP payload is empty");
  let parsed: unknown;
  const looksXml = trimmed.startsWith("<") || /xml/i.test(contentType ?? "");
  const looksCsv = !looksXml && !/^\s*[[{]/.test(trimmed) && /csv/i.test(contentType ?? "");
  try {
    if (looksXml) parsed = parseSimpleXml(trimmed);
    else if (looksCsv) parsed = parseCsv(trimmed);
    else parsed = JSON.parse(trimmed) as unknown;
  } catch (error) {
    throw new Error(`cannot parse ${vendor} payload: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  // Some XML converters wrap rows under ROWSET/ROW; unwrap common roots.
  const unwrapped = unwrap(parsed);
  const documents = Array.isArray(unwrapped) ? unwrapped : isObj(unwrapped) && Array.isArray(unwrapped.documents) ? (unwrapped.documents as unknown[]) : [unwrapped];
  const tasks: ErpPrintTask[] = [];
  let docIndex = 0;
  for (const doc of documents) {
    const header = findHeader(doc, vendor);
    const items = findItemArray(doc, vendor);
    const externalId = pick(header, FIELD_ALIASES.docNo) ?? pick(doc, FIELD_ALIASES.docNo) ?? `DOC-${docIndex + 1}`;
    const list = items.length > 0 ? items : vendor === "sap" ? [] : [doc];
    if (items.length === 0) warnings.push(vendor === "sap" ? `document ${externalId} has no E1EDP01 items` : `document ${externalId} has no item array; emitted a single task from its header`);
    list.forEach((item, i) => {
      const data = buildData(header, item, externalId);
      if (Object.keys(data).length === 0) return;
      tasks.push({ vendor, externalId, documentIndex: docIndex, itemIndex: i, data });
    });
    docIndex++;
  }
  if (tasks.length === 0) warnings.push("no printable records found in payload");
  return { vendor, documents: documents.length, tasks, warnings };
}

export function adapterInfo(vendor: ErpVendor): ErpAdapterInfo | undefined {
  return ERP_ADAPTERS.find((a) => a.vendor === vendor);
}