/** `#291` Pure serial writeback payload and CSV builders. */

export interface SerialWritebackGroup {
  fieldId: string;
  seed: string;
  serials: string[];
}

export interface SerialWritebackPayload {
  source: 'LWLabel';
  event: 'printSucceeded';
  timestamp: string;
  printer: string;
  jobTitle: string;
  totalLabels: number;
  fields: {
    fieldId: string;
    count: number;
    first: string | null;
    last: string | null;
    serials: string[];
  }[];
}

export function buildSerialWritebackPayload(input: {
  groups: readonly SerialWritebackGroup[];
  printer: string;
  jobTitle?: string;
  now?: Date;
}): SerialWritebackPayload {
  const groups = input.groups.filter((g) => g.serials.length > 0);
  const firstGroup = groups[0];
  const totalLabels = firstGroup ? firstGroup.serials.length : 0;
  return {
    source: 'LWLabel',
    event: 'printSucceeded',
    timestamp: (input.now ?? new Date()).toISOString(),
    printer: input.printer,
    jobTitle: input.jobTitle ?? 'label',
    totalLabels,
    fields: groups.map((g) => ({
      fieldId: g.fieldId,
      count: g.serials.length,
      first: g.serials[0] ?? null,
      last: g.serials[g.serials.length - 1] ?? null,
      serials: [...g.serials],
    })),
  };
}

const csvCell = (v: string): string => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export function serialWritebackToCsv(payload: SerialWritebackPayload): string {
  const lines = ['fieldId,index,serial,printedAt,printer'];
  for (const f of payload.fields) {
    f.serials.forEach((s, i) => {
      lines.push([csvCell(f.fieldId), String(i + 1), csvCell(s), csvCell(payload.timestamp), csvCell(payload.printer)].join(','));
    });
  }
  return lines.join('\r\n');
}
