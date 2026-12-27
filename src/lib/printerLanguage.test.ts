import { describe, expect, it } from 'vitest';
import { classifyPrinterReply } from './printerLanguage';

describe('classifyPrinterReply', () => {
  it('recognizes framed ZPL identity replies', () => {
    expect(classifyPrinterReply('\u0002ZTC ZD230-203dpi ZPL,V1.0\u0003')).toBe('zpl');
  });

  it('recognizes ZPL model names without framing', () => {
    expect(classifyPrinterReply('Zebra ZT411-300dpi')).toBe('zpl');
    expect(classifyPrinterReply('ZTC GK420d')).toBe('zpl');
  });

  it('recognizes TSPL model families', () => {
    expect(classifyPrinterReply('TSC TE244\r\n')).toBe('tspl');
    expect(classifyPrinterReply('TTP-244 Pro')).toBe('tspl');
    expect(classifyPrinterReply('Xprinter XP-365B')).toBe('tspl');
  });

  it('does not guess from generic or empty replies', () => {
    expect(classifyPrinterReply('')).toBe('unknown');
    expect(classifyPrinterReply('   \r\n')).toBe('unknown');
    expect(classifyPrinterReply('OK')).toBe('unknown');
  });
});