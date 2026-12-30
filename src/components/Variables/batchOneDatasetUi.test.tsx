// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, cleanup, fireEvent, within } from '@testing-library/react';
import { DatasetBrowserModal } from './DatasetBrowserModal';
import { useLabelStore } from '../../store/labelStore';

const dataset = {
  headers: ['sku', 'qty', 'color'],
  rows: [['B2', '2', 'red'], ['A1', '5', 'blue'], ['C3', '1', 'red'], ['D4', '9', 'green']],
  source: { kind: 'csv' as const, filename: 't.csv', importedAt: '', encoding: 'utf-8', delimiter: ',', rowCount: 4 },
  activeRowIndex: 0,
};

afterEach(() => cleanup());
beforeEach(() => {
  localStorage.clear();
  useLabelStore.setState({ locale: 'zh-hans', dataset, datasetRowSelection: null, columnMapping: null, variables: [] });
});

describe('DatasetBrowserModal Batch 1 UI (domain 15)', () => {
  it('hides and restores table columns via column visibility panel (#335)', () => {
    const r = render(<DatasetBrowserModal onClose={() => undefined} />);
    fireEvent.click(r.getByRole('button', { name: /显示列设置/ }));
    const dialog = r.getByRole('dialog');
    expect(within(dialog).getByRole('columnheader', { name: 'sku' })).toBeTruthy();
    fireEvent.click(r.getByLabelText('显示列 sku'));
    expect(within(dialog).queryByRole('columnheader', { name: 'sku' })).toBeNull();
    expect(within(dialog).getByRole('columnheader', { name: 'qty' })).toBeTruthy();
    fireEvent.click(r.getByRole('button', { name: '全部显示' }));
    expect(within(dialog).getByRole('columnheader', { name: 'sku' })).toBeTruthy();
  });

  it('adds multi-condition rules with AND/OR and multi-level sort (#333 #336)', () => {
    const r = render(<DatasetBrowserModal onClose={() => undefined} />);
    expect(r.getByText('4 / 4 行')).toBeTruthy();
    fireEvent.click(r.getByRole('button', { name: '+ 添加条件' }));
    fireEvent.change(r.getByLabelText('条件值'), { target: { value: 'red' } });
    fireEvent.change(r.getByLabelText('条件列'), { target: { value: '2' } });
    expect(r.getByText('2 / 4 行')).toBeTruthy();

    fireEvent.click(r.getByRole('button', { name: '+ 添加条件' }));
    const cols = r.getAllByLabelText('条件列');
    const vals = r.getAllByLabelText('条件值');
    fireEvent.change(cols[1]!, { target: { value: '1' } });
    fireEvent.change(vals[1]!, { target: { value: '9' } });
    expect(r.getByText('0 / 4 行')).toBeTruthy(); // AND: red AND qty=9 -> none

    fireEvent.change(r.getByLabelText('条件组合逻辑'), { target: { value: 'OR' } });
    expect(r.getByText('3 / 4 行')).toBeTruthy(); // OR: red (B2,C3) OR qty=9 (D4) -> 3 rows

    fireEvent.click(r.getByRole('button', { name: '清空条件' }));
    expect(r.getByText('4 / 4 行')).toBeTruthy();

    fireEvent.click(r.getByRole('button', { name: '+ 添加排序字段' }));
    fireEvent.change(r.getByLabelText('排序字段'), { target: { value: '2' } });
    fireEvent.click(r.getByRole('button', { name: '+ 添加排序字段' }));
    expect(r.getAllByLabelText('排序字段').length).toBe(2);
    expect(r.getByText(/多级排序生效中/)).toBeTruthy();
  });
});
