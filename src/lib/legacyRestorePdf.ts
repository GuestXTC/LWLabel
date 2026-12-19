import { unzlibSync } from "fflate";

export interface PdfTextItem {
  text: string;
  xMm: number;
  yMm: number;
  fontSizeMm: number;
}

export interface PdfLayout {
  widthMm: number;
  heightMm: number;
  items: PdfTextItem[];
  /** True when at least one text object was extracted from the PDF content streams. */
  hasText: boolean;
}

const PT_TO_MM = 25.4 / 72;

function bytesToBinary(bytes: Uint8Array): string {
  let out = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return out;
}

function decodePdfLiteral(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const next = raw[++i];
    if (next === undefined) break;
    switch (next) {
      case "n": out += "\n"; break;
      case "r": out += "\r"; break;
      case "t": out += "\t"; break;
      case "b": out += "\b"; break;
      case "f": out += "\f"; break;
      case "(": case ")": case "\\": out += next; break;
      case "\r": if (raw[i + 1] === "\n") i++; break;
      case "\n": break;
      default:
        if (/[0-7]/.test(next)) {
          let oct = next;
          while (oct.length < 3 && /[0-7]/.test(raw[i + 1] ?? "")) oct += raw[++i];
          out += String.fromCharCode(parseInt(oct, 8));
        } else {
          out += next;
        }
    }
  }
  return out;
}

function decodeHexString(raw: string): string {
  const hex = raw.replace(/\s+/g, "");
  try {
    if (/^feff/i.test(hex)) {
      let out = "";
      for (let i = 4; i + 3 < hex.length; i += 4) {
        out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
      }
      return out;
    }
    const bytes = new Uint8Array(Math.floor(hex.length / 2));
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return new TextDecoder().decode(bytes);
  } catch {
    return "";
  }
}

function decodeTextObject(tok: string): string {
  if (tok.startsWith("(") && tok.endsWith(")")) return decodePdfLiteral(tok.slice(1, -1));
  if (tok.startsWith("<") && tok.endsWith(">")) return decodeHexString(tok.slice(1, -1));
  return "";
}

interface RawRun {
  text: string;
  x: number;
  y: number;
  size: number;
}

/** Pull positioned text runs out of one decompressed content stream. */
export function extractTextRunsFromContent(content: string): RawRun[] {
  const runs: RawRun[] = [];
  const tokenRe = /\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>|\[(?:[^[\]]|\\.)*\]|[-+]?\d*\.?\d+|\/[^\s/<>[\]()]+|[A-Za-z*'"]+/g;
  let inText = false;
  let x = 0;
  let y = 0;
  let fontSize = 12;
  let stack: { nums: number[]; strings: string[]; arrays: string[] } = { nums: [], strings: [], arrays: [] };
  for (const m of content.matchAll(tokenRe)) {
    const tok = m[0];
    if (tok === "BT") {
      inText = true;
      x = 0;
      y = 0;
      stack = { nums: [], strings: [], arrays: [] };
      continue;
    }
    if (tok === "ET") {
      inText = false;
      stack = { nums: [], strings: [], arrays: [] };
      continue;
    }
    if (!inText) continue;
    if (tok.startsWith("(") || (tok.startsWith("<") && !tok.startsWith("<<"))) {
      stack.strings.push(decodeTextObject(tok));
      continue;
    }
    if (tok.startsWith("[")) {
      stack.arrays.push(tok);
      continue;
    }
    if (/^[-+]?\d*\.?\d+$/.test(tok)) {
      stack.nums.push(Number(tok));
      continue;
    }
    if (tok.startsWith("/")) continue;
    const op = tok;
    const nums = stack.nums;
    if (op === "Tm" && nums.length >= 6) {
      x = nums[nums.length - 2] ?? x;
      y = nums[nums.length - 1] ?? y;
    } else if ((op === "Td" || op === "TD") && nums.length >= 2) {
      x += nums[nums.length - 2] ?? 0;
      y += nums[nums.length - 1] ?? 0;
    } else if (op === "T*") {
      y -= fontSize * 1.2;
    } else if (op === "Tf" && nums.length >= 1) {
      fontSize = Math.abs(nums[nums.length - 1] ?? fontSize) || fontSize;
    } else if (op === "Tj" || op === "'" || op === "\"") {
      if (op !== "Tj") y -= fontSize * 1.2;
      const text = stack.strings[stack.strings.length - 1] ?? "";
      if (text.trim() !== "") runs.push({ text: text.trim(), x, y, size: fontSize });
    } else if (op === "TJ") {
      const arr = stack.arrays[stack.arrays.length - 1] ?? "";
      const parts: string[] = [];
      for (const piece of arr.matchAll(/\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]+>/g)) {
        const decoded = decodeTextObject(piece[0]);
        if (decoded) parts.push(decoded);
      }
      const text = parts.join("").trim();
      if (text !== "") runs.push({ text, x, y, size: fontSize });
    }
    stack = { nums: [], strings: [], arrays: [] };
  }
  return runs;
}

function decodeStream(bytes: Uint8Array, dict: string): string | null {
  if (/\/Subtype\s*\/Image|\/Image\b/.test(dict)) return null;
  let data = bytes;
  if (/\/FlateDecode/.test(dict)) {
    try {
      data = unzlibSync(bytes);
    } catch {
      return null;
    }
  }
  return bytesToBinary(data);
}

function extractContentStreams(pdf: string): string[] {
  const streams: string[] = [];
  let cursor = 0;
  while (cursor < pdf.length) {
    const s = pdf.indexOf("stream", cursor);
    if (s < 0) break;
    if (pdf.slice(s - 3, s) === "end") {
      cursor = s + 6;
      continue;
    }
    const dictStart = pdf.lastIndexOf("<<", s);
    const dict = dictStart >= 0 ? pdf.slice(dictStart, s) : "";
    let start = s + "stream".length;
    if (pdf[start] === "\r" && pdf[start + 1] === "\n") start += 2;
    else if (pdf[start] === "\n" || pdf[start] === "\r") start += 1;
    const end = pdf.indexOf("endstream", start);
    if (end < 0) break;
    let rawEnd = end;
    if (pdf[rawEnd - 1] === "\n") rawEnd--;
    if (pdf[rawEnd - 1] === "\r") rawEnd--;
    const bytes = new Uint8Array(rawEnd - start);
    for (let i = 0; i < bytes.length; i++) bytes[i] = pdf.charCodeAt(start + i) & 0xff;
    const text = decodeStream(bytes, dict);
    if (text && /\bBT\b/.test(text)) streams.push(text);
    cursor = end + "endstream".length;
  }
  return streams;
}

function mediaBox(pdf: string): { w: number; h: number; x: number; y: number } {
  const m = /\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/.exec(pdf)
    ?? /\/CropBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/.exec(pdf);
  if (!m) return { x: 0, y: 0, w: 72 * 4, h: 72 * 2 };
  const x = Number(m[1]);
  const y = Number(m[2]);
  const w = Math.abs(Number(m[3]) - x) || 72 * 4;
  const h = Math.abs(Number(m[4]) - y) || 72 * 2;
  return { x, y, w, h };
}

/** Extract a rough layout (label size in mm plus positioned text runs) from a PDF with a text layer. */
export function extractPdfLayout(bytes: Uint8Array): PdfLayout {
  const pdf = bytesToBinary(bytes);
  const box = mediaBox(pdf);
  const widthMm = Math.min(300, Math.max(10, Math.round(box.w * PT_TO_MM * 10) / 10));
  const heightMm = Math.min(300, Math.max(10, Math.round(box.h * PT_TO_MM * 10) / 10));
  const raw: RawRun[] = [];
  for (const stream of extractContentStreams(pdf)) raw.push(...extractTextRunsFromContent(stream));

  // Group runs sharing a baseline into one line so split Tj chunks read as one field.
  const sorted = [...raw].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: { text: string; x: number; y: number; size: number }[] = [];
  for (const run of sorted) {
    const prev = lines[lines.length - 1];
    if (prev && Math.abs(prev.y - run.y) <= Math.max(1.5, prev.size * 0.35)) {
      // Insert a space when the glyph runs were visibly separated.
      const gap = run.x - (prev.x + prev.text.length * prev.size * 0.45);
      prev.text += (gap > prev.size * 0.3 ? " " : "") + run.text;
      prev.size = Math.max(prev.size, run.size);
    } else {
      lines.push({ ...run });
    }
  }

  const items: PdfTextItem[] = lines.map((line) => {
    const xPt = line.x - box.x;
    const yPt = line.y - box.y;
    const xMm = Math.max(0, Math.min(widthMm, Math.round(xPt * PT_TO_MM * 10) / 10));
    const yMm = Math.max(0, Math.min(heightMm, Math.round((box.h - yPt - line.size) * PT_TO_MM * 10) / 10));
    const fontSizeMm = Math.max(1.2, Math.round(line.size * PT_TO_MM * 10) / 10);
    return { text: line.text, xMm, yMm, fontSizeMm };
  });
  return { widthMm, heightMm, items, hasText: items.length > 0 };
}

export { decodePdfLiteral, decodeHexString };