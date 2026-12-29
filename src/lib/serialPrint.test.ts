import { describe, expect, it } from 'vitest';
import type { SerialMode } from '@lwlabel/core/registry/serialField';
import {
  expandSerialScheduleZpl,
  nextSerialPreviews,
  parseSerialSeed,
  plannedSerialCounters,
  plannedSerialUpdates,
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

  it('keeps legacy letter-prefixed seeds numeric unless alphanumeric carry is opted in', () => {
    const legacy = expandSerialScheduleZpl(base('A999'), [field({}, 'A999')], { count: 2, copies: 1 });
    expect(legacy.zpl.match(/\^FD(\w+)\^FS/g)).toEqual(['^FDA999^FS', '^FDA1000^FS']);
    const alpha = expandSerialScheduleZpl(base('A999'), [field({ schedule: { enabled: true, copiesMode: 'perSerial', alphanumeric: true } }, 'A999')], {
      count: 2,
      copies: 1,
    });
    expect(alpha.zpl.match(/\^FD(\w+)\^FS/g)).toEqual(['^FDA999^FS', '^FDB001^FS']);
  });

  it('shares one counter between a leader and follower and resumes automatically', () => {
    const leader = field({ schedule: { enabled: true, copiesMode: 'perSerial', alphanumeric: true } }, 'A001');
    const follower: SerialFieldInfo = { ...field({ shareWith: 'f1' }, 'A001'), id: 'f2' };
    const frames = '^XA^FO0,0^FDA001^SNA001,1,Y^FS^FO0,50^FDA001^SNA001,1,Y^FS^XZ';
    const result = expandSerialScheduleZpl(frames, [leader, follower], { count: 2, copies: 1 });
    expect(result.zpl.match(/\^FD(\w+)\^FS/g)).toEqual(['^FDA001^FS', '^FDA001^FS', '^FDA002^FS', '^FDA002^FS']);
    expect(result.counters).toEqual({ f1: 1 });
    expect(nextSerialPreviews([leader, follower], {}, undefined, new Date(), false).map((p) => p.next)).toEqual(['A001']);
    const resumed = expandSerialScheduleZpl(base('A001'), [leader], { count: 1, copies: 1, counters: { f1: 1 }, autoResume: true });
    expect(resumed.zpl).toContain('^FDA003^FS');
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

  it('resets after a configured label count across print jobs', () => {
    const cfg: SerialMode = {
      increment: 1,
      zplMode: 'SN',
      schedule: {
        enabled: true,
        copiesMode: 'perCopy',
        resume: true,
        reset: { mode: 'count', count: 5 },
      },
    };
    const fields = [field(cfg, '0001')];
    const first = expandSerialScheduleZpl(base(), fields, {
      count: 5,
      copies: 1,
      resetStates: { f1: { count: 0 } },
    });
    expect(first.zpl.match(/\^FD(\d+)\^FS/g)).toEqual([
      '^FD0001^FS', '^FD0002^FS', '^FD0003^FS', '^FD0004^FS', '^FD0005^FS',
    ]);
    expect(first.resetStates.f1?.count).toBe(5);
    const second = expandSerialScheduleZpl(base(), fields, {
      count: 2,
      copies: 1,
      counters: first.counters,
      resetStates: first.resetStates,
    });
    expect(second.zpl.match(/\^FD(\d+)\^FS/g)).toEqual(['^FD0001^FS', '^FD0002^FS']);
    expect(second.resetStates.f1?.count).toBe(2);
  });

  it('resets daily and monthly schedules when the stored day is stale', () => {
    const daily: SerialMode = {
      increment: 1,
      zplMode: 'SN',
      schedule: { enabled: true, copiesMode: 'perCopy', resume: true, reset: { mode: 'daily' } },
    };
    const now = new Date(2026, 11, 29, 9, 0, 0);
    const sameDay = expandSerialScheduleZpl(base('0005'), [field(daily, '0005')], {
      count: 2,
      copies: 1,
      counters: { f1: 5 },
      resetStates: { f1: { day: '2026-12-29' } },
      now,
    });
    expect(sameDay.zpl.match(/\^FD(\d+)\^FS/g)).toEqual(['^FD0006^FS', '^FD0007^FS']);
    const nextDay = expandSerialScheduleZpl(base('0005'), [field(daily, '0005')], {
      count: 2,
      copies: 1,
      counters: { f1: 5 },
      resetStates: { f1: { day: '2026-12-28' } },
      now,
    });
    expect(nextDay.zpl.match(/\^FD(\d+)\^FS/g)).toEqual(['^FD0005^FS', '^FD0006^FS']);
  });

  it('produces reset state updates for persistence', () => {
    const cfg: SerialMode = {
      increment: 1,
      zplMode: 'SN',
      schedule: { enabled: true, copiesMode: 'perCopy', reset: { mode: 'count', count: 10 } },
    };
    const now = new Date(2026, 11, 29, 9, 0, 0);
    const updates = plannedSerialUpdates([field(cfg)], {
      count: 3,
      copies: 1,
      counters: { f1: 8 },
      resetStates: { f1: { count: 8, day: '2026-12-29' } },
      now,
    });
    expect(updates.counters).toEqual({ f1: 1 });
    expect(updates.resetStates).toEqual({ f1: { count: 1, day: '2026-12-29' } });
    expect(nextSerialPreviews([field(cfg)], { f1: 9 }, { f1: { count: 10 } }, now)[0]?.next).toBe('0001');
  });

  it('honors a print-form start serial even when software schedule is off', () => {
    const firmwareOnly = field({ schedule: undefined }, '0001');
    const result = expandSerialScheduleZpl(base(), [firmwareOnly], {
      count: 3,
      copies: 1,
      startSerial: 120,
      counters: { f1: 50 },
    });
    expect(result.expanded).toBe(true);
    expect(result.zpl.match(/\^FD(\d+)\^FS/g)).toEqual(['^FD0120^FS', '^FD0121^FS', '^FD0122^FS']);
    expect(result.counters).toEqual({ f1: 122 });
  });
});