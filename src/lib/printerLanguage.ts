/**
 * Heuristic ZPL / TSPL language probe for a network printer.
 *
 * ZPL and TSPL speak different identification commands (`~HI` and `~!T`).
 * The probe asks ZPL first, then TSPL, and classifies the reply by known
 * framing / model families. A printer that answers neither stays `unknown`
 * instead of being guessed; the evidence strings are returned for display.
 */
import { queryPrinter } from './printerQuery';
import type { QueryTarget } from './printTarget';

export type PrinterLanguage = 'zpl' | 'tspl' | 'unknown';

export interface LanguageProbeResult {
  language: PrinterLanguage;
  /** Reply captured from `~HI` (ZPL identity), when anything came back. */
  zplReply?: string;
  /** Reply captured from `~!T` (TSPL type), when anything came back. */
  tsplReply?: string;
}

const ZPL_HINT = /ZPL|ZEBRA|ZDESIGNER|\bZTC\b|\bZD\d|\bZT\d|\bGK420|\bGX430|\bGT800|\bS4M|\bZM\d|\b105SL|\bQLn?\d|\bZQ\d|\bGX\d|\bZX\d/i;
const TSPL_HINT = /TSPL|\bTSC\b|\bTTP|TE2\d\d|TE3\d\d|\bTDP|\bTEW|GODEX|EZPL|GPRINTER|\bGP-?\d|XPRINTER|\bXP-|\bHPRT|IDPRT|ARGOX|PPL[ABEZ]|\bBROTHER\b|QL-?8|\bRONGTA|\bJIABO|\bSPRT/i;

/** Replace control bytes with spaces so raw device replies render on one line. */
export function cleanPrinterReply(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    const ch = raw[i] ?? '';
    out += code < 32 || code === 127 ? ' ' : ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

function hasZplFrame(raw: string): boolean {
  return raw.includes('\u0002') || raw.includes('\u0003');
}

/** Classify a raw command reply (control characters allowed). */
export function classifyPrinterReply(raw: string): PrinterLanguage {
  if (!raw.trim()) return 'unknown';
  const text = cleanPrinterReply(raw);
  if (hasZplFrame(raw)) return 'zpl';
  if (ZPL_HINT.test(text)) return 'zpl';
  if (TSPL_HINT.test(text)) return 'tspl';
  return 'unknown';
}

/** True when the probe response should be shown as a result at all. */
export function probeAnswered(result: LanguageProbeResult): boolean {
  return result.zplReply !== undefined || result.tsplReply !== undefined;
}

/**
 * Sends `~HI` (ZPL) then, unless that already identified ZPL, `~!T` (TSPL).
 * Transport failures are absorbed: an unreachable printer simply yields
 * `unknown` with no evidence rather than throwing into the diagnostics UI.
 */
export async function probePrinterLanguage(target: QueryTarget): Promise<LanguageProbeResult> {
  const out: LanguageProbeResult = { language: 'unknown' };
  try {
    const hi = await queryPrinter(target, '~HI');
    if (hi.kind === 'ok' && hi.value.trim()) {
      out.zplReply = hi.value;
      const lang = classifyPrinterReply(hi.value);
      if (lang === 'zpl') return { ...out, language: 'zpl' };
    }
  } catch {
    /* fall through to TSPL */
  }
  try {
    const t = await queryPrinter(target, '~!T\r\n');
    if (t.kind === 'ok' && t.value.trim()) {
      out.tsplReply = t.value;
      const lang = classifyPrinterReply(t.value);
      if (lang !== 'unknown') return { ...out, language: lang };
    }
  } catch {
    /* unknown */
  }
  if (out.zplReply) {
    const lang = classifyPrinterReply(out.zplReply);
    if (lang !== 'unknown') return { ...out, language: lang };
  }
  return out;
}