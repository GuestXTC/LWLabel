import { describe, expect, it } from 'vitest';
import type { SerialMode } from '@lwlabel/core/registry/serialField';
import {
  expandSerialScheduleZpl,
  nextSerialPreviews,
  parseSerialSeed,
  plannedSerialCounters,
  type SerialFieldInfo,
} from './serialPrint';

const base = (seed = '0001') => `^XA^FO10,10^A0N,30,30^FD${seed}^SN${seed},1,Y^FS^XZ`;

const field = (over: Partial<SerialMode> = {}, seed = '0001'): SerialFieldInfo => ({
  id: 'f1',
  seed,
  serial: {
    increment: 1,
    zplMode: 'SN',
    schedule: { enabled: true, copiesMode: 'perSerial' },
    ...over,
  },
});

describe('serialPrint scheduling', () => {
  it('parses prefix/zero-padded width/suffix', () => {
    expect(parseSerialSeed('A0001-B')).toEqual({ prefix: 'A', start: 1, width: 4, suffix: '-B' });
    expect(parseSerialSeed('ABC')).toBeNull();
  });

  it('expands one frame per label and removes ^PQ', () => {
    const result = expandSerialScheduleZpl(`^XA^PQ2^FO0,0^FD0001^SN0001,1,Y^FS^XZ`, [field()], {
      count: 3,
      copies: 1,
    });
    expect(result.expanded).toBe(true);
    expect(result.zpl.match(/\^XA/g)).toHaveLength(3);
    expect(result.zpl).not.toContain('^PQ');
    expect(result.zpl).toContain('^FD0001^FS');
    expect(result.zpl).toContain('^FD0002^FS');
    expect(result.zpl).toContain('^FD0003^FS');
    expect(result.counters).toEqual({ f1: 3 });
  });

  it('repeats the same serial for copies in perSerial mode and advances per copy otherwise', () => {
    const perSerial = expandSerialScheduleZpl(base(), [field()], { count: 2, copies: 2 });
    expect(perSerial.zpl.match(/\^FD(\d+)\^FS/g)).toEqual([
      '^FD0001^FS', '^FD0001^FS', '^FD0002^FS', '^FD0002^FS',
    ]);
    const perCopy = expandSerialScheduleZpl(base(), [field({ schedule: { enabled: true, copiesMode: 'perCopy' } })], {
      count: 2,
      copies: 2,
    });
    expect(perCopy.zpl.match(/\^FD(\d+)\^FS/g)).toEqual([
      '^FD0001^FS', '^FD0002^FS', '^FD0003^FS', '^FD0004^FS',
    ]);
  });

  it('expands a multi-page document by repeating every page per copy', () => {
    const twoPages = [
      `^XA^FO10,10^A0N,30,30^FD0001^SN0001,1,Y^FS^XZ`,
      `^XA^FO10,10^A0N,30,30^FDX0001^SNX0001,1,Y^FS^XZ`,
    ].join('');
    const fields = [field({ schedule: { enabled: true, copiesMode: 'perCopy' } }, '0001'), field({ schedule: { enabled: true, copiesMode: 'perCopy' } }, 'X0001')];
    const result = expandSerialScheduleZpl(twoPages, fields, { count: 1, copies: 2, multiPage: true });
    expect(result.expanded).toBe(true);
    expect(result.zpl.match(/\^XA/g)).toHaveLength(4);
    expect(result.zpl.match(/\^FD(\w+)\^FS/g)).toEqual([
      '^FD0001^FS', '^FDX0001^FS', '^FD0002^FS', '^FDX0002^FS',
    ]);
    expect(result.counters).toEqual({ f1: 2 });
  });

  it('keeps every page and repeats one serial across copies in perSerial mode', () => {
    const twoPages = `^XA^FO0,0^FD0001^SN0001,1,Y^FS^XZ^XA^FO0,0^FDX0001^SNX0001,1,Y^FS^XZ`;
    const fields = [field({}, '0001'), field({}, 'X0001')];
    const result = expandSerialScheduleZpl(twoPages, fields, { count: 1, copies: 2, multiPage: true });
    expect(result.zpl.match(/\^FD(\w+)\^FS/g)).toEqual([
      '^FD0001^FS', '^FDX0001^FS', '^FD0001^FS', '^FDX0001^FS',
    ]);
  });

  it('skips suffixes, rolls over and resumes from persisted counters', () => {
    const cfg: SerialMode = {
      increment: 1,
      zplMode: 'SN',
      schedule: { enabled: true, copiesMode: 'perSerial', max: 10, skipSuffixes: [4], resume: true },
    };
    const first = expandSerialScheduleZpl(base('0008'), [field(cfg, '0008')], { count: 4, copies: 1 });
    expect(first.zpl.match(/\^FD(\d+)\^FS/g)).toEqual([
      '^FD0008^FS', '^FD0009^FS', '^FD0010^FS', '^FD0008^FS',
    ]);
    expect(plannedSerialCounters([field(cfg, '0008')], { count: 4, copies: 1, counters: { f1: 8 } })).toEqual({
      f1: 9,
    });
    const preview = nextSerialPreviews([field(cfg, '0008')], { f1: 8 });
    expect(preview[0]?.next).toBe('0009');
  });
});