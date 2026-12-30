// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach } from 'vitest';
import { useLabelStore } from '../../store/labelStore';
import BarcodeAdvancedSection from './BarcodeAdvancedSection';
import { SerialAdvancedBatchOne } from './SerialAdvancedBatchOne';
import { FormLayoutGridCanvas } from '../Variables/FormLayoutGridCanvas';
import { reorderFieldIds } from '@lwlabel/core/lib/printForm';
import type { PrintFormField } from '@lwlabel/core/types/PrintForm';
import type { SerialMode } from '@lwlabel/core/registry/serialField';

beforeEach(() => { useLabelStore.setState({ locale: 'zh-hans' }); });
afterEach(() => cleanup());

describe('batch-one hardening UI', () => {
  it('#164 renders composite controls in the properties panel and reports validation', () => {
    const onChange = vi.fn();
    render(<BarcodeAdvancedSection obj={{ id: 'b1', type: 'code128', props: { content: '(01)09501101530003(21)S1', gs1Composite: true, gs1CompositeProfile: 'gs1-128', ccText: '(10)LOT1' } }} onChange={onChange} />);
    expect(screen.getByLabelText('启用复合码')).toBeTruthy();
    const profileSel = screen.getByLabelText('复合码配置') as HTMLSelectElement;
    expect(profileSel.querySelectorAll('option').length).toBe(4);
    fireEvent.change(screen.getByLabelText('复合副码内容'), { target: { value: '(10)NEWLOT' } });
    expect(onChange).toHaveBeenCalledWith({ ccText: '(10)NEWLOT' });
    expect(document.body.textContent).not.toContain('(#');
    expect(document.body.textContent).not.toContain('（#');
  });

  it('#137 Aztec Rune invalid content shows warning and quick-fill; Compact button works', () => {
    const onChange = vi.fn();
    render(<BarcodeAdvancedSection obj={{ id: 'a1', type: 'aztec', props: { content: 'ABC', ecLevel: 300 } }} onChange={onChange} />);
    expect(screen.getByTestId('aztec-rune-warning')).toBeTruthy();
    fireEvent.click(screen.getByText('填入示例值 123'));
    expect(onChange).toHaveBeenCalledWith({ content: '123' });
    fireEvent.click(screen.getByText('紧凑模式 Compact'));
    expect(onChange).toHaveBeenCalledWith({ aztecLayers: undefined, ecLevel: 102 });
  });

  it('#138 MaxiCode SCM builder generates GS-separated content', () => {
    const onChange = vi.fn();
    render(<BarcodeAdvancedSection obj={{ id: 'm1', type: 'maxicode', props: { content: '123', mode: 2 } }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('MaxiCode 邮编'), { target: { value: '200000' } });
    fireEvent.click(screen.getByText('生成并填入'));
    const call = onChange.mock.calls.find((c) => typeof c[0]?.content === 'string');
    expect(call).toBeTruthy();
    expect(call![0].content).toContain('\u001d');
    expect(call![0].content.startsWith('200000\u001d')).toBe(true);
  });

  it('#289/#292 serial rule PIN lock truly disables rule inputs and adaptiveWidth toggle works when unlocked', () => {
    const serialLocked: SerialMode = {
      enabled: true,
      seed: 'AB99',
      increment: 1,
      schedule: { enabled: true, ruleLocked: true, lockPinHash: 'hash' } as SerialMode['schedule'],
    } as unknown as SerialMode;
    const onChange = vi.fn();
    const { rerender } = render(<SerialAdvancedBatchOne objId="s1" serial={serialLocked} seed="AB99" onChange={onChange} />);
    const charsetInput = screen.getByPlaceholderText(/自定义进制|十进制/);
    expect(charsetInput).toHaveProperty('disabled', true);
    const checkbox = screen.getByLabelText('宽度随数据位数自适应扩展');
    expect(checkbox).toHaveProperty('disabled', true);
    fireEvent.click(checkbox);
    expect(onChange).not.toHaveBeenCalled();

    const serialUnlocked = { ...serialLocked, schedule: { ...(serialLocked.schedule ?? {}), ruleLocked: false } } as SerialMode;
    rerender(<SerialAdvancedBatchOne objId="s1" serial={serialUnlocked} seed="AB99" onChange={onChange} />);
    fireEvent.click(screen.getByLabelText('宽度随数据位数自适应扩展'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0].serial.schedule.adaptiveWidth).toBe(true);
  });

  it('#318 FormLayoutGridCanvas shows alignment guides during dragOver and drops with reorder', () => {
    expect(reorderFieldIds(['a', 'b', 'c', 'd'], 'a', 'c', 'after')).toEqual(['b', 'c', 'a', 'd']);
    expect(reorderFieldIds(['a', 'b', 'c', 'd'], 'd', 'a', 'before')).toEqual(['d', 'a', 'b', 'c']);

    const fields = [
      { id: 'a', type: 'text', variableId: 'v1', options: [] },
      { id: 'b', type: 'text', variableId: 'v2', options: [] },
      { id: 'c', type: 'text', variableId: 'v3', options: [] },
      { id: 'd', type: 'groupBox', variableId: '', options: [] },
    ] as unknown as PrintFormField[];
    const onMoveTo = vi.fn();
    render(<FormLayoutGridCanvas fields={fields} gridCols={2} onMoveTo={onMoveTo} onChangeColSpan={vi.fn()} zh={true} />);
    expect(screen.queryByTestId('form-guide-left')).toBeNull();

    fireEvent.dragStart(screen.getByTestId('form-grid-cell-0'));
    fireEvent.dragOver(screen.getByTestId('form-grid-cell-2'), { clientX: 5 });
    expect(screen.getByTestId('form-guide-left')).toBeTruthy();
    expect(screen.getByTestId('form-guide-right')).toBeTruthy();
    expect(screen.getByTestId('form-guide-row')).toBeTruthy();
    expect(screen.getByTestId('form-drop-hint').textContent).toContain('之前');

    fireEvent.drop(screen.getByTestId('form-grid-cell-2'));
    expect(onMoveTo).toHaveBeenCalledWith('a', 'c', 'before');
    expect(screen.queryByTestId('form-guide-left')).toBeNull();
  });
});