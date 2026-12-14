import { describe, expect, it } from 'vitest';
import type { LabelObject } from '../types/Group';
import type { DesignFile } from './designFile';
import {
  ENVELOPE_KIND,
  fnv1aHex,
  parseDesignAuto,
  serializeDesignAdvanced,
} from './designSerialization';
import type { Variable } from '../types/Variable';
import type { PrintFormDefinition } from '../types/PrintForm';

const obj: LabelObject = {
  id: 'obj-1',
  type: 'box',
  x: 10,
  y: 10,
  rotation: 0,
  props: { width: 50, height: 30, thickness: 2, filled: false, color: 'B', rounding: 0 },
};

const variable: Variable = { id: 'v1', name: 'sku', fnNumber: 1, defaultValue: 'abc' };
const form: PrintFormDefinition = {
  fields: [{ id: 'f1', variableId: 'v1', type: 'text', required: true, options: [] }],
};

const design: DesignFile = {
  label: { widthMm: 100, heightMm: 60, dpmm: 8 },
  pages: [{ objects: [obj] }],
  variables: [variable],
  columnMapping: null,
  dataSource: null,
  printForm: form,
};

describe('fnv1aHex', () => {
  it('is stable and 8 uppercase hex', () => {
    const h = fnv1aHex('hello');
    expect(h).toMatch(/^[0-9A-F]{8}$/);
    expect(fnv1aHex('hello')).toBe(h);
    expect(fnv1aHex('hellp')).not.toBe(h);
  });
});

describe('serializeDesignAdvanced', () => {
  it('round-trips a plain pretty design through parseDesignAuto', () => {
    const text = serializeDesignAdvanced(design);
    expect(text).toContain('\n');
    const parsed = parseDesignAuto(text);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.variables).toHaveLength(1);
  });

  it('emits compact JSON without newlines', () => {
    const text = serializeDesignAdvanced(design, { compact: true });
    expect(text).not.toContain('\n');
    expect(parseDesignAuto(text).ok).toBe(true);
  });

  it('wraps in an envelope with a matching checksum', () => {
    const text = serializeDesignAdvanced(design, { envelope: true });
    const env = JSON.parse(text) as { kind: string; checksum: string; payload: string };
    expect(env.kind).toBe(ENVELOPE_KIND);
    expect(env.checksum).toBe(fnv1aHex(env.payload));
    const parsed = parseDesignAuto(text);
    expect(parsed.ok).toBe(true);
  });

  it('drops variables and forms when excluded', () => {
    const text = serializeDesignAdvanced(design, {
      includeVariables: false,
      includeForms: false,
    });
    const parsed = parseDesignAuto(text);
    if (!parsed.ok) throw new Error('expected ok');
    expect(parsed.value.variables).toHaveLength(0);
    expect(parsed.value.printForm).toBeNull();
  });

  it('reports a tampered envelope checksum', () => {
    const text = serializeDesignAdvanced(design, { envelope: true });
    const env = JSON.parse(text) as { checksum: string; payload: string };
    env.checksum = '00000000';
    const parsed = parseDesignAuto(JSON.stringify(env));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toBe('checksum_mismatch');
  });

  it('falls back to plain JSON parsing for non-envelope text', () => {
    const text = serializeDesignAdvanced(design);
    expect(parseDesignAuto(text).ok).toBe(true);
  });
});
