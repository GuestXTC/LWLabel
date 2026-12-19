/** RFC 4180-style CSV reader used by the CLI and hot folders. It keeps the
 *  server package free of browser-oriented dependencies: quoted commas,
 *  doubled quotes, embedded newlines and CRLF all decode here. */
export interface ParsedCsv {
  headers: string[];
  rows: string[][];
}

export type CsvResult = { ok: true; value: ParsedCsv } | { ok: false; error: string };

function detectDelimiter(text: string): string {
  const candidates = [",", ";", "\t", "|"];
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  let best = ",";
  let bestCount = 0;
  for (const candidate of candidates) {
    let count = 0;
    let quoted = false;
    for (const ch of firstLine) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && ch === candidate) count++;
    }
    if (count > bestCount) {
      best = candidate;
      bestCount = count;
    }
  }
  return best;
}

export function parseCsvText(raw: string): CsvResult {
  const text = raw.replace(/^\uFEFF/, "");
  if (!text.trim()) return { ok: false, error: "CSV is empty" };
  const delimiter = detectDelimiter(text);
  const table: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let cellStarted = false;

  const endCell = () => {
    row.push(cell);
    cell = "";
    cellStarted = false;
  };
  const endRow = () => {
    endCell();
    if (row.some((value) => value.trim() !== "")) table.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i);
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && !cellStarted) {
      quoted = true;
      cellStarted = true;
    } else if (ch === delimiter) {
      endCell();
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      endRow();
    } else {
      cell += ch;
      cellStarted = true;
    }
  }
  if (quoted) return { ok: false, error: "CSV has an unterminated quoted field" };
  if (cell.length > 0 || row.length > 0) endRow();
  if (table.length === 0) return { ok: false, error: "CSV is empty" };
  const headers = (table[0] ?? []).map((value) => value.trim());
  if (headers.length === 0 || headers.every((value) => value === "")) return { ok: false, error: "CSV has no header row" };
  const width = headers.length;
  const rows = table.slice(1).map((dataRow) => {
    if (dataRow.length === width) return dataRow;
    if (dataRow.length < width) return [...dataRow, ...Array<string>(width - dataRow.length).fill("")];
    return dataRow.slice(0, width);
  });
  return { ok: true, value: { headers, rows } };
}