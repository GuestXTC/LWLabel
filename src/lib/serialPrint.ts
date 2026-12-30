import type { LabelObject } from '@lwlabel/core/types/Group';
import type {
  SerialMode,
  SerialResetState,
  SerialScheduleConfig,
} from '@lwlabel/core/registry/serialField';
import { alphanumericScheduleActive } from '@lwlabel/core/registry/serialField';
import {
  formatSerial,
  planSerialSchedule,
  resetPeriodAllowsResume,
  serialDayKey,
  type SerialPlan,
} from '@lwlabel/core/lib/serialSchedule';
import {
  formatAlphanumericSerial,
  parseAlphanumericSerialSeed,
  planAlphanumericSerial,
  type AlphanumericSerialOptions,
} from '@lwlabel/core/lib/alphanumericSerial';
import {
  customCharsetSeedParts,
  formatCustomCharsetSerial,
  planCustomCharsetSerial,
} from '@lwlabel/core/lib/customBaseSerial';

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

/** Computes the exact formatted serial string printed for each field in the batch (for #291 writeback). */
export function plannedSerialStrings(
  fields: readonly SerialFieldInfo[],
  options: {
    count: number;
    copies: number;
    counters?: Record<string, number>;
    resetStates?: Record<string, SerialResetState>;
    startSerial?: number | null;
    autoResume?: boolean;
    now?: Date;
  },
): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const context: SerialPlanningContext = {
    counters: options.counters ?? {},
    resetStates: options.resetStates,
    startSerial: options.startSerial,
    autoResume: options.autoResume,
    now: options.now,
  };
  const count = Math.max(1, Math.floor(options.count));
  const copies = Math.max(1, Math.floor(options.copies));
  for (const field of fields) {
    if (field.serial.shareWith && field.serial.shareWith !== field.id) continue;
    const info = planForField(field, count, copies, context, fields);
    if (!info) continue;
    const list: string[] = [];
    for (const entry of info.plan.entries) {
      const formatted = formatPlanEntry(info, entry.serial);
      if (formatted !== null) list.push(formatted);
    }
    if (list.length > 0) out[field.id] = list;
  }
  return out;
}

function alphaOptionsOf(schedule: SerialScheduleConfig | undefined): AlphanumericSerialOptions {
  return { digitCharset: schedule?.digitCharset, letterCharset: schedule?.letterCharset };
}

/** An enabled schedule whose seed is letter-run + digit-run (`A001`) is
 *  planned with the alphanumeric wheel, which carries digits into letters. */
export function usesAlphanumericSerial(field: SerialFieldInfo): boolean {
  if (field.serial.schedule?.enabled !== true) return false;
  if (!alphanumericScheduleActive(field.serial.schedule)) return false;
  return parseAlphanumericSerialSeed(field.seed, alphaOptionsOf(field.serial.schedule)) !== null;
}

export function scheduledSerialFields(
  fields: readonly SerialFieldInfo[],
  forceNumeric = false,
): SerialFieldInfo[] {
  return fields.filter((f) => {
    if (f.serial.schedule?.enabled === true) {
      return (
        parseSerialSeed(f.seed) !== null ||
        (alphanumericScheduleActive(f.serial.schedule) &&
          parseAlphanumericSerialSeed(f.seed, alphaOptionsOf(f.serial.schedule)) !== null) ||
        customCharsetSeedParts(f.seed, f.serial.schedule.customCharset) !== null
      );
    }
    return forceNumeric && parseSerialSeed(f.seed) !== null;
  });
}

export function hasSerialSchedule(
  fields: readonly SerialFieldInfo[],
  startSerial?: number | null,
): boolean {
  return scheduledSerialFields(fields, startSerial !== undefined && startSerial !== null).length > 0;
}

/** Whether the print dialog should offer a numeric start-serial override. */
export function hasNumericSerialOverrideTarget(fields: readonly SerialFieldInfo[]): boolean {
  return fields.some(
    (f) =>
      parseSerialSeed(f.seed) !== null &&
      (f.serial.schedule?.enabled === true || f.serial.schedule === undefined),
  );
}

interface FieldPlan {
  field: SerialFieldInfo;
  plan: SerialPlan;
  /** Entries carry alphanumeric step offsets instead of numeric serials. */
  alpha?: boolean;
  customBase?: boolean;
  /** Counter key: the leader's id for shared counters, otherwise field.id. */
  stateKey: string;
  resetState?: SerialResetState;
  /** True for a follower that shares another field's counter. */
  shared?: boolean;
}

export interface SerialPlanningContext {
  counters?: Record<string, number>;
  resetStates?: Record<string, SerialResetState>;
  /** Operator-entered start serial for this print only. */
  startSerial?: number | null;
  /** Print-dialog "continue from last printed serial" preference. */
  autoResume?: boolean;
  now?: Date;
}

function pseudoPlanFromAlpha(
  alpha: ReturnType<typeof planAlphanumericSerial>,
): SerialPlan | null {
  if (!alpha) return null;
  return {
    entries: alpha.entries.map((e) => ({
      serial: e.step,
      copyIndex: e.copyIndex,
      serialIndex: e.serialIndex,
      labelIndex: e.labelIndex,
    })),
    serials: alpha.entries.map((e) => e.step),
    lastSerial: alpha.lastStep,
    nextSerial: alpha.nextStep,
    labelsSinceReset: alpha.labelsSinceReset,
  };
}

function mapSharedEntry(_info: FieldPlan, entrySerial: number): number | null {
  // Numeric leaders hand over their printed serial; alpha leaders hand over a
  // step offset. Formatting happens later from the follower's own seed.
  return entrySerial;
}

function formatPlanEntry(info: FieldPlan, value: number): string | null {
  if (info.customBase) {
    return formatCustomCharsetSerial(info.field.seed, value, {
      charset: info.field.serial.schedule?.customCharset ?? '',
      adaptiveWidth: info.field.serial.schedule?.adaptiveWidth === true,
      carryMode: info.field.serial.schedule?.carryMode,
    });
  }
  if (info.alpha) {
    return formatAlphanumericSerial(
      info.field.seed,
      value,
      alphaOptionsOf(info.field.serial.schedule),
    );
  }
  return formatScheduledSerial(info.field.seed, value);
}

function planForField(
  field: SerialFieldInfo,
  count: number,
  copies: number,
  context: SerialPlanningContext,
  fields: readonly SerialFieldInfo[],
  seen: Set<string> = new Set<string>(),
  forceSchedule = false,
): FieldPlan | null {
  const leaderId = field.serial.shareWith;
  if (leaderId && leaderId !== field.id) {
    const leader = fields.find((f) => f.id === leaderId);
    if (!leader) return null;
    const leaderPlan = planForField(leader, count, copies, context, fields, new Set<string>([...seen, field.id]), true);
    if (!leaderPlan) return null;
    const out: FieldPlan = {
      field,
      plan: leaderPlan.plan,
      alpha: leaderPlan.alpha,
      customBase: leaderPlan.customBase,
      stateKey: leaderPlan.stateKey,
      shared: true,
    };
    if (leaderPlan.alpha || leaderPlan.customBase) {
      if (
        leaderPlan.customBase
          ? customCharsetSeedParts(field.seed, field.serial.schedule?.customCharset) === null
          : parseAlphanumericSerialSeed(field.seed, alphaOptionsOf(field.serial.schedule)) === null
      ) {
        return null;
      }
      out.plan = {
        ...leaderPlan.plan,
        entries: leaderPlan.plan.entries.map((e) => ({ ...e, serial: mapSharedEntry(out, e.serial) ?? e.serial })),
      };
    } else if (parseSerialSeed(field.seed) === null) {
      return null;
    }
    return out;
  }

  const seed = parseSerialSeed(field.seed);
  const schedule: SerialScheduleConfig | undefined = field.serial.schedule;
  const alphaSeed = alphanumericScheduleActive(schedule)
    ? parseAlphanumericSerialSeed(field.seed, alphaOptionsOf(schedule))
    : null;
  const customParts = customCharsetSeedParts(field.seed, schedule?.customCharset);
  if (!seed && !alphaSeed && !customParts) return null;
  const startOverride =
    context.startSerial !== undefined && context.startSerial !== null ? context.startSerial : undefined;
  const force = startOverride !== undefined && seed !== null;
  const enabled = schedule?.enabled === true || force || forceSchedule;
  if (!enabled) return null;
  const now = context.now ?? new Date();
  const stateKey = field.id;
  const reset = schedule?.reset;
  const savedState = (context.resetStates ?? {})[stateKey];
  const periodOk = resetPeriodAllowsResume(reset, savedState, now);
  const resetAfter =
    reset?.mode === 'count' && reset.count !== undefined && reset.count > 0
      ? Math.floor(reset.count)
      : undefined;
  const labelsSinceReset =
    force ? 0 : resetAfter !== undefined && periodOk ? (savedState?.count ?? 0) : undefined;
  const resumeEnabled =
    schedule?.resume === true ||
    context.autoResume === true ||
    (reset !== undefined && reset.mode !== 'none');

  if (customParts && schedule?.enabled === true) {
    const saved = resumeEnabled && periodOk ? (context.counters ?? {})[stateKey] : undefined;
    const increment = Math.max(1, Math.trunc(field.serial.increment || 1));
    const startStep =
      !force && saved !== undefined ? (resetAfter !== undefined && saved + 1 >= resetAfter ? 0 : saved + increment) : 0;
    const custom = planCustomCharsetSerial(
      field.seed,
      {
        count,
        copies,
        increment,
        copiesMode: schedule.copiesMode ?? 'perSerial',
        startStep,
        resetAfter,
        labelsSinceReset,
        carryMode: schedule.carryMode,
      },
      { charset: customParts.charset, adaptiveWidth: schedule.adaptiveWidth === true, carryMode: schedule.carryMode },
    );
    if (!custom) return null;
    const plan: SerialPlan = {
      entries: custom.entries.map((e) => ({ serial: e.step, copyIndex: e.copyIndex, serialIndex: e.serialIndex, labelIndex: e.labelIndex })),
      serials: custom.entries.map((e) => e.step),
      lastSerial: custom.lastStep,
      nextSerial: custom.nextStep,
      labelsSinceReset: custom.labelsSinceReset,
    };
    let resetState: SerialResetState | undefined;
    if (reset && reset.mode !== 'none') {
      resetState =
        reset.mode === 'count'
          ? { count: plan.labelsSinceReset ?? 0, day: serialDayKey(now) }
          : { day: serialDayKey(now) };
    }
    return { field, plan, alpha: true, customBase: true, stateKey, resetState };
  }

  if (alphaSeed && (schedule?.enabled === true || force || forceSchedule)) {
    // (alpha branch below)
    const saved = resumeEnabled && periodOk ? (context.counters ?? {})[stateKey] : undefined;
    const increment = Math.max(0, Math.trunc(field.serial.increment || 1));
    const startStep =
      !force && saved !== undefined ? (resetAfter !== undefined && saved + 1 >= resetAfter ? 0 : saved + increment) : 0;
    const alpha = planAlphanumericSerial(
      field.seed,
      {
        count,
        copies,
        increment,
        copiesMode: schedule?.copiesMode ?? 'perSerial',
        startStep,
        resetAfter: schedule?.enabled ? resetAfter : undefined,
        labelsSinceReset,
      },
      alphaOptionsOf(schedule),
    );
    const plan = pseudoPlanFromAlpha(alpha);
    if (!plan) return null;
    let resetState: SerialResetState | undefined;
    if (schedule?.enabled && reset && reset.mode !== 'none') {
      resetState =
        reset.mode === 'count'
          ? { count: plan.labelsSinceReset ?? 0, day: serialDayKey(now) }
          : { day: serialDayKey(now) };
    }
    return { field, plan, alpha: true, stateKey, resetState };
  }

  if (!seed) return null;
  const resumeFrom =
    !force && resumeEnabled && periodOk ? (context.counters ?? {})[stateKey] : undefined;
  const plan = planSerialSchedule({
    start: seed.start,
    count,
    copies,
    increment: field.serial.increment || 1,
    copiesMode: enabled && schedule ? schedule.copiesMode : 'perCopy',
    min: schedule?.enabled && schedule.min !== undefined ? schedule.min : (field.serial.increment < 0 ? undefined : seed.start),
    max: schedule?.enabled ? schedule.max : undefined,
    skipSuffixes: schedule?.enabled ? schedule.skipSuffixes : undefined,
    resumeFrom,
    startOverride,
    resetAfter: schedule?.enabled ? resetAfter : undefined,
    labelsSinceReset,
  });
  let resetState: SerialResetState | undefined;
  if (schedule?.enabled && reset && reset.mode !== 'none') {
    resetState =
      reset.mode === 'count'
        ? { count: plan.labelsSinceReset ?? 0, day: serialDayKey(now) }
        : { day: serialDayKey(now) };
  }
  return { field, plan, stateKey, resetState };
}

export interface ExpandSerialResult {
  zpl: string;
  expanded: boolean;
  /** Last printed serial per scheduled field, to persist in the template. */
  counters: Record<string, number>;
  /** Updated reset-cycle bookkeeping per field. */
  resetStates: Record<string, SerialResetState>;
  error?: string;
}

export interface ExpandSerialOptions {
  count: number;
  copies: number;
  counters?: Record<string, number>;
  resetStates?: Record<string, SerialResetState>;
  /** One-off start serial entered in a print form. */
  startSerial?: number | null;
  /** Print-dialog preference to continue from the saved counter. */
  autoResume?: boolean;
  /** Local time used by daily/monthly resets; defaults to now. */
  now?: Date;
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
  const hasStartOverride = options.startSerial !== undefined && options.startSerial !== null;
  const scheduled = scheduledSerialFields(fields, hasStartOverride);
  if (scheduled.length === 0) return { zpl, expanded: false, counters: {}, resetStates: {} };
  if (
    scheduled.some(
      (f) =>
        f.serial.schedule?.resume &&
        parseSerialSeed(f.seed) === null &&
        parseAlphanumericSerialSeed(f.seed, alphaOptionsOf(f.serial.schedule)) === null &&
          customCharsetSeedParts(f.seed, f.serial.schedule?.customCharset) === null,
    )
  ) {
    return { zpl, expanded: false, counters: {}, resetStates: {}, error: '种子内容必须包含数字才能启用软件序号调度' };
  }
  const count = Math.max(1, Math.floor(options.count));
  const copies = Math.max(1, Math.floor(options.copies));
  const context: SerialPlanningContext = {
    counters: options.counters ?? {},
    resetStates: options.resetStates,
    startSerial: options.startSerial,
    autoResume: options.autoResume,
    now: options.now,
  };
  const allPlans = fields
    .map((field) => planForField(field, count, copies, context, fields))
    .filter((p): p is FieldPlan => p !== null && p.plan.entries.length > 0);
  if (allPlans.length === 0) return { zpl, expanded: false, counters: {}, resetStates: {} };
  const plannedScheduled = allPlans.filter(
    (p) =>
      !p.shared &&
      (p.field.serial.schedule?.enabled || hasStartOverride || fields.some((f) => f.serial.shareWith === p.field.id)),
  );
  if (plannedScheduled.length === 0) return { zpl, expanded: false, counters: {}, resetStates: {} };
  const totalEntries = Math.min(...plannedScheduled.map((p) => p.plan.entries.length));

  const frames = zpl.match(FRAME_RE) ?? [zpl];
  const serialFrames = frames.filter((frame) => {
    SERIAL_FIELD_RE.lastIndex = 0;
    return SERIAL_FIELD_RE.test(frame);
  });
  if (serialFrames.length === 0) return { zpl, expanded: false, counters: {}, resetStates: {} };

  const parts: string[] = [];
  const substitute = (frame: string, entryIndex: number, matchIndex: { value: number }): string => {
    let out = stripPrintQuantity(frame);
    out = out.replace(SERIAL_FIELD_RE, (whole) => {
      const info = allPlans[matchIndex.value % allPlans.length];
      matchIndex.value++;
      if (!info) return whole;
      const entry = info.plan.entries[Math.min(entryIndex, info.plan.entries.length - 1)];
      if (!entry) return whole;
      const formatted = formatPlanEntry(info, entry.serial);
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
  const resetStates: Record<string, SerialResetState> = {};
  for (const info of plannedScheduled) {
    if (info.plan.lastSerial !== null) counters[info.stateKey] = info.plan.lastSerial;
    if (info.resetState) resetStates[info.stateKey] = info.resetState;
  }
  return { zpl: parts.join(''), expanded: true, counters, resetStates };
}

export interface PlannedSerialUpdates {
  counters: Record<string, number>;
  resetStates: Record<string, SerialResetState>;
}

/** Computes the last serial and reset-cycle state each scheduled field will
 *  reach for a job, without generating ZPL. Used after a successful send. */
export function plannedSerialUpdates(
  fields: readonly SerialFieldInfo[],
  options: {
    count: number;
    copies: number;
    counters?: Record<string, number>;
    resetStates?: Record<string, SerialResetState>;
    startSerial?: number | null;
    autoResume?: boolean;
    now?: Date;
  },
): PlannedSerialUpdates {
  const hasStartOverride = options.startSerial !== undefined && options.startSerial !== null;
  const scheduled = scheduledSerialFields(fields, hasStartOverride);
  const counters: Record<string, number> = {};
  const resetStates: Record<string, SerialResetState> = {};
  if (scheduled.length === 0) return { counters, resetStates };
  const count = Math.max(1, Math.floor(options.count));
  const copies = Math.max(1, Math.floor(options.copies));
  const context: SerialPlanningContext = {
    counters: options.counters ?? {},
    resetStates: options.resetStates,
    startSerial: options.startSerial,
    autoResume: options.autoResume,
    now: options.now,
  };
  for (const field of scheduled) {
    const info = planForField(field, count, copies, context, fields);
    if (!info) continue;
    if (info.plan.lastSerial != null) counters[info.stateKey] = info.plan.lastSerial;
    if (info.resetState) resetStates[info.stateKey] = info.resetState;
  }
  return { counters, resetStates };
}

/** Computes the last serial each scheduled field will print for a job, without
 *  generating ZPL. Used after a successful send to persist resume state. */
export function plannedSerialCounters(
  fields: readonly SerialFieldInfo[],
  options: {
    count: number;
    copies: number;
    counters?: Record<string, number>;
    resetStates?: Record<string, SerialResetState>;
    startSerial?: number | null;
    autoResume?: boolean;
    now?: Date;
  },
): Record<string, number> {
  return plannedSerialUpdates(fields, options).counters;
}

/** Preview of the first serial the next job would print for each scheduled field. */
export function nextSerialPreviews(
  fields: readonly SerialFieldInfo[],
  counters: Record<string, number> | undefined,
  resetStates?: Record<string, SerialResetState>,
  now: Date = new Date(),
  autoResume = false,
): { id: string; next: string }[] {
  const result: { id: string; next: string }[] = [];
  for (const field of fields) {
    const hasFollower = fields.some((f) => f.serial.shareWith === field.id);
    if (field.serial.schedule?.enabled !== true && !hasFollower) continue;
    const info = planForField(
      field,
      1,
      1,
      { counters, resetStates, now, autoResume },
      fields,
      new Set<string>(),
      hasFollower,
    );
    if (!info) continue;
    if (info.shared) continue;
    const first = info.plan.entries[0]?.serial;
    if (first === undefined) continue;
    const formatted = formatPlanEntry(info, first);
    if (formatted) result.push({ id: field.id, next: formatted });
  }
  return result;
}
