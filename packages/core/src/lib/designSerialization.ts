/**
 * Advanced serialization for design files.
 *
 * Beyond the plain `serializeDesign` JSON this adds:
 *  - selective export (drop variables / forms / mappings / data-source pointer),
 *  - compact vs pretty JSON,
 *  - an optional self-describing envelope carrying an FNV-1a integrity checksum.
 *
 * Pure (no DOM, no node crypto) so it runs in the browser and in the CLI.
 * `parseDesignAuto` reads both the envelope and the legacy plain JSON.
 */
import {
  parseDesignFile,
  serializeDesign,
  type DesignFile,
  type DesignFileResult,
} from './designFile';
import type { DesignFilePage } from './designFile';

export interface SerializeOptions {
  /** Compact single-line JSON instead of indented. */
  compact?: boolean;
  /** Wrap in the checksum envelope. */
  envelope?: boolean;
  includeVariables?: boolean;
  includeForms?: boolean;
  includeMappings?: boolean;
  includeDataSource?: boolean;
}

export const ENVELOPE_KIND = 'LWLabel.design';
export const ENVELOPE_VERSION = 1;

export type AdvancedParseResult = DesignFileResult | { ok: false; error: 'checksum_mismatch' };

/** FNV-1a 32-bit over the UTF-8 code units of the string. Deterministic and
 *  dependency-free; returns 8 uppercase hex chars. */
export function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    // 32-bit FNV prime multiply, kept in unsigned range.
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).toUpperCase().padStart(8, '0');
}

function filterDesign(design: DesignFile, options: SerializeOptions): DesignFile {
  const keepVariables = options.includeVariables ?? true;
  const keepForms = options.includeForms ?? true;
  const keepMappings = options.includeMappings ?? true;
  const keepSource = options.includeDataSource ?? true;
  return {
    label: design.label,
    pages: design.pages as DesignFilePage[],
    variables: keepVariables ? design.variables : [],
    columnMapping: keepMappings ? design.columnMapping : null,
    dataSource: keepSource ? design.dataSource : null,
    printForm: keepForms ? design.printForm : null,
  };
}

/** Serializes with the given options. The envelope (when requested) wraps the
 *  exact inner JSON string so the checksum is computed over what is parsed. */
export function serializeDesignAdvanced(design: DesignFile, options: SerializeOptions = {}): string {
  const filtered = filterDesign(design, options);
  const inner = serializeDesign(
    filtered.label,
    filtered.pages,
    filtered.variables,
    filtered.columnMapping,
    filtered.dataSource,
    filtered.printForm,
  );
  // serializeDesign always pretty-prints; re-stringify to honor compact.
  const payload = options.compact ? JSON.stringify(JSON.parse(inner)) : inner;
  if (!options.envelope) return payload;
  const envelope = {
    kind: ENVELOPE_KIND,
    envelope: ENVELOPE_VERSION,
    checksum: fnv1aHex(payload),
    payload,
  };
  return JSON.stringify(envelope, null, options.compact ? 0 : 2);
}

/** Parses either the checksum envelope or a legacy plain-JSON design. A broken
 *  envelope checksum is reported distinctly rather than silently accepted. */
export function parseDesignAuto(text: string): AdvancedParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return parseDesignFile(text);
  }
  if (
    json &&
    typeof json === 'object' &&
    (json as { kind?: unknown }).kind === ENVELOPE_KIND &&
    typeof (json as { payload?: unknown }).payload === 'string'
  ) {
    const env = json as { checksum?: unknown; payload: string };
    if (typeof env.checksum !== 'string' || fnv1aHex(env.payload) !== env.checksum.toUpperCase()) {
      return { ok: false, error: 'checksum_mismatch' };
    }
    return parseDesignFile(env.payload);
  }
  return parseDesignFile(text);
}
