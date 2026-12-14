import { describe, it, expect } from 'vitest';
import { designStamp, isConflictStatus, syncActionOf, syncStateOf, type CloudLink } from './cloudSync';

const link = (stamp: string): CloudLink => ({ templateId: 't1', name: 'Box label', version: 3, stamp });

describe('designStamp', () => {
  it('is stable for the same design', () => {
    const design = { label: { widthMm: 100 }, pages: [{ objects: [] }] };
    expect(designStamp(design)).toBe(designStamp({ label: { widthMm: 100 }, pages: [{ objects: [] }] }));
  });

  it('changes when the design changes', () => {
    expect(designStamp({ objects: [{ x: 10 }] })).not.toBe(designStamp({ objects: [{ x: 11 }] }));
  });

  it('produces a short base36 string', () => {
    const stamp = designStamp({ a: 1 });
    expect(stamp).toMatch(/^[0-9a-z]+$/);
    expect(stamp.length).toBeLessThanOrEqual(7);
  });

  it('handles undefined without throwing', () => {
    expect(typeof designStamp(undefined)).toBe('string');
  });
});

describe('syncStateOf', () => {
  it('is unlinked with no link', () => {
    expect(syncStateOf(null, 'abc')).toBe('unlinked');
  });

  it('is synced when the stamp matches', () => {
    expect(syncStateOf(link('abc'), 'abc')).toBe('synced');
  });

  it('is changed when the canvas moved on', () => {
    expect(syncStateOf(link('abc'), 'def')).toBe('changed');
  });
});

describe('syncActionOf', () => {
  it('creates for an unlinked design', () => {
    expect(syncActionOf('unlinked')).toBe('create');
  });

  it('updates only when something changed', () => {
    expect(syncActionOf('changed')).toBe('update');
    expect(syncActionOf('synced')).toBe('none');
  });
});

describe('isConflictStatus', () => {
  it('recognises the server 409 line', () => {
    expect(isConflictStatus('HTTP 409')).toBe(true);
  });

  it('ignores other failures', () => {
    expect(isConflictStatus('HTTP 500')).toBe(false);
    expect(isConflictStatus('The server is out of reach.')).toBe(false);
  });
});
