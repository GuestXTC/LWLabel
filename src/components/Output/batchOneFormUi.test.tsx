// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { PrintFormRuntimeStep } from './PrintFormRuntimeStep';
import { useLabelStore } from '../../store/labelStore';
import { printFormStrings } from '../../locales/printFormStrings';
import { sha256Hex } from '@lwlabel/core/lib/sha256';
import type { Variable } from '@lwlabel/core/types/Variable';
import type { PrintFormDefinition } from '@lwlabel/core/types/PrintForm';

afterEach(() => {
  cleanup();
  useLabelStore.setState({ dataset: null, datasetRowSelection: null });
});

beforeEach(() => {
  window.sessionStorage.clear();
  useLabelStore.setState({ locale: 'zh-hans', runtimeAnswers: null, dataset: null, datasetRowSelection: null });
});

const variables: Variable[] = [
  { id: 'vc', name: 'color', fnNumber: 1, defaultValue: '' },
  { id: 'vt', name: 'code', fnNumber: 2, defaultValue: '' },
  { id: 'vm', name: 'tags', fnNumber: 3, defaultValue: '' },
];

describe('Batch 1 PrintFormRuntimeStep UI (domain 14)', () => {
  it('renders radio with custom labels, multi-select listbox, staticText/groupBox and button setValue (#308/310/314/315/316)', () => {
    const t = printFormStrings('zh-hans');
    const onConfirmed = vi.fn();
    const form: PrintFormDefinition = {
      fields: [
        { id: 'g1', variableId: '', type: 'groupBox', required: false, options: [], caption: '外观参数' },
        { id: 'st1', variableId: '', type: 'staticText', required: false, options: [], caption: '请选择颜色' },
        { id: 'r1', variableId: 'vc', type: 'radio', required: false, options: ['R', 'G'], optionLabels: ['红色', '绿色'] },
        { id: 'ls1', variableId: 'vm', type: 'listbox', required: false, options: ['A', 'B'], multiSelect: true, multiSeparator: '|' },
        { id: 't1', variableId: 'vt', type: 'text', required: false, options: [], inputMask: 'AA-99' },
        { id: 'b1', variableId: '', type: 'button', required: false, options: [], caption: '填入默认', buttonAction: 'setValue', buttonTargetField: 't1', buttonValue: 'XY-42' },
      ],
    };
    const { getByText, getByLabelText, getByRole, container } = render(
      <PrintFormRuntimeStep printForm={form} variables={variables} onConfirmed={onConfirmed} />,
    );
    expect(getByText('外观参数')).toBeTruthy();
    expect(getByText('请选择颜色')).toBeTruthy();

    fireEvent.click(getByLabelText('绿色'));
    const listbox = container.querySelector('select[multiple]')!;
    Array.from(listbox.querySelectorAll('option')).forEach((opt) => { (opt as HTMLOptionElement).selected = true; });
    fireEvent.change(listbox);

    // Mask input: letters then digits -> XY42? use mask AA-99 via typing 'xy12' after button set
    fireEvent.click(getByRole('button', { name: '填入默认' }));
    const textInputs = container.querySelectorAll('input[type="text"]');
    const masked = Array.from(textInputs).find((el) => (el as HTMLInputElement).value === 'XY-42') as HTMLInputElement;
    expect(masked).toBeTruthy();

    // Confirm and verify committed answers keyed by field.id
    fireEvent.click(getByRole('button', { name: t.continue }));
    expect(onConfirmed).toHaveBeenCalled();
    const ra = useLabelStore.getState().runtimeAnswers as Record<string, string>;
    expect(ra.r1).toBe('G');
    expect(ra.ls1).toContain('|');
  });

  it('applies inputMask live while typing', () => {
    const form: PrintFormDefinition = {
      fields: [{ id: 'm1', variableId: 'vt', type: 'text', required: false, options: [], inputMask: 'AA-99' }],
    };
    const { container } = render(<PrintFormRuntimeStep printForm={form} variables={variables} onConfirmed={() => undefined} />);
    const input = container.querySelector('input[type="text"]') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'ab1234' } });
    expect(input.value).toBe('ab-12');
  });

  it('shows mapped image for imageDisplay driven by radio option (#310/#314)', () => {
    const form: PrintFormDefinition = {
      fields: [
        { id: 'r1', variableId: 'vc', type: 'radio', required: false, options: ['A', 'B'] },
        { id: 'img1', variableId: '', type: 'imageDisplay', required: false, options: [], dependsOn: 'r1', imageUrl: 'data:image/png;base64,AAA=', imageOptionMap: { A: 'data:image/png;base64,AAAA', B: 'data:image/png;base64,BBBB' } },
      ],
    };
    const { container, getByLabelText } = render(<PrintFormRuntimeStep printForm={form} variables={variables} onConfirmed={() => undefined} />);
    fireEvent.click(getByLabelText('B'));
    const imgs = Array.from(container.querySelectorAll('img')).map((i) => i.getAttribute('src'));
    expect(imgs).toContain('data:image/png;base64,BBBB');
  });

  it('enforces form access password lock (#324) until correct SHA-256 password is entered', () => {
    const form: PrintFormDefinition = {
      accessPasswordHash: sha256Hex('2468'),
      fields: [{ id: 't1', variableId: 'vt', type: 'text', required: false, options: [] }],
    };
    const { getByLabelText, getByRole, getByText, queryByText } = render(
      <PrintFormRuntimeStep printForm={form} variables={variables} onConfirmed={() => undefined} />,
    );
    expect(getByText('表单已加密锁定')).toBeTruthy();
    fireEvent.change(getByLabelText('表单访问密码'), { target: { value: '0000' } });
    fireEvent.click(getByRole('button', { name: '解锁表单' }));
    expect(getByText('密码不正确，请重试')).toBeTruthy();
    fireEvent.change(getByLabelText('表单访问密码'), { target: { value: '2468' } });
    fireEvent.click(getByRole('button', { name: '解锁表单' }));
    expect(queryByText('表单已加密锁定')).toBeNull();
  });

  it('filterColumn fields filter datasetRowSelection live and reset back to all rows (#332)', () => {
    useLabelStore.setState({
      dataset: {
        headers: ['sku', 'color'],
        rows: [['S1', 'red'], ['S2', 'blue'], ['S3', 'red']],
        source: { kind: 'csv' as const, filename: 'f.csv', importedAt: '', encoding: 'utf-8', delimiter: ',', rowCount: 3 },
        activeRowIndex: 0,
      },
      datasetRowSelection: null,
    });
    const form: PrintFormDefinition = {
      fields: [{ id: 'fcol', variableId: 'vc', type: 'text', required: false, options: [], filterColumn: 'color' }],
    };
    const { container, getByRole } = render(<PrintFormRuntimeStep printForm={form} variables={variables} onConfirmed={() => undefined} />);
    const input = container.querySelector('input[type="text"]') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'blue' } });
    expect(useLabelStore.getState().datasetRowSelection).toEqual([1]);
    // "恢复全部" button resets both field value and dataset selection
    fireEvent.click(getByRole('button', { name: '恢复全部' }));
    expect(useLabelStore.getState().datasetRowSelection).toBeNull();
  });
});

