export interface PrintJobSummaryInput {
  records: number;
  copies: number;
  startOverride?: number | null;
  previewText?: string;
  fallbackStart?: string;
}

export interface PrintJobSummary {
  records: number;
  copies: number;
  startSerial: string;
  totalLabels: number;
}

/** Decouples what operators print: selected records, copies per record and the
 *  resulting physical label count. */
export function buildPrintJobSummary(input: PrintJobSummaryInput): PrintJobSummary {
  const records = Math.max(1, Math.floor(input.records || 1));
  const copies = Math.max(1, Math.floor(input.copies || 1));
  const startSerial =
    input.startOverride !== undefined && input.startOverride !== null
      ? String(input.startOverride)
      : input.previewText ?? input.fallbackStart ?? "";
  return {
    records,
    copies,
    startSerial,
    totalLabels: records * copies,
  };
}
