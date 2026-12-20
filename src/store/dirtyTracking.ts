import type { StateCreator, StoreMutatorIdentifier } from 'zustand';
import { isGroup, type LabelObject, type Page } from '@lwlabel/core/types/Group';
import { emitsFieldJustify } from '@lwlabel/core/registry';
import { extractTemplateRefs } from '@lwlabel/core/lib/fnTemplate';
import { formulaRefs } from '@lwlabel/core/lib/formula';
import { textSourcesOf } from '@lwlabel/core/lib/textSource';
import { isExpressionVariable, type Variable } from '@lwlabel/core/types/Variable';
import { EMIT_AFFECTING_KEYS, NON_EMITTING_PROP_KEYS } from './labelStore.internals';

// Centralizes round-trip dirty-tracking that was otherwise scattered across every
// object mutator (the chokepoint plus each wholesale-rewrite bypass). A single
// state-diff stamps `dirty` whenever an object's emitted ZPL bytes change, so the
// overlay regenerates it instead of replaying stale source. Wired as
// temporal(dirtyTracking(persist(...))): it wraps persist and is wrapped by
// temporal, so zundo's restore path (which replays via the original setState,
// outside this wrapper) does not re-stamp on undo/redo.

/** True when any emit-affecting field differs. Scalars compare by value;
 *  props diffs shallowly (editor-aid keys skipped) and relies on mutators
 *  replacing, never mutating, nested prop values. */
function emitAffectingChanged(a: LabelObject, b: LabelObject, emit1dZ: boolean): boolean {
  for (const k of EMIT_AFFECTING_KEYS) {
    const av = (a as Record<string, unknown>)[k];
    const bv = (b as Record<string, unknown>)[k];
    if (av === bv) continue;
    if (k === 'fieldJustify' && !emitsFieldJustify(b.type, emit1dZ)) continue;
    if (k === 'props' && !propsEmitChanged(av as object, bv as object)) continue;
    return true;
  }
  return false;
}

function propsEmitChanged(a: object = {}, b: object = {}): boolean {
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (NON_EMITTING_PROP_KEYS.has(k)) continue;
    if ((a as Record<string, unknown>)[k] !== (b as Record<string, unknown>)[k]) return true;
  }
  return false;
}

function indexLeaves(objects: LabelObject[], out: Map<string, LabelObject>): void {
  for (const o of objects) {
    if (isGroup(o)) indexLeaves(o.children, out);
    else out.set(o.id, o);
  }
}

function contentOf(o: LabelObject): string | undefined {
  const c = (o as { props?: { content?: unknown } }).props?.content;
  return typeof c === 'string' ? c : undefined;
}

/** Mark the leaves whose emitted bytes now depend on a changed text source.
 *  A named text source's content/name is not emit-affecting on its own object,
 *  but every field referencing it (directly, through another source, or
 *  through an expression variable) changes bytes. Only overlay pages need the
 *  stamp: a model page always regenerates from the current objects. */
function stampTextSourceDependents(
  prevPages: Page[],
  nextPages: Page[],
  variables: readonly Variable[],
): Page[] {
  if (!nextPages.some((p) => p.overlay !== undefined)) return nextPages;
  const mark = (o: LabelObject, affected: ReadonlySet<string>): LabelObject => {
    if (isGroup(o)) {
      const children = o.children.map((c) => mark(c, affected));
      return children.every((c, i) => c === o.children[i]) ? o : { ...o, children };
    }
    if (o.dirty) return o;
    const content = contentOf(o);
    if (content === undefined) return o;
    return extractTemplateRefs(content).some((name) => affected.has(name)) ? { ...o, dirty: true } : o;
  };
  let pagesChanged = false;
  const out = nextPages.map((page, i) => {
    const prev = prevPages[i];
    if (!prev || !page.overlay || prev === page || prev.objects === page.objects) return page;
    const before = textSourcesOf(prev.objects, variables).byName;
    const after = textSourcesOf(page.objects, variables).byName;
    const affected = new Set<string>();
    for (const [name, content] of after) {
      if (before.get(name) !== content) affected.add(name);
    }
    for (const name of before.keys()) {
      if (!after.has(name)) affected.add(name);
    }
    if (affected.size === 0) return page;
    // Propagate through source-to-source references and expression variables
    // (both directions), then through formula-to-formula references.
    const sourceRefs = [...after].map(([name, content]) => ({ name, refs: extractTemplateRefs(content) }));
    const formulaVars = variables
      .filter(isExpressionVariable)
      .map((v) => ({ name: v.name, refs: formulaRefs(v.formula ?? '') }));
    const affectedVars = new Set<string>();
    let grew = true;
    while (grew) {
      grew = false;
      for (const { name, refs } of sourceRefs) {
        if (affected.has(name)) continue;
        if (refs.some((r) => affected.has(r) || affectedVars.has(r))) {
          affected.add(name);
          grew = true;
        }
      }
      for (const { name, refs } of formulaVars) {
        if (affectedVars.has(name)) continue;
        if (refs.some((r) => affected.has(r) || affectedVars.has(r))) {
          affectedVars.add(name);
          grew = true;
        }
      }
    }
    if (affectedVars.size > 0) {
      for (const name of affectedVars) affected.add(name);
    }
    const objects = page.objects.map((o) => mark(o, affected));
    if (objects.every((o, j) => o === page.objects[j])) return page;
    pagesChanged = true;
    return { ...page, objects };
  });
  return pagesChanged ? out : nextPages;
}

/** Return `nextPages` with `dirty` stamped on any leaf whose emit-affecting
 *  fields changed versus its same-id counterpart in `prevPages`, plus on
 *  leaves whose emitted bytes depend on a changed text source (overlay pages).
 *  Identity-preserving: untouched subtrees keep their references. */
export function stampDirtyLeaves(
  prevPages: Page[],
  nextPages: Page[],
  emit1dZ = false,
  variables: readonly Variable[] = [],
): Page[] {
  const seeded = stampTextSourceDependents(prevPages, nextPages, variables);
  const prev = new Map<string, LabelObject>();
  for (const p of prevPages) indexLeaves(p.objects, prev);

  const stamp = (objects: LabelObject[]): LabelObject[] => {
    let changed = false;
    const next = objects.map((o) => {
      if (isGroup(o)) {
        const kids = stamp(o.children);
        if (kids === o.children) return o;
        changed = true;
        return { ...o, children: kids };
      }
      if (o.dirty) return o;
      const before = prev.get(o.id);
      // New object (no prior) or untouched reference: nothing to stamp.
      if (!before || before === o) return o;
      if (!emitAffectingChanged(before, o, emit1dZ)) return o;
      changed = true;
      return { ...o, dirty: true };
    });
    return changed ? next : objects;
  };

  let pagesChanged = seeded !== nextPages;
  const stamped = seeded.map((p) => {
    const objs = stamp(p.objects);
    if (objs === p.objects) return p;
    pagesChanged = true;
    return { ...p, objects: objs };
  });
  return pagesChanged ? stamped : nextPages;
}

/** zustand middleware: stamp dirty on emit-affecting object changes in one place.
 *  Mutator-preserving pass-through (adds no store type). Only the `set` injected
 *  into slices is wrapped. loadDesign, applyZplSource and the agent reducer set raw
 *  and stamp dirty themselves. */
export const dirtyTracking = (<T extends { pages: Page[]; label?: { emit1dZJustify?: boolean }; variables?: readonly Variable[] }>(
  initializer: StateCreator<T, [], []>,
): StateCreator<T, [], []> =>
  (set, get, api) => {
    // The `set` casts below are standard middleware boilerplate (the mutated
    // partial is opaque to the wrapped set's overloads). `stamped` is still
    // statically Page[] from stampDirtyLeaves's return type, so the page payload
    // stays type-checked.
    const stampingSet: typeof set = (partial, replace?: boolean) => {
      const state = get();
      const prevPages = state.pages;
      const patch = typeof partial === 'function' ? (partial as (s: T) => Partial<T>)(state) : partial;
      if (patch && typeof patch === 'object' && 'pages' in patch) {
        const nextPages = (patch as { pages?: Page[] }).pages;
        if (nextPages && nextPages !== prevPages) {
          const emit1dZ = state.label?.emit1dZJustify === true;
          const nextVariables = 'variables' in patch
            ? (patch as { variables?: readonly Variable[] }).variables
            : undefined;
          const stamped = stampDirtyLeaves(prevPages, nextPages, emit1dZ, nextVariables ?? state.variables ?? []);
          if (stamped !== nextPages) {
            return (set as (p: unknown, r?: boolean) => void)({ ...patch, pages: stamped }, replace);
          }
        }
      }
      return (set as (p: unknown, r?: boolean) => void)(patch, replace);
    };
    return initializer(stampingSet, get, api);
  }) as <T extends { pages: Page[]; label?: { emit1dZJustify?: boolean }; variables?: readonly Variable[] }, Mps extends [StoreMutatorIdentifier, unknown][] = [], Mcs extends [StoreMutatorIdentifier, unknown][] = []>(
    initializer: StateCreator<T, Mps, Mcs>,
  ) => StateCreator<T, Mps, Mcs>;