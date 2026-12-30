import { describe, it, expect } from 'vitest';
import { printFormSchema, type PrintFormDefinition, type PrintFormField, type PrintFormFieldType } from '../types/PrintForm';
import {
  NON_VALUE_FORM_TYPES,
  applyInputMask,
  matchesInputMask,
  fieldOptionLabels,
  fieldOptions,
  validateSingleFieldInput,
  validateFieldAnswers,
  applyFormButtonAction,
  layoutFormFieldsGrid,
  initialFormAnswers,
  applyFormAnswers,
  sanitisePrintForm,
} from './printForm';
import type { Variable } from '../types/Variable';

function mkField(type: PrintFormFieldType, extra: Partial<PrintFormField> = {}): PrintFormField {
  return { id: `f_${type}`, variableId: NON_VALUE_FORM_TYPES.has(type) ? '' : `v_${type}`, type, required: false, options: [], ...extra };
}
const vars = [{ id: 'v_text', name: 'text', defaultValue: '' }] as unknown as Variable[];

describe('Batch 1 print form core (domain 14)', () => {
  it('schema preserves all new field and top-level settings without stripping', () => {
    const form = {
      fields: [
        mkField('radio', { options: ['a', 'b'], optionLabels: ['甲', '乙'], colSpan: 2, fieldWidth: 180, autoFocus: true }),
        mkField('button', { buttonAction: 'setValue', buttonTargetField: 'f_text', buttonValue: 'X', buttonScript: '', caption: '填值' }),
        mkField('imageDisplay', { imageUrl: 'data:image/png;base64,AA==', imageOptionMap: { a: 'data:image/png;base64,BB==' } }),
      ],
      touchMode: true,
      accessPasswordHash: 'abc123',
      lockEditDesign: true,
      windowMode: 'centered',
      windowWidth: 600,
      windowHeight: 480,
    } as unknown as PrintFormDefinition;
    const parsed = printFormSchema.parse(form);
    expect(parsed.touchMode).toBe(true);
    expect(parsed.windowWidth).toBe(600);
    expect(parsed.accessPasswordHash).toBe('abc123');
    expect(parsed.fields[0]!.optionLabels).toEqual(['甲', '乙']);
    expect(parsed.fields[0]!.colSpan).toBe(2);
    expect(parsed.fields[1]!.buttonAction).toBe('setValue');
    expect(parsed.fields[2]!.imageOptionMap?.a).toContain('BB');
  });

  it('applyInputMask / matchesInputMask handle A, 9, N, X and fixed literals', () => {
    expect(applyInputMask('ab123', 'AA-999')).toBe('ab-123');
    expect(applyInputMask('12ab', '9A')).toBe('1a');
    expect(matchesInputMask('AB-123', 'AA-999')).toBe(true);
    expect(matchesInputMask('A1-123', 'AA-999')).toBe(false);
    expect(matchesInputMask('12', 'XX')).toBe(true);
  });

  it('validateSingleFieldInput returns new error codes and keeps legacy checkbox/number keys', () => {
    expect(validateSingleFieldInput(mkField('text', { maxLength: 4 }), '12345')).toBe('maxLength');
    expect(validateSingleFieldInput(mkField('text', { inputPattern: '^\\d+$' }), 'abc')).toBe('pattern');
    expect(validateSingleFieldInput(mkField('text', { inputMask: '99' }), '1')).toBe('mask');
    expect(validateSingleFieldInput(mkField('number', { numMin: 1, numMax: 5 }), '9')).toBe('max');
    expect(validateSingleFieldInput(mkField('number', { numMin: 1, numMax: 5 }), '0')).toBe('min');
    expect(validateSingleFieldInput(mkField('number'), 'abc')).toBe('invalidNumber');
    const reqCb = mkField('checkbox', { required: true, checkedValue: 'YES' });
    expect(validateSingleFieldInput(reqCb, 'YES')).toBeNull();
    expect(validateSingleFieldInput(reqCb, '0')).toBe('required');
    expect(validateSingleFieldInput(mkField('checkbox', { required: true }), '1')).toBeNull();
  });

  it('skips non-value controls and hidden fields in answers & validation', () => {
    const form: PrintFormDefinition = {
      fields: [
        mkField('staticText', { caption: '标题', required: true }),
        mkField('groupBox', { caption: '分组' }),
        mkField('button', { buttonAction: 'resetAll', caption: '重置' }),
        mkField('text', { id: 'hid', variableId: 'vh', required: true, dependsOn: 'ctrl', showWhen: 'open' }),
        mkField('select', { id: 'ctrl', variableId: 'vc', options: ['open', 'shut'] }),
        mkField('text', { id: 'dep', variableId: 'v_text', required: true, maxLength: 3 }),
      ],
    };
    const init = initialFormAnswers(form, vars);
    expect(init.f_staticText).toBe('');
    expect(init.hid).toBe('');
    const errs = validateFieldAnswers(form.fields, { ctrl: 'shut', dep: '1234' });
    expect(errs).not.toHaveProperty('hid');
    expect(errs.dep).toBe('maxLength');
    const updated = applyFormAnswers(vars, form, { f_staticText: 'x' });
    expect(updated[0]!.defaultValue).toBe('');
    const clean = sanitisePrintForm(form, [{ id: 'vc' }, { id: 'v_text' }] as unknown as Variable[]);
    expect(clean?.fields.length).toBe(5); // non-value (3) kept, hid (vh missing from variables) dropped
  });

  it('fieldOptionLabels falls back and fieldOptions uses source column options when provided', () => {
    const f = mkField('select', { options: ['a', 'b'], optionLabels: ['A选项'], optionSourceColumn: 'color' });
    expect(fieldOptionLabels(f, f.options)).toEqual(['A选项', 'b']);
    expect(fieldOptions(f, {}, ['红', '蓝'])).toEqual(['红', '蓝']);
  });

  it('applyFormButtonAction covers setValue, clearField, resetAll, nextStep, print, runScript', () => {
    const tField = mkField('text', { id: 't1' });
    const fBtn = mkField('button', { buttonAction: 'setValue', buttonTargetField: 't1', buttonValue: '42' });
    const form = { fields: [fBtn, tField] };
    expect(applyFormButtonAction(form, { t1: '0' }, fBtn).answers.t1).toBe('42');
    const clr = applyFormButtonAction(form, { t1: '9' }, { ...fBtn, buttonAction: 'clearField' });
    expect(clr.answers.t1).toBe('');
    const rst = applyFormButtonAction(form, { t1: '9' }, { ...fBtn, buttonAction: 'resetAll' }, { t1: 'init' });
    expect(rst.answers.t1).toBe('init');
    expect(applyFormButtonAction(form, {}, { ...fBtn, buttonAction: 'nextStep' }).sideEffect).toBe('nextStep');
    expect(applyFormButtonAction(form, {}, { ...fBtn, buttonAction: 'print' }).sideEffect).toBe('print');
    const sc = applyFormButtonAction(form, {}, { ...fBtn, buttonAction: 'runScript', buttonScript: 'out = 1' });
    expect(sc.sideEffect).toBe('runScript');
    expect(sc.script).toContain('out');
  });

  it('layoutFormFieldsGrid gives groupBox/staticText full row and applies uniform fieldWidth', () => {
    const layout = layoutFormFieldsGrid([
      mkField('groupBox', { id: 'g1' }),
      mkField('text', { id: 't1', fieldWidth: 100, colSpan: 1 }),
      mkField('text', { id: 't2' }),
    ], 2, 300);
    const g = layout.find((r) => r.id === 'g1')!;
    expect(g.colSpan).toBe(2);
    expect(layout.find((r) => r.id === 't1')!.fieldWidth).toBe(layout.find((r) => r.id === 't2')!.fieldWidth);
  });
});

