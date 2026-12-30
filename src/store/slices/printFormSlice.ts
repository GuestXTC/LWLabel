import type { StateCreator } from 'zustand';
import {
  type PrintFormDefinition,
  type PrintFormField,
  type PrintFormFieldType,
  EMPTY_PRINT_FORM,
} from '@lwlabel/core/types/PrintForm';
import { sanitisePrintForm, type FormAnswers } from '@lwlabel/core/lib/printForm';
import { newId } from '@lwlabel/core/lib/ids';
import { selectEditorFrozen } from '../labelStore.selectors';
import type { LabelState } from '../labelStore';

export interface PrintFormSlice {
  /** Designer-built print-time input form; null when the design has none. */
  printForm: PrintFormDefinition | null;
  /**
   * Session-only answers for the currently open output dialog. Never
   * persisted or undoable: cleared when the dialog closes.
   */
  runtimeAnswers: FormAnswers | null;
  /** Session-only per-record answers for a `perRecord` trigger form, aligned
   *  with the batch rows being printed; null when the form runs once. */
  runtimeRowAnswers: FormAnswers[] | null;
  /** Session-only start serial entered in a print form; null = use template state. */
  runtimeStartSerial: number | null;

  /** Add a field feeding the given variable. Returns the field id, or null. */
  addFormField: (variableId: string) => string | null;
  /** Add a built-in print control (quantity / start serial / printer) once. */
  addBuiltinFormField: (type: 'quantity' | 'startSerial' | 'printer') => string | null;
  addCustomFormField: (type: PrintFormFieldType) => string | null;
  updatePrintFormSettings: (patch: Partial<Omit<PrintFormDefinition, 'fields'>>) => void;
  /** Patch a form field. */
  updateFormField: (id: string, patch: Partial<Omit<PrintFormField, 'id'>>) => void;
  /** Remove a field; the form becomes null when it was the last one. */
  removeFormField: (id: string) => void;
  /** Reorder a field by one position. */
  moveFormField: (id: string, direction: 'up' | 'down') => void;
  /** Set/clear the runtime answers consumed by the output dialog. */
  setRuntimeAnswers: (answers: FormAnswers | null) => void;
  /** Set/clear the per-record runtime answers. */
  setRuntimeRowAnswers: (answers: FormAnswers[] | null) => void;
  /** Choose when the form is shown. */
  setPrintFormTrigger: (trigger: 'once' | 'perRecord') => void;
  /** Set/clear the one-off start serial for the current print. */
  setRuntimeStartSerial: (startSerial: number | null) => void;
}

export const createPrintFormSlice: StateCreator<LabelState, [], [], PrintFormSlice> = (set, get) => ({
  printForm: null,
  runtimeAnswers: null,
  runtimeRowAnswers: null,
  runtimeStartSerial: null,

  addFormField: (variableId) => {
    const state = get();
    if (selectEditorFrozen(state)) return null;
    if (!state.variables.some((v) => v.id === variableId)) return null;
    if (state.printForm?.fields.some((f) => f.variableId === variableId)) return null;
    const field: PrintFormField = {
      id: newId(),
      variableId,
      type: 'text',
      required: false,
      options: [],
    };
    set((s) => ({
      printForm: { ...(s.printForm ?? EMPTY_PRINT_FORM), fields: [...(s.printForm?.fields ?? []), field] },
    }));
    return field.id;
  },

  addBuiltinFormField: (type) => {
    const state = get();
    if (selectEditorFrozen(state)) return null;
    if (state.printForm?.fields.some((f) => f.type === type)) return null;
    const field: PrintFormField = {
      id: newId(),
      variableId: '',
      type,
      required: type === 'quantity',
      options: [],
    };
    set((s) => ({
      printForm: { ...(s.printForm ?? EMPTY_PRINT_FORM), fields: [...(s.printForm?.fields ?? []), field] },
    }));
    return field.id;
  },

  updateFormField: (id, patch) =>
    set((state) => {
      if (selectEditorFrozen(state) || !state.printForm) return {};
      const fields = state.printForm.fields.map((f) => (f.id === id ? { ...f, ...patch } : f));
      return { printForm: { ...(state.printForm ?? EMPTY_PRINT_FORM), fields } };
    }),

  removeFormField: (id) =>
    set((state) => {
      if (selectEditorFrozen(state) || !state.printForm) return {};
      const fields = state.printForm.fields.filter((f) => f.id !== id);
      return { printForm: fields.length === 0 ? null : { ...state.printForm, fields } };
    }),

  moveFormField: (id, direction) =>
    set((state) => {
      if (selectEditorFrozen(state) || !state.printForm) return {};
      const { fields } = state.printForm;
      const index = fields.findIndex((f) => f.id === id);
      const target = direction === 'up' ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= fields.length) return {};
      const next = [...fields];
      const moving = next[index];
      const displaced = next[target];
      if (!moving || !displaced) return {};
      next[target] = moving;
      next[index] = displaced;
      // Materialise explicit order so `orderedFormFields` and the designer's
      // visual order always agree after a move.
      return { printForm: { ...(state.printForm ?? EMPTY_PRINT_FORM), fields: next.map((f, i) => ({ ...f, order: i })) } };
    }),

  addCustomFormField: (type) => {
    const state = get();
    if (selectEditorFrozen(state)) return null;
    const field: PrintFormField = {
      id: newId(),
      variableId: '',
      type,
      required: false,
      options: type === 'select' || type === 'radio' || type === 'listbox' ? ['Option A', 'Option B'] : [],
      ...(type === 'button' ? { buttonAction: 'setValue' as const, buttonLabel: 'Button', buttonValue: '1' } : {}),
      ...(type === 'staticText' ? { caption: 'Note' } : {}),
      ...(type === 'groupBox' ? { caption: 'Group' } : {}),
    };
    set((s) => ({
      printForm: { ...(s.printForm ?? EMPTY_PRINT_FORM), fields: [...(s.printForm?.fields ?? []), field] },
    }));
    return field.id;
  },
  updatePrintFormSettings: (patch) =>
    set((state) => ({
      printForm: { ...(state.printForm ?? EMPTY_PRINT_FORM), ...patch },
    })),
  setRuntimeAnswers: (runtimeAnswers) => set({ runtimeAnswers }),
  setRuntimeRowAnswers: (runtimeRowAnswers) => set({ runtimeRowAnswers }),
  setPrintFormTrigger: (trigger) =>
    set((state) => (state.printForm && !selectEditorFrozen(state) ? { printForm: { ...state.printForm, trigger } } : {})),
  setRuntimeStartSerial: (runtimeStartSerial) => set({ runtimeStartSerial }),
});

/** Re-exported for slices that need to prune fields after variable removal. */
export { sanitisePrintForm, EMPTY_PRINT_FORM, type PrintFormFieldType };
