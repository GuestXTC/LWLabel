import { describe, expect, it } from 'vitest';
import { eplToZpl, isEplDocument } from './eplImport';

describe('eplImport', () => {
  const sample = ['N', 'q406', 'Q203,26', 'A20,20,0,3,30,30,000123', 'B30,80,3,0,60,2,Y,6901234567892', 'LO20,160,200,2', 'P1', 'E'].join('\r\n');

  it('recognises an EPL stream without mistaking ZPL for EPL', () => {
    expect(isEplDocument(sample)).toBe(true);
    expect(isEplDocument('^XA^FO10,10^FDhi^FS^XZ')).toBe(false);
    expect(isEplDocument('hello world')).toBe(false);
  });

  it('maps text, Code 128, Code 39, boxes and sizes to ZPL', () => {
    const { zpl, unsupported } = eplToZpl(sample);
    expect(unsupported).toEqual([]);
    expect(zpl).toContain('^PW406');
    expect(zpl).toContain('^LL203');
    expect(zpl).toContain('^FO20,20^A0N,30,30^FD000123^FS');
    expect(zpl).toContain('^FO30,80^BCN,60,Y,N,N^FD6901234567892^FS');
    expect(zpl).toContain('^FO20,160^GB200,2,1^FS');
    expect(zpl.endsWith('^XZ')).toBe(true);
  });

  it('reports unsupported commands instead of guessing', () => {
    const { unsupported } = eplToZpl(['N', 'GW10,10,20,20,FF', 'B20,20,4,0,50,2,1,123', 'E'].join('\n'));
    expect(unsupported).toContain('GW');
    expect(unsupported).toContain('B4');
  });

  it('keeps lower-case b inline data as field data', () => {
    const { zpl } = eplToZpl(['N', 'A10,10,0,2,20,20,abc', 'bdef', 'E'].join('\n'));
    expect(zpl).toContain('^FDabc^FS^FDdef^FS');
  });
});