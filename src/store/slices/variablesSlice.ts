import type { StateCreator } from 'zustand';
import {
  nextFreeFnNumber,
  validateVariablesUnique,
  isValidVariableName,
  stripMarkerDelimiters,
  isUsableSlot,
  isRefusedPrompt,
  isValidVariablePrompt,
  withPrompt,
  type Variable,
  type VariableInput,
} from '@lwlabel/core/types/Variable';
import { rewriteTemplateMarkers } from '../labelStore.internals';
import { dropPageOverlays } from '@lwlabel/core/lib/pageOverlay';
import { removeVariables } from '@lwlabel/core/lib/variableRemoval';
import { sanitisePrintForm } from '@lwlabel/core/lib/printForm';
import { pruneConditionsInTree, sanitisePrintCondition } from '@lwlabel/core/lib/printCondition';
import {
  switchFieldInputMode,
  type FieldInputMode,
  type SwitchInputOptions,
} from '@lwlabel/core/lib/inputMode';
import { selectEditorFrozen } from '../labelStore.selectors';
import type { LabelState } from '../labelStore';

import { newId } from "@lwlabel/core/lib/ids";
export interface VariablesSlice {
  /** Document-level template variables. Fields reference them via `«name»`
   *  content markers; export emits `^FN{fnNumber}^FD{defaultValue}^FS`.
   *  Order is user-controlled and surfaces in the Variables panel. */
  variables: Variable[];

  /** Create a new variable. Returns the id, or null when all 99 slots
   *  are taken or the supplied fnNumber is out of range / already used. */
  addVariable: (input: VariableInput) => string | null;
  /** Patch fields on an existing variable. Validates name + fnNumber
   *  uniqueness; rejects silently (no-op) on conflict. A name change ripples
   *  through every `«oldName»` content marker; an fnNumber/default change drops
   *  page overlays so headers regenerate. */
  updateVariable: (id: string, changes: Partial<Omit<Variable, 'id'>>) => void;
  /** Switch one variable between constant / manual / database input while
   *  preserving id, name, transforms, validation rules and all references.
   *  Switching to database with no column available is a no-op. */
  setVariableInputMode: (id: string, mode: FieldInputMode, options?: SwitchInputOptions) => void;
  /** Delete a variable and unbind every field that referenced it
   *  across every page. */
  removeVariable: (id: string) => void;
  /** Bulk-replace the variables list. Used by the mapping-modal Apply
   *  path so add-variable-inline commits atomically with the new
   *  mapping. Cleanup of bindings still goes through `removeVariable`. */
  setVariables: (variables: Variable[]) => void;
}

export const createVariablesSlice: StateCreator<LabelState, [], [], VariablesSlice> = (set, get) => ({
  variables: [],

  addVariable: (input) => {
    const state = get();
    if (selectEditorFrozen(state)) return null;
    const trimmedName = input.name.trim();
    if (!isValidVariableName(trimmedName)) return null;
    if (state.variables.some((v) => v.name === trimmedName)) return null;
    if (isRefusedPrompt(input.prompt)) return null;

    let fnNumber: number;
    if (input.fnNumber !== undefined) {
      if (!isUsableSlot(input.fnNumber)) return null;
      if (state.variables.some((v) => v.fnNumber === input.fnNumber)) return null;
      fnNumber = input.fnNumber;
    } else {
      const next = nextFreeFnNumber(state.variables.map((v) => v.fnNumber));
      if (next === null) return null;
      fnNumber = next;
    }

    const variable: Variable = withPrompt(
      {
        id: newId(),
        name: trimmedName,
        fnNumber,
        // A default is a literal fallback; strip marker delimiters so it can't
        // smuggle a nested «marker» that preview resolves but single-bind export
        // emits verbatim (silent preview/export drift).
        defaultValue: stripMarkerDelimiters(input.defaultValue ?? ''),
        ...(input.comment !== undefined ? { comment: input.comment } : {}),
      },
      input.prompt ?? '',
    );
    set((s) => ({ variables: [...s.variables, variable] }));
    return variable.id;
  },

  updateVariable: (id, changes) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const existing = state.variables.find((v) => v.id === id);
      if (!existing) return {};

      let patched = changes;
      if (changes.name !== undefined) {
        const trimmed = changes.name.trim();
        if (!isValidVariableName(trimmed)) return {};
        if (state.variables.some((v) => v.id !== id && v.name === trimmed)) return {};
        patched = { ...patched, name: trimmed };
      }
      if (changes.fnNumber !== undefined) {
        if (!isUsableSlot(changes.fnNumber)) return {};
        if (state.variables.some((v) => v.id !== id && v.fnNumber === changes.fnNumber)) return {};
      }
      if (isRefusedPrompt(changes.prompt)) return {};
      // A default is a literal fallback: strip marker delimiters so it can't
      // carry a nested «marker» (preview would resolve it, single-bind export
      // emits it verbatim).
      if (changes.defaultValue !== undefined) {
        patched = { ...patched, defaultValue: stripMarkerDelimiters(changes.defaultValue) };
      }

      const edited = { ...existing, ...patched };
      const replacement = changes.prompt !== undefined ? withPrompt(edited, changes.prompt) : edited;
      const next: Partial<LabelState> = {
        variables: state.variables.map((v) => (v.id === id ? replacement : v)),
      };
      let pages = state.pages;
      // Rename ripple: every `«oldName»` marker in any object's content
      // needs to point at the new name, otherwise the templates dangle.
      if (patched.name !== undefined && patched.name !== existing.name) {
        const oldName = existing.name;
        const newName = patched.name;
        pages = pages.map((page) => ({
          ...page,
          objects: rewriteTemplateMarkers(page.objects, oldName, newName),
        }));
      }
      // fnNumber / defaultValue feed both inline ^FN{n}^FD{default} (single-bind)
      // and the header ^FN declarations of marker-based template fields, the
      // latter living in raw overlay segments. Drop overlays so those pages
      // regenerate the headers instead of replaying stale ones.
      const fnChanged = patched.fnNumber !== undefined && patched.fnNumber !== existing.fnNumber;
      const defChanged =
        patched.defaultValue !== undefined && patched.defaultValue !== existing.defaultValue;
      // A formula changes what a single-bind field prints, so cached page
      // overlays (which bake the field) are stale just like a default edit.
      const formulaChanged =
        (patched.kind !== undefined && patched.kind !== existing.kind) ||
        (patched.formula !== undefined && patched.formula !== existing.formula) ||
        (patched.compositeSegments !== undefined &&
          JSON.stringify(patched.compositeSegments) !== JSON.stringify(existing.compositeSegments));
      if (fnChanged || defChanged || formulaChanged) pages = dropPageOverlays(pages);
      if (pages !== state.pages) next.pages = pages;
      return next;
    }),

  setVariableInputMode: (id, mode, options) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const variable = state.variables.find((v) => v.id === id);
      if (!variable) return {};
      const headers = state.dataset?.headers ?? state.columnMapping?.headerSnapshot ?? [];
      const column =
        options?.column ??
        state.columnMapping?.bindings[id] ??
        headers.find((h) => h === variable.name) ??
        headers[0];
      if (mode === 'database' && (!column || column === '')) return {};
      const manualPrompt =
        options?.prompt ??
        (isValidVariablePrompt(variable.name) ? variable.name : `field ${variable.fnNumber}`);
      const switched = switchFieldInputMode(variable, state.columnMapping, mode, {
        ...options,
        ...(mode === 'database' ? { column } : {}),
        ...(mode === 'manual' ? { prompt: manualPrompt } : {}),
      });
      if (!switched.changed) return {};
      return {
        variables: state.variables.map((v) => (v.id === id ? switched.variable : v)),
        columnMapping: switched.columnMapping,
      };
    }),

  setVariables: (variables) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      if (!validateVariablesUnique(variables)) return {};
      return { variables };
    }),

  removeVariable: (id) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const next = removeVariables(state, new Set([id]));
      if (next === state) return {};
      const printForm = sanitisePrintForm(state.printForm, next.variables);
      const variableIds = new Set(next.variables.map((v) => v.id));
      let pruneChanged = false;
      const pages = next.pages.map((page) => {
        const objects = pruneConditionsInTree(page.objects, variableIds);
        const condition = page.printCondition ? sanitisePrintCondition(page.printCondition, variableIds) : undefined;
        if (objects === page.objects && condition === page.printCondition) return page;
        pruneChanged = true;
        if (condition === page.printCondition) return { ...page, objects: [...objects] };
        const { printCondition: _removed, ...rest } = page;
        return condition ? { ...rest, objects: [...objects], printCondition: condition } : { ...rest, objects: [...objects] };
      });
      // next.pages already carries marker substitution/overlay drops; include
      // the pages whenever that changed them or condition pruning did.
      const pagesIncluded = next.pages !== state.pages || pruneChanged;
      return {
        variables: next.variables,
        ...(pagesIncluded ? { pages } : {}),
        ...(next.columnMapping !== state.columnMapping ? { columnMapping: next.columnMapping } : {}),
        ...(printForm !== state.printForm ? { printForm } : {}),
      };
    }),
});
