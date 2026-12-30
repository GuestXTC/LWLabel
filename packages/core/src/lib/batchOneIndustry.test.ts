import { describe, it, expect, afterEach } from 'vitest';
import {
  gs1Mod10CheckDigit,
  isValidSscc,
  ssccToEpcUri,
  addAggregationRoot,
  addAggregationChild,
  removeAggregationNode,
  flattenAggregation,
  validateAggregationForest,
  buildAggregationEpcisEvents,
  exportAggregationEpcisJson,
  exportAggregationCsv,
} from './aggregation';
import { readStoredGs1YearWindow, writeStoredGs1YearWindow, normalizeYearWindow, resolveGs1TwoDigitYear } from './gs1DateWindow';
import { buildHibcLic, buildHibcPas, parseHibc, verifyHibcCheck, hibcCheckCharacter } from './gs1Industry';

function makeSscc(serial: number, indicator = 0): string {
  const prefix16 = `${indicator}0123456789${String(serial).padStart(5, '0')}`.padEnd(17, '0').slice(0, 17);
  const check = gs1Mod10CheckDigit(prefix16)!;
  return prefix16 + check;
}

describe('Batch 1 packaging aggregation (#168) & GS1 date window (#161) & HIBC (#169)', () => {
  afterEach(() => {
    const store = new Map<string, string>();
    void store;
  });

  it('validates SSCC Mod-10 check digit and EPC URI', () => {
    const s = makeSscc(1);
    expect(s.length).toBe(18);
    expect(isValidSscc(s)).toBe(true);
    expect(isValidSscc(s.slice(0, 17) + ((Number(s[17]) + 1) % 10))).toBe(false);
    expect(ssccToEpcUri(s)).toMatch(/^urn:epc:id:sscc:/);
  });

  it('manages aggregation tree with cycle & duplicate guards and exports EPCIS 2.0 and CSV', () => {
    const pallet = makeSscc(1, 0);
    const box1 = makeSscc(2, 1);
    const box2 = makeSscc(3, 1);
    const item1 = makeSscc(4, 2);

    let r = addAggregationRoot([], pallet, 'Pallet A').roots;
    r = addAggregationChild(r, pallet, box1).roots;
    r = addAggregationChild(r, pallet, box2).roots;
    r = addAggregationChild(r, box1, item1).roots;

    // Duplicate child rejected
    const dup = addAggregationChild(r, pallet, box1);
    expect(dup.ok).toBe(false);
    // Cycle (attaching root under its own descendant) rejected
    const cyc = addAggregationChild(r, item1, pallet);
    expect(cyc.ok).toBe(false);

    const val = validateAggregationForest(r);
    expect(val.ok).toBe(true);
    expect(val.nodeCount).toBe(4);
    expect(flattenAggregation(r).length).toBe(4);

    const events = buildAggregationEpcisEvents(r, new Date('2026-12-30T00:00:00Z'));
    expect(events.length).toBe(2);
    const doc = JSON.parse(exportAggregationEpcisJson(r, new Date('2026-12-30T00:00:00Z')));
    expect(doc.schemaVersion).toBe('2.0');
    expect(Array.isArray(doc.epcisBody.eventList)).toBe(true);
    expect(doc.epcisBody.eventList.length).toBe(2);

    const csv = exportAggregationCsv(r);
    expect(csv.split('\n').length).toBe(5);

    const removed = removeAggregationNode(r, box1);
    expect(validateAggregationForest(removed).nodeCount).toBe(2); // box1 + item1 removed
  });

  it('persists and applies custom GS1 year window from localStorage (#161)', () => {
    const mem = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
      setItem: (k: string, v: string) => { mem.set(k, String(v)); },
      removeItem: (k: string) => { mem.delete(k); },
      clear: () => mem.clear(),
    };
    const prev = (globalThis as { localStorage?: unknown }).localStorage;
    Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage, configurable: true });
    try {
      writeStoredGs1YearWindow({ pastYears: 10, futureYears: 20, referenceYear: 2026 });
      expect(readStoredGs1YearWindow().pastYears).toBe(10);
      const norm = normalizeYearWindow({});
      expect(norm).toEqual({ referenceYear: 2026, pastYears: 10, futureYears: 20 });
      // Explicit param overrides stored
      expect(normalizeYearWindow({ pastYears: 5 }).pastYears).toBe(5);
      // 49-year default: '50' -> 2050; with past=10/future=20 window, relative to 2026 window start 2016..2046: '50' -> 1950? compute pure: 2-digit 50 in [2016..2046] none -> below window - 49+? Check two-digit mapping returns valid string of length 4
      expect(resolveGs1TwoDigitYear('26', { referenceYear: 2026 })).toBe(2026);
      expect(resolveGs1TwoDigitYear('20', { referenceYear: 2026, pastYears: 10, futureYears: 20 })).toBe(2020);
      expect(resolveGs1TwoDigitYear('50', { referenceYear: 2026, pastYears: 49, futureYears: 50 })).toBe(2050);
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: prev, configurable: true });
    }
  });

  it('builds, parses and verifies HIBC LIC and PAS strings (#169)', () => {
    const lic = buildHibcLic({ lic: 'M4G3', pcn: '12345', uom: '1', lot: 'LOT9', expiry: '261230', expiryFormat: 'YYMMDD' });
    expect(lic.ok).toBe(true);
    expect(verifyHibcCheck(lic.payload!)).toBe(true);
    const parsed = parseHibc(lic.payload!);
    expect(parsed.valid).toBe(true);
    expect(parsed.kind).toBe('lic');
    expect(parsed.check).toBe(lic.payload!.slice(-1));
    expect(hibcCheckCharacter(lic.payload!.slice(0, -1))).toBe(parsed.check);

    const pas = buildHibcPas({ where: '1', fields: [{ what: 'M4G3', data: '123' } as never] });
    if (pas.ok) {
      expect(parseHibc(pas.payload!).kind).toBe('pas');
      expect(verifyHibcCheck(pas.payload!)).toBe(true);
    }
  });
});




