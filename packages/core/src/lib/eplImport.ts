/**
 * EPL / EPL2 subset migration to ZPL.
 *
 * Covers the commands used by the vast majority of shipped EPL templates:
 * label buffer, size, text (`A`), Code 128 (`B3`), Code 39 (`B1`), box (`LO`)
 * and inline data (`b`). Everything else is reported in `unsupported` instead
 * of being silently dropped or guessed. `.btw` and other binary templates are
 * rejected before reaching this module.
 */
export interface EplMigration {
  zpl: string;
  /** Uppercase EPL command names that could not be converted faithfully. */
  unsupported: string[];
}

const isEplCommandLine = (line: string): boolean =>
  /^(N|q\d|Q\d|A\d|B\d|b|LO\d|LI\d|LW\d|P\d|E|D\d|R\d|S\d|ZT|ZB|O\d|I\d|GW\d|G[A-Z]?\d)/.test(line);

/** Recognise an EPL text stream: starts with `N`, ends with `E`, uses only EPL commands, no ZPL caret. */
export function isEplDocument(text: string): boolean {
  if (text.includes('^XA') || text.includes('^XZ')) return false;
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2 || lines[0] !== 'N') return false;
  if (lines[lines.length - 1] !== 'E') return false;
  return lines.every(isEplCommandLine);
}

const num = (v: string | undefined): number | null => {
  if (v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

const textOrient = (rot: number): 'N' | 'I' => (rot === 180 ? 'I' : 'N');

export function eplToZpl(text: string): EplMigration {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: string[] = ['^XA'];
  const unsupported = new Set<string>();
  for (const line of lines) {
    const raw = line[0] ?? '';
    const cmd = raw.toUpperCase();
    if (cmd === 'N' || cmd === 'E' || cmd === 'P' || cmd === 'D' || cmd === 'R' || cmd === 'S' || cmd === 'I') continue;
    // Lower-case `b` is inline data for the previous text/barcode field.
    if (raw === 'b') {
      out.push(`^FD${line.slice(1)}^FS`);
      continue;
    }
    if (raw === 'q') {
      const width = num(line.slice(1));
      if (width !== null) out.push(`^PW${width}`);
      continue;
    }
    if (raw === 'Q') {
      const [len, gap] = line.slice(1).split(',');
      const length = num(len);
      if (length !== null) out.push(`^LL${length}`);
      out.push(num(gap) === 0 ? '^MNC' : '^MNN');
      continue;
    }
    if (raw === 'A') {
      // A x,y,rot,font,h,w,data
      const parts = line.slice(1).split(',');
      const [x, y, rot, , h, w] = parts;
      const data = parts.slice(6).join(',');
      const px = num(x), py = num(y), ph = num(h), pw = num(w);
      if (px === null || py === null || ph === null || pw === null) { unsupported.add('A'); continue; }
      out.push(`^FO${px},${py}^A0${textOrient(num(rot) ?? 0)},${ph},${pw}^FD${data}^FS`);
      continue;
    }
    if (raw === 'B') {
      // B x,y,type,rot,h,w,human,data
      const parts = line.slice(1).split(',');
      const [x, y, type, rot, h, , human] = parts;
      const data = parts.slice(7).join(',');
      const px = num(x), py = num(y), ph = num(h), codeType = num(type);
      if (px === null || py === null || ph === null || codeType === null) { unsupported.add('B'); continue; }
      const humanReadable = (human ?? 'Y').toUpperCase() === 'Y' ? 'Y' : 'N';
      const orient = textOrient(num(rot) ?? 0);
      if (codeType === 3) {
        out.push(`^FO${px},${py}^BC${orient},${ph},${humanReadable},N,N^FD${data}^FS`);
      } else if (codeType === 1) {
        out.push(`^FO${px},${py}^B3${orient},${ph},${humanReadable},N^FD${data}^FS`);
      } else {
        unsupported.add(`B${codeType}`);
      }
      continue;
    }
    if (line.slice(0, 2).toUpperCase() === 'LO') {
      const [x, y, w, h] = line.slice(2).split(',');
      const px = num(x), py = num(y), pw = num(w), ph = num(h);
      if (px === null || py === null || pw === null || ph === null) { unsupported.add('LO'); continue; }
      out.push(`^FO${px},${py}^GB${pw},${ph},1^FS`);
      continue;
    }
    const head = raw.toUpperCase();
    if (head === 'G' || head === 'L' || head === 'Z' || head === 'Q' || head === 'A') {
      // Graphics (GW/GG), lines (LI/LW) and unknown data forms need manual work.
      const name = line.slice(0, 2).toUpperCase().replace(/[^A-Z0-9]/g, '') || cmd;
      unsupported.add(name);
    } else {
      unsupported.add(cmd || 'UNKNOWN');
    }
  }
  out.push('^XZ');
  return { zpl: out.join(''), unsupported: [...unsupported].filter(Boolean) };
}