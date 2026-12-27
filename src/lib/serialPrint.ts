import type { LabelObject } from '@lwlabel/core/types/Group';
import type { SerialMode, SerialScheduleConfig } from '@lwlabel/core/registry/serialField';
import {
  formatSerial,
  planSerialSchedule,
  type SerialPlan,
} from '@lwlabel/core/lib/serialSchedule';

export interface SerialSeedParts {
  prefix: string;
  start: number;
  width: number;
  suffix: string;
}

export interface SerialFieldInfo {
  id: string;
  seed: string;
  serial: SerialMode;
}

const SERIAL_FIELD_RE = /\^SN([^,^]*),([^,^]*),[YN]\^FS|\^FD([^^]*)\^SF([^,^]*),([^^]*)\^FS/g;
const FRAME_RE = /\^XA[\s\S]*?\^XZ/gi;

/** Splits `A0001-B` into prefix `A`, numeric start 1, width 4, suffix `-B`. */
export function parseSerialSeed(seed: string): SerialSeedParts | null {
  const match = /^(.*?)(\d+)(\D*)$/.exec(seed);
  if (!match) return null;
  const [, prefix = '', digits = '', suffix = ''] = match;
  return { prefix, start: Number.parseInt(digits, 10), width: digits.length, suffix };
}

export function formatScheduledSerial(seed: string, value: number): string | null {
  const parts = parseSerialSeed(seed);
  if (!parts) return null;
  return formatSerial(value, { width: parts.width, prefix: parts.prefix, suffix: parts.suffix });
}

function walkObjects(objects: readonly LabelObject[], out: SerialFieldInfo[]): void {
  for (const obj of objects) {
    if (obj.type === 'group') {
      walkObjects(obj.children, out);
      continue;
    }
    const props = (obj as unknown as { props?: Record<string, unknown> }).props;
    const serial = props?.serial as SerialMode | undefined;
    if (!serial || typeof serial !== 'object') continue;
    const content = typeof props?.content === 'string' ? props.content : '';
    out.push({ id: obj.id, seed: content, serial });
  }
}

export function serialFieldsOfObjects(objects: readonly LabelObject[]): SerialFieldInfo[] {
  const out: SerialFieldInfo[] = [];
  walkObjects(objects, out);
  return out;
}

export function scheduledSerialFields(fields: readonly SerialFieldInfo[]): SerialFieldInfo[] {
  return fields.filter((f) => f.serial.schedule?.enabled === true && parseSerialSeed(f.seed) !== null);
}

export function hasSerialSchedule(fields: readonly SerialFieldInfo[]): boolean {
  return scheduledSerialFields(fields).length > 0;
}

interface FieldPlan {
  field: SerialFieldInfo;
  plan: SerialPlan;
}

function planForField(
  field: SerialFieldInfo,
  count: number,
  copies: number,
  counters: Record<string, number | undefined>,
): FieldPlan | null {
  const seed = parseSerialSeed(field.seed);
  if (!seed) return null;
  const schedule: SerialScheduleConfig | undefined = field.serial.schedule;
  const start = schedule?.enabled ? seed.start : seed.start;
  const plan = planSerialSchedule({
    start,
    count,
    copies,
    increment: field.serial.increment || 1,
    copiesMode: schedule?.enabled ? schedule.copiesMode : 'perCopy',
    min: seed.start,
    max: schedule?.enabled ? schedule.max : undefined,
    skipSuffixes: schedule?.enabled ? schedule.skipSuffixes : undefined,
    resumeFrom: schedule?.enabled && schedule.resume ? counters[field.id] : undefined,
  });
  return { field, plan };
}

export interface ExpandSerialResult {
  zpl: string;
  expanded: boolean;
  /** Last printed serial per scheduled field, to persist in the template. */
  counters: Record<string, number>;
  error?: string;
}

export interface ExpandSerialOptions {
  count: number;
  copies: number;
  counters?: Record<string, number>;
  /** The source ZPL is one document of several pages (one ^XA…^XZ block per
   *  page). Every repetition keeps all pages in order instead of duplicating
   *  a single serial-bearing frame. */
  multiPage?: boolean;
}

function stripPrintQuantity(frame: string): string {
  return frame.replace(/\^PQ[^^]*/g, '');
}

/** Expands a generated ZPL job into one frame per physical label when any
 *  serial field has software scheduling enabled. Counters are read from the
 *  template's persisted `serialCounters` when `resume` is on. */
export function expandSerialScheduleZpl(
  zpl: string,
  fields: readonly SerialFieldInfo[],
  options: ExpandSerialOptions,
): ExpandSerialResult {
  const scheduled = scheduledSerialFields(fields);
  if (scheduled.length === 0) return { zpl, expanded: false, counters: {} };
  if (scheduled.some((f) => f.serial.schedule?.resume && parseSerialSeed(f.seed) === null)) {
    return { zpl, expanded: false, counters: {}, error: '种子内容必须包含数字才能启用软件序号调度' };
  }
  const count = Math.max(1, Math.floor(options.count));
  const copies = Math.max(1, Math.floor(options.copies));
  const counterMap = options.counters ?? {};
  const allPlans = fields
    .map((field) => planForField(field, count, copies, counterMap))
    .filter((p): p is FieldPlan => p !== null && p.plan.entries.length > 0);
  if (allPlans.length === 0) return { zpl, expanded: false, counters: {} };
  const plannedScheduled = allPlans.filter((p) => p.field.serial.schedule?.enabled);
  if (plannedScheduled.length === 0) return { zpl, expanded: false, counters: {} };
  const totalEntries = Math.min(...plannedScheduled.map((p) => p.plan.entries.length));

  const frames = zpl.match(FRAME_RE) ?? [zpl];
  const serialFrames = frames.filter((frame) => {
    SERIAL_FIELD_RE.lastIndex = 0;
    return SERIAL_FIELD_RE.test(frame);
  });
  if (serialFrames.length === 0) return { zpl, expanded: false, counters: {} };

  const parts: string[] = [];
  const substitute = (frame: string, entryIndex: number, matchIndex: { value: number }): string => {
    let out = stripPrintQuantity(frame);
    out = out.replace(SERIAL_FIELD_RE, (whole) => {
      const info = allPlans[matchIndex.value % allPlans.length];
      matchIndex.value++;
      if (!info) return whole;
      const entry = info.plan.entries[Math.min(entryIndex, info.plan.entries.length - 1)];
      if (!entry) return whole;
      const formatted = formatScheduledSerial(info.field.seed, entry.serial);
      if (formatted === null) return whole;
      return `^FD${formatted}^FS`;
    });
    return out;
  };

  if (options.multiPage === true) {
    // Each repetition is a complete multi-page document: keep every frame in
    // order, including pages with no serial field, and reset the field match
    // cursor at the start of each repetition so page 2 pairs with its own field.
    for (let i = 0; i < totalEntries; i++) {
      const matchIndex = { value: 0 };
      for (const frame of frames) {
        parts.push(substitute(frame, i, matchIndex));
      }
    }
  } else {
    for (let i = 0; i < totalEntries; i++) {
      const sourceFrame = serialFrames[Math.min(serialFrames.length - 1, Math.floor(i / copies))] ?? serialFrames[0];
      if (!sourceFrame) continue;
      parts.push(substitute(sourceFrame, i, { value: 0 }));
    }
  }

  const counters: Record<string, number> = {};
  for (const info of plannedScheduled) {
    if (info.plan.lastSerial !== null) counters[info.field.id] = info.plan.lastSerial;
  }
  return { zpl: parts.join(''), expanded: true, counters };
}

/** Computes the last serial each scheduled field will print for a job, without
 *  generating ZPL. Used after a successful send to persist resume state. */
export function plannedSerialCounters(
  fields: readonly SerialFieldInfo[],
  options: { count: number; copies: number; counters?: Record<string, number> },
): Record<string, number> {
  const scheduled = scheduledSerialFields(fields);
  if (scheduled.length === 0) return {};
  const count = Math.max(1, Math.floor(options.count));
  const copies = Math.max(1, Math.floor(options.copies));
  const updates: Record<string, number> = {};
  for (const field of scheduled) {
    const info = planForField(field, count, copies, options.counters ?? {});
    if (info?.plan.lastSerial != null) updates[field.id] = info.plan.lastSerial;
  }
  return updates;
}

/** Preview of the first serial the next job would print for each scheduled field. */
export function nextSerialPreviews(
  fields: readonly SerialFieldInfo[],
  counters: Record<string, number> | undefined,
): { id: string; next: string }[] {
  const result: { id: string; next: string }[] = [];
  for (const field of scheduledSerialFields(fields)) {
    const parts = parseSerialSeed(field.seed);
    if (!parts) continue;
    const schedule = field.serial.schedule;
    const probe = planSerialSchedule({
      start: parts.start,
      count: 1,
      copies: 1,
      increment: field.serial.increment || 1,
      copiesMode: schedule?.copiesMode ?? 'perSerial',
      min: parts.start,
      max: schedule?.max,
      skipSuffixes: schedule?.skipSuffixes,
      resumeFrom: schedule?.resume ? (counters ?? {})[field.id] : undefined,
    });
    const first = probe.entries[0]?.serial ?? parts.start;
    result.push({ id: field.id, next: formatScheduledSerial(field.seed, first) ?? String(first) });
  }
  return result;
}