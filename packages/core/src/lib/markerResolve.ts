import { hasTemplateMarkers, resolveTemplateMarkers } from "./fnTemplate";
import { isLoneMarker } from "../types/Variable";
import { code128EscapeLiterals, code128PlainFd } from "./code128Subset";
import { channelDatesFrom, hasClockMarkers, resolveClockMarkers, type ChannelDates } from "./fcTemplate";
import { hasControlMarkers, resolveControlMarkers, stripControlBytes } from "../types/controlKey";
import { makeVariableValueOf, type NamedSourceResolver } from "./variableFormula";
import type { TextSources } from "./textSource";
import type { ClockOffset, LabelConfig } from "../types/LabelConfig";
import type { Variable } from "../types/Variable";
import { parseHolidayList, rollToWorkday } from "./workdayCalendar";

// Leaf module (no registry import) so registry emitters (qrcode's ^GFA
// pre-rotation) can resolve content without a variableBinding -> registry
// -> qrcode import cycle.

export interface ClockResolveCtx {
  dates?: ChannelDates;
  now?: Date;
  secondaryOffset?: ClockOffset;
  tertiaryOffset?: ClockOffset;
}

/** Builds a ClockResolveCtx from the label's ^SO offsets and holiday rule. */
export function clockCtxFromLabel(
  label: Pick<
    LabelConfig,
    | "secondaryClockOffset"
    | "tertiaryClockOffset"
    | "clockHolidays"
    | "clockRollWorkday"
  >,
  now: Date = new Date(),
): ClockResolveCtx {
  let clockNow = now;
  if (label.clockRollWorkday) {
    clockNow = rollToWorkday(now, { holidays: parseHolidayList(label.clockHolidays) });
  }
  return {
    now: clockNow,
    secondaryOffset: label.secondaryClockOffset,
    tertiaryOffset: label.tertiaryClockOffset,
  };
}

/** Lazy channel dates for resolveMarkerChain: `new Date()` only runs when a
 *  clock marker actually exists, and is captured once for the whole context. */
export function clockDatesThunk(clock?: ClockResolveCtx): () => ChannelDates {
  let cached = clock?.dates;
  return () => {
    if (cached) return cached;
    cached = channelDatesFrom(
      clock?.now ?? new Date(),
      clock?.secondaryOffset,
      clock?.tertiaryOffset,
    );
    return cached;
  };
}

/** Where the emitter turns a chip into a byte, so preview resolution mirrors it. `byte` resolves
 *  in the field's own content and in a bound whole value. `byteOutsideTemplate` does the same but
 *  drops the byte in ^FE templates, where ^FH is lossy. `literal` resolves nowhere. */
export type CtrlParity = "literal" | "byte" | "byteOutsideTemplate";

/** Shared control -> clock -> variable order: field-own display markers first. A chip in
 *  substituted data stays literal, since a template consumer prints the slot verbatim. Lone
 *  binds are the exception below, and `ctrl` mirrors the emitter's capability gate. */
export function resolveMarkerChain(
  content: string,
  resolveVar: (name: string) => string | undefined,
  getDates: (() => ChannelDates) | null,
  ctrl: CtrlParity,
): string {
  let next = content;
  // Template-form plain-^BC: escape literal spans pre-substitution, escape
  // substituted values like their ^FN declarations, drop bytes like ^FH does.
  // Mirrors planCode128Fd's template/templateValue modes on the render side;
  // changes there must land here too (code128Plan.ts is the emit oracle).
  let templateFd = false;
  let loneBind = false;
  if (getDates) {
    if (ctrl !== "literal" && hasControlMarkers(next)) next = resolveControlMarkers(next);
    // Emitter gate, evaluated pre-^FC there too: clock markers keep the lossy
    // ^FH path; a lone bind is a whole ^FD and takes the field's whole-value
    // transform. Chips-only payloads are bytes by now and match neither gate.
    loneBind = ctrl !== "literal" && isLoneMarker(next);
    templateFd = ctrl === "byteOutsideTemplate" && hasTemplateMarkers(next) && !loneBind;
    if (templateFd) next = code128EscapeLiterals(next);
    if (hasClockMarkers(next)) next = resolveClockMarkers(next, getDates());
  }
  if (hasTemplateMarkers(next)) {
    next = resolveTemplateMarkers(next, !templateFd ? resolveVar : (name) => {
      const value = resolveVar(name);
      return value === undefined ? value : code128PlainFd(value);
    });
  }
  // The emitter resolves chips inside a lone-bind value too, see withChipPass.
  if (loneBind && hasControlMarkers(next)) next = resolveControlMarkers(next);
  // After substitution, so a control byte from the bound value drops too.
  return templateFd ? stripControlBytes(next) : next;
}

/** Resolver over named text sources: a source's value is its own content with
 *  variables, clocks, control chips and other sources resolved, using the same
 *  cycle guard as the surrounding `makeVariableValueOf` lookup. */
export function textSourceLookup(
  sources: TextSources | undefined,
  clock: ClockResolveCtx | undefined,
  ctrl: CtrlParity,
): NamedSourceResolver | undefined {
  if (!sources || sources.byName.size === 0) return undefined;
  const getDates = clockDatesThunk(clock);
  return {
    has: (name) => sources.byName.has(name),
    resolve: (name, lookup) => {
      const raw = sources.byName.get(name);
      return raw === undefined ? undefined : resolveMarkerChain(raw, lookup, getDates, ctrl);
    },
  };
}

/** Resolve content to printable text as the canvas preview would (variables to
 *  their default, no CSV row), so builders can validate marker-bearing values.
 *  `resolveCtrl: false` keeps control chips literal for contexts whose emitter
 *  does too (the GS1 builder), preserving preview/export symmetry. `sources`
 *  adds named text objects to the lookup (page-scoped by the caller). */
export function resolveContentPreview(
  content: string,
  variables: readonly Variable[],
  clock?: ClockResolveCtx,
  opts?: { resolveCtrl?: boolean; sources?: TextSources },
): string {
  const byName = new Map(variables.map((v) => [v.name, v]));
  const ctrl: CtrlParity = (opts?.resolveCtrl ?? true) ? "byte" : "literal";
  const now = clock?.now ?? new Date();
  const shared: ClockResolveCtx = { ...clock, now };
  const src = textSourceLookup(opts?.sources, shared, ctrl);
  const valueOf = makeVariableValueOf(variables, (v) => v.defaultValue, "preview", now, src);
  return resolveMarkerChain(
    content,
    (name) => (byName.has(name) || src?.has(name) ? valueOf(name) : undefined),
    clockDatesThunk(shared),
    ctrl,
  );
}
