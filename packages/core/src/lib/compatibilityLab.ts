import { COMPAT_LAB_RECORDS, COMPAT_PROFILES } from './printerCompatCatalog.generated';
import {
  COMPAT_CHANNEL_VALUES,
  COMPAT_DPI_VALUES,
  LAB_CORE_CASES,
  type CompatCatalogProfile,
  type CompatChannel,
  type CompatDpi,
  type CompatibilityEntry,
  type CompatibilityLevel,
  type LabRecord,
  type MatrixCell,
} from './compatibilityTypes';

export * from './compatibilityTypes';

export const COMPAT_CATALOG: readonly CompatCatalogProfile[] = COMPAT_PROFILES;
export const COMPAT_RECORDS: readonly LabRecord[] = COMPAT_LAB_RECORDS;

const NATIVE_PDLS = new Set(['zpl', 'tspl', 'epl']);

/** A profile may advertise a cell as spec-supported (and drive a channel choice) without claiming a real test. */
export function channelSupported(profile: CompatCatalogProfile, channel: CompatChannel): boolean {
  if (channel === 'native') return profile.pdl.some((p) => NATIVE_PDLS.has(p));
  if (channel === 'raw') return profile.rawPassthrough && profile.pdl.some((p) => NATIVE_PDLS.has(p));
  return true; // GDI/bitmap driver path is the universal fallback
}

export function recordLevel(record: LabRecord): CompatibilityLevel {
  const statuses = LAB_CORE_CASES.map((id) => record.cases[id]?.status ?? 'not-tested');
  if (statuses.some((s) => s === 'failed')) return 'failed';
  if (statuses.every((s) => s === 'passed')) return 'verified';
  if (statuses.some((s) => s === 'passed')) return 'partial';
  return 'not-verified';
}

/** Combine multiple records for one profile: any failure surfaces, all core passed => verified, any pass => partial. */
export function levelForProfile(profileId: string, records: readonly LabRecord[] = COMPAT_RECORDS): CompatibilityLevel {
  const own = records.filter((r) => r.profileId === profileId);
  if (own.length === 0) return 'not-verified';
  const levels = own.map(recordLevel);
  if (levels.includes('failed')) return 'failed';
  if (levels.includes('verified')) return 'verified';
  if (levels.includes('partial')) return 'partial';
  return 'not-verified';
}

export function compatibilityEntry(profile: CompatCatalogProfile, records: readonly LabRecord[] = COMPAT_RECORDS): CompatibilityEntry {
  const own = records.filter((r) => r.profileId === profile.id);
  return {
    profile,
    records: own,
    level: levelForProfile(profile.id, records),
    ...(own.length > 0 ? { latestRecord: own[own.length - 1] } : {}),
  };
}

export function compatibilityEntries(records: readonly LabRecord[] = COMPAT_RECORDS): CompatibilityEntry[] {
  return COMPAT_PROFILES.map((p) => compatibilityEntry(p, records));
}

/** 4 DPI x 3 channels matrix for a model. Verified only when a real lab record passed the core cases on that cell. */
export function buildDpiChannelMatrix(
  profile: CompatCatalogProfile,
  records: readonly LabRecord[] = COMPAT_RECORDS,
): MatrixCell[] {
  const cells: MatrixCell[] = [];
  for (const dpi of COMPAT_DPI_VALUES) {
    for (const channel of COMPAT_CHANNEL_VALUES) {
      const cellRecords = records.filter((r) => r.profileId === profile.id && r.dpi === dpi && r.channel === channel);
      const level = cellRecords.length === 0 ? 'not-verified' : cellRecords.map(recordLevel).includes('failed') ? 'failed' : cellRecords.some((r) => recordLevel(r) === 'verified') ? 'verified' : cellRecords.some((r) => recordLevel(r) === 'partial') ? 'partial' : 'not-verified';
      const supported = profile.dpi.includes(dpi) && channelSupported(profile, channel);
      cells.push({
        dpi,
        channel,
        supported,
        verified: supported && cellRecords.some((r) => recordLevel(r) === 'verified'),
        tested: supported && cellRecords.length > 0,
        level,
      });
    }
  }
  return cells;
}

/** Global coverage counts for the 4 DPI x 3 channel matrix across the catalog. */
export function matrixCoverage(profiles: readonly CompatCatalogProfile[] = COMPAT_PROFILES): {
  dpi: CompatDpi;
  channel: CompatChannel;
  supported: number;
  total: number;
}[] {
  const rows: { dpi: CompatDpi; channel: CompatChannel; supported: number; total: number }[] = [];
  for (const dpi of COMPAT_DPI_VALUES) {
    for (const channel of COMPAT_CHANNEL_VALUES) {
      rows.push({
        dpi,
        channel,
        supported: profiles.filter((p) => p.dpi.includes(dpi) && channelSupported(p, channel)).length,
        total: profiles.length,
      });
    }
  }
  return rows;
}

export function vendorList(profiles: readonly CompatCatalogProfile[] = COMPAT_PROFILES): string[] {
  return [...new Set(profiles.map((p) => p.vendor))].sort((a, b) => a.localeCompare(b));
}

export function levelLabel(level: CompatibilityLevel, zh: boolean): string {
  if (level === 'verified') return zh ? '真机已验证' : 'Verified on hardware';
  if (level === 'partial') return zh ? '部分验证（不可标兼容）' : 'Partial (not compatible claim)';
  if (level === 'failed') return zh ? '测试失败' : 'Failed';
  return zh ? '待真机验证' : 'Not tested';
}
