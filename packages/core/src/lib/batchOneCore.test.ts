import { describe, expect, it } from 'vitest';
import { sha256Hex } from './sha256';
import { applyLineBreakChar, applyTextAnchor9Origin, resolveTextOverflow } from './textOverflow';
import { customCharsetSeedParts, formatCustomCharsetSerial, formatLetterCarrySerial } from './customBaseSerial';
import { buildSerialWritebackPayload, serialWritebackToCsv } from './serialWriteback';
import { formatSerial, planSerialSchedule } from './serialSchedule';

describe('batch 1 core helpers', () => {
  it('sha256Hex matches known NIST vectors', () => {
    expect(sha256Hex('')).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('#67 custom line break delimiter converts to LF', () => {
    expect(applyLineBreakChar('LOT|2026|A', '|')).toBe('LOT\n2026\nA');
    expect(applyLineBreakChar('ABC', undefined)).toBe('ABC');
  });

  it('#66 overflow ellipsis truncates to maxLines with ... and shrink lowers height', () => {
    const r = resolveTextOverflow({ content: 'alpha beta gamma delta epsilon zeta', blockWidth: 80, maxLines: 2, fontHeight: 20, fontWidth: 0, fontId: '0', strategy: 'ellipsis' });
    expect(r.content.split('\n').length).toBe(2);
    expect(r.content).toContain('...');
    const s = resolveTextOverflow({ content: 'a very long text string to shrink into a small block', blockWidth: 80, maxLines: 2, fontHeight: 24, fontWidth: 0, fontId: '0', strategy: 'shrink' });
    expect(s.fontHeight).toBeLessThan(24);
  });

  it('#81 9-grid anchor origin shifts bottom-right anchor to reference point', () => {
    expect(applyTextAnchor9Origin(100, 50, 80, 40, 'br')).toEqual({ x: 20, y: 10 });
    expect(applyTextAnchor9Origin(100, 50, 80, 40, 'mc')).toEqual({ x: 60, y: 30 });
    expect(applyTextAnchor9Origin(100, 50, 80, 40, 'tl')).toEqual({ x: 100, y: 50 });
  });

  it('#284 negative serial puts sign before zero-padded digits', () => {
    expect(formatSerial(-5, { width: 3 })).toBe('-005');
    expect(formatSerial(-1, { width: 4, prefix: 'N' })).toBe('N-0001');
  });

  it('#288/#289 custom charset HEX and adaptive width expansion', () => {
    expect(formatCustomCharsetSerial('SN-00FF', 1, { charset: '0123456789ABCDEF' })).toBe('SN-0100');
    expect(formatCustomCharsetSerial('H0FF', 1, { charset: '0123456789ABCDEF' })).toBe('H100');
    // Adaptive width expands without truncation past capacity (0xFF + 2 = 0x101)
    expect(formatCustomCharsetSerial('HFF', 2, { charset: '0123456789ABCDEF', adaptiveWidth: true })).toBe('H101');
    expect(formatCustomCharsetSerial('HFF', 2, { charset: '0123456789ABCDEF' })).toBe('H01');
    expect(formatCustomCharsetSerial('Z9999', 1, { charset: '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', carryMode: 'letterCarry' })).toBe('ZA01');
    expect(formatLetterCarrySerial('Z0001', 0)).toBe('Z0001');
    expect(formatLetterCarrySerial('Z0001', 9998)).toBe('Z9999');
    expect(formatLetterCarrySerial('Z0001', 9999)).toBe('ZA01');
    expect(formatLetterCarrySerial('Z0001', 9999 + 98)).toBe('ZA99');
    expect(formatLetterCarrySerial('Z0001', 9999 + 99)).toBe('ZB01');
    expect(customCharsetSeedParts('SKU-01AF-END', '0123456789ABCDEF')?.run).toBe('01AF');
  });

  it('#284 schedule decrement continues below 0 when min is not set', () => {
    const p = planSerialSchedule({ start: 2, count: 5, increment: -1 });
    expect(p.serials).toEqual([2, 1, 0, -1, -2]);
    expect(p.serials.map((v) => formatSerial(v, { width: 2 }))).toEqual(['02', '01', '00', '-01', '-02']);
  });

  it('#291 serial writeback JSON and CSV escape properly', () => {
    const p = buildSerialWritebackPayload({ groups: [{ fieldId: 'f1', seed: '001', serials: ['001', '002'] }], printer: 'QR588,USB', now: new Date('2026-12-30T00:00:00Z') });
    expect(p.fields[0]?.first).toBe('001');
    expect(p.totalLabels).toBe(2);
    expect(serialWritebackToCsv(p)).toContain('"QR588,USB"');
  });
});
