import { isGroup, type LabelObject, type Page } from '@lwlabel/core/types/Group';

// Typing into a number field (or dragging an object) fires one store set per
// keystroke, and zundo recorded every one of them: a single "12.5 → 125"
// retype could cost five separate undo presses. A history step is therefore
// merged into the previous one when the pair of snapshots differs in exactly
// one scalar field of one object. The identity of that edit (page path, object
// path, field name) is what the store compares across consecutive sets; see
// `coalescingHandleSet` in labelStore.ts for the time window.

/** One place where two snapshots disagree. `scalar` marks a value that can be
 *  retyped or nudged repeatedly (a number, a string, a boolean) as opposed to a
 *  structural change such as an inserted object or a replaced point list. */
interface FieldDiff {
  path: string;
  key: string;
  scalar: boolean;
}

const MAX_DIFFS = 8;

function isScalar(v: unknown): boolean {
  return v === null || v === undefined || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean';
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** A nested record (`props`, a text field descriptor) is compared key by key, so
 *  one typed number inside it is still a single diff. `skip` drops keys the
 *  caller already browsed. */
function walkRecord(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
  path: string,
  out: FieldDiff[],
  skip: readonly string[] = [],
): void {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (out.length >= MAX_DIFFS) return;
    if (skip.includes(k)) continue;
    const av = a[k];
    const bv = b[k];
    if (av === bv) continue;
    // A fresh nested object on both sides is the usual shape of an edit (the
    // store replaces, never mutates), so look inside instead of stopping here.
    if (isPlainRecord(av) && isPlainRecord(bv)) {
      walkRecord(av, bv, `${path}/${k}`, out);
      continue;
    }
    out.push({ path, key: k, scalar: isScalar(av) && isScalar(bv) });
  }
}

function walkObjects(a: LabelObject[], b: LabelObject[], path: string, out: FieldDiff[]): void {
  if (a.length !== b.length) {
    out.push({ path, key: '#count', scalar: false });
    return;
  }
  for (let i = 0; i < a.length; i++) {
    if (out.length >= MAX_DIFFS) return;
    const oa = a[i];
    const ob = b[i];
    if (oa === undefined || ob === undefined) {
      out.push({ path, key: '#count', scalar: false });
      return;
    }
    if (oa === ob) continue;
    const here = `${path}/${oa.id}`;
    if (oa.id !== ob.id || oa.type !== ob.type) {
      out.push({ path, key: '#shape', scalar: false });
      return;
    }
    if (isGroup(oa) && isGroup(ob)) {
      if (oa.children !== ob.children) walkObjects(oa.children, ob.children, `${here}/children`, out);
    } else if (isGroup(oa) !== isGroup(ob)) {
      out.push({ path: here, key: '#shape', scalar: false });
      return;
    }
    walkRecord(oa as unknown as Record<string, unknown>, ob as unknown as Record<string, unknown>, here, out, [
      'children',
    ]);
  }
}

function walkPages(a: Page[] | undefined, b: Page[] | undefined, out: FieldDiff[]): void {
  const pa = a ?? [];
  const pb = b ?? [];
  if (pa.length !== pb.length) {
    out.push({ path: 'pages', key: '#count', scalar: false });
    return;
  }
  for (let i = 0; i < pa.length; i++) {
    if (out.length >= MAX_DIFFS) return;
    const sa = pa[i];
    const sb = pb[i];
    if (sa === undefined || sb === undefined) {
      out.push({ path: 'pages', key: '#count', scalar: false });
      return;
    }
    if (sa === sb) continue;
    // Only `objects` is browsed; any other page field that moved shows up as a
    // single non-scalar diff below and therefore blocks the merge.
    const rest = (p: Page): Record<string, unknown> => {
      const others: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(p)) if (k !== 'objects') others[k] = v;
      return others;
    };
    if (sa.objects !== sb.objects) walkObjects(sa.objects, sb.objects, `pages/${i}`, out);
    // The trailing `!` marks page-level state (the stored-format name, its
    // delivery, host commands). Those come from picks and buttons, never from a
    // held key, so two of them in quick succession are two separate steps.
    walkRecord(rest(sa), rest(sb), `pages/${i}!`, out);
  }
}

/** What a pair of undo snapshots changed: nothing at all (a set that only
 *  swapped a container reference), one scalar field of one object / one label
 *  field (`single`, carrying the merge identity), or anything else. */
export type EditDelta =
  | { kind: 'none' }
  | { kind: 'single'; key: string }
  | { kind: 'complex' };

/** Snapshot fields that a document edit can touch. `currentPageIndex` is left
 *  out on purpose: it rides the snapshot for undo/redo range but is view state,
 *  and folding page navigation into the step decision would split runs. */
const SLICE_KEYS = ['label', 'printerProfile', 'variables', 'columnMapping', 'printForm'] as const;

interface Snapshot {
  pages?: Page[];
  label?: unknown;
  printerProfile?: unknown;
  variables?: unknown;
  columnMapping?: unknown;
  printForm?: unknown;
}

function walkSlice(a: Snapshot, b: Snapshot, out: FieldDiff[]): void {
  for (const k of SLICE_KEYS) {
    if (out.length >= MAX_DIFFS) return;
    const av = a[k];
    const bv = b[k];
    if (av === bv) continue;
    if (isPlainRecord(av) && isPlainRecord(bv)) {
      walkRecord(av, bv, k, out);
      continue;
    }
    out.push({ path: '', key: k, scalar: isScalar(av) && isScalar(bv) });
  }
  // Pages last: their long arrays are usually the identical reference.
  walkPages(a.pages, b.pages, out);
}

/** Classifies the change between two snapshots, yielding the identity of a
 *  plain "same place" edit so consecutive keystrokes — and the frames of one
 *  drag, which move x and y together — can share one undo step. */
export function editDelta(before: Snapshot | undefined, after: Snapshot | undefined): EditDelta {
  const diffs: FieldDiff[] = [];
  walkSlice(before ?? {}, after ?? {}, diffs);
  if (diffs.length === 0) return { kind: 'none' };
  const first = diffs[0];
  if (first === undefined) return { kind: 'none' };
  // Every touched value must be a scalar and must belong to the same object (or
  // the same label field group); a structural change or a second object ends it.
  if (!diffs.every((d) => d.scalar && d.path === first.path)) return { kind: 'complex' };
  // Page-level state (`!` paths) is picked, not typed: keep each change its own step.
  if (first.path.endsWith('!')) return { kind: 'complex' };
  return { kind: 'single', key: first.path === '' ? `#${first.key}` : first.path };
}
