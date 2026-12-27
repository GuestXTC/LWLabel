/**
 * Minimal RTF → rich-text run importer.
 *
 * Covers what a label pasted from Word / WPS / a customer's spec sheet needs:
 * bold, italic, underline, font size (\fsN half-points), foreground colour
 * (\cfN via the document colour table), super/subscript, Unicode escapes
 * (\uN), ANSI hex escapes (\'hh, Windows-1252), paragraphs (\par, \line) and
 * tabs. Font names in the font table are ignored (ZPL rich-text runs select
 * printer fonts by id), so `\fN` switches are dropped without warnings.
 */
import type { RichRun } from "./richTextLayout";

export interface RtfImportOptions {
  /** Dots per typographic point. 203 dpi ≈ 8 dots/mm → 2.835 dots/pt. */
  dotsPerPoint?: number;
  idPrefix?: string;
}

export interface RtfImportResult {
  runs: RichRun[];
  /** Plain text of the document (runs joined). */
  text: string;
  /** Body font height in dots derived from the dominant \fsN. */
  baseFontHeight: number;
  warnings: string[];
}

interface CharState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  sizeHalfPt: number;
  color?: string;
  script?: "super" | "sub";
}

/** Control words that open an ignorable destination group. */
const DESTINATIONS = new Set([
  "fonttbl",
  "colortbl",
  "stylesheet",
  "info",
  "pict",
  "object",
  "header",
  "footer",
  "headerl",
  "headerr",
  "headerf",
  "footerl",
  "footerr",
  "footerf",
  "listtable",
  "listoverridetable",
  "revtbl",
  "rsidtbl",
  "generator",
  "themedata",
  "colorschememapping",
  "latentstyles",
  "datastore",
  "xmlnstbl",
  "filetbl",
  "pgdsctbl",
  "fldinst",
  "listtext",
  "pntext",
]);

const SYMBOL_CONTROLS: Record<string, string> = {
  emdash: "\u2014",
  endash: "\u2013",
  lquote: "\u2018",
  rquote: "\u2019",
  ldblquote: "\u201C",
  rdblquote: "\u201D",
  bullet: "\u2022",
};

function decodeCp1252(code: number): string {
  if (code < 0x80 || code >= 0xa0) return String.fromCharCode(code);
  try {
    return new TextDecoder("windows-1252").decode(new Uint8Array([code]));
  } catch {
    return String.fromCharCode(code);
  }
}

/** Colour table entries, index-aligned with \cfN (slot 0 = auto). */
export function parseRtfColorTable(rtf: string): string[] {
  const m = /\{\\colortbl\b([^}]*)\}/.exec(rtf);
  if (!m) return [];
  const out: string[] = [];
  const entries = (m[1] ?? "").split(";");
  entries.forEach((entry, idx) => {
    const r = /\\red(\d+)/.exec(entry);
    const g = /\\green(\d+)/.exec(entry);
    const b = /\\blue(\d+)/.exec(entry);
    if (r && g && b) {
      out[idx] = "#" + [r[1], g[1], b[1]].map((v) => Number(v).toString(16).padStart(2, "0")).join("");
    } else {
      out[idx] = "";
    }
  });
  return out;
}

/** Parse RTF source into rich runs. Never throws on malformed input; odd
 *  constructs are skipped and reported through `warnings`. */
export function parseRtf(rtf: string, options: RtfImportOptions = {}): RtfImportResult {
  const dotsPerPoint = options.dotsPerPoint ?? 2.835;
  const prefix = options.idPrefix ?? "rtf";
  const warnings: string[] = [];
  if (!/^\s*\{\\rtf/.test(rtf)) warnings.push("missing-rtf-header");
  const colors = parseRtfColorTable(rtf);
  const base: CharState = { bold: false, italic: false, underline: false, sizeHalfPt: 24 };
  let state: CharState = { ...base };
  const stack: CharState[] = [];
  let depth = 0;
  let skip = false;
  let skipDepth = 0;
  let ucSkip = 1;
  let pendingSkip = 0;

  const raw: { text: string; state: CharState }[] = [];
  let buf = "";
  let bufState: CharState = { ...state };
  const flush = () => {
    if (buf.length > 0) raw.push({ text: buf, state: bufState });
    buf = "";
  };
  const append = (s: string) => {
    if (JSON.stringify(state) !== JSON.stringify(bufState)) {
      flush();
      bufState = { ...state };
    }
    buf += s;
  };

  const n = rtf.length;
  let i = 0;
  while (i < n) {
    const ch = rtf[i];
    if (ch === "{") {
      stack.push({ ...state });
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === "}") {
      if (skip && depth <= skipDepth) skip = false;
      state = stack.pop() ?? { ...base };
      depth = Math.max(0, depth - 1);
      i += 1;
      continue;
    }
    if (ch === "\\") {
      const next = rtf[i + 1];
      if (next === undefined) break;
      if (next === "'") {
        const hex = rtf.slice(i + 2, i + 4);
        i += 4;
        if (!skip) {
          const code = parseInt(hex, 16);
          if (Number.isFinite(code)) append(decodeCp1252(code));
        }
        continue;
      }
      if (next === "\\" || next === "{" || next === "}") {
        if (!skip) append(next);
        i += 2;
        continue;
      }
      if (next === "*") {
        skip = true;
        skipDepth = depth;
        i += 2;
        continue;
      }
      if (next === "~") {
        if (!skip) append("\u00A0");
        i += 2;
        continue;
      }
      if (next === "-" || next === "_") {
        if (!skip) append(next === "-" ? "\u00AD" : "\u2011");
        i += 2;
        continue;
      }
      if (/[a-zA-Z]/.test(next)) {
        let j = i + 1;
        while (j < n && /[a-zA-Z]/.test(rtf[j] ?? "")) j += 1;
        const word = rtf.slice(i + 1, j);
        let neg = false;
        let hasParam = false;
        let param = 0;
        if (rtf[j] === "-") {
          neg = true;
          j += 1;
        }
        while (j < n) {
          const c = rtf[j] ?? "";
          if (c < "0" || c > "9") break;
          hasParam = true;
          param = param * 10 + (c.charCodeAt(0) - 48);
          j += 1;
        }
        if (neg) param = -param;
        if (rtf[j] === " ") j += 1; // single delimiter space
        i = j;
        if (DESTINATIONS.has(word)) {
          skip = true;
          skipDepth = depth;
          continue;
        }
        if (skip) continue;
        switch (word) {
          case "b":
            state.bold = hasParam ? param !== 0 : true;
            break;
          case "i":
            state.italic = hasParam ? param !== 0 : true;
            break;
          case "ul":
            state.underline = hasParam ? param !== 0 : true;
            break;
          case "ulnone":
            state.underline = false;
            break;
          case "fs":
            if (hasParam && param > 0) state.sizeHalfPt = param;
            break;
          case "cf":
            state.color = colors[param] || undefined;
            break;
          case "plain":
            state = { ...base };
            break;
          case "par":
          case "line":
            append("\n");
            break;
          case "tab":
            append("\t");
            break;
          case "super":
            state.script = "super";
            break;
          case "sub":
            state.script = "sub";
            break;
          case "nosupersub":
            state.script = undefined;
            break;
          case "uc":
            ucSkip = Math.max(1, param);
            break;
          case "u": {
            if (hasParam) {
              const cp = param < 0 ? param + 65536 : param;
              append(String.fromCharCode(cp & 0xffff));
              pendingSkip = ucSkip;
            }
            break;
          }
          default: {
            const sym = SYMBOL_CONTROLS[word];
            if (sym) append(sym);
            break;
          }
        }
        continue;
      }
      // Unknown symbol escape (\: \| \! ...): consume both characters.
      i += 2;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      i += 1;
      continue;
    }
    if (!skip) {
      if (pendingSkip > 0) {
        pendingSkip -= 1;
      } else {
        append(ch ?? "");
      }
    }
    i += 1;
  }
  flush();

  // Dominant size → base font height; runs keep an override only when they
  // differ from it (so the property panel stays uncluttered).
  const freq = new Map<number, number>();
  for (const r of raw) {
    const dots = Math.max(1, Math.round((r.state.sizeHalfPt / 2) * dotsPerPoint));
    freq.set(dots, (freq.get(dots) ?? 0) + 1);
  }
  let baseFontHeight = 24;
  let bestCount = -1;
  for (const [size, count] of freq) {
    if (count > bestCount || (count === bestCount && size > baseFontHeight)) {
      bestCount = count;
      baseFontHeight = size;
    }
  }

  const runs: RichRun[] = raw.map((r, idx) => {
    const dots = Math.max(1, Math.round((r.state.sizeHalfPt / 2) * dotsPerPoint));
    const run: RichRun = { id: `${prefix}_${idx}`, text: r.text };
    if (r.state.bold) run.bold = true;
    if (r.state.italic) run.italic = true;
    if (r.state.underline) run.underline = true;
    if (dots !== baseFontHeight) run.fontHeight = dots;
    if (r.state.color) run.color = r.state.color;
    if (r.state.script) run.script = r.state.script;
    return run;
  });

  return {
    runs,
    text: runs.map((r) => r.text).join(""),
    baseFontHeight,
    warnings,
  };
}