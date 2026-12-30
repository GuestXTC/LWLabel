import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLabelStore } from '../store/labelStore';
import {
  closeDocument,
  ensureActiveDocument,
  getDocuments,
  markSaved,
  newDocument,
  recordLastPrintQuantity,
  recordSerialBookkeeping,
  switchDocument,
} from './documentTabs';

beforeEach(() => {
  vi.stubGlobal('confirm', vi.fn(() => true));
  useLabelStore.getState().newDesign();
  const s = getDocuments();
  for (const tab of s.tabs.slice(1)) closeDocument(tab.id);
  ensureActiveDocument();
  markSaved();
});

afterEach(() => {
  vi.unstubAllGlobals();
  useLabelStore.getState().newDesign();
});

describe('print bookkeeping follows the originating document tab', () => {
  it('records last print quantity on a background tab without touching the active tab', () => {
    const first = getDocuments().activeId;
    newDocument();
    const second = getDocuments().activeId;
    expect(second).not.toBe(first);

    recordLastPrintQuantity(7, first);
    // Active document must remain untouched; the original tab carries the quantity.
    expect(useLabelStore.getState().label.lastPrintQuantity ?? 0).toBe(0);
    switchDocument(first);
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(7);
    expect(useLabelStore.getState().label.printQuantity).toBe(7);
    switchDocument(second);
    expect(useLabelStore.getState().label.lastPrintQuantity ?? 0).toBe(0);
  });

  it('persists serial counters and reset state onto the background tab', () => {
    const first = getDocuments().activeId;
    newDocument();
    const second = getDocuments().activeId;

    recordSerialBookkeeping({ f1: 12 }, { f1: { count: 3, day: '2026-12-30' } }, first);
    expect(useLabelStore.getState().label.serialCounters ?? {}).toEqual({});
    switchDocument(first);
    expect(useLabelStore.getState().label.serialCounters).toMatchObject({ f1: 12 });
    expect(useLabelStore.getState().label.serialResetState).toMatchObject({ f1: { count: 3, day: '2026-12-30' } });
    switchDocument(second);
    expect(useLabelStore.getState().label.serialCounters ?? {}).toEqual({});
  });
});
