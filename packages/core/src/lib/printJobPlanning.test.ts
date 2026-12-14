import { describe, expect, it } from 'vitest';
import {
  buildReprintPlan,
  classifyReprintSelection,
  reorderQueued,
  summarizeFailures,
  type PlanableJob,
} from './printJobPlanning';

const job = (id: string, status: string, hasPayload = true, extra: Partial<PlanableJob> = {}): PlanableJob => ({
  id,
  status,
  printer: 'P1',
  hasPayload,
  createdAt: 1,
  ...extra,
});

describe('reorderQueued', () => {
  const jobs = [job('a', 'queued'), job('b', 'queued'), job('c', 'sending'), job('d', 'queued')];

  it('moves a queued job up and down', () => {
    expect(reorderQueued(jobs, 'b', 'up').map((j) => j.id)).toEqual(['b', 'a', 'c', 'd']);
    expect(reorderQueued(jobs, 'a', 'down').map((j) => j.id)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('moves to top and bottom of the queued run', () => {
    expect(reorderQueued(jobs, 'b', 'top').map((j) => j.id)).toEqual(['b', 'a', 'c', 'd']);
    expect(reorderQueued(jobs, 'a', 'bottom').map((j) => j.id)).toEqual(['b', 'a', 'c', 'd']);
  });

  it('never jumps over a sending job', () => {
    expect(reorderQueued(jobs, 'd', 'top').map((j) => j.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns the same reference for a no-op or invalid target', () => {
    expect(reorderQueued(jobs, 'a', 'up')).toBe(jobs);
    expect(reorderQueued(jobs, 'c', 'up')).toBe(jobs);
    expect(reorderQueued(jobs, 'x', 'up')).toBe(jobs);
  });
});

describe('classifyReprintSelection', () => {
  const jobs = [job('a', 'failed', true), job('b', 'done', false), job('c', 'failed', true)];

  it('separates reprintable from blocked ids', () => {
    const r = classifyReprintSelection(jobs, ['a', 'b', 'x']);
    expect(r.reprintable).toEqual(['a']);
    expect(r.blocked).toEqual(['b', 'x']);
  });
});

describe('buildReprintPlan', () => {
  const jobs = [job('a', 'failed', true), job('b', 'failed', true, { printer: 'P2' })];

  it('expands each job to the requested copies and keeps its printer', () => {
    const plan = buildReprintPlan(jobs, ['a', 'b'], { copies: 2 });
    expect(plan.items).toEqual([
      { id: 'a', occurrence: 1, printer: 'P1' },
      { id: 'a', occurrence: 2, printer: 'P1' },
      { id: 'b', occurrence: 1, printer: 'P2' },
      { id: 'b', occurrence: 2, printer: 'P2' },
    ]);
    expect(plan.blocked).toEqual([]);
  });

  it('retargets every occurrence to an override printer', () => {
    const plan = buildReprintPlan(jobs, ['a'], { copies: 1, printer: 'P3' });
    expect(plan.items[0]?.printer).toBe('P3');
  });

  it('floors non-positive copies to 1', () => {
    expect(buildReprintPlan(jobs, ['a'], { copies: 0 }).items).toHaveLength(1);
  });
});

describe('summarizeFailures', () => {
  it('groups by printer and error, most recent first', () => {
    const jobs = [
      job('a', 'failed', true, { error: 'timeout', createdAt: 10 }),
      job('b', 'failed', true, { error: 'timeout', createdAt: 20 }),
      job('c', 'failed', true, { error: 'refused', createdAt: 30 }),
    ];
    const groups = summarizeFailures(jobs);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ count: 1, lastCreatedAt: 30 });
    expect(groups[1]).toMatchObject({ count: 2, lastCreatedAt: 20 });
  });

  it('returns empty when nothing failed', () => {
    expect(summarizeFailures([job('a', 'done')])).toEqual([]);
  });
});
