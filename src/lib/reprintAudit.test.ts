import { afterEach, describe, expect, it } from 'vitest';
import { clearReprintAudit, loadReprintAudit, recordReprintAudit, REPRINT_AUDIT_LIMIT } from './reprintAudit';

afterEach(() => {
  clearReprintAudit();
  localStorage.clear();
});

const event = (reason: string) => ({
  sourceJobId: 'job-1',
  sourceTitle: 'TSPL 50×40 mm',
  format: 'tspl' as const,
  channel: 'local',
  printer: 'QR-588',
  pages: '1',
  reason,
  watermark: false,
  result: 'queued' as const,
});

describe('reprintAudit', () => {
  it('appends reprint actions with id and timestamp', () => {
    const made = recordReprintAudit(event('damaged label'));
    expect(made.id).toMatch(/^rp-/);
    expect(Number.isNaN(Date.parse(made.at))).toBe(false);
    const all = loadReprintAudit();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ reason: 'damaged label', format: 'tspl', result: 'queued' });
  });

  it('ignores corrupted storage and keeps the newest entries within the limit', () => {
    localStorage.setItem('lwlabel.reprint.audit.v1', '{broken');
    expect(loadReprintAudit()).toEqual([]);
    for (let i = 0; i < REPRINT_AUDIT_LIMIT + 3; i++) recordReprintAudit(event(`reason-${i}`));
    const all = loadReprintAudit();
    expect(all).toHaveLength(REPRINT_AUDIT_LIMIT);
    expect(all[0]?.reason).toBe('reason-3');
    expect(all[all.length - 1]?.reason).toBe(`reason-${REPRINT_AUDIT_LIMIT + 2}`);
  });

  it('clears the audit trail', () => {
    recordReprintAudit(event('x'));
    clearReprintAudit();
    expect(loadReprintAudit()).toEqual([]);
  });
});