export type CompatChannel = 'native' | 'raw' | 'gdi';

export const COMPAT_DPI_VALUES = [203, 300, 406, 600] as const;
export type CompatDpi = (typeof COMPAT_DPI_VALUES)[number];
export const COMPAT_CHANNEL_VALUES: readonly CompatChannel[] = ['native', 'raw', 'gdi'];

export const LAB_CASE_IDS = ['sample-print', 'barcode-scan', 'registration', 'cutter', 'peeler'] as const;
export type LabCaseId = (typeof LAB_CASE_IDS)[number];
export const LAB_CORE_CASES: readonly LabCaseId[] = ['sample-print', 'barcode-scan', 'registration'];

export type LabCaseStatus = 'passed' | 'failed' | 'not-tested' | 'not-applicable';

export interface LabCaseResult {
  status: LabCaseStatus;
  note?: string;
  evidence?: string;
}

export interface LabRecord {
  profileId: string;
  model: string;
  testedAt?: string;
  tester?: string;
  firmware?: string;
  queue?: string;
  dpi?: number;
  channel?: CompatChannel;
  cases: Partial<Record<LabCaseId, LabCaseResult>>;
  notes?: string;
}

export interface CompatCatalogProfile {
  id: string;
  vendor: string;
  pdl: readonly string[];
  dpi: readonly number[];
  maxWidthMm: number;
  features: {
    cutter: boolean;
    peeler: boolean;
    blackMark: boolean;
    rfid: boolean;
  };
  port: { raw: number; usb: boolean };
  rawPassthrough: boolean;
  notes?: string;
}

export type CompatibilityLevel = 'verified' | 'partial' | 'failed' | 'not-verified';

export interface MatrixCell {
  dpi: CompatDpi;
  channel: CompatChannel;
  /** Profile declares this DPI and channel combo is possible. */
  supported: boolean;
  /** A lab record has passed the three core cases for this exact cell. */
  verified: boolean;
  /** A lab record exists for this exact cell, whatever the outcome. */
  tested: boolean;
  level: CompatibilityLevel;
}

export interface CompatibilityEntry {
  profile: CompatCatalogProfile;
  records: LabRecord[];
  level: CompatibilityLevel;
  latestRecord?: LabRecord;
}
