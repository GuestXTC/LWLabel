import { describe, expect, it } from 'vitest';
import {
  COMPAT_CATALOG,
  COMPAT_RECORDS,
  COMPAT_CHANNEL_VALUES,
  COMPAT_DPI_VALUES,
  buildDpiChannelMatrix,
  channelSupported,
  compatibilityEntries,
  levelForProfile,
  matrixCoverage,
  recordLevel,
  vendorList,
  type CompatCatalogProfile,
  type LabRecord,
} from './compatibilityLab';

const profile = (over: Partial<CompatCatalogProfile> = {}): CompatCatalogProfile => ({
  id: 'demo',
  vendor: 'Demo',
  pdl: ['zpl'],
  dpi: [203, 300],
  maxWidthMm: 104,
  features: { cutter: false, peeler: false, blackMark: true, rfid: false },
  port: { raw: 9100, usb: true },
  rawPassthrough: true,
  ...over,
});

const record = (cases: LabRecord['cases']): LabRecord => ({
  profileId: 'demo',
  model: 'Demo',
  dpi: 203,
  channel: 'native',
  cases,
});

describe('printer compatibility catalog', () => {
  it('ships 30 unique printer profiles with complete specs', () => {
    expect(COMPAT_CATALOG).toHaveLength(30);
    const ids = COMPAT_CATALOG.map((p) => p.id);
    expect(new Set(ids).size).toBe(30);
    for (const p of COMPAT_CATALOG) {
      expect(p.vendor, p.id).toBeTruthy();
      expect(p.pdl.length, p.id).toBeGreaterThan(0);
      expect(p.dpi.length, p.id).toBeGreaterThan(0);
      expect(p.maxWidthMm, p.id).toBeGreaterThan(0);
      expect(typeof p.features.cutter, p.id).toBe('boolean');
      expect(typeof p.features.peeler, p.id).toBe('boolean');
    }
    expect(vendorList()).toContain('Zebra');
    expect(vendorList()).toContain('Xprinter');
    expect(vendorList()).toContain('HPRT');
    expect(COMPAT_CATALOG.some((p) => p.dpi.includes(600))).toBe(true);
  });

  it('only marks real, fully passed records as verified; untested models stay unverified', () => {
    expect(COMPAT_RECORDS.length).toBe(1);
    const qr = COMPAT_CATALOG.find((p) => p.id === 'qr588');
    expect(qr).toBeTruthy();
    if (!qr) return;
    expect(levelForProfile('qr588')).toBe('partial');
    expect(levelForProfile('zebra-zd411')).toBe('not-verified');
    for (const entry of compatibilityEntries()) {
      if (entry.profile.id !== 'qr588') {
        expect(entry.level, entry.profile.id).toBe('not-verified');
        expect(entry.records, entry.profile.id).toHaveLength(0);
      }
    }
  });

  it('requires sample print + barcode scan + registration for verified; failures surface', () => {
    expect(recordLevel(record({ 'sample-print': { status: 'passed' } }))).toBe('partial');
    expect(
      recordLevel(
        record({
          'sample-print': { status: 'passed' },
          'barcode-scan': { status: 'passed' },
          registration: { status: 'passed' },
        }),
      ),
    ).toBe('verified');
    expect(
      recordLevel(
        record({
          'sample-print': { status: 'passed' },
          'barcode-scan': { status: 'failed' },
        }),
      ),
    ).toBe('failed');
    expect(levelForProfile('qr588')).toBe('partial');
  });

  it('builds a 4 DPI x 3 channel matrix with honest verified flags', () => {
    expect(COMPAT_DPI_VALUES).toEqual([203, 300, 406, 600]);
    expect(COMPAT_CHANNEL_VALUES).toEqual(['native', 'raw', 'gdi']);
    const qr = COMPAT_CATALOG.find((p) => p.id === 'qr588');
    expect(qr).toBeTruthy();
    if (!qr) return;
    const cells = buildDpiChannelMatrix(qr);
    expect(cells).toHaveLength(12);
    expect(cells.find((c) => c.dpi === 203 && c.channel === 'native')).toMatchObject({ supported: true, tested: true, verified: false });
    expect(cells.find((c) => c.dpi === 300 && c.channel === 'native')).toMatchObject({ supported: false, tested: false });
    expect(cells.every((c) => c.verified === false)).toBe(true);

    const zebra = profile({ id: 'z', dpi: [203, 300, 600] });
    const full: LabRecord = {
      profileId: 'z',
      model: 'Z',
      dpi: 300,
      channel: 'raw',
      cases: {
        'sample-print': { status: 'passed' },
        'barcode-scan': { status: 'passed' },
        registration: { status: 'passed' },
      },
    };
    const zCells = buildDpiChannelMatrix(zebra, [full]);
    expect(zCells.find((c) => c.dpi === 300 && c.channel === 'raw')).toMatchObject({ verified: true, tested: true });
    expect(zCells.find((c) => c.dpi === 600 && c.channel === 'native')).toMatchObject({ supported: true, tested: false, verified: false });
    expect(zCells.find((c) => c.dpi === 406 && c.channel === 'native')).toMatchObject({ supported: false });
  });

  it('derives channel support from PDL and raw passthrough, including GDI-only devices', () => {
    const raster = profile({ pdl: ['raster'], rawPassthrough: false, dpi: [300] });
    expect(channelSupported(raster, 'native')).toBe(false);
    expect(channelSupported(raster, 'raw')).toBe(false);
    expect(channelSupported(raster, 'gdi')).toBe(true);
    const ql = COMPAT_CATALOG.find((p) => p.id === 'brother-ql800');
    expect(ql).toBeTruthy();
    if (!ql) return;
    expect(buildDpiChannelMatrix(ql).filter((c) => c.supported).map((c) => `${c.dpi}/${c.channel}`)).toEqual(['300/gdi']);
    const coverage = matrixCoverage();
    expect(coverage).toHaveLength(12);
    expect(coverage.find((c) => c.dpi === 600 && c.channel === 'native')?.supported).toBeGreaterThan(0);
    expect(coverage.find((c) => c.dpi === 406 && c.channel === 'native')?.supported).toBe(0);
  });
});
